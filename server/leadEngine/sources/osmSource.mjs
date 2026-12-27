/**
 * Pathixo Lead Engine — OpenStreetMap LeadSource (SAFE, Zero API Key)
 * -------------------------------------------------------------------
 * Uses Nominatim for geocoding ("Greater Noida", etc.) + Overpass API for
 * structured category/business extraction inside the geocoded bounding box,
 * with caching, throttling (>=1.1s), polite User-Agent, and multi-mirror fallback.
 */

import {
  POLITE_USER_AGENT,
  isSocialOnlyUrl,
  makeProvenance,
  normalizeCategory,
  normalizeCity,
  normalizeDomain,
  normalizePhone,
  sleep,
} from '../types.mjs';

const geocodeCache = new Map(); // normalized location -> { bbox, displayName, lat, lon, at }
const overpassCache = new Map(); // cache key -> { elements, at }
let lastNominatimAt = 0;

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

function mapKeywordToOsmTags(keyword = '', category = '') {
  const txt = `${keyword} ${category}`.toLowerCase();
  const clauses = [];
  if (/dent/.test(txt)) {
    clauses.push('["amenity"="dentist"]', '["healthcare"="dentist"]');
  } else if (/clinic|hospital|doctor|medical|health/.test(txt)) {
    clauses.push('["amenity"~"clinic|doctors|hospital"]', '["healthcare"~"clinic|doctor|hospital|centre"]');
  } else if (/salon|spa|beauty|parlou?r/.test(txt)) {
    clauses.push('["shop"~"beauty|hairdresser|massage"]', '["leisure"="spa"]');
  } else if (/gym|fitness/.test(txt)) {
    clauses.push('["leisure"="fitness_centre"]', '["amenity"="gym"]');
  } else if (/restaurant|cafe|bakery|food|coffee/.test(txt)) {
    clauses.push('["amenity"~"restaurant|cafe|fast_food|bakery"]');
  } else if (/hotel|resort|guest/.test(txt)) {
    clauses.push('["tourism"~"hotel|guest_house|resort"]');
  } else if (/school|college|coaching|academy|institute/.test(txt)) {
    clauses.push('["amenity"~"school|college|university|training"]');
  } else if (/software|tech|agency|marketing|it |startup|company/.test(txt)) {
    clauses.push('["office"~"it|company|advertising|consulting"]');
  } else if (/real estate|property|realtor/.test(txt)) {
    clauses.push('["office"="estate_agent"]');
  } else if (/law|advocate|legal/.test(txt)) {
    clauses.push('["office"="lawyer"]');
  } else if (/ca |account|tax|audit/.test(txt)) {
    clauses.push('["office"~"accountant|tax_advisor"]');
  } else {
    // Broad fallback matching name case-insensitively
    const safeToken = String(keyword || '').replace(/[^a-zA-Z0-9 ]/g, '').trim().split(/\s+/)[0];
    if (safeToken) clauses.push(`["name"~"${safeToken}",i]`);
  }
  return clauses;
}

async function geocodeLocation(location, signal) {
  const key = String(location || '').trim().toLowerCase();
  const cached = geocodeCache.get(key);
  if (cached && Date.now() - cached.at < 24 * 3600_000) return cached;

  // Nominatim policy: max 1 request/sec
  const wait = Math.max(0, 1100 - (Date.now() - lastNominatimAt));
  if (wait > 0) await sleep(wait, signal);
  lastNominatimAt = Date.now();

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', location);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '1');

  const res = await fetch(url.toString(), {
    signal,
    headers: { 'User-Agent': POLITE_USER_AGENT, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Nominatim geocoder returned HTTP ${res.status}`);
  const arr = await res.json();
  if (!Array.isArray(arr) || arr.length === 0) return null;

  const hit = arr[0];
  const [south, north, west, east] = (hit.boundingbox || []).map(Number);
  const entry = {
    lat: Number(hit.lat),
    lon: Number(hit.lon),
    bbox: [south, west, north, east],
    displayName: hit.display_name,
    url: url.toString(),
    at: Date.now(),
  };
  geocodeCache.set(key, entry);
  return entry;
}

async function queryOverpass(queryStr, signal) {
  const cached = overpassCache.get(queryStr);
  if (cached && Date.now() - cached.at < 3600_000) return cached.elements;

  let lastErr = null;
  for (const mirror of OVERPASS_MIRRORS) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 14_000);
      const onAbort = () => ctrl.abort();
      signal?.addEventListener('abort', onAbort, { once: true });
      const res = await fetch(mirror, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': POLITE_USER_AGENT,
        },
        body: `data=${encodeURIComponent(queryStr)}`,
      });
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      if (!res.ok) {
        lastErr = new Error(`Overpass mirror ${mirror} HTTP ${res.status}`);
        continue;
      }
      const data = await res.json();
      const elements = Array.isArray(data?.elements) ? data.elements : [];
      overpassCache.set(queryStr, { elements, at: Date.now() });
      return elements;
    } catch (err) {
      if (signal?.aborted) throw err;
      lastErr = err;
    }
  }
  throw lastErr || new Error('All Overpass mirrors timed out');
}

async function fallbackNominatimPoiSearch(keyword, location, limit, signal) {
  const wait = Math.max(0, 1100 - (Date.now() - lastNominatimAt));
  if (wait > 0) await sleep(wait, signal);
  lastNominatimAt = Date.now();

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', `${keyword} ${location}`.trim());
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('extratags', '1');
  url.searchParams.set('limit', String(Math.min(40, Math.max(5, limit))));

  const res = await fetch(url.toString(), {
    signal,
    headers: { 'User-Agent': POLITE_USER_AGENT, Accept: 'application/json' },
  });
  if (!res.ok) return [];
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

export const osmSource = {
  id: 'osm_live',
  label: 'OpenStreetMap (Overpass + Nominatim)',
  riskLevel: 'safe',
  rateLimit: { minDelayMs: 1100, dailyCap: 500, maxPerSearch: 60 },

  async healthCheck() {
    return {
      status: 'ready',
      detail: 'Free self-hosted Nominatim + Overpass API (cached, throttled >=1.1s, zero API key).',
    };
  },

  async *search(query, filters = {}, ctx = {}) {
    const { keyword = '', location = '', category = '' } = query;
    const limit = Math.min(filters.maxResults || 30, this.rateLimit.maxPerSearch);
    const signal = ctx.signal;

    const geo = location ? await geocodeLocation(location, signal) : null;
    const emittedKeys = new Set();
    let count = 0;

    // 1. Primary: Overpass API bounding-box search
    if (geo && geo.bbox.every((n) => Number.isFinite(n))) {
      const [s, w, n, e] = geo.bbox;
      // Clamp oversized boxes softly around center
      const dLat = Math.abs(n - s);
      const dLon = Math.abs(e - w);
      const box =
        dLat > 0.6 || dLon > 0.6
          ? [geo.lat - 0.18, geo.lon - 0.18, geo.lat + 0.18, geo.lon + 0.18].join(',')
          : [s, w, n, e].join(',');

      const clauses = mapKeywordToOsmTags(keyword, category);
      if (clauses.length > 0) {
        const union = clauses
          .flatMap((c) => [`node${c}(${box});`, `way${c}(${box});`])
          .join('\n  ');
        const overpassQL = `[out:json][timeout:12];\n(\n  ${union}\n);\nout center tags ${Math.min(80, limit * 2)};`;
        ctx.onProgress?.(`Querying Overpass API around ${normalizeCity(location)}...`);

        try {
          const elements = await queryOverpass(overpassQL, signal);
          for (const el of elements) {
            if (signal?.aborted || count >= limit) break;
            const tags = el.tags || {};
            const name = String(tags.name || tags['name:en'] || '').trim();
            if (!name) continue;
            const dedupKey = `${name.toLowerCase()}|${el.type}_${el.id}`;
            if (emittedKeys.has(dedupKey)) continue;
            emittedKeys.add(dedupKey);

            const website = tags.website || tags['contact:website'] || tags.url || '';
            const missingWebsite = !website || isSocialOnlyUrl(website);
            if (filters.missingWebsiteOnly && !missingWebsite) continue;

            const phoneNorm = normalizePhone(
              tags.phone || tags['contact:phone'] || tags['contact:mobile'] || '',
              tags['addr:country'] || 'India',
            );
            const addrParts = [
              tags['addr:housenumber'],
              tags['addr:street'],
              tags['addr:suburb'] || tags['addr:neighbourhood'],
              tags['addr:city'] || normalizeCity(location),
              tags['addr:state'],
              tags['addr:postcode'],
            ].filter(Boolean);
            const osmUrl = `https://www.openstreetmap.org/${el.type}/${el.id}`;
            const email = tags.email || tags['contact:email'] || '';
            const cat = normalizeCategory(
              tags.healthcare || tags.amenity || tags.office || tags.shop || category || keyword,
            );
            const prov = makeProvenance('OpenStreetMap (Overpass)', osmUrl);
            count += 1;

            yield {
              source: 'osm_live',
              companyName: name,
              contactName: tags.operator || '',
              jobTitle: '',
              industry: cat || normalizeCategory(category || keyword) || 'Local Business',
              employeeBand: '',
              email,
              phone: phoneNorm.formatted,
              phoneValid: phoneNorm.valid,
              website,
              domain: normalizeDomain(website),
              whatsappUrl: tags['contact:whatsapp'] || '',
              socials: {
                instagram: tags['contact:instagram'] || '',
                facebook: tags['contact:facebook'] || '',
                twitter: tags['contact:twitter'] || '',
                youtube: tags['contact:youtube'] || '',
              },
              city: normalizeCity(tags['addr:city'] || location),
              stateName: tags['addr:state'] || '',
              country: tags['addr:country'] === 'IN' ? 'India' : tags['addr:country'] || 'India',
              address: addrParts.join(', '),
              openingHours: tags.opening_hours || '',
              gmbPlaceId: `osm_${el.type}_${el.id}`,
              gmbCategory: cat,
              missingWebsite,
              sourceTag: 'OpenStreetMap (Overpass)',
              sourceUrl: osmUrl,
              capturedAt: prov.capturedAt,
              fieldSources: {
                companyName: prov,
                ...(phoneNorm.formatted ? { phone: prov } : {}),
                ...(website ? { website: prov } : {}),
                ...(email ? { email: prov } : {}),
                ...(addrParts.length ? { address: prov } : {}),
              },
              purpose: 'B2B business discovery (DPDP Act 2023 public business record)',
            };
          }
        } catch (err) {
          ctx.onProgress?.(`Overpass busy (${err.message}); falling back to Nominatim search...`);
        }
      }
    }

    // 2. Supplement / fallback via Nominatim POI search if Overpass returned few matches
    if (count < Math.min(limit, 5) && !signal?.aborted) {
      const nomRows = await fallbackNominatimPoiSearch(keyword, location, limit - count, signal);
      for (const p of nomRows) {
        if (signal?.aborted || count >= limit) break;
        const tags = p.extratags || {};
        const addr = p.address || {};
        const name = String(p.name || p.display_name || '').split(',')[0].trim();
        if (!name) continue;
        const dedupKey = name.toLowerCase();
        if (emittedKeys.has(dedupKey)) continue;
        emittedKeys.add(dedupKey);

        const website = tags.website || tags['contact:website'] || tags.url || '';
        const missingWebsite = !website || isSocialOnlyUrl(website);
        if (filters.missingWebsiteOnly && !missingWebsite) continue;

        const phoneNorm = normalizePhone(
          tags.phone || tags['contact:phone'] || tags['contact:mobile'] || '',
          addr.country || 'India',
        );
        const osmUrl = `https://www.openstreetmap.org/${p.osm_type || 'node'}/${p.osm_id || ''}`;
        const email = tags.email || tags['contact:email'] || '';
        const cat = normalizeCategory(p.type || p.class || category || keyword);
        const prov = makeProvenance('OpenStreetMap (Nominatim)', osmUrl);
        count += 1;

        yield {
          source: 'osm_live',
          companyName: name,
          contactName: tags.operator || '',
          jobTitle: '',
          industry: cat || 'Local Business',
          employeeBand: '',
          email,
          phone: phoneNorm.formatted,
          phoneValid: phoneNorm.valid,
          website,
          domain: normalizeDomain(website),
          whatsappUrl: tags['contact:whatsapp'] || '',
          socials: {},
          city: normalizeCity(addr.city || addr.town || addr.county || location),
          stateName: addr.state || '',
          country: addr.country || 'India',
          address: String(p.display_name || ''),
          openingHours: tags.opening_hours || '',
          gmbPlaceId: `osm_${p.osm_type || 'node'}_${p.osm_id || count}`,
          gmbCategory: cat,
          missingWebsite,
          sourceTag: 'OpenStreetMap (Nominatim)',
          sourceUrl: osmUrl,
          capturedAt: prov.capturedAt,
          fieldSources: {
            companyName: prov,
            ...(phoneNorm.formatted ? { phone: prov } : {}),
            ...(website ? { website: prov } : {}),
            ...(email ? { email: prov } : {}),
            ...(p.display_name ? { address: prov } : {}),
          },
          purpose: 'B2B business discovery (DPDP Act 2023 public business record)',
        };
      }
    }
  },
};

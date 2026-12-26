import { SCHEMA_VERSION, STORAGE_KEY } from './constants';
import { annotateSeedDocumentOwners, createSeedDatabase } from './seed';
import type { AppDatabase } from './types';

export function loadDatabase(): AppDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    if (!parsed || typeof parsed !== 'object' || !parsed.company || !parsed.preferences) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const fallback = createSeedDatabase();
    const existingDocs = Array.isArray(parsed.documents) ? parsed.documents : [];
    const existingIds = new Set(existingDocs.map((d) => d.id));
    const isUpgradingFromV1 = (parsed.schemaVersion ?? 1) < 2;

    // When upgrading an existing v1 workspace, append seeded SaaS subscription invoices without touching user data
    const mergedDocs = isUpgradingFromV1
      ? [
          ...existingDocs,
          ...fallback.documents.filter(
            (d) =>
              (d.revenueStream === 'vakxo' || d.revenueStream === 'krocpdf') &&
              !existingIds.has(d.id),
          ),
        ]
      : existingDocs;

    // Ensure nextInvoiceSeq never collides with any existing invoice number
    const maxInvSeq = mergedDocs
      .filter((d) => d.type === 'invoice')
      .reduce((max, d) => {
        const m = d.number.match(/(\d+)$/);
        return m ? Math.max(max, Number(m[1])) : max;
      }, 0);

    const rawNextInv = parsed.preferences?.numbering?.nextInvoiceSeq ?? fallback.preferences.numbering.nextInvoiceSeq;

    const existingUsers =
      Array.isArray(parsed.users) && parsed.users.length > 0
        ? parsed.users.map((u) => {
            const seedMatch = fallback.users.find((su) => su.id === u.id);
            return {
              ...u,
              monthlyQuotaInr: u.monthlyQuotaInr ?? seedMatch?.monthlyQuotaInr ?? 200000,
            };
          })
        : fallback.users;

    const existingDeals = Array.isArray(parsed.deals) ? parsed.deals : fallback.deals;

    const annotatedDocs = (parsed.schemaVersion ?? 1) < 6
      ? annotateSeedDocumentOwners(mergedDocs)
      : mergedDocs;

    // Backfill dealId onto any doc referenced by a Deal's linkedQuoteId / linkedInvoiceId
    const finalDocs = annotatedDocs.map((doc) => {
      if (doc.dealId) return doc;
      const linked = existingDeals.find(
        (dl) =>
          dl.linkedQuoteId === doc.id ||
          dl.linkedInvoiceId === doc.id ||
          (doc.convertedFromQuoteId && dl.linkedQuoteId === doc.convertedFromQuoteId),
      );
      return linked ? { ...doc, dealId: linked.id } : doc;
    });

    // Idempotently backfill Phase 2 360° firmographics onto seeded clients without overwriting user edits
    const rawClients = Array.isArray(parsed.clients) ? parsed.clients : [];
    const finalClients = rawClients.map((c) => {
      const seedClient = fallback.clients.find(
        (sc) => sc.id === c.id || sc.name.trim().toLowerCase() === c.name.trim().toLowerCase(),
      );
      if (!seedClient) return c;
      if (c.domain && c.industry && c.techStack?.length) return c;
      return {
        ...c,
        domain: c.domain || seedClient.domain,
        industry: c.industry || seedClient.industry,
        employeeBand: c.employeeBand || seedClient.employeeBand,
        techStack: c.techStack?.length ? c.techStack : seedClient.techStack,
        gmbRating: c.gmbRating ?? seedClient.gmbRating,
        gmbReviewCount: c.gmbReviewCount ?? seedClient.gmbReviewCount,
        ownerUserId: c.ownerUserId || seedClient.ownerUserId,
      };
    });

    return {
      schemaVersion: SCHEMA_VERSION,
      company: { ...fallback.company, ...parsed.company },
      banks: Array.isArray(parsed.banks) ? parsed.banks : fallback.banks,
      clients: finalClients,
      catalog: Array.isArray(parsed.catalog) ? parsed.catalog : [],
      products:
        Array.isArray(parsed.products) && parsed.products.length > 0
          ? parsed.products
          : fallback.products,
      subscriptions: Array.isArray(parsed.subscriptions)
        ? parsed.subscriptions
        : fallback.subscriptions,
      emailLogs: Array.isArray(parsed.emailLogs)
        ? parsed.emailLogs
        : fallback.emailLogs,
      automation: {
        ...fallback.automation,
        ...(parsed.automation || {}),
      },
      users: existingUsers,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : fallback.tasks,
      leads: Array.isArray(parsed.leads) ? parsed.leads : fallback.leads,
      scrapingJobs: Array.isArray(parsed.scrapingJobs) ? parsed.scrapingJobs : fallback.scrapingJobs,
      deals: Array.isArray(parsed.deals) ? parsed.deals : fallback.deals,
      automationRules: Array.isArray(parsed.automationRules) ? parsed.automationRules : fallback.automationRules,
      automationRuns: Array.isArray(parsed.automationRuns) ? parsed.automationRuns : fallback.automationRuns,
      outbox: Array.isArray(parsed.outbox) ? parsed.outbox : fallback.outbox,
      roundRobinCursor: typeof parsed.roundRobinCursor === 'number' ? parsed.roundRobinCursor : 0,
      extApiKey: parsed.extApiKey || fallback.extApiKey,
      rolePermissionOverrides: parsed.rolePermissionOverrides ?? {},
      documents: finalDocs,
      preferences: {
        ...fallback.preferences,
        ...parsed.preferences,
        defaultStyle: {
          ...fallback.preferences.defaultStyle,
          ...(parsed.preferences.defaultStyle || {}),
        },
        numbering: {
          ...fallback.preferences.numbering,
          ...(parsed.preferences.numbering || {}),
          nextInvoiceSeq: Math.max(rawNextInv, maxInvSeq + 1),
        },
      },
      lastUpdatedAt: parsed.lastUpdatedAt || new Date().toISOString(),
    };
  } catch {
    return createSeedDatabase();
  }
}

export function saveDatabase(db: AppDatabase): void {
  try {
    const payload: AppDatabase = {
      ...db,
      schemaVersion: SCHEMA_VERSION,
      lastUpdatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.error('Failed to persist Pathixo billing database:', err);
  }
}

export function validateImportedDatabase(raw: unknown): AppDatabase | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<AppDatabase>;
  if (!candidate.company || typeof candidate.company !== 'object') return null;
  if (!Array.isArray(candidate.documents) || !Array.isArray(candidate.clients)) return null;
  const fallback = createSeedDatabase();
  return {
    schemaVersion: SCHEMA_VERSION,
    company: { ...fallback.company, ...candidate.company },
    banks: Array.isArray(candidate.banks) ? candidate.banks : fallback.banks,
    clients: candidate.clients,
    catalog: Array.isArray(candidate.catalog) ? candidate.catalog : [],
    products:
      Array.isArray(candidate.products) && candidate.products.length > 0
        ? candidate.products
        : fallback.products,
    subscriptions: Array.isArray(candidate.subscriptions)
      ? candidate.subscriptions
      : fallback.subscriptions,
    emailLogs: Array.isArray(candidate.emailLogs)
      ? candidate.emailLogs
      : fallback.emailLogs,
    automation: {
      ...fallback.automation,
      ...(candidate.automation || {}),
    },
    users:
      Array.isArray(candidate.users) && candidate.users.length > 0
        ? candidate.users
        : fallback.users,
    tasks: Array.isArray(candidate.tasks) ? candidate.tasks : fallback.tasks,
    leads: Array.isArray(candidate.leads) ? candidate.leads : fallback.leads,
    scrapingJobs: Array.isArray(candidate.scrapingJobs) ? candidate.scrapingJobs : fallback.scrapingJobs,
    deals: Array.isArray(candidate.deals) ? candidate.deals : fallback.deals,
    automationRules: Array.isArray(candidate.automationRules) ? candidate.automationRules : fallback.automationRules,
    automationRuns: Array.isArray(candidate.automationRuns) ? candidate.automationRuns : fallback.automationRuns,
    outbox: Array.isArray(candidate.outbox) ? candidate.outbox : fallback.outbox,
    roundRobinCursor: typeof candidate.roundRobinCursor === 'number' ? candidate.roundRobinCursor : 0,
    extApiKey: candidate.extApiKey || fallback.extApiKey,
    rolePermissionOverrides: candidate.rolePermissionOverrides ?? {},
    documents: candidate.documents,
    preferences: {
      ...fallback.preferences,
      ...(candidate.preferences || {}),
      defaultStyle: {
        ...fallback.preferences.defaultStyle,
        ...(candidate.preferences?.defaultStyle || {}),
      },
      numbering: {
        ...fallback.preferences.numbering,
        ...(candidate.preferences?.numbering || {}),
      },
    },
    lastUpdatedAt: new Date().toISOString(),
  };
}

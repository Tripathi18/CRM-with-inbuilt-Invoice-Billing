import { describe, expect, it } from 'vitest';
import {
  computeDedupFingerprint,
  deduplicateIncomingLeads,
  pickRoundRobinOwner,
  renderOutreachTemplate,
  scoreLeadDeterministic,
  type Lead,
} from '../crm';

describe('Zero-LLM CRM Engine', () => {
  it('scores high-review missing-website GMB leads highest deterministically', () => {
    const hot = scoreLeadDeterministic({
      missingWebsite: true,
      gmbReviewCount: 140,
      gmbRating: 4.8,
      emailStatus: 'mx_valid',
      phoneValid: true,
      industry: 'Healthcare',
      jobTitle: 'Founder',
    });
    expect(hot.score).toBe(95);
    expect(hot.reasons.length).toBeGreaterThanOrEqual(4);
  });

  it('deduplicates leads by Place ID, email, or domain and merges fields', () => {
    const base: Lead = {
      id: '1',
      source: 'gmb_extension',
      companyName: 'Apex Dental',
      contactName: 'Dr. Rao',
      jobTitle: 'Owner',
      industry: 'Healthcare',
      employeeBand: '11-50',
      email: 'info@apex.in',
      phone: '',
      website: '',
      domain: '',
      linkedinUrl: '',
      city: 'Delhi',
      stateName: 'Delhi',
      stateCode: '07',
      country: 'India',
      techStack: [],
      gmbPlaceId: 'ChIJ_1',
      missingWebsite: true,
      dedupFingerprint: computeDedupFingerprint({ gmbPlaceId: 'ChIJ_1', companyName: 'Apex Dental' }),
      emailStatus: 'mx_valid',
      phoneValid: false,
      leadScore: 60,
      scoreReasons: [],
      status: 'new',
      doNotContact: false,
      createdAt: '',
      updatedAt: '',
    };

    const dup: Lead = {
      ...base,
      id: '2',
      phone: '+91 98112 34098',
      email: 'info@apex.in',
    };

    const res = deduplicateIncomingLeads([base], [dup]);
    expect(res.addedCount).toBe(0);
    expect(res.dedupedCount).toBe(1);
    expect(res.merged[0].phone).toBe('+91 98112 34098');
  });

  it('routes leads round-robin across active reps', () => {
    const reps = [
      { id: 'u1', name: 'A' },
      { id: 'u2', name: 'B' },
    ];
    const r1 = pickRoundRobinOwner(reps, 0);
    const r2 = pickRoundRobinOwner(reps, r1.nextCursor);
    expect(r1.owner?.id).toBe('u1');
    expect(r2.owner?.id).toBe('u2');
    expect(r2.nextCursor).toBe(0);
  });

  it('renders merge-tag templates without LLMs', () => {
    const text = renderOutreachTemplate(
      'Hi {{firstName}}, saw {{company}} has {{rating}}★ in {{city}} — {{senderName}}',
      {
        companyName: 'Apex Dental',
        contactName: 'Anjali Rao',
        city: 'Delhi',
        gmbRating: 4.8,
        gmbReviewCount: 142,
        industry: 'Healthcare',
      },
      'Aditya',
    );
    expect(text).toBe('Hi Anjali, saw Apex Dental has 4.8★ in Delhi — Aditya');
  });
});

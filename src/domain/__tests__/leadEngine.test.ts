import { describe, expect, it } from 'vitest';
import {
  canSendOutreachToLead,
  normalizePhoneIN,
  scoreLeadDeterministic,
} from '../crm';
import { normalizeCategory, normalizeCity, normalizePhone } from '../../../server/leadEngine/types.mjs';
import { verifyEmailAddress } from '../../../server/leadEngine/sources/emailVerifier.mjs';

describe('Self-Hosted Pathixo Lead Engine (Zero Paid API Keys)', () => {
  it('normalizes Indian +91 phone numbers, cities, and business categories', () => {
    expect(normalizePhoneIN('9811044210')).toBe('+91 98110 44210');
    expect(normalizePhoneIN('+919811044210')).toBe('+91 98110 44210');
    expect(normalizePhone('09811044210', 'India').formatted).toBe('+91 98110 44210');
    expect(normalizeCity(' greater noida , uttar pradesh')).toBe('Greater Noida');
    expect(normalizeCategory('dentist')).toBe('Dental Clinic');
  });

  it('scores buying signals & Pathixo fit deterministically and blocks guess/invalid email bonuses', () => {
    const hot = scoreLeadDeterministic({
      emailStatus: 'mx_valid',
      emailLabel: 'verified',
      phoneValid: true,
      industry: 'Dental Clinic',
      buyingSignals: ['no_chatbot', 'no_online_booking', 'no_crm_analytics', 'running_ads_pixel'],
    });
    expect(hot.score).toBeGreaterThanOrEqual(75);
    expect(hot.reasons.some((r) => /chatbot/i.test(r))).toBe(true);

    const guessed = scoreLeadDeterministic({
      emailStatus: 'mx_valid',
      emailLabel: 'guess',
      phoneValid: false,
      industry: 'Dental Clinic',
    });
    expect(guessed.reasons.some((r) => /blocked/i.test(r))).toBe(true);
    expect(guessed.score).toBe(15); // industry only, 0 for guess email
  });

  it('enforces DPDP + email safety by never sending outreach to guess, invalid, or DNC leads', () => {
    expect(canSendOutreachToLead({ email: 'dr@clinic.in', emailLabel: 'verified', emailStatus: 'mx_valid', doNotContact: false })).toBe(true);
    expect(canSendOutreachToLead({ email: 'info@clinic.in', emailLabel: 'risky', emailStatus: 'mx_valid', doNotContact: false })).toBe(true);
    expect(canSendOutreachToLead({ email: 'rahul@clinic.in', emailLabel: 'guess', emailStatus: 'mx_valid', doNotContact: false })).toBe(false);
    expect(canSendOutreachToLead({ email: 'bad@clinic.in', emailLabel: 'invalid', emailStatus: 'invalid', doNotContact: false })).toBe(false);
    expect(canSendOutreachToLead({ email: 'dr@clinic.in', emailLabel: 'verified', emailStatus: 'mx_valid', doNotContact: true })).toBe(false);
  });

  it('self-hosted email verifier rejects bad syntax & disposable domains and labels guessed emails explicitly', async () => {
    const bad = await verifyEmailAddress('not-an-email');
    expect(bad.label).toBe('invalid');

    const disp = await verifyEmailAddress('test@mailinator.com');
    expect(disp.label).toBe('invalid');
    expect(disp.reason).toMatch(/disposable/i);

    const guess = await verifyEmailAddress('founder@google.com', { isGuessed: true });
    expect(guess.label).toBe('guess');
  });
});

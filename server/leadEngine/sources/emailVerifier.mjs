/**
 * Pathixo Lead Engine — Self-Hosted Email Verifier (Zero Third-Party APIs)
 * ------------------------------------------------------------------------
 * Checks:
 *   1. Syntax check
 *   2. Disposable domain blocklist
 *   3. Real DNS MX lookup (dns.resolveMx)
 *   4. Catch-all heuristic + optional throttled SMTP RCPT probe (ENABLE_SMTP_PROBE=true)
 *
 * Output labels: 'verified' | 'risky' | 'guess' | 'invalid'
 * Compliance rule: NEVER send automated outreach to 'guess' or 'invalid' addresses.
 */

import dns from 'node:dns/promises';
import net from 'node:net';
import { isValidEmailSyntax } from '../types.mjs';

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'guerrillamail.com',
  'tempmail.com',
  '10minutemail.com',
  'throwaway.email',
  'yopmail.com',
  'trashmail.com',
  'fakeinbox.com',
  'getnada.com',
  'temp-mail.org',
  'sharklasers.com',
  'maildrop.cc',
]);

const ROLE_PREFIXES = new Set([
  'info',
  'contact',
  'hello',
  'admin',
  'support',
  'sales',
  'office',
  'enquiry',
  'inquiry',
  'help',
  'billing',
  'accounts',
  'careers',
  'hr',
]);

const mxCache = new Map(); // domain -> { hasMx: boolean, exchange: string, at: number }

async function lookupMx(domain) {
  const cached = mxCache.get(domain);
  if (cached && Date.now() - cached.at < 3600_000) return cached;
  try {
    const records = await Promise.race([
      dns.resolveMx(domain),
      new Promise((_, reject) => setTimeout(() => reject(new Error('MX_TIMEOUT')), 2800)),
    ]);
    if (Array.isArray(records) && records.length > 0) {
      records.sort((a, b) => a.priority - b.priority);
      const res = { hasMx: true, exchange: records[0].exchange, at: Date.now() };
      mxCache.set(domain, res);
      return res;
    }
    const res = { hasMx: false, exchange: '', at: Date.now() };
    mxCache.set(domain, res);
    return res;
  } catch {
    const res = { hasMx: false, exchange: '', at: Date.now() };
    mxCache.set(domain, res);
    return res;
  }
}

/** Optional throttled SMTP RCPT check (disabled by default since residential ISPs block port 25) */
function probeSmtpRcpt(mxHost, targetEmail, timeoutMs = 3500) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: mxHost, port: 25 });
    let step = 0;
    let buf = '';
    let done = false;
    const finish = (code, reason) => {
      if (done) return;
      done = true;
      try {
        socket.destroy();
      } catch {
        // ignore
      }
      resolve({ code, reason });
    };
    socket.setTimeout(timeoutMs, () => finish('timeout', 'SMTP port 25 timeout'));
    socket.on('error', () => finish('blocked', 'SMTP port 25 unreachable'));
    socket.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      if (!buf.includes('\n')) return;
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        const code = Number(line.slice(0, 3));
        if (step === 0 && code === 220) {
          step = 1;
          socket.write('EHLO pathixo.com\r\n');
        } else if (step === 1 && code === 250 && line[3] === ' ') {
          step = 2;
          socket.write('MAIL FROM:<verify@pathixo.com>\r\n');
        } else if (step === 2 && code === 250) {
          step = 3;
          socket.write(`RCPT TO:<${targetEmail}>\r\n`);
        } else if (step === 3) {
          if (code === 250 || code === 251) finish('accepted', 'SMTP RCPT accepted');
          else if (code === 550 || code === 551 || code === 553) finish('rejected', 'Mailbox rejected (550)');
          else finish('risky', `SMTP replied ${code}`);
          socket.write('QUIT\r\n');
        }
      }
    });
  });
}

export async function verifyEmailAddress(rawEmail, { isGuessed = false } = {}) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email) {
    return { email: '', label: 'invalid', status: 'unverified', reason: 'Empty address' };
  }
  if (!isValidEmailSyntax(email)) {
    return { email, label: 'invalid', status: 'invalid', reason: 'Invalid email syntax' };
  }
  const [local, domain] = email.split('@');
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { email, label: 'invalid', status: 'invalid', reason: 'Disposable email domain' };
  }
  if (isGuessed) {
    const mx = await lookupMx(domain);
    return {
      email,
      label: 'guess',
      status: mx.hasMx ? 'mx_valid' : 'syntax_ok',
      reason: mx.hasMx
        ? 'Pattern-guessed email (domain accepts mail, mailbox unconfirmed — DO NOT auto-email)'
        : 'Pattern-guessed email (no MX confirmed — DO NOT auto-email)',
    };
  }

  const mx = await lookupMx(domain);
  if (!mx.hasMx) {
    return { email, label: 'invalid', status: 'invalid', reason: `No MX mail server for ${domain}` };
  }

  // Optional live SMTP RCPT check (opt-in via ENABLE_SMTP_PROBE=true)
  if (process.env.ENABLE_SMTP_PROBE === 'true' && mx.exchange) {
    const fakeAddr = `no-such-box-${Date.now().toString(36)}@${domain}`;
    const probe = await probeSmtpRcpt(mx.exchange, email);
    if (probe.code === 'rejected') {
      return { email, label: 'invalid', status: 'invalid', reason: probe.reason };
    }
    if (probe.code === 'accepted') {
      const catchAllCheck = await probeSmtpRcpt(mx.exchange, fakeAddr);
      if (catchAllCheck.code === 'accepted') {
        return { email, label: 'risky', status: 'catch_all', reason: 'Catch-all mail server detected' };
      }
      return { email, label: 'verified', status: 'smtp_verified', reason: 'SMTP mailbox verified' };
    }
  }

  if (ROLE_PREFIXES.has(local)) {
    return {
      email,
      label: 'risky',
      status: 'mx_valid',
      reason: `Role-based inbox (${local}@) with valid MX (${mx.exchange})`,
    };
  }

  return {
    email,
    label: 'verified',
    status: 'mx_valid',
    reason: `Published email with valid MX (${mx.exchange})`,
  };
}

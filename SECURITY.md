<div align="center">
  <h1>🔐 Security Policy</h1>
  <p>Security &amp; responsible vulnerability disclosure guidelines for <strong>Pathixo Revenue OS</strong></p>
  <p>
    <img src="https://img.shields.io/badge/Disclosure-Coordinated-00A39B?style=flat-square" alt="Coordinated Disclosure" />
    <img src="https://img.shields.io/badge/Response_Target-48_Hours-2563EB?style=flat-square" alt="48h Response Target" />
    <img src="https://img.shields.io/badge/License-Apache_2.0-0D1117?style=flat-square" alt="Apache 2.0" />
  </p>
</div>

---

## Supported Versions

| Version / Branch | Security Support |
| --- | --- |
| `main` (latest release) | ✅ Actively supported |
| Older commits / forks | ❌ Please upgrade to latest `main` |

---

## 🚨 Reporting a Vulnerability

If you discover a security vulnerability, **please do NOT disclose it publicly** via GitHub Issues, Discussions, or Pull Requests.

Instead, report it privately to the Pathixo security maintainers:

- **Email:** `founder@pathixo.com`
- **Subject Line:** `[SECURITY] Pathixo Revenue OS — <brief summary>`

Please include:
1. A clear description of the vulnerability and potential impact.
2. Exact steps to reproduce (or a minimal proof of concept).
3. Affected file paths, routes, or role tiers.
4. Any suggested remediation *(optional)*.

### What to Expect

| Stage | Target Timeline |
| --- | --- |
| Acknowledgement of report | Within **48 hours** |
| Initial severity triage & confirmation | Within **5 business days** |
| Fix & coordinated disclosure (for confirmed issues) | Based on severity (**7–30 days**) |

---

## 🏗 Architecture Security Model & Known Scope

> **Important Distinction:** Out of the box, Pathixo Revenue OS runs as a **local-first browser application** so teams can evaluate, customize, and invoice immediately with zero external infrastructure.

### Implemented Safeguards (Current App)
- **Per-Tab Session Isolation:** Authentication state is stored in `sessionStorage` (`pathixo_session_user_id_v2`), ensuring a new browser tab never inherits an existing logged-in session.
- **Hardened Public Login:** Zero demo credentials, autofill hints, or role-switcher shortcuts are exposed on the public login screen.
- **Strict 7-Tier Cascading RBAC:** Enforced via `hasPermission()`, `canViewUserData()`, `canAccessDocument()`, and `canEditRolePermissions()` — blocking peer and senior data access, restricting the **Permission Matrix** to Admin & Sub Admin only, and locking the **Emergency Credentials Vault** to Admin only.
- **No Embedded Live Keys:** `.gitignore` blocks `.env*` files, and the repo contains zero real API keys or production secrets.

### Required Hardening Before Public Multi-User Production Deployment
When hosting Pathixo Revenue OS for live internet users, **do not rely on client-side storage or client-side auth alone**:

1. **Server-Side Authentication:** Replace browser-stored credentials with **Argon2id** password hashing and short-lived server-signed JWTs / HttpOnly session cookies.
2. **Database Enforcement:** Deploy [`db/schema.sql`](db/schema.sql) on **PostgreSQL 16** with **Row-Level Security (RLS)** enabled so `can_view_owner()` is enforced inside the database, not just the UI.
3. **Encrypted Secrets:** Keep `RESEND_API_KEY`, Razorpay/Stripe webhook secrets, proxy credentials, and Google Play service keys strictly in server environment variables or a secret manager.
4. **Webhook Verification:** Always verify HMAC signatures (Razorpay/Stripe) and JWTs (Google Play RTDN) before issuing sequential invoices or dispatching emails.
5. **Extension Key Hashing:** Store SHA-256 hashes of per-user `X-Pathixo-Ext-Key` values in Postgres (`users.ext_api_key_hash`) with rate limits and instant revocation.
6. **Compliance (DPDP Act 2023 / GDPR):** Respect the `do_not_contact` suppression flag on all outreach channels, honor `List-Unsubscribe` headers, and maintain append-only `audit_logs` for financial compliance.

---

<div align="center">
  <p><sub>Thank you for helping keep <strong>Pathixo Private Limited</strong> and its users safe.</sub></p>
</div>

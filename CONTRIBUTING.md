<div align="center">
  <h1>🛠 Contributing to Pathixo Revenue OS</h1>
  <p>Thank you for helping improve our unified <strong>CRM + GST Invoice &amp; Subscription Billing</strong> platform!</p>
  <p>
    <img src="https://img.shields.io/badge/PRs-Welcome-10B981?style=flat-square" alt="PRs Welcome" />
    <img src="https://img.shields.io/badge/Tests-Vitest-FCC72B?style=flat-square&logo=vitest&logoColor=0D1117" alt="Vitest" />
    <img src="https://img.shields.io/badge/Policy-Zero_Paid_LLMs-6D28D9?style=flat-square" alt="Zero Paid LLMs" />
  </p>
</div>

---

## 📋 Before You Start

Please read our [Code of Conduct](CODE_OF_CONDUCT.md) and [Security Policy](SECURITY.md) before opening an issue or pull request.

### Architectural Principles to Keep in Mind

1. **Strict Zero-Paid-LLM Policy** — Do **not** introduce mandatory dependencies on proprietary paid LLM APIs (e.g., OpenAI/Anthropic token calls) for lead generation, scoring, routing, or billing workflows. Prefer deterministic rules, structured APIs, and templates.
2. **Pure Domain Layer** — Keep financial math, GST splitting, lead scoring, deduplication, and RBAC rules inside `src/domain/` as pure, deterministic, unit-testable TypeScript functions.
3. **Strict 7-Tier RBAC Integrity** — Any new CRM or billing screen/action must honor `hasPermission()`, `canAccessDocument()`, and `canViewUserData()` (never expose peer or senior data, and keep the Permission Matrix strictly limited to Admin & Sub Admin).
4. **Immutable Document Snapshots** — Issued quotations and invoices must never be mutated retroactively when company, client, bank, or sender profiles change.
5. **No Secrets in Frontend Code** — Never commit `.env` files, payment gateway keys, SMTP/Resend keys, or real customer PII/tax IDs.

---

## 💻 Local Development Setup

```bash
# 1. Fork and clone the repository
git clone https://github.com/<your-username>/CRM-with-inbuilt-Invoice-Billing.git
cd CRM-with-inbuilt-Invoice-Billing

# 2. Install dependencies
npm install

# 3. Run the dev server
npm run dev

# 4. Run unit tests
npm test

# 5. Type-check & verify production build
npm run build
```

---

## 🌿 Branch & Commit Conventions

Create a focused feature or fix branch from `main`:

```bash
git checkout -b feat/your-feature-name
# or: fix/short-bug-description
# or: docs/update-guide
```

We follow **[Conventional Commits](https://www.conventionalcommits.org/)**:

| Prefix | When to Use | Example |
| --- | --- | --- |
| `feat:` | New user-facing feature | `feat: add CSV bulk import for GMB leads` |
| `fix:` | Bug fix | `fix: prevent FY sequence collision on migration` |
| `refactor:` | Code restructuring without behavior change | `refactor: extract invoice tax bucket helper` |
| `test:` | Adding or updating Vitest unit tests | `test: cover catch-all email scoring rule` |
| `docs:` | Documentation improvements | `docs: expand PostgreSQL RLS setup notes` |
| `chore:` | Tooling, deps, config | `chore: update vite config` |

---

## ✅ Pull Request Checklist

Before submitting your PR, please verify every item:

- [ ] `npm test` passes with **100% green tests** (and new domain logic has unit tests in `src/domain/__tests__/`).
- [ ] `npm run build` succeeds cleanly with **zero TypeScript errors**.
- [ ] UI changes look crisp in **both Light Mode and Dark Mode** and work on desktop + narrow/tablet viewports.
- [ ] RBAC visibility and permission guards were tested across senior and junior roles.
- [ ] No console errors, no orphaned code, and **no secrets or real personal data** committed.
- [ ] Screenshots or a short screen recording are attached for UI/UX changes.

---

## 🐛 Reporting Bugs & Requesting Features

- **Bug Reports:** Open a GitHub Issue including steps to reproduce, expected vs. actual behavior, browser/OS version, and console logs (with sensitive values redacted).
- **Feature Requests:** Describe the business workflow, which role(s) benefit, and how it fits the deterministic CRM + Billing architecture.
- **Security Vulnerabilities:** Do **not** open a public issue — follow [SECURITY.md](SECURITY.md) instead.

---

<div align="center">
  <p><sub>By contributing, you agree that your contributions will be licensed under the <a href="LICENSE.md">Apache License 2.0</a>.</sub></p>
</div>

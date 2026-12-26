<div align="center">

  <img src="public/pathixo-logo.png" alt="Pathixo Logo" width="76" height="76" />

  <h1>Pathixo Revenue OS</h1>

  <p><strong>Enterprise-grade, zero-paid-LLM Sales CRM with inbuilt Indian GST Invoice &amp; SaaS Subscription Billing</strong></p>

  <p>
    <a href="LICENSE.md"><img src="https://img.shields.io/badge/License-Apache_2.0-00A39B?style=for-the-badge" alt="License Apache 2.0" /></a>
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=0D1117" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5+-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/LLM_API_Cost-$0%2Fmo-10B981?style=for-the-badge" alt="Zero Paid LLM Cost" />
  </p>

  <p>
    <a href="#-architecture">Architecture</a> •
    <a href="#-core-modules">Core Modules</a> •
    <a href="#-7-tier-rbac-hierarchy">RBAC Hierarchy</a> •
    <a href="#-quick-start">Quick Start</a> •
    <a href="#-roadmap">Roadmap</a> •
    <a href="CONTRIBUTING.md">Contributing</a> •
    <a href="SECURITY.md">Security</a>
  </p>

</div>

---

## ✨ Why Pathixo Revenue OS?

Built for **[Pathixo Private Limited](https://pathixo.com/)**, this platform unifies **outbound/local prospecting, Kanban deal tracking, automated outreach, GST-compliant invoicing, and SaaS subscription billing** (**VAKXO** Desktop &amp; **KrocPDF** Mobile) inside one cohesive workspace.

Inspired by **[Sellbird](https://github.com/ethanplusai/sellbird)** for prospecting/outbox workflows and **[Invoice Builder](https://github.com/piratuks/invoice-builder)** for local-first invoicing with immutable snapshots — **engineered with a strict Zero-Paid-LLM rule**: every lead score, deduplication merge, verification check, routing rule, outreach merge tag, and auto-quote trigger is **100% deterministic, fast, auditable, and free of token billing.**

---

## 🧭 Core Modules

| Module | What It Does |
| --- | --- |
| **🎯 Lead Finder & Scraper Hub** | Unified **Apollo.io-style** B2B waterfall filters, **Outscraper-style** async bulk Maps job tracker, and a **Manifest V3 GMB Capture Chrome Extension** (`chrome-extension/`) with revocable `X-Pathixo-Ext-Key` auth. |
| **🧹 Hygiene & Lead Scoring** | 3-level deduplication (`gmb_place_id` → domain → email → phone), field merge-upsert, email syntax/MX verification flags, and explainable **`0–100` rule-based scoring** (flags high-review businesses with **no website**). |
| **📋 CRM Pipeline (Kanban + Table)** | Drag-and-drop 6-stage board (`New Lead → Qualified → Discovery → Proposal → Negotiation → Won`), slide-over **Deal Drawer** with Activity Timeline, and **1-click `"Draft Quotation from Deal"`**. |
| **⚡ Automation Studio & Outbox** | Deterministic **`Trigger → Condition → Action`** rules, **Sellbird-style Outbox Approval Queue**, reply-triggered sequence auto-pause, and an immutable execution log. |
| **🧾 Split-Screen Invoice & Quote Studio** | Live **A4 / US Letter** preview, **4 printable templates** (*Modern*, *Executive Band*, *Classic*, *Minimal Swiss*), accent swatches, vector **PDF download** (`jsPDF` + `AutoTable`), and full-bleed Print-to-PDF. |
| **🇮🇳 GST & Multi-Currency Engine** | Automatic **Intra-State** (`CGST + SGST`), **Inter-State** (`IGST`), and **Export** (`0% Zero-Rated LUT`) across all 37 Indian states/UTs, inclusive/exclusive pricing, dynamic **UPI Scan-to-Pay QR**, **Amount in Words** (*Lakhs/Crores* & *Millions*), and FY numbering (`PX/2026-27/0001`). |
| **🔁 SaaS Subscription Billing** | Product & plan managers for **VAKXO** *(Desktop — Website Checkout)* and **KrocPDF** *(Mobile — Google Play / In-App Billing)* with MRR/ARR tracking, auto-generated receipts, Email Delivery Log, and webhook reference (`server/webhook-handler.example.ts`). |
| **📊 Role-Specific Dashboards** | 5 tailored views powered by **Recharts**: *Revenue Trend Area*, *Active Deal Pipeline Funnel*, *Quote-to-Cash Conversion Funnel*, *Team Revenue vs Quota Bars*, *Quota Attainment Rings*, and *Status Donuts*. |

---

## 🏗 Architecture

```mermaid
flowchart LR
    subgraph Client["Client Layer"]
        WEB["Pathixo Web App\n(React 19 + TS + Vite)"]
        EXT["GMB Chrome Extension\n(Manifest V3)"]
        HOOKS["Payment Webhooks\n(Razorpay · Stripe · Play)"]
    end

    subgraph Core["Shared Deterministic Domain"]
        RBAC["7-Tier RBAC Engine\n(auth.ts)"]
        CRM["Dedup · Score · Route\n(crm.ts)"]
        BILL["GST · PDF · UPI Engine\n(calculations.ts)"]
        AUTO["Rule & Email Engine\n(subscriptionEngine.ts)"]
    end

    subgraph Prod["Production Backend Blueprint"]
        API["Fastify API Gateway"]
        Q["Redis 7 + BullMQ\n(Scrape · Enrich · Mail)"]
        PG[("PostgreSQL 16\ndb/schema.sql + RLS")]
    end

    WEB --> Core
    EXT -.->|"X-Pathixo-Ext-Key"| API
    HOOKS -.->|"HMAC Verified"| API
    API -.-> Q
    API -.-> PG
```

---

## 🔐 7-Tier RBAC Hierarchy

Strict cascading subordinate visibility is enforced across **CRM leads, Kanban deals, tasks, quotations, and invoices** — every role views **self + strictly junior tiers beneath them** *(never peers or seniors)*.

| Rank | Role | Scope | Max Discount | Special Authority |
| :---: | --- | --- | :---: | --- |
| **100** | **Admin (Super Admin)** | All Org | `100%` | Live **Permission Matrix**, **Emergency Credentials Vault**, System/Tax & Backup Vault |
| **85** | **Sub Admin** | Subordinates | `50%` | Operations, Banks, GST Exports, **Permission Matrix** *(cannot touch Admin or DB reset)* |
| **70** | **VP / Head of Sales** | Subordinates | `30%` | Multi-team forecast, Manager comparisons, high-value discount approvals |
| **55** | **Sales Manager** | Subordinates | `20%` | Team pipeline, lead/task assignment, rep quota attainment, quote reviews |
| **40** | **Senior Sales Executive** | Subordinates | `15%` | Enterprise deals, own + junior visibility, quote-to-invoice conversion |
| **25** | **Sales Executive** | Subordinates | `10%` | Frontline quoting, draft invoices, lead capture & assigned tasks |
| **10** | **Junior Sales Associate** | Own Only | `5%` | Draft quotations *(auto-flagged **Pending Approval**)* & personal tasks |

**Additional Security Controls:**
- **Tab-isolated sessions (`sessionStorage`)** — every new browser tab requires a fresh sign-in.
- **Zero demo credentials on login screen** — empty hardened form; Admin-only Emergency Vault inside the workspace.
- **Dynamic sender signatures** — every user configures their own avatar, designation, password, and drawn/uploaded **signature** inside **Settings → My Profile**, bound directly to documents they send *(zero hardcoded Admin fallbacks)*.
- **Immutable snapshots** — issued invoices & quotes preserve historical seller, client, bank, and sender details.

---

## 🚀 Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/Tripathi18/CRM-with-inbuilt-Invoice-Billing.git
cd CRM-with-inbuilt-Invoice-Billing

# 2. Install dependencies
npm install

# 3. Run unit tests (20 tests: RBAC, GST, Subscriptions, CRM hygiene)
npm test

# 4. Start the local development server
npm run dev
```

Open **`http://localhost:5173/`** in your browser.

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server with hot reload |
| `npm test` | Run all **20 Vitest unit tests** |
| `npm run build` | Type-check (`tsc -b`) and bundle for production into `dist/` |
| `npm run preview` | Preview the production bundle locally |

---

## 📂 Repository Structure

```text
├── chrome-extension/              # Manifest V3 GMB Lead Capture Extension
├── db/
│   └── schema.sql                 # Production PostgreSQL 16 + pg_trgm + RLS DDL
├── server/
│   └── webhook-handler.example.ts # Razorpay / Stripe / Google Play webhook blueprint
├── public/
│   └── pathixo-logo.png
├── src/
│   ├── domain/                    # Pure deterministic engines + Vitest suites (20 tests)
│   │   ├── auth.ts                # 7-tier RBAC, cascading visibility & overrides
│   │   ├── calculations.ts        # GST split, discounts, UPI URI & amount-in-words
│   │   ├── crm.ts                 # Dedup, lead scoring, round-robin & merge tags
│   │   ├── pdfExport.ts           # Vector PDF generator (jsPDF + AutoTable + QR)
│   │   ├── storage.ts             # Versioned persistence & v1→v5 migration
│   │   └── subscriptionEngine.ts  # VAKXO & KrocPDF auto-invoice + email engine
│   ├── store/AppContext.tsx       # Centralized state & sessionStorage auth
│   └── components/                # CRM, Billing, Dashboards, Team, Settings & UI kit
├── CODE_OF_CONDUCT.md             # Community standards (Contributor Covenant v2.1)
├── CONTRIBUTING.md                # Contribution guidelines & PR checklist
├── SECURITY.md                    # Vulnerability disclosure & hardening guide
└── LICENSE.md                     # Apache License 2.0
```

---

## 🗺 Roadmap

- [x] Split-screen GST & Export Invoice/Quotation studio with vector PDF & UPI QR
- [x] VAKXO & KrocPDF SaaS subscription billing + auto-email pipeline blueprint
- [x] 7-tier cascading RBAC, tab-isolated `sessionStorage`, live Permission Matrix & Admin Vault
- [x] Individual user profiles & dynamic sender signatures on previews and PDFs
- [x] Zero-LLM Lead Finder, Kanban CRM Pipeline, Automation Studio & Outbox Approval Queue
- [x] PostgreSQL 16 + RLS DDL (`db/schema.sql`) & Manifest V3 GMB Chrome Extension scaffold
- [ ] Deploy Fastify API gateway + Drizzle ORM + live Argon2id JWT backend
- [ ] Connect Redis 7 + BullMQ scraping/enrichment workers & `imapflow` reply listener
- [ ] Cloudflare R2 PDF storage + one-way Google Sheets CA mirror

---

## 🤝 Community & Governance

We welcome thoughtful contributions and responsible security reports!

| Document | Purpose |
| --- | --- |
| **[CONTRIBUTING.md](CONTRIBUTING.md)** | Local setup, branch & commit conventions, testing and PR checklist |
| **[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)** | Our commitment to a respectful, welcoming community |
| **[SECURITY.md](SECURITY.md)** | How to report vulnerabilities safely & production hardening checklist |
| **[LICENSE.md](LICENSE.md)** | **Apache License 2.0** — copyright, patent grant & trademark notice |

---

<div align="center">
  <p>Built with engineering discipline by <strong>Pathixo Private Limited</strong> · <a href="https://pathixo.com">pathixo.com</a></p>
  <p><sub>Apache License 2.0 © 2026 Pathixo Private Limited. Trademarks (Pathixo, VAKXO, KrocPDF) reserved.</sub></p>
</div>

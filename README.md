# Pathixo Revenue OS — CRM with Inbuilt Invoice & Subscription Billing

A unified, enterprise-grade, **zero-paid-LLM Sales CRM + GST Invoice & SaaS Subscription Billing Platform** built with **React 19, TypeScript, Vite, and Tailwind CSS v4** for **Pathixo Private Limited** (`https://pathixo.com/`).

Inspired by [Sellbird](https://github.com/ethanplusai/sellbird) for autonomous prospecting & outreach workflows and [Invoice Builder](https://github.com/piratuks/invoice-builder) for offline-first invoicing with immutable document snapshots — engineered without paid LLM API dependencies.

---

## Key Highlights

### Unified Sales CRM *(Zero Paid LLMs)*
- **Lead Finder & Scraper Hub** — Multi-source prospecting UI uniting:
  - **Apollo.io-style B2B Waterfall Enrichment** (industry, title, location filters)
  - **Outscraper-style Bulk Maps Scraping Jobs** (async job queue tracker with live progress, Scraped / Deduped / Verified metrics)
  - **GMB Lead Capture Companion Chrome Extension** (`chrome-extension/`, Manifest V3) posting via revocable per-user `X-Pathixo-Ext-Key`
- **Deterministic Data Hygiene & Lead Scoring (`0–100`)** — 3-level deduplication (`gmb_place_id` → domain → email → phone), field merge-upsert, email syntax/MX verification flags, and explainable rule-based lead scoring (e.g., high-review local businesses with **no website** automatically score highest).
- **Drag-and-Drop Kanban CRM Pipeline** — Visual 6-stage board (`New Lead → Qualified → Discovery → Proposal → Negotiation → Won`) + Table toggle + Slide-Over Deal Drawer with Activity Timeline, notes, and **1-click `"Draft Quotation from Deal"`**.
- **Automation Studio & Outbox Queue** — Deterministic `Trigger → Condition → Action` rules (Hot GMB routing, Proposal → Auto-Quote, Quote Accepted → Auto-Invoice, Overdue reminder ladder), **Sellbird-style Outbox Approval Queue**, and **IMAP-style reply auto-pause**.

### GST Invoice, Quotation & SaaS Subscription Billing
- **Split-Screen Live Document Studio** — Real-time A4 / US Letter preview with zoom, **4 printable templates** (*Modern Studio*, *Executive Band*, *Classic Corporate*, *Minimal Swiss*), accent swatches, section toggles, vector **PDF Download** (`jsPDF` + `AutoTable`), and full-bleed `@media print` Print-to-PDF.
- **Indian GST & International Export Engine** — Automatic **Intra-State** (`CGST + SGST`), **Inter-State** (`IGST`), and **Export** (`0% Zero-Rated LUT`) splitting across all 37 Indian states/UTs; inclusive/exclusive tax modes, discounts, shipping, surcharge, Reverse Charge (RCM), auto round-off, **Amount in Words** (*Lakhs/Crores* & *Millions*), dynamic **UPI Scan-to-Pay QR codes**, and Financial Year numbering (`PX/2026-27/0001`).
- **SaaS Subscription Billing** — Built-in product & plan management for **VAKXO** *(Desktop Application — Website Checkout)* and **KrocPDF** *(Mobile Application — In-App Purchase / Google Play Billing)* with MRR/ARR tracking, auto-generated paid invoices, Email Delivery Log, email preview modal, and production webhook reference (`server/webhook-handler.example.ts`).
- **Immutable Document Snapshots** — Every quotation and invoice stores snapshots of seller, client, bank, and sender records so future directory edits never alter issued documents.

### Enterprise Security & 7-Tier RBAC Hierarchy
- **Tab-Isolated Authentication (`sessionStorage`)** — Each browser tab maintains an independent login session; opening a new tab always requires fresh sign-in.
- **Strict Cascading Subordinate Visibility** — `Admin > Sub Admin > VP Sales > Sales Manager > Senior Sales Executive > Sales Executive > Junior Sales Associate (SDR)`. Every role views **self + strictly junior tiers beneath them** (never peers or seniors).
- **5 Distinct Role-Specific Dashboards** — Tailored layouts & Recharts visualizations (`TrendAreaChart`, `PerformanceBarChart`, `PipelineFunnel`, `Conversion Funnel`, `QuotaRing`, `StatusDonut`) for Admin Control Center, Sub Admin Operations Hub, VP Sales Executive View, Sales Manager Tactical Hub, and Focused Sales Rep Execution View.
- **Admin-Only Emergency Credentials Vault** — Public login screen contains zero demo credentials or autofill hints; password visibility is restricted strictly to **Admin** with mask/reveal controls.
- **Live Permission Matrix** — Strictly accessible to **Admin** and **Sub Admin** (Admin edits all roles below Admin; Sub Admin operationally tunes roles strictly below Sub Admin).
- **Individual Profiles & Dynamic Sender Signatures** — Every user manages their own name, designation, avatar, password, and drawn/uploaded **personal signature** inside **Settings → My Profile & Signature**. Generated quotations & invoices bind dynamically to the document sender's signature (zero hardcoded Admin fallback).

---

## Repository Structure

```text
├── chrome-extension/              # Manifest V3 GMB Lead Capture Chrome Extension blueprint
│   ├── manifest.json
│   └── content.js
├── db/
│   └── schema.sql                 # Production PostgreSQL 16 + pg_trgm + Hierarchical RLS DDL
├── server/
│   └── webhook-handler.example.ts # Production Razorpay/Stripe & Google Play webhook reference
├── public/
│   └── pathixo-logo.png
└── src/
    ├── domain/                    # Pure, deterministic, unit-testable business logic
    │   ├── auth.ts                # 7-tier RBAC, cascading visibility & permission overrides
    │   ├── calculations.ts        # Safe GST, discount, rounding, UPI URI & amount-in-words
    │   ├── crm.ts                 # Dedup, lead scoring, round-robin routing & merge tags
    │   ├── crmSeed.ts             # Sample leads, jobs, deals, rules & outbox drafts
    │   ├── numbering.ts           # Indian Financial Year document numbering
    │   ├── pdfExport.ts           # Vector PDF exporter (jsPDF + AutoTable + QR + signature)
    │   ├── seed.ts                # Workspace seed data (Pathixo, VAKXO, KrocPDF, team)
    │   ├── storage.ts             # Versioned persistence & schema migration (v1 → v5)
    │   ├── subscriptionEngine.ts  # Auto-invoice & email builder for SaaS subscriptions
    │   ├── types.ts               # Core TypeScript domain contracts
    │   ├── validation.ts          # GSTIN, PAN, IFSC, Email validators & CSV helpers
    │   └── __tests__/             # Vitest suites (20 unit tests)
    ├── store/
    │   └── AppContext.tsx         # Centralized state, sessionStorage auth & automations
    └── components/
        ├── auth/                  # Hardened empty Login screen
        ├── crm/                   # LeadFinderView, PipelineView (Kanban), AutomationStudioView
        ├── dashboard/             # Role-specific dashboards & reusable chart components
        ├── documents/             # DocumentsView, DocumentEditor, InvoicePreview, Payments
        ├── entities/              # ClientsView, CatalogView, BanksView
        ├── layout/                # Collapsible RBAC-filtered AppShell
        ├── products/              # ProductsView, SubscriptionsView, AutomationsView
        ├── reports/               # ReportsView & GST CSV export
        ├── settings/              # My Profile & Signature, Company Profile, Numbering, Vault
        ├── team/                  # TeamView (Directory, Live Matrix, Admin Vault) & SubordinatesView
        └── ui/                    # Reusable primitives, CommandPalette (⌘K), SignaturePad, UpiQrCode
```

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Start local dev server
npm run dev

# 3. Run unit tests (20 tests across auth, GST calculations, subscriptions & CRM)
npm test

# 4. Type-check & build production bundle
npm run build
```

Open **`http://localhost:5173/`** in your browser.

---

## Production Deployment & Security Checklist

> **Important:** The current frontend uses browser-local persistence (`localStorage` for workspace data and `sessionStorage` for per-tab sessions) so it runs immediately with zero infrastructure setup. Before public multi-user production hosting:

1. Deploy **PostgreSQL 16** using [`db/schema.sql`](db/schema.sql) with **Row-Level Security (RLS)** enabled.
2. Replace local demo authentication with **Argon2id password hashing + server-issued JWTs** (keeping tokens in `sessionStorage` if per-tab isolation is desired).
3. Wire live **VAKXO** (Razorpay/Stripe) and **KrocPDF** (Google Play RTDN / App Store) payment webhooks and **Resend / SMTP** keys inside your backend server using [`server/webhook-handler.example.ts`](server/webhook-handler.example.ts) — **never place API keys or secrets in frontend code**.
4. Configure **BullMQ + Redis 7** workers for async scraping/enrichment queues and an `imapflow` listener for live reply auto-pause.
5. Update placeholder GSTIN, PAN, bank account numbers, and UPI ID inside **Settings** and **Banks & UPI** before issuing live tax invoices.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts
- **PDF & QR:** `jspdf`, `jspdf-autotable`, `qrcode`
- **Testing:** Vitest
- **Backend Blueprint:** PostgreSQL 16 (`pg_trgm`, `citext`, RLS), Fastify, Redis + BullMQ, Playwright, Resend, Chrome Manifest V3

---

## License

Licensed under the **Apache License 2.0** — see [LICENSE.md](LICENSE.md) for the full terms.

Copyright © 2026 **Pathixo Private Limited**.

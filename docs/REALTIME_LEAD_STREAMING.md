# Pathixo Self-Hosted Lead Engine (Zero Paid API Keys)

Pathixo discovers, enriches, verifies, and scores business leads **entirely self-hosted with zero third-party API keys and zero paid LLMs**.

## Architecture

```mermaid
flowchart LR
    UI["LeadFinderView (React 19)"] -- "POST /api/leads/jobs" --> ENG["Self-Hosted Lead Engine (:8787)"]
    UI -- "GET /api/leads/jobs/:id/stream (SSE)" --> ENG
    EXT["Chrome Extension v2.0\n(Maps + JustDial/IndiaMART/Sulekha)"] -- "POST /api/webhooks/gmb-extension" --> ENG

    ENG --> OSM["OpenStreetMap Source (SAFE)\nNominatim + Overpass API"]
    ENG --> GMB["Google Maps Browser (RESTRICTED)\nPlaywright · disabled by default · cap 60"]
    ENG --> DIR["Directory Capture (RESTRICTED)\nExtension / single URL only · no bulk crawl"]

    OSM --> S1["Stage 1 SSE: Name, Address, +91 Phone, Website"]
    GMB --> S1
    DIR --> S1

    S1 --> CRAWL["Website Enricher (robots.txt obeyed)\nEmails, WhatsApp, Socials, Signals, Pathixo Fit"]
    CRAWL --> VER["Self-Hosted Email Verifier\nSyntax, Disposable, MX, Optional SMTP RCPT"]
    VER --> S2["Stage 2 SSE: Verified/Risky/Guess/Invalid + Score + Provenance"]
    S2 --> CRM["AppContext: Dedup, Merge, DPDP Guard, Outbox Approval"]
```

## Sources & Risk Classification

| Source | Risk Level | Default | Policy |
| :--- | :--- | :--- | :--- |
| **OpenStreetMap** (`Overpass + Nominatim`) | `safe` | Enabled | Cached, ≥1.1s throttle, polite `User-Agent` |
| **Website Enrichment Crawler** | `safe` | Enabled | Obeys `robots.txt`, max 4 pages (`home/contact/about/team`), 5s timeout, NO LinkedIn |
| **Self-Hosted Email Verifier** | `safe` | Enabled | Labels `verified / risky / guess / invalid`; never auto-emails `guess` or `invalid` |
| **Chrome Extension v2.0** | `safe` | Enabled | Preferred route; runs in user's browser, per-user revocable `X-Pathixo-Ext-Key`, rate limited |
| **Google Maps Browser (Playwright)** | `restricted` | Disabled | Requires Admin toggle + ToS ack; 1 job/user, cap 60, auto-stops on CAPTCHA (no bypasses) |
| **Directories (JustDial/IndiaMART/Sulekha)** | `restricted` | Disabled | Extension-assisted or single paste-a-URL only; zero server-side bulk crawling |
| **File Import (`.xlsx/.xls/.csv/.json`)** | `safe` | Enabled | Auto-mapping, dedup, `+91` normalization, audit logged |

## Compliance & DPDP Act 2023
- Collects **public business contact data only**, recording field-level provenance (`source`, `url`, `capturedAt`) and collection `purpose`.
- Supports **Do-Not-Contact** flags (honoured across outbox & outreach) and **DPDP right-to-erasure** deletion.
- Every search, import, export, deletion, and politeness update is recorded in the **Audit Log** (`/api/leads/audit`).
- Admin **Politeness Controls** include a global **Kill Switch**, max concurrent jobs, request delay, daily caps per source, and restricted-source toggles.

## Running Locally (Zero API Keys)
```powershell
# Terminal 1 — Self-Hosted Lead Engine (port 8787)
npm run dev:server

# Terminal 2 — React CRM & Billing Frontend
npm run dev
```

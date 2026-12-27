# Phase 3: Real-Time Lead Streaming & Multi-Format Data Portability

## 1. Real-Time Data Flow Architecture (Zero-Paid-LLM)

All lead discovery, enrichment, and Chrome Extension captures flow through a live **Node.js SSE Gateway** (`server/liveLeadServer.mjs`, port `8787`, proxied by Vite at `/api/*`). No paid LLM APIs are required anywhere in the pipeline.

```mermaid
flowchart LR
    UI["LeadFinderView (React 19)"] -- "GET /api/leads/stream (SSE)" --> GW["Live Lead Gateway (:8787)"]
    UI -- "GET /api/leads/events (SSE)" --> GW
    UI -- "POST /api/leads/verify-mx" --> GW
    EXT["GMB Chrome Extension (MV3)"] -- "POST /api/webhooks/gmb-extension" --> GW

    GW --> OSM["OpenStreetMap Nominatim\n(Free, Zero Key)"]
    GW --> SB["Sellbird-Style Enricher\n(Website Email Probe + DNS MX)"]
    GW --> AP["Apollo.io API Adapter\n(APOLLO_API_KEY)"]
    GW --> OUT["Outscraper API Adapter\n(OUTSCRAPER_API_KEY)"]

    OSM -- "Live JSON" --> MX["Node DNS MX Verifier\n(dns.resolveMx + cache)"]
    SB -- "Live HTML email" --> MX
    AP -- "Live B2B contacts" --> MX
    OUT -- "Live Maps records" --> MX
    EXT -- "GMB cards" --> MX

    MX -- "SSE: start / progress / lead / done" --> UI
    UI -- "Dedup + Score (0-100) + Round-Robin RBAC" --> STORE["AppContext Store + Outbox"]

    FILE["Local .xlsx / .xls / .csv / .json"] -- "SheetJS Parser + Auto-Mapper" --> UI
    UI -- "SheetJS Workbook + Auto-Sized Columns" --> XLSX["Formatted .xlsx / .csv / .json"]
```

### Live Connector Matrix

| Connector ID | Source | Auth / Env Var | Cost / LLM Usage |
| :--- | :--- | :--- | :--- |
| `osm_live` | OpenStreetMap Nominatim | None (zero key) | Free / ₹0 LLM |
| `sellbird_live` | OSM + Website Email Probe + DNS MX | None (zero key) | Free / ₹0 LLM |
| `apollo_api` | `POST api.apollo.io/api/v1/mixed_people/search` | `APOLLO_API_KEY` | Apollo credits / ₹0 LLM |
| `gmaps_bulk` | `GET api.app.outscraper.com/maps/search-v3` | `OUTSCRAPER_API_KEY` | Outscraper credits / ₹0 LLM |
| `gmb_extension` | Chrome Extension (Manifest V3) Webhook | `X-Pathixo-Ext-Key` (`PATHIXO_EXT_API_KEY`) | Free / ₹0 LLM |

> **Honest Error Handling:** When `APOLLO_API_KEY` or `OUTSCRAPER_API_KEY` is missing, the gateway never fabricates mock records. It emits `event: stream_error` with `code: "API_KEY_REQUIRED"` and displays exact `.env` setup instructions in the UI.

---

## 2. API Adapter & Streaming Webhook Specifications

### `GET /api/leads/status`
Returns gateway uptime, SSE subscriber count, webhook counters, and live readiness (`ready` | `key_required`) for every connector.

### `GET /api/leads/stream` (Server-Sent Events)
Query params:
- `source`: `osm_live` | `sellbird_live` | `apollo_api` | `gmaps_bulk`
- `keyword`: Search query (e.g., `Dental Clinic`, `Founder CTO`)
- `location`: City/region (e.g., `New Delhi, India`)
- `industry`: Optional category filter
- `limit`: `5`–`100`
- `missingWebsiteOnly`: `true` | `false`

Streamed SSE Events:
- `start`: `{ jobId, source, keyword, location, startedAt }`
- `progress`: `{ jobId, stage, pct, scanned, found, message }`
- `lead`: `{ jobId, lead, index, total }` (emitted row-by-row as enriched & MX-verified)
- `stream_error`: `{ jobId, code, message, hint }`
- `done`: `{ jobId, source, totalStreamed, elapsedMs, completedAt }`

### `GET /api/leads/events` (Persistent SSE Feed)
Broadcasts `connected`, `ping` (every 25s), and `webhook_lead` events in real time to every open CRM tab.

### `POST /api/webhooks/gmb-extension` (alias: `POST /api/v1/leads/gmb-ingest`)
Header: `X-Pathixo-Ext-Key: <key>` (validated against `PATHIXO_EXT_API_KEY` if set).
```json
{
  "leads": [
    {
      "companyName": "SmileCraft Dental Studio",
      "gmbCategory": "Dentist",
      "gmbRating": 4.9,
      "gmbReviewCount": 164,
      "phone": "+91 98112 34098",
      "website": "",
      "city": "New Delhi"
    }
  ]
}
```
Response: `{ ok: true, ingested: 1, broadcastSubscribers: 2 }`. Every record is DNS MX-verified and broadcast live via SSE (`webhook_lead`).

### `POST /api/leads/verify-mx`
Body: `{ "emails": ["owner@acme.in", "bad@nonexistent.invalid"] }`
Response: `{ "ok": true, "results": { "owner@acme.in": "mx_valid", ... } }`.

---

## 3. Multi-Format Import & Excel Export Engine (`src/domain/leadPortability.ts`)

Powered by **SheetJS (`xlsx`)**:

- **Export (`.xlsx`, `.csv`, `.json`)**:
  - Exports **Selected rows** (via bulk checkboxes) or **Current Filtered View** or **All Leads**.
  - Formatted worksheet (`Pathixo Leads`) with auto-sized column widths (`!cols`, clamped `12–42` chars).
  - Preserves 28 structured fields: Lead ID, Source, Source Tag, Company, Contact, Title, Industry, Size, Email, Email Status, Phone, Phone Valid, Website, Missing Website, LinkedIn, City, State, Country, Address, GMB Rating, GMB Reviews, Lead Score, Score Reasons, Status, Assigned Rep, Pipeline Stage, Deal Value (INR), Created At.
- **Import (`.xlsx`, `.xls`, `.csv`, `.json`)**:
  1. Drag-and-drop file ingestion via `parseLeadFile` / `parseLeadBuffer`.
  2. Fuzzy `autoMapColumns(headers)` maps common spreadsheet column names to CRM fields, with live dropdown overrides in the modal.
  3. `buildImportPreview` validates email syntax, phone length, flags `missingWebsite`, computes deterministic lead scores, and flags both **existing CRM duplicates** and **in-file duplicates**.
  4. Optional **Verify Emails (Live MX)** button calls `/api/leads/verify-mx`.
  5. On commit, tags every lead (`Local Reference / Excel Import`, `Local Reference / CSV Import`, or `Local Reference / JSON Import`), routes via round-robin RBAC, and logs an audit entry in `scrapingJobs` and `automationRuns`.

---

## 4. Running Locally

Start both processes (two terminals):
```powershell
# Terminal 1 — Real-Time Lead Gateway (SSE + API adapters + DNS MX)
npm run dev:server

# Terminal 2 — React Frontend (proxies /api -> http://127.0.0.1:8787)
npm run dev
```
Copy `.env.example` to `.env` to add `APOLLO_API_KEY`, `OUTSCRAPER_API_KEY`, or `PATHIXO_EXT_API_KEY`.

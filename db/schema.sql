-- Pathixo Revenue OS — Production PostgreSQL 16 Schema + Hierarchical RLS
-- Supports 7-tier RBAC, Scraping Jobs, Leads, Accounts, Deals, Automations, Quotations, Invoices & Audit Logs.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS roles (
  id                TEXT PRIMARY KEY,
  title             TEXT NOT NULL,
  tier_rank         SMALLINT NOT NULL UNIQUE,
  max_discount_pct  NUMERIC(5,2) NOT NULL,
  permissions       JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email               CITEXT UNIQUE NOT NULL,
  password_hash       TEXT NOT NULL,
  encrypted_vault_pw  TEXT,
  full_name           TEXT NOT NULL,
  designation         TEXT NOT NULL,
  phone               TEXT,
  territory           TEXT,
  role_id             TEXT NOT NULL REFERENCES roles(id),
  reports_to_id       UUID REFERENCES users(id),
  monthly_quota_inr   NUMERIC(14,2) NOT NULL DEFAULT 200000,
  avatar_url          TEXT,
  signature_url       TEXT,
  ext_api_key_hash    TEXT,
  is_active           BOOLEAN NOT NULL DEFAULT true,
  last_login_at       TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS scraping_jobs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source            TEXT NOT NULL CHECK (source IN ('apollo_api','gmaps_bulk','gmb_extension','csv_import')),
  query_payload     JSONB NOT NULL,
  status            TEXT NOT NULL CHECK (status IN ('queued','running','paused','completed','failed','cancelled')),
  total_target      INTEGER NOT NULL DEFAULT 0,
  total_scraped     INTEGER NOT NULL DEFAULT 0,
  total_deduped     INTEGER NOT NULL DEFAULT 0,
  total_verified    INTEGER NOT NULL DEFAULT 0,
  retry_count       SMALLINT NOT NULL DEFAULT 0,
  error_log         JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by_id     UUID NOT NULL REFERENCES users(id),
  started_at        TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS accounts (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name         TEXT NOT NULL,
  domain             CITEXT UNIQUE,
  industry           TEXT,
  employee_band      TEXT,
  tech_stack         TEXT[] DEFAULT '{}',
  gmb_place_id       TEXT UNIQUE,
  gmb_rating         NUMERIC(2,1),
  gmb_review_count   INTEGER,
  missing_website    BOOLEAN NOT NULL DEFAULT false,
  gstin              TEXT,
  pan                TEXT,
  billing_address    JSONB NOT NULL DEFAULT '{}'::jsonb,
  state_code         CHAR(2),
  country            TEXT NOT NULL DEFAULT 'India',
  is_international   BOOLEAN NOT NULL DEFAULT false,
  default_currency   CHAR(3) NOT NULL DEFAULT 'INR',
  owner_user_id      UUID REFERENCES users(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS leads (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source              TEXT NOT NULL CHECK (source IN ('apollo_api','gmaps_bulk','gmb_extension','inbound_web','csv_import','manual')),
  scraping_job_id     UUID REFERENCES scraping_jobs(id) ON DELETE SET NULL,
  account_id          UUID REFERENCES accounts(id) ON DELETE SET NULL,
  owner_user_id       UUID REFERENCES users(id),
  company_name        TEXT NOT NULL,
  contact_name        TEXT,
  job_title           TEXT,
  email               CITEXT,
  phone_e164          TEXT,
  website             TEXT,
  domain              CITEXT,
  linkedin_url        TEXT,
  city                TEXT,
  state_code          CHAR(2),
  gmb_place_id        TEXT,
  gmb_rating          NUMERIC(2,1),
  gmb_review_count    INTEGER,
  missing_website     BOOLEAN NOT NULL DEFAULT false,
  dedup_fingerprint   TEXT NOT NULL,
  email_status        TEXT NOT NULL DEFAULT 'unverified',
  lead_score          SMALLINT NOT NULL DEFAULT 0 CHECK (lead_score BETWEEN 0 AND 100),
  score_reasons       JSONB NOT NULL DEFAULT '[]'::jsonb,
  status              TEXT NOT NULL DEFAULT 'new',
  do_not_contact      BOOLEAN NOT NULL DEFAULT false,
  enrichment_data     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_email_uniq ON leads (email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_gmb_uniq   ON leads (gmb_place_id) WHERE gmb_place_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_dedup_fp          ON leads (dedup_fingerprint);

CREATE TABLE IF NOT EXISTS deals (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title             TEXT NOT NULL,
  account_id        UUID REFERENCES accounts(id),
  primary_lead_id   UUID REFERENCES leads(id),
  owner_user_id     UUID NOT NULL REFERENCES users(id),
  revenue_stream    TEXT NOT NULL DEFAULT 'services',
  stage             TEXT NOT NULL,
  value_amount      NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency_code     CHAR(3) NOT NULL DEFAULT 'INR',
  expected_close_at DATE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS automations (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT NOT NULL,
  trigger_event     TEXT NOT NULL,
  conditions        JSONB NOT NULL DEFAULT '[]'::jsonb,
  actions           JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active         BOOLEAN NOT NULL DEFAULT true,
  created_by_id     UUID NOT NULL REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS document_sequences (
  doc_type          TEXT NOT NULL,
  financial_year    TEXT NOT NULL,
  next_seq          INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (doc_type, financial_year)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id                BIGSERIAL PRIMARY KEY,
  actor_user_id     UUID REFERENCES users(id),
  action            TEXT NOT NULL,
  entity_type       TEXT NOT NULL,
  entity_id         UUID,
  diff_payload      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Strict Cascading Hierarchy RLS Helper (Never peers, never seniors)
CREATE OR REPLACE FUNCTION can_view_owner(actor_id UUID, target_owner_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT actor_id = target_owner_id
    OR (SELECT ra.tier_rank FROM users ua JOIN roles ra ON ra.id = ua.role_id WHERE ua.id = actor_id)
     > (SELECT COALESCE(rt.tier_rank, 0) FROM users ut JOIN roles rt ON rt.id = ut.role_id WHERE ut.id = target_owner_id);
$$;

ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS leads_hierarchy_policy ON leads;
CREATE POLICY leads_hierarchy_policy ON leads
  USING (can_view_owner(current_setting('app.current_user_id', true)::uuid, owner_user_id));

ALTER TABLE deals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deals_hierarchy_policy ON deals;
CREATE POLICY deals_hierarchy_policy ON deals
  USING (can_view_owner(current_setting('app.current_user_id', true)::uuid, owner_user_id));

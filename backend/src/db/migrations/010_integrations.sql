-- Connecteurs sortants vers les outils du reste de l'ecosysteme (Statuspage, Trello). La configuration (cles d'API) est chiffree.
CREATE TABLE integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('statuspage', 'trello')),
  name text NOT NULL,
  config_enc text NOT NULL,
  events text[] NOT NULL DEFAULT '{}',
  enabled boolean NOT NULL DEFAULT true,
  last_status text,
  last_error text,
  last_run_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX integrations_org_idx ON integrations(org_id) WHERE enabled;

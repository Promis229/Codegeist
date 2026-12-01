-- Row-level security : la base elle-meme refuse de montrer a une organisation les lignes d'une autre.
-- Defense en profondeur : meme si une future requete oublie « WHERE org_id = ... », le role applicatif `kairos_app` ne voit que
-- l'organisation courante (variable de transaction app.org_id, posee par le serveur a partir du jeton verifie).
-- Le proprietaire des tables et les super-utilisateurs contournent RLS (aucun changement tant que RLS_ENFORCE n'est pas actif).

CREATE OR REPLACE FUNCTION app_org() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.org_id', true), '')::uuid $$;

DO $$
DECLARE t record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kairos_app') THEN
    BEGIN
      CREATE ROLE kairos_app NOLOGIN;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'kairos_app non cree (droits insuffisants) : RLS non applicable sur cet hebergement';
    END;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kairos_app') THEN RETURN; END IF;

  -- Le role de connexion doit pouvoir basculer vers kairos_app (SET LOCAL ROLE).
  EXECUTE format('GRANT kairos_app TO %I', current_user);
  GRANT USAGE ON SCHEMA public TO kairos_app;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kairos_app;
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kairos_app;
  GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO kairos_app;

  -- Tables portant directement l'organisation. Exclues : tables lues AVANT de connaitre l'organisation (authentification),
  -- le journal d'audit (lignes globales sans organisation) et la plomberie interne.
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
      JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name AND tb.table_type = 'BASE TABLE'
     WHERE c.table_schema = 'public' AND c.column_name = 'org_id' AND c.data_type = 'uuid'
       AND c.table_name NOT IN ('orgs', 'memberships', 'api_keys', 'audit_log', 'schema_migrations', 'rate_limits')
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t.table_name);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t.table_name);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I TO kairos_app USING (org_id = app_org()) WITH CHECK (org_id = app_org())', t.table_name);
  END LOOP;

  -- Tables filles sans colonne org_id : le droit decoule de la ligne parente (elle-meme filtree par RLS).
  ALTER TABLE ticket_comments ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON ticket_comments;
  CREATE POLICY tenant_isolation ON ticket_comments TO kairos_app
    USING (EXISTS (SELECT 1 FROM tickets p WHERE p.id = ticket_id)) WITH CHECK (EXISTS (SELECT 1 FROM tickets p WHERE p.id = ticket_id));

  ALTER TABLE ticket_events ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON ticket_events;
  CREATE POLICY tenant_isolation ON ticket_events TO kairos_app
    USING (EXISTS (SELECT 1 FROM tickets p WHERE p.id = ticket_id)) WITH CHECK (EXISTS (SELECT 1 FROM tickets p WHERE p.id = ticket_id));

  ALTER TABLE ticket_kb_links ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON ticket_kb_links;
  CREATE POLICY tenant_isolation ON ticket_kb_links TO kairos_app
    USING (EXISTS (SELECT 1 FROM tickets p WHERE p.id = ticket_id)) WITH CHECK (EXISTS (SELECT 1 FROM tickets p WHERE p.id = ticket_id));

  ALTER TABLE webhook_deliveries ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON webhook_deliveries;
  CREATE POLICY tenant_isolation ON webhook_deliveries TO kairos_app
    USING (EXISTS (SELECT 1 FROM webhooks p WHERE p.id = webhook_id)) WITH CHECK (EXISTS (SELECT 1 FROM webhooks p WHERE p.id = webhook_id));
END $$;

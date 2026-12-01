-- Durcissement : journal d'audit en ajout seul au niveau de la base, limiteur de debit partage entre instances.

-- 1. Le journal d'audit refuse UPDATE, DELETE et TRUNCATE (meme pour le role applicatif). Un acces administrateur a la base
--    peut desactiver le declencheur : la chaine de hachage (et son ancrage externe dans Forge) detecte alors la falsification.
--    Seule la purge RGPD d'une organisation, qui active explicitement `kairos.audit_purge`, peut supprimer des lignes.
CREATE OR REPLACE FUNCTION audit_log_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND coalesce(current_setting('kairos.audit_purge', true), '') = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'audit_log est en ajout seul (% interdit)', TG_OP USING ERRCODE = 'insufficient_privilege';
END $$;

CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_guard();
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_guard();

-- 2. Limiteur de debit partage. En serverless, chaque instance a sa propre memoire : un compteur local laisserait un
--    attaquant multiplier ses essais de connexion par le nombre d'instances. UNLOGGED : rapide, sans journal (perte
--    acceptable au redemarrage du serveur de base).
CREATE UNLOGGED TABLE rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  window_start timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rate_limits_window_idx ON rate_limits(window_start);

-- Secure, one-use customer review invitations and performance reporting.
CREATE TABLE IF NOT EXISTS agent_feedback_invitations (
  id BIGSERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  agent_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  token_ciphertext TEXT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  CHECK (expires_at > issued_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_feedback_invites_active_inquiry
  ON agent_feedback_invitations(inquiry_id)
  WHERE used_at IS NULL AND revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_agent_feedback_invites_agent
  ON agent_feedback_invitations(agent_id, issued_at DESC);
ALTER TABLE agent_feedback_invitations ADD COLUMN IF NOT EXISTS token_ciphertext TEXT;

-- The earlier account-based review table is retained and upgraded for anonymous
-- token reviews. Existing rows remain intact but are not counted as token-verified.
ALTER TABLE agent_ratings ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE agent_ratings ADD COLUMN IF NOT EXISTS invitation_id BIGINT
  REFERENCES agent_feedback_invitations(id) ON DELETE SET NULL;

DO $$
DECLARE constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = rel.relnamespace
    WHERE ns.nspname = 'public'
      AND rel.relname = 'agent_ratings'
      AND con.contype = 'u'
      AND (SELECT array_agg(att.attname::TEXT ORDER BY key_col.ordinality)
           FROM unnest(con.conkey) WITH ORDINALITY AS key_col(attnum, ordinality)
           JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = key_col.attnum)
          = ARRAY['inquiry_id', 'customer_id']::TEXT[]
  LOOP
    EXECUTE format('ALTER TABLE agent_ratings DROP CONSTRAINT %I', constraint_name);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_ratings_one_per_inquiry
  ON agent_ratings(inquiry_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_ratings_invitation_unique
  ON agent_ratings(invitation_id) WHERE invitation_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS inquiry_messages (
  id BIGSERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  agent_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_role VARCHAR(10) NOT NULL CHECK (sender_role IN ('customer', 'agent')),
  sender_user_id INT REFERENCES users(id) ON DELETE SET NULL,
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inquiry_messages_thread
  ON inquiry_messages(inquiry_id, created_at ASC);



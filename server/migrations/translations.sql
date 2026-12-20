-- Cache separately translated dynamic text without modifying the original
-- English project/plot fields. Safe to run on an existing database.
CREATE TABLE IF NOT EXISTS content_translations (
  id BIGSERIAL PRIMARY KEY,
  source_table VARCHAR(40) NOT NULL,
  source_id INTEGER NOT NULL,
  source_field VARCHAR(40) NOT NULL,
  source_text TEXT NOT NULL,
  target_language VARCHAR(5) NOT NULL CHECK (target_language IN ('en', 'bn')),
  translated_text TEXT NOT NULL,
  model_name VARCHAR(120) NOT NULL,
  model_version VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_table, source_id, source_field, source_text, target_language)
);

CREATE INDEX IF NOT EXISTS idx_content_translations_lookup
  ON content_translations (source_table, source_id, source_field, target_language);

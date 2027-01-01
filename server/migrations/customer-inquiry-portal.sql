-- Multi-criteria customer evaluation after inquiry resolution.
-- Existing reviews retain their historical overall score across all four criteria.
ALTER TABLE agent_ratings ALTER COLUMN rating TYPE NUMERIC(2,1) USING rating::numeric(2,1);
ALTER TABLE agent_ratings
  ADD COLUMN IF NOT EXISTS professionalism SMALLINT,
  ADD COLUMN IF NOT EXISTS responsiveness SMALLINT,
  ADD COLUMN IF NOT EXISTS communication_quality SMALLINT,
  ADD COLUMN IF NOT EXISTS problem_resolution SMALLINT,
  ADD COLUMN IF NOT EXISTS recommend BOOLEAN;
UPDATE agent_ratings SET
  professionalism = COALESCE(professionalism, rating),
  responsiveness = COALESCE(responsiveness, rating),
  communication_quality = COALESCE(communication_quality, rating),
  problem_resolution = COALESCE(problem_resolution, rating);
ALTER TABLE agent_ratings
  ALTER COLUMN professionalism SET DEFAULT 3,
  ALTER COLUMN professionalism SET NOT NULL,
  ALTER COLUMN responsiveness SET DEFAULT 3,
  ALTER COLUMN responsiveness SET NOT NULL,
  ALTER COLUMN communication_quality SET DEFAULT 3,
  ALTER COLUMN communication_quality SET NOT NULL,
  ALTER COLUMN problem_resolution SET DEFAULT 3,
  ALTER COLUMN problem_resolution SET NOT NULL;
DO $$ BEGIN
  ALTER TABLE agent_ratings ADD CONSTRAINT agent_ratings_professionalism_range CHECK (professionalism BETWEEN 1 AND 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE agent_ratings ADD CONSTRAINT agent_ratings_responsiveness_range CHECK (responsiveness BETWEEN 1 AND 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE agent_ratings ADD CONSTRAINT agent_ratings_communication_range CHECK (communication_quality BETWEEN 1 AND 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE agent_ratings ADD CONSTRAINT agent_ratings_resolution_range CHECK (problem_resolution BETWEEN 1 AND 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

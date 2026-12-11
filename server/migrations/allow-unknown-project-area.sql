-- The RC Property source pages do not state acreage for these projects.
-- Allow an unknown area instead of saving an incorrect value.
ALTER TABLE projects
  ALTER COLUMN total_area_acres DROP NOT NULL;

-- Existing content stays visible; new content is submitted for review.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('customer', 'sales', 'content_admin', 'sys_admin', 'super_admin'));

ALTER TABLE projects ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) NOT NULL DEFAULT 'published'
  CHECK (approval_status IN ('pending', 'published'));
ALTER TABLE plots ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) NOT NULL DEFAULT 'published'
  CHECK (approval_status IN ('pending', 'published'));
ALTER TABLE project_images ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) NOT NULL DEFAULT 'published'
  CHECK (approval_status IN ('pending', 'published'));
ALTER TABLE plot_images ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) NOT NULL DEFAULT 'published'
  CHECK (approval_status IN ('pending', 'published'));

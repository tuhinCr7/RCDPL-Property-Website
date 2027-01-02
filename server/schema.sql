CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(120) UNIQUE NOT NULL,
  phone VARCHAR(20),
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer','sales','agent','content_admin','sys_admin','super_admin')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_users_role_active ON users(role, is_active);

CREATE TABLE projects (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(180) UNIQUE NOT NULL,
  location VARCHAR(200) NOT NULL,
  developer_name VARCHAR(150) DEFAULT 'RCPDL',
  description TEXT DEFAULT '',
  total_area_acres NUMERIC(8,2),
  development_status VARCHAR(20) NOT NULL DEFAULT 'ongoing'
    CHECK (development_status IN ('upcoming','ongoing','completed')),
  cover_image TEXT,
  approval_status VARCHAR(20) NOT NULL DEFAULT 'published'
    CHECK (approval_status IN ('pending','published')),
  is_featured BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE plots (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  plot_number VARCHAR(20) NOT NULL,
  block VARCHAR(20) DEFAULT '',
  size_sqft INT,
  price NUMERIC(14,2) NOT NULL,
  facing VARCHAR(10) NOT NULL CHECK (facing IN ('north','south','east','west')),
  is_corner BOOLEAN DEFAULT FALSE,
  road_width_ft INT DEFAULT 30,
  possession_status VARCHAR(20) DEFAULT 'ready'
    CHECK (possession_status IN ('ready','soon','under_dev')),
  status VARCHAR(20) DEFAULT 'available'
    CHECK (status IN ('available','booked','sold')),
  approval_status VARCHAR(20) NOT NULL DEFAULT 'published'
    CHECK (approval_status IN ('pending','published')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (project_id, plot_number)
);

CREATE INDEX idx_plots_project ON plots(project_id);
CREATE INDEX idx_plots_price ON plots(price);

CREATE TABLE project_images (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  image_path TEXT NOT NULL,
  approval_status VARCHAR(20) NOT NULL DEFAULT 'published'
    CHECK (approval_status IN ('pending','published')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE plot_images (
  id SERIAL PRIMARY KEY,
  plot_id INT NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
  image_path TEXT NOT NULL,
  approval_status VARCHAR(20) NOT NULL DEFAULT 'published'
    CHECK (approval_status IN ('pending','published')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_project_images_project ON project_images(project_id);
CREATE INDEX idx_plot_images_plot ON plot_images(plot_id);

CREATE TABLE IF NOT EXISTS leads (
  id SERIAL PRIMARY KEY,
  project_id INT REFERENCES projects(id) ON DELETE SET NULL,
  plot_id INT REFERENCES plots(id) ON DELETE SET NULL,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  assigned_agent_id INT REFERENCES users(id) ON DELETE SET NULL,
  assigned_by INT REFERENCES users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(120),
  phone VARCHAR(20),
  message TEXT DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'new'
    CHECK (status IN (
      'new','assigned','contacted','interested',
      'site_visit_scheduled','negotiation','booked','closed'
    )),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_project ON leads(project_id);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_agent ON leads(assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_leads_status_assigned ON leads(status, assigned_agent_id);

CREATE TABLE IF NOT EXISTS project_agents (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  agent_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by INT REFERENCES users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_project_agents_active_unique
  ON project_agents(project_id, agent_id)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_project_agents_project ON project_agents(project_id, status);
CREATE INDEX IF NOT EXISTS idx_project_agents_agent ON project_agents(agent_id, status);

CREATE TABLE IF NOT EXISTS lead_assignments (
  id SERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  agent_id INT REFERENCES users(id) ON DELETE SET NULL,
  previous_agent_id INT REFERENCES users(id) ON DELETE SET NULL,
  assigned_by INT REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_lead_assignments_inquiry ON lead_assignments(inquiry_id, assigned_at DESC);
CREATE INDEX IF NOT EXISTS idx_lead_assignments_agent ON lead_assignments(agent_id, assigned_at DESC);

CREATE TABLE IF NOT EXISTS client_activities (
  id SERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  agent_id INT REFERENCES users(id) ON DELETE SET NULL,
  activity_type VARCHAR(30) NOT NULL
    CHECK (activity_type IN ('phone_call','meeting','email','site_visit','note')),
  description TEXT NOT NULL,
  next_followup TIMESTAMPTZ,
  followup_status VARCHAR(20)
    CHECK (followup_status IN ('pending','completed')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (next_followup IS NULL AND followup_status IS NULL)
    OR (next_followup IS NOT NULL AND followup_status IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_client_activities_inquiry ON client_activities(inquiry_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_activities_agent ON client_activities(agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_activities_followups
  ON client_activities(agent_id, followup_status, next_followup)
  WHERE next_followup IS NOT NULL;

CREATE TABLE IF NOT EXISTS lead_status_history (
  id SERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  previous_status VARCHAR(30),
  new_status VARCHAR(30) NOT NULL
    CHECK (new_status IN (
      'new','assigned','contacted','interested',
      'site_visit_scheduled','negotiation','booked','closed'
    )),
  updated_by INT REFERENCES users(id) ON DELETE SET NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_lead_status_history_inquiry ON lead_status_history(inquiry_id, created_at DESC);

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

CREATE TABLE IF NOT EXISTS agent_ratings (
  id SERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  customer_id INT REFERENCES users(id) ON DELETE SET NULL,
  agent_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invitation_id BIGINT REFERENCES agent_feedback_invitations(id) ON DELETE SET NULL,
  rating NUMERIC(2,1) NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review TEXT NOT NULL DEFAULT '' CHECK (char_length(review) <= 1000),
  professionalism SMALLINT NOT NULL DEFAULT 3 CHECK (professionalism BETWEEN 1 AND 5),
  responsiveness SMALLINT NOT NULL DEFAULT 3 CHECK (responsiveness BETWEEN 1 AND 5),
  communication_quality SMALLINT NOT NULL DEFAULT 3 CHECK (communication_quality BETWEEN 1 AND 5),
  problem_resolution SMALLINT NOT NULL DEFAULT 3 CHECK (problem_resolution BETWEEN 1 AND 5),
  recommend BOOLEAN,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (inquiry_id),
  UNIQUE (invitation_id)
);
CREATE INDEX IF NOT EXISTS idx_agent_ratings_agent ON agent_ratings(agent_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS inquiry_messages (
  id BIGSERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  agent_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_role VARCHAR(10) NOT NULL CHECK (sender_role IN ('customer', 'agent')),
  sender_user_id INT REFERENCES users(id) ON DELETE SET NULL,
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inquiry_messages_thread ON inquiry_messages(inquiry_id, created_at ASC);

CREATE TABLE IF NOT EXISTS agent_feedback (
  id SERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  agent_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_agent_feedback_inquiry ON agent_feedback(inquiry_id, created_at DESC);

CREATE TABLE IF NOT EXISTS site_settings (
  key VARCHAR(80) PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by INT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_conversations (
  id BIGSERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  session_id UUID NOT NULL,
  inquiry_id INT UNIQUE REFERENCES leads(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chat_conversations_session
  ON chat_conversations(session_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_conversations_inquiry
  ON chat_conversations(inquiry_id) WHERE inquiry_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS chat_messages (
  id BIGSERIAL PRIMARY KEY,
  conversation_id BIGINT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
  sender VARCHAR(10) NOT NULL CHECK (sender IN ('user', 'assistant')),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 4000),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation
  ON chat_messages(conversation_id, created_at, id);

-- Safe, repeatable migration for the RCPDL Agent Management System.
-- Never drops tables or deletes existing records.
-- Run with: node scripts/runMigration.js migrations/agent-management.sql
-- (or psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f server/migrations/agent-management.sql)

-- 1. Extend users table for agent role and account active/inactive lifecycle
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('customer', 'sales', 'agent', 'content_admin', 'sys_admin', 'super_admin'));

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role, is_active);

-- 2. Project <-> Agent assignment relationship (preserves history)
CREATE TABLE IF NOT EXISTS project_agents (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  agent_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by INT REFERENCES users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_project_agents_active_unique
  ON project_agents(project_id, agent_id)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_project_agents_project ON project_agents(project_id, status);
CREATE INDEX IF NOT EXISTS idx_project_agents_agent ON project_agents(agent_id, status);

-- 3. Extend existing leads table for manual agent assignment and 8-stage workflow
ALTER TABLE leads ADD COLUMN IF NOT EXISTS assigned_agent_id INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS assigned_by INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ;

ALTER TABLE leads DROP CONSTRAINT IF EXISTS leads_status_check;
ALTER TABLE leads ADD CONSTRAINT leads_status_check
  CHECK (status IN (
    'new',
    'assigned',
    'contacted',
    'interested',
    'site_visit_scheduled',
    'negotiation',
    'booked',
    'closed'
  ));

CREATE INDEX IF NOT EXISTS idx_leads_assigned_agent ON leads(assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_leads_status_assigned ON leads(status, assigned_agent_id);

-- 4. Lead/Inquiry assignment & reassignment history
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

-- 5. Client activity & follow-up history
CREATE TABLE IF NOT EXISTS client_activities (
  id SERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  agent_id INT REFERENCES users(id) ON DELETE SET NULL,
  activity_type VARCHAR(30) NOT NULL
    CHECK (activity_type IN ('phone_call', 'meeting', 'email', 'site_visit', 'note')),
  description TEXT NOT NULL,
  next_followup TIMESTAMPTZ,
  followup_status VARCHAR(20)
    CHECK (followup_status IN ('pending', 'completed')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (next_followup IS NULL AND followup_status IS NULL)
    OR (next_followup IS NOT NULL AND followup_status IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_client_activities_inquiry
  ON client_activities(inquiry_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_activities_agent
  ON client_activities(agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_activities_followups
  ON client_activities(agent_id, followup_status, next_followup)
  WHERE next_followup IS NOT NULL;

-- 6. Complete status transition history for inquiries
CREATE TABLE IF NOT EXISTS lead_status_history (
  id SERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  previous_status VARCHAR(30),
  new_status VARCHAR(30) NOT NULL
    CHECK (new_status IN (
      'new',
      'assigned',
      'contacted',
      'interested',
      'site_visit_scheduled',
      'negotiation',
      'booked',
      'closed'
    )),
  updated_by INT REFERENCES users(id) ON DELETE SET NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lead_status_history_inquiry
  ON lead_status_history(inquiry_id, created_at DESC);

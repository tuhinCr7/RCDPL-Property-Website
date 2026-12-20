CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(120) UNIQUE NOT NULL,
  phone VARCHAR(20),
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer','sales','content_admin','sys_admin','super_admin')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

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
  size_sqft INT NOT NULL,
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
  name VARCHAR(100) NOT NULL,
  email VARCHAR(120),
  phone VARCHAR(20),
  message TEXT DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'new'
    CHECK (status IN ('new','contacted','closed')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_project ON leads(project_id);

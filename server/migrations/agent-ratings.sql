-- Customer ratings for agents, scoped to a customer's own inquiry.
CREATE TABLE IF NOT EXISTS agent_ratings (
  id SERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  customer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  agent_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review TEXT NOT NULL DEFAULT '' CHECK (char_length(review) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (inquiry_id, customer_id)
);

CREATE INDEX IF NOT EXISTS idx_agent_ratings_agent ON agent_ratings(agent_id, updated_at DESC);

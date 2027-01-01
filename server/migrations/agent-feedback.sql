-- Messages agents send to customers before they leave an agent rating.
CREATE TABLE IF NOT EXISTS agent_feedback (
  id SERIAL PRIMARY KEY,
  inquiry_id INT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  agent_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_feedback_inquiry ON agent_feedback(inquiry_id, created_at DESC);

-- Every message seen in the reports channel, one row each (worker/inbox.ts).
CREATE TABLE messages (
  -- Discord's message ID. IDs grow over time, so the highest one is where the next read starts.
  id INTEGER PRIMARY KEY,
  -- 'report' (the site's button), 'person', or 'other' (bots, joins, pins).
  source TEXT NOT NULL,
  -- 'new' waits for the agent, 'skipped' is not for it. The agent sets 'claimed', then 'done'.
  status TEXT NOT NULL,
  -- The message as Discord sent it, as JSON.
  message TEXT NOT NULL,
  stored_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  claimed_at TEXT
);
CREATE INDEX messages_waiting ON messages (id) WHERE status = 'new';

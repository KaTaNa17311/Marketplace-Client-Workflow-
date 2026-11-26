CREATE TABLE requests (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  firm_id TEXT NOT NULL,
  service TEXT NOT NULL CHECK(service IN ('review','draft','consult')),
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('document','query')),
  question TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  file_name TEXT,
  file_type TEXT,
  status TEXT NOT NULL CHECK(status IN ('new','review','sent')) DEFAULT 'new',
  draft TEXT NOT NULL DEFAULT '',
  chat TEXT NOT NULL DEFAULT '[]',
  response TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  sent_at TEXT
);
CREATE INDEX requests_owner_created ON requests(owner_id, created_at DESC);
CREATE INDEX requests_firm_created ON requests(firm_id, created_at DESC);

CREATE TABLE xenoxy_transport (
  id TEXT PRIMARY KEY NOT NULL,
  phase TEXT NOT NULL,
  deadline INTEGER NOT NULL,
  payload TEXT NOT NULL
);

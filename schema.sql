CREATE TABLE IF NOT EXISTS water_points (
  id VARCHAR(80) PRIMARY KEY,
  name VARCHAR(80) NOT NULL CHECK (length(trim(name)) > 0),
  area VARCHAR(30) NOT NULL CHECK (area IN ('Khan Younis','Deir al-Balah','Al Bureij','Al Nuseirat')),
  location VARCHAR(80) NOT NULL CHECK (length(trim(location)) > 0),
  date DATE NOT NULL,
  time TIME WITHOUT TIME ZONE NOT NULL,
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('Water truck','Water tank')),
  litres INTEGER NOT NULL CHECK (litres BETWEEN 1 AND 100000),
  status VARCHAR(20) NOT NULL CHECK (status IN ('Scheduled','Available','Completed','Delayed','Cancelled')),
  notes VARCHAR(180) NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS water_points_date_idx ON water_points(date);
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username VARCHAR(80) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  auth_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS sessions (
  sid VARCHAR NOT NULL PRIMARY KEY,
  sess JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expire_idx ON sessions(expire);
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

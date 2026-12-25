// Ordered list of migrations. Never edit a shipped migration — append a new one.
export const migrations = [
  `
  CREATE TABLE users (
    id            INTEGER PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name          TEXT NOT NULL,
    phone         TEXT,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','employee','admin')),
    is_active     INTEGER NOT NULL DEFAULT 1,
    token_version INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    last_login_at TEXT
  );

  CREATE TABLE courses (
    id            INTEGER PRIMARY KEY,
    slug          TEXT NOT NULL UNIQUE,
    title         TEXT NOT NULL,
    subtitle      TEXT NOT NULL DEFAULT '',
    description   TEXT NOT NULL DEFAULT '',
    category      TEXT NOT NULL DEFAULT 'General',
    level         TEXT NOT NULL DEFAULT 'All levels',
    price_cents   INTEGER NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
    thumbnail_url TEXT,
    status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','published','archived')),
    created_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
    published_at  TEXT
  );
  CREATE INDEX idx_courses_status ON courses(status);

  CREATE TABLE lessons (
    id               INTEGER PRIMARY KEY,
    course_id        INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    title            TEXT NOT NULL,
    description      TEXT NOT NULL DEFAULT '',
    position         INTEGER NOT NULL DEFAULT 0,
    youtube_id       TEXT NOT NULL,
    duration_seconds INTEGER,
    aspect_ratio     REAL NOT NULL DEFAULT 1.7778,
    is_preview       INTEGER NOT NULL DEFAULT 0,
    created_at       TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_lessons_course ON lessons(course_id, position);

  CREATE TABLE payments (
    id           INTEGER PRIMARY KEY,
    external_id  TEXT NOT NULL UNIQUE,
    user_id      INTEGER NOT NULL REFERENCES users(id),
    course_id    INTEGER NOT NULL REFERENCES courses(id),
    amount_cents INTEGER NOT NULL,
    currency     TEXT NOT NULL,
    provider     TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','success','failed')),
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_payments_user ON payments(user_id);
  CREATE INDEX idx_payments_created ON payments(created_at);

  CREATE TABLE access_codes (
    id          INTEGER PRIMARY KEY,
    code        TEXT NOT NULL UNIQUE,
    course_id   INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    note        TEXT NOT NULL DEFAULT '',
    amount_cents INTEGER NOT NULL DEFAULT 0,
    created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at  TEXT,
    redeemed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    redeemed_at TEXT,
    revoked     INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE enrollments (
    id          INTEGER PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id   INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    source      TEXT NOT NULL CHECK (source IN ('payment','code','admin','free')),
    payment_id  INTEGER REFERENCES payments(id),
    code_id     INTEGER REFERENCES access_codes(id),
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, course_id)
  );
  CREATE INDEX idx_enrollments_course ON enrollments(course_id);
  CREATE INDEX idx_enrollments_created ON enrollments(created_at);

  CREATE TABLE lesson_progress (
    user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id        INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    position_seconds INTEGER NOT NULL DEFAULT 0,
    completed_at     TEXT,
    updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, lesson_id)
  );

  CREATE TABLE reviews (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id  INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment    TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, course_id)
  );

  CREATE TABLE course_views (
    id         INTEGER PRIMARY KEY,
    course_id  INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    visitor    TEXT NOT NULL,
    day        TEXT NOT NULL DEFAULT (date('now')),
    UNIQUE (course_id, visitor, day)
  );

  CREATE TABLE audit_log (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action     TEXT NOT NULL,
    entity     TEXT,
    entity_id  INTEGER,
    meta       TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_audit_created ON audit_log(created_at);

  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  // v2: reviews can be added by staff on behalf of a person (no account): author_name + added_by
  `
  CREATE TABLE reviews_v2 (
    id          INTEGER PRIMARY KEY,
    user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
    course_id   INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     TEXT NOT NULL DEFAULT '',
    author_name TEXT,
    added_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, course_id),
    CHECK (user_id IS NOT NULL OR author_name IS NOT NULL)
  );
  INSERT INTO reviews_v2 (id, user_id, course_id, rating, comment, created_at)
    SELECT id, user_id, course_id, rating, comment, created_at FROM reviews;
  DROP TABLE reviews;
  ALTER TABLE reviews_v2 RENAME TO reviews;
  CREATE INDEX idx_reviews_course ON reviews(course_id, created_at);
  `,
  // v3: one row per signed-in device (device limit), guest checkout and contact consent
  `
  ALTER TABLE users ADD COLUMN signup_method TEXT NOT NULL DEFAULT 'password';
  ALTER TABLE users ADD COLUMN marketing_opt_in INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE users ADD COLUMN marketing_opt_in_at TEXT;

  CREATE TABLE sessions (
    id           TEXT PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device       TEXT NOT NULL DEFAULT '',
    ip           TEXT,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_sessions_user ON sessions(user_id, last_seen_at);
  `,
];

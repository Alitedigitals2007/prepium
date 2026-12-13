-- 008: Fix session table for connect-pg-simple compatibility
-- The user_sessions table was created with a custom schema in migration 002
-- but connect-pg-simple expects a specific schema with sid as primary key

-- Drop the existing table and let connect-pg-simple create it with correct schema
DROP TABLE IF EXISTS user_sessions CASCADE;

-- The connect-pg-simple library will create the table with the correct schema
-- when createTableIfMissing: true is set (which it is in app.js)
-- Expected schema:
-- CREATE TABLE session (
--     sid VARCHAR NOT NULL COLLATE "default",
--     sess JSON NOT NULL,
--     expire TIMESTAMP(6) NOT NULL
-- );
-- ALTER TABLE session ADD CONSTRAINT session_pkey PRIMARY KEY (sid);

-- Also ensure the session table name matches what connect-pg-simple expects
-- The default table name is 'session', but we configured it as 'user_sessions'
-- So we need to ensure the table exists with the correct name
-- The pgSession store is configured with tableName: 'user_sessions'
-- So connect-pg-simple will create 'user_sessions' table with the correct schema

-- The table will be created automatically by connect-pg-simple on next app start
-- with the correct schema:
-- CREATE TABLE IF NOT EXISTS user_sessions (
--     sid VARCHAR NOT NULL COLLATE "default",
--     sess JSON NOT NULL,
--     expire TIMESTAMP(6) NOT NULL
-- );
-- ALTER TABLE user_sessions ADD CONSTRAINT user_sessions_pkey PRIMARY KEY (sid);
;
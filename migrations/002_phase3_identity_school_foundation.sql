;
ALTER TABLE universities
    ADD COLUMN IF NOT EXISTS type VARCHAR(30) DEFAULT 'university',
    ADD COLUMN IF NOT EXISTS country VARCHAR(60) DEFAULT 'Nigeria',
    ADD COLUMN IF NOT EXISTS state VARCHAR(60),
    ADD COLUMN IF NOT EXISTS city VARCHAR(60),
    ADD COLUMN IF NOT EXISTS domain VARCHAR(120),
    ADD COLUMN IF NOT EXISTS logo_url TEXT,
    ADD COLUMN IF NOT EXISTS primary_color VARCHAR(7),
    ADD COLUMN IF NOT EXISTS secondary_color VARCHAR(7),
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW();
;

CREATE INDEX IF NOT EXISTS ix_universities_active ON universities (is_active, country, type);
;

CREATE TABLE IF NOT EXISTS faculties (
    id SERIAL PRIMARY KEY,
    university_id INTEGER NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    slug VARCHAR(80) NOT NULL,
    code VARCHAR(20),
    description TEXT DEFAULT '',
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (university_id, slug)
);
;

CREATE INDEX IF NOT EXISTS ix_faculties_uni ON faculties (university_id, is_active);
;

CREATE TABLE IF NOT EXISTS departments (
    id SERIAL PRIMARY KEY,
    faculty_id INTEGER NOT NULL REFERENCES faculties(id) ON DELETE CASCADE,
    university_id INTEGER NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    slug VARCHAR(80) NOT NULL,
    code VARCHAR(20),
    description TEXT DEFAULT '',
    degree_type VARCHAR(30) DEFAULT 'bachelor',
    duration_years INTEGER DEFAULT 4,
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (faculty_id, slug)
);
;

CREATE INDEX IF NOT EXISTS ix_departments_faculty ON departments (faculty_id, is_active);
CREATE INDEX IF NOT EXISTS ix_departments_uni ON departments (university_id, is_active);
;

CREATE TABLE IF NOT EXISTS academic_sessions (
    id SERIAL PRIMARY KEY,
    university_id INTEGER NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
    name VARCHAR(50) NOT NULL,
    slug VARCHAR(30) NOT NULL,
    start_date DATE,
    end_date DATE,
    is_current BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (university_id, slug)
);
;

CREATE INDEX IF NOT EXISTS ix_sessions_uni ON academic_sessions (university_id, is_active);
;

CREATE TABLE IF NOT EXISTS semesters (
    id SERIAL PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
    name VARCHAR(50) NOT NULL,
    slug VARCHAR(30) NOT NULL,
    start_date DATE,
    end_date DATE,
    exam_start_date DATE,
    exam_end_date DATE,
    is_current BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (session_id, slug)
);
;

CREATE INDEX IF NOT EXISTS ix_semesters_session ON semesters (session_id, is_active);
;

CREATE TABLE IF NOT EXISTS user_devices (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id VARCHAR(128) NOT NULL,
    device_name VARCHAR(200),
    device_type VARCHAR(30),
    os VARCHAR(60),
    browser VARCHAR(60),
    ip_address INET,
    location_city VARCHAR(100),
    location_country VARCHAR(60),
    user_agent TEXT,
    is_trusted BOOLEAN DEFAULT false,
    last_seen_at TIMESTAMP DEFAULT NOW(),
    first_seen_at TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (user_id, device_id)
);
;

CREATE INDEX IF NOT EXISTS ix_devices_user ON user_devices (user_id, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS ix_devices_trusted ON user_devices (user_id, is_trusted);
;

CREATE TABLE IF NOT EXISTS user_sessions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id VARCHAR(128) NOT NULL,
    device_id INTEGER REFERENCES user_devices(id) ON DELETE SET NULL,
    ip_address INET,
    user_agent TEXT,
    location_city VARCHAR(100),
    location_country VARCHAR(60),
    is_current BOOLEAN DEFAULT false,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    last_activity_at TIMESTAMP DEFAULT NOW()
);
;

ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS device_id INTEGER REFERENCES user_devices(id) ON DELETE SET NULL;
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS ip_address INET;
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS user_agent TEXT;
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS location_city VARCHAR(100);
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS location_country VARCHAR(60);
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS is_current BOOLEAN DEFAULT false;
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW();
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMP DEFAULT NOW();
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS session_id VARCHAR(128);
UPDATE user_sessions SET session_id = sid WHERE session_id IS NULL AND sid IS NOT NULL;
ALTER TABLE user_sessions ALTER COLUMN session_id SET NOT NULL;
;

CREATE INDEX IF NOT EXISTS ix_sessions_user ON user_sessions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_sessions_expires ON user_sessions (expire);
CREATE INDEX IF NOT EXISTS ix_sessions_sid ON user_sessions (session_id);
;

CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    description TEXT DEFAULT '',
    is_system BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE TABLE IF NOT EXISTS permissions (
    id SERIAL PRIMARY KEY,
    key VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL,
    description TEXT DEFAULT '',
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    granted_at TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (role_id, permission_id)
);
;

CREATE TABLE IF NOT EXISTS user_roles (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    scope_type VARCHAR(30),
    scope_id INTEGER,
    granted_by INTEGER REFERENCES users(id),
    granted_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP,
    is_active BOOLEAN DEFAULT true,
    UNIQUE (user_id, role_id, scope_type, scope_id)
);
;

CREATE INDEX IF NOT EXISTS ix_user_roles_user ON user_roles (user_id, is_active);
CREATE INDEX IF NOT EXISTS ix_user_roles_scope ON user_roles (scope_type, scope_id);
;

CREATE TABLE IF NOT EXISTS notification_categories (
    id SERIAL PRIMARY KEY,
    key VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT DEFAULT '',
    icon VARCHAR(50),
    default_enabled BOOLEAN DEFAULT true,
    default_push BOOLEAN DEFAULT true,
    default_email BOOLEAN DEFAULT false,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE TABLE IF NOT EXISTS notification_preferences (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id INTEGER NOT NULL REFERENCES notification_categories(id) ON DELETE CASCADE,
    in_app_enabled BOOLEAN DEFAULT true,
    push_enabled BOOLEAN DEFAULT true,
    email_enabled BOOLEAN DEFAULT false,
    quiet_hours_start TIME,
    quiet_hours_end TIME,
    timezone VARCHAR(50) DEFAULT 'Africa/Lagos',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (user_id, category_id)
);
;

CREATE INDEX IF NOT EXISTS ix_notif_prefs_user ON notification_preferences (user_id);
;

CREATE TABLE IF NOT EXISTS notification_templates (
    id SERIAL PRIMARY KEY,
    key VARCHAR(100) UNIQUE NOT NULL,
    category_id INTEGER NOT NULL REFERENCES notification_categories(id) ON DELETE CASCADE,
    title_template VARCHAR(255) NOT NULL,
    body_template TEXT NOT NULL,
    available_variables JSONB DEFAULT '[]',
    channels JSONB DEFAULT '["in_app", "push", "email"]',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS phone VARCHAR(30),
    ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS avatar_url TEXT,
    ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS date_of_birth DATE,
    ADD COLUMN IF NOT EXISTS gender VARCHAR(20),
    ADD COLUMN IF NOT EXISTS matric_number VARCHAR(50),
    ADD COLUMN IF NOT EXISTS level INTEGER DEFAULT 100,
    ADD COLUMN IF NOT EXISTS faculty_id INTEGER REFERENCES faculties(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS session_id INTEGER REFERENCES academic_sessions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS preferred_language VARCHAR(10) DEFAULT 'en',
    ADD COLUMN IF NOT EXISTS timezone VARCHAR(50) DEFAULT 'Africa/Lagos',
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
    ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP,
    ADD COLUMN IF NOT EXISTS two_factor_enabled BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS two_factor_secret VARCHAR(100),
    ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS email_verification_token VARCHAR(128),
    ADD COLUMN IF NOT EXISTS password_reset_token VARCHAR(128),
    ADD COLUMN IF NOT EXISTS password_reset_expires TIMESTAMP,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW();
;

CREATE INDEX IF NOT EXISTS ix_users_university ON users (university_id);
CREATE INDEX IF NOT EXISTS ix_users_department ON users (department_id);
CREATE INDEX IF NOT EXISTS ix_users_active ON users (is_active);
CREATE INDEX IF NOT EXISTS ix_users_email ON users (email) WHERE deleted_at IS NULL;
;

INSERT INTO roles (name, display_name, description, is_system) VALUES
    ('student', 'Student', 'Default student role with access to all learning features', true),
    ('admin', 'Administrator', 'Full administrative access to the platform', true),
    ('super_admin', 'Super Administrator', 'Platform owner with unrestricted access', true),
    ('moderator', 'Community Moderator', 'Can moderate feeds, forums, messages, and statuses', true),
    ('support_admin', 'Support Administrator', 'Access to user support tools and account management', true),
    ('finance_admin', 'Finance / XSP Administrator', 'Manages XSP missions, points, ledger, and withdrawal readiness', true),
    ('academic_admin', 'Academic Administrator', 'Manages courses, curriculum, question banks, and academic metadata', true),
    ('analyst', 'Read-only Analyst', 'View-only access to analytics and reports', true)
ON CONFLICT (name) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description;
;

INSERT INTO permissions (key, name, category, description) VALUES
    ('users.view', 'View Users', 'users', 'View user profiles and accounts'),
    ('users.edit', 'Edit Users', 'users', 'Edit user accounts and details'),
    ('users.suspend', 'Suspend/Activate Users', 'users', 'Suspend or reactivate user accounts'),
    ('users.delete', 'Delete Users', 'users', 'Permanently delete user accounts'),
    ('users.roles', 'Manage User Roles', 'users', 'Assign and revoke user roles'),
    ('schools.view', 'View Schools', 'schools', 'View university/school list'),
    ('schools.create', 'Create Schools', 'schools', 'Add new universities'),
    ('schools.edit', 'Edit Schools', 'schools', 'Modify school details and settings'),
    ('schools.delete', 'Delete Schools', 'schools', 'Remove schools (soft lock)'),
    ('schools.faculties', 'Manage Faculties', 'schools', 'Manage faculty structure'),
    ('schools.departments', 'Manage Departments', 'schools', 'Manage department structure'),
    ('courses.view', 'View Courses', 'academics', 'View course catalog and materials'),
    ('courses.create', 'Create Courses', 'academics', 'Create new courses and topics'),
    ('courses.edit', 'Edit Courses', 'academics', 'Modify course content and structure'),
    ('courses.delete', 'Delete Courses', 'academics', 'Archive or delete courses'),
    ('courses.ai', 'AI Course Tools', 'academics', 'Access AI document analysis and topic extraction'),
    ('questions.view', 'View Questions', 'academics', 'View question banks'),
    ('questions.create', 'Create Questions', 'academics', 'Add questions to banks'),
    ('questions.edit', 'Edit Questions', 'academics', 'Modify question bank entries'),
    ('questions.moderate', 'Moderate Questions', 'academics', 'Review and approve community questions'),
    ('exams.create', 'Create Exams', 'academics', 'Create and schedule exams'),
    ('exams.manage', 'Manage Exams', 'academics', 'Manage exam sessions and results'),
    ('community.view', 'View Community', 'community', 'View feeds, forums, messages'),
    ('community.moderate', 'Moderate Community', 'community', 'Moderate posts, replies, statuses'),
    ('community.ban', 'Ban Users', 'community', 'Ban users from community features'),
    ('messages.view', 'View Messages', 'community', 'View message conversations (admin)'),
    ('forums.manage', 'Manage Forums', 'community', 'Create and configure forum structure'),
    ('xsp.view', 'View XSP', 'xsp', 'View XSP missions, ledger, leaderboards'),
    ('xsp.configure', 'Configure XSP', 'xsp', 'Set point values, missions, conversion rates'),
    ('xsp.ledger', 'Access XSP Ledger', 'xsp', 'View and audit XSP transaction ledger'),
    ('xsp.withdrawals', 'Manage Withdrawals', 'xsp', 'Process withdrawal requests'),
    ('xsp.fraud', 'Fraud Review', 'xsp', 'Review suspicious XSP activity'),
    ('notifications.send', 'Send Notifications', 'notifications', 'Send system announcements'),
    ('notifications.templates', 'Manage Templates', 'notifications', 'Create and edit notification templates'),
    ('notifications.view_logs', 'View Delivery Logs', 'notifications', 'View notification delivery and error logs'),
    ('analytics.view', 'View Analytics', 'analytics', 'Access platform analytics dashboard'),
    ('analytics.export', 'Export Data', 'analytics', 'Export analytics data'),
    ('system.settings', 'System Settings', 'system', 'Manage global platform settings'),
    ('system.feature_flags', 'Feature Flags', 'system', 'Toggle feature flags'),
    ('system.audit_logs', 'Audit Logs', 'system', 'View administrative audit logs'),
    ('system.backups', 'Backups', 'system', 'Manage database backups and restore')
ON CONFLICT (key) DO UPDATE SET
    name = EXCLUDED.name,
    category = EXCLUDED.category,
    description = EXCLUDED.description;
;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.name = 'super_admin'
ON CONFLICT DO NOTHING;
;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.name = 'admin'
  AND p.key NOT IN ('system.settings', 'system.backups')
ON CONFLICT DO NOTHING;
;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.name = 'moderator'
  AND p.category = 'community'
ON CONFLICT DO NOTHING;
;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.name = 'support_admin'
  AND p.category IN ('users', 'notifications')
ON CONFLICT DO NOTHING;
;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.name = 'finance_admin'
  AND p.category IN ('xsp', 'users')
  AND p.key IN ('users.view', 'xsp.view', 'xsp.configure', 'xsp.ledger', 'xsp.withdrawals', 'xsp.fraud')
ON CONFLICT DO NOTHING;
;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.name = 'academic_admin'
  AND p.category IN ('academics', 'schools')
  AND p.key IN ('courses.view', 'courses.create', 'courses.edit', 'courses.delete', 'courses.ai',
                'questions.view', 'questions.create', 'questions.edit', 'questions.moderate',
                'exams.create', 'exams.manage',
                'schools.view', 'schools.faculties', 'schools.departments')
ON CONFLICT DO NOTHING;
;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.name = 'analyst'
  AND p.key IN ('analytics.view', 'analytics.export', 'users.view', 'schools.view', 'courses.view', 'community.view', 'xsp.view')
ON CONFLICT DO NOTHING;
;

INSERT INTO notification_categories (key, name, description, icon, default_enabled, default_push, default_email, sort_order) VALUES
    ('academic_reminders', 'Academic Reminders', 'Quiz due dates, exam schedules, study plan reminders', 'fa-bell', true, true, true, 1),
    ('tasks_deadlines', 'Tasks & Deadlines', 'Assignment due dates, project deadlines, personal tasks', 'fa-tasks', true, true, true, 2),
    ('timetable', 'Timetable Alerts', 'Class reminders, schedule changes, room updates', 'fa-calendar-alt', true, true, false, 3),
    ('messages', 'Messages & Chats', 'Direct messages, group chats, replies', 'fa-comments', true, true, false, 4),
    ('mentions', 'Mentions & Replies', 'Forum replies, comment mentions, @mentions', 'fa-at', true, true, false, 5),
    ('status', 'Status Updates', 'Friend status posts, reactions, replies', 'fa-heart', true, false, false, 6),
    ('calls', 'Voice/Video Calls', 'Incoming calls, missed calls, call recordings', 'fa-phone', true, true, false, 7),
    ('xsp', 'XSP Rewards', 'Mission completions, points earned, leaderboard changes', 'fa-star', true, true, false, 8),
    ('opportunities', 'Opportunities', 'New scholarships, internships, deadlines', 'fa-briefcase', true, true, true, 9),
    ('system', 'System Announcements', 'Platform updates, maintenance, feature releases', 'fa-info-circle', true, true, true, 10),
    ('security', 'Account Security', 'New device login, password changes, 2FA events', 'fa-shield-alt', true, true, true, 11)
ON CONFLICT (key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    default_enabled = EXCLUDED.default_enabled,
    default_push = EXCLUDED.default_push,
    default_email = EXCLUDED.default_email,
    sort_order = EXCLUDED.sort_order;
;
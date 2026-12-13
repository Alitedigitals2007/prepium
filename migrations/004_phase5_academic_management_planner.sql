-- 004: Phase 5 — Academic Management & Planner

CREATE INDEX IF NOT EXISTS ix_cgpa_profiles_user ON cgpa_profiles (user_id);

ALTER TABLE cgpa_courses ADD COLUMN IF NOT EXISTS session_id INTEGER REFERENCES academic_sessions(id) ON DELETE SET NULL;
ALTER TABLE cgpa_courses ADD COLUMN IF NOT EXISTS deleted BOOLEAN DEFAULT false;
ALTER TABLE cgpa_courses ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW();

CREATE INDEX IF NOT EXISTS ix_cgpa_courses_user ON cgpa_courses (user_id, deleted);
CREATE INDEX IF NOT EXISTS ix_cgpa_courses_session ON cgpa_courses (session_id);

CREATE TABLE IF NOT EXISTS cgpa_semesters (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(50) NOT NULL,
    level_scope INTEGER NOT NULL,
    semester INTEGER NOT NULL,
    session_id INTEGER REFERENCES academic_sessions(id) ON DELETE SET NULL,
    start_date DATE,
    end_date DATE,
    is_current BOOLEAN DEFAULT false,
    is_archived BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (user_id, level_scope, semester)
);

CREATE INDEX IF NOT EXISTS ix_cgpa_semesters_user ON cgpa_semesters (user_id, is_archived);

CREATE TABLE IF NOT EXISTS timetables (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    title VARCHAR(200) NOT NULL,
    day VARCHAR(20) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    venue VARCHAR(100),
    lecturer VARCHAR(150),
    session_id INTEGER REFERENCES academic_sessions(id) ON DELETE SET NULL,
    semester_id INTEGER REFERENCES semesters(id) ON DELETE SET NULL,
    recurrence VARCHAR(20) DEFAULT 'weekly',
    color VARCHAR(7) DEFAULT '#3b82f6',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_timetables_user ON timetables (user_id, day, start_time);
CREATE INDEX IF NOT EXISTS ix_timetables_session ON timetables (session_id, semester_id);

CREATE TABLE IF NOT EXISTS reading_settings (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    preferred_start_time TIME DEFAULT '08:00',
    preferred_end_time TIME DEFAULT '22:00',
    session_duration_minutes INTEGER DEFAULT 60,
    break_duration_minutes INTEGER DEFAULT 10,
    max_sessions_per_day INTEGER DEFAULT 4,
    preferred_days VARCHAR(50) DEFAULT 'monday,tuesday,wednesday,thursday,friday,saturday,sunday',
    auto_schedule BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reading_timetables (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
    day VARCHAR(20) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    session_type VARCHAR(20) DEFAULT 'reading',
    notes TEXT,
    is_completed BOOLEAN DEFAULT false,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_reading_tt_user ON reading_timetables (user_id, day, start_time);
CREATE INDEX IF NOT EXISTS ix_reading_tt_course ON reading_timetables (course_id, topic_id);

CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    task_type VARCHAR(30) DEFAULT 'assignment',
    priority VARCHAR(10) DEFAULT 'medium',
    due_date DATE,
    due_time TIME,
    start_date DATE,
    is_completed BOOLEAN DEFAULT false,
    completed_at TIMESTAMP,
    estimated_duration_minutes INTEGER,
    actual_duration_minutes INTEGER,
    reminders JSONB DEFAULT '[]',
    attachments JSONB DEFAULT '[]',
    related_task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
    recurrence VARCHAR(20),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_tasks_user ON tasks (user_id, due_date, due_time, is_completed);
CREATE INDEX IF NOT EXISTS ix_tasks_course ON tasks (course_id, topic_id);

CREATE TABLE IF NOT EXISTS deadlines (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    due_date DATE NOT NULL,
    due_time TIME,
    category VARCHAR(30) DEFAULT 'academic',
    is_completed BOOLEAN DEFAULT false,
    completed_at TIMESTAMP,
    notify_before_days INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_deadlines_user ON deadlines (user_id, due_date, due_time);

CREATE TABLE IF NOT EXISTS study_plans (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL DEFAULT 'My study plan',
    period_type VARCHAR(20) NOT NULL DEFAULT 'weekly',
    items JSONB NOT NULL DEFAULT '[]',
    ai_generated BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_study_plans_user ON study_plans (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS academic_insights (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    insight_type VARCHAR(50) NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    data JSONB NOT NULL DEFAULT '{}',
    severity VARCHAR(20) DEFAULT 'info',
    is_dismissed BOOLEAN DEFAULT false,
    dismissed_at TIMESTAMP,
    period_start DATE,
    period_end DATE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_academic_insights_user ON academic_insights (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS exam_prep_plans (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
    exam_date DATE NOT NULL,
    exam_title VARCHAR(200),
    topics JSONB NOT NULL DEFAULT '[]',
    study_days_per_week INTEGER DEFAULT 5,
    hours_per_day NUMERIC(4,2) DEFAULT 2.0,
    start_date DATE NOT NULL,
    end_date DATE,
    is_active BOOLEAN DEFAULT true,
    is_completed BOOLEAN DEFAULT false,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_exam_prep_user ON exam_prep_plans (user_id, is_active);
CREATE INDEX IF NOT EXISTS ix_exam_prep_course ON exam_prep_plans (course_id, exam_date);

CREATE TABLE IF NOT EXISTS revision_sessions (
    id SERIAL PRIMARY KEY,
    prep_plan_id INTEGER NOT NULL REFERENCES exam_prep_plans(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
    scheduled_date DATE NOT NULL,
    start_time TIME,
    end_time TIME,
    duration_minutes INTEGER DEFAULT 60,
    activity_type VARCHAR(30) DEFAULT 'revision',
    status VARCHAR(20) DEFAULT 'pending',
    completed_at TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_revision_sessions_user ON revision_sessions (user_id, scheduled_date, status);
CREATE INDEX IF NOT EXISTS ix_revision_sessions_plan ON revision_sessions (prep_plan_id, scheduled_date);

CREATE TABLE IF NOT EXISTS reading_settings (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    preferred_start_time TIME DEFAULT '08:00',
    preferred_end_time TIME DEFAULT '22:00',
    session_duration_minutes INTEGER DEFAULT 60,
    break_duration_minutes INTEGER DEFAULT 10,
    max_sessions_per_day INTEGER DEFAULT 4,
    preferred_days VARCHAR(50) DEFAULT 'monday,tuesday,wednesday,thursday,friday,saturday,sunday',
    auto_schedule BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reading_timetables (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
    day VARCHAR(20) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    session_type VARCHAR(20) DEFAULT 'reading',
    notes TEXT,
    is_completed BOOLEAN DEFAULT false,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_reading_tt_user ON reading_timetables (user_id, day, start_time);
CREATE INDEX IF NOT EXISTS ix_reading_tt_course ON reading_timetables (course_id, topic_id);
-- 006: Phase 7 — XP (Student Points & Rewards)
-- Daily missions, points ledger, leaderboards, bank details, withdrawal readiness

-- ===================================================================
-- 1. XP MISSIONS & RULES
-- ===================================================================

CREATE TABLE IF NOT EXISTS xp_missions (
    id SERIAL PRIMARY KEY,
    slug VARCHAR(80) UNIQUE NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    category VARCHAR(50) NOT NULL, -- study, quiz, flashcard, social, streak, reading, timetable, ai, community
    difficulty VARCHAR(20) DEFAULT 'easy', -- easy, medium, hard, epic
    xp_reward INTEGER NOT NULL DEFAULT 10,
    requirements JSONB DEFAULT '{}', -- {type: 'quiz_complete', count: 5, course_id: 123}
    is_daily BOOLEAN DEFAULT true, -- true = daily mission, false = one-time/weekly
    is_active BOOLEAN DEFAULT true,
    start_date DATE,
    end_date DATE,
    max_completions_per_user INTEGER DEFAULT 1, -- per day for daily, total for one-time
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_xp_missions_active ON xp_missions (is_active, is_daily, start_date, end_date);
CREATE INDEX IF NOT EXISTS ix_xp_missions_category ON xp_missions (category, is_active);
;

-- Mission Templates (for AI-generated daily missions)
CREATE TABLE IF NOT EXISTS xp_mission_templates (
    id SERIAL PRIMARY KEY,
    category VARCHAR(50) NOT NULL,
    title_template VARCHAR(300) NOT NULL,
    description_template TEXT,
    base_xp INTEGER NOT NULL DEFAULT 10,
    difficulty VARCHAR(20) DEFAULT 'easy',
    requirement_template JSONB NOT NULL, -- template with placeholders
    weight INTEGER DEFAULT 10, -- for weighted random selection
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW()
);
;

-- ===================================================================
-- 2. DAILY MISSION ASSIGNMENTS (User's missions for today)
-- ===================================================================

CREATE TABLE IF NOT EXISTS user_daily_missions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mission_id INTEGER NOT NULL REFERENCES xp_missions(id) ON DELETE CASCADE,
    assigned_date DATE NOT NULL DEFAULT CURRENT_DATE,
    status VARCHAR(20) DEFAULT 'pending', -- pending, in_progress, completed, claimed, expired
    progress JSONB DEFAULT '{}', -- {current: 3, target: 5}
    completed_at TIMESTAMP,
    claimed_at TIMESTAMP,
    xp_awarded INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (user_id, mission_id, assigned_date)
);
;

CREATE INDEX IF NOT EXISTS ix_user_daily_missions_user_date ON user_daily_missions (user_id, assigned_date, status);
CREATE INDEX IF NOT EXISTS ix_user_daily_missions_status ON user_daily_missions (status, assigned_date);
;

-- ===================================================================
-- 3. XP LEDGER (Already exists from migration 001, extending)
-- ===================================================================

-- The xp_ledger table already exists from migration 001
-- Adding source_category for better categorization
ALTER TABLE xp_ledger
    ADD COLUMN IF NOT EXISTS source_category VARCHAR(50), -- mission, quiz, streak, social, referral, manual, admin
    ADD COLUMN IF NOT EXISTS mission_id INTEGER REFERENCES xp_missions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}';
;

CREATE INDEX IF NOT EXISTS ix_xp_ledger_category ON xp_ledger (user_id, source_category, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_xp_ledger_mission ON xp_ledger (mission_id, created_at DESC);
;

-- ===================================================================
-- 4. LEADERBOARDS
-- ===================================================================

CREATE TABLE IF NOT EXISTS xp_leaderboards (
    id SERIAL PRIMARY KEY,
    period_type VARCHAR(20) NOT NULL, -- daily, weekly, monthly, all_time
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    scope_type VARCHAR(20) DEFAULT 'global', -- global, university, faculty, department, course
    scope_id INTEGER, -- university_id, faculty_id, etc.
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    xp_earned INTEGER NOT NULL DEFAULT 0,
    rank INTEGER NOT NULL,
    previous_rank INTEGER,
    snapshot_data JSONB DEFAULT '{}', -- {rank, xp, percentile, total_participants}
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (period_type, period_start, scope_type, scope_id, user_id)
);
;

CREATE INDEX IF NOT EXISTS ix_xp_leaderboards_period ON xp_leaderboards (period_type, period_start, scope_type, scope_id, rank);
CREATE INDEX IF NOT EXISTS ix_xp_leaderboards_user ON xp_leaderboards (user_id, period_type, period_start DESC);
;

-- Leaderboard Snapshots (for history)
CREATE TABLE IF NOT EXISTS xp_leaderboard_snapshots (
    id SERIAL PRIMARY KEY,
    period_type VARCHAR(20) NOT NULL,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    scope_type VARCHAR(20) DEFAULT 'global',
    scope_id INTEGER,
    snapshot_data JSONB NOT NULL, -- full leaderboard data
    total_participants INTEGER DEFAULT 0,
    total_xp_distributed BIGINT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (period_type, period_start, scope_type, scope_id)
);
;

CREATE INDEX IF NOT EXISTS ix_lb_snapshots_period ON xp_leaderboard_snapshots (period_type, period_start, scope_type, scope_id);
;

-- ===================================================================
-- 5. BANK DETAILS & WITHDRAWAL READINESS
-- ===================================================================

CREATE TABLE IF NOT EXISTS user_bank_details (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    bank_name VARCHAR(150) NOT NULL,
    account_name VARCHAR(200) NOT NULL,
    account_number VARCHAR(50) NOT NULL,
    bank_code VARCHAR(20), -- sort code, routing number, etc.
    account_type VARCHAR(20) DEFAULT 'savings', -- savings, current, checking
    currency VARCHAR(3) DEFAULT 'NGN',
    is_verified BOOLEAN DEFAULT false,
    verified_at TIMESTAMP,
    verification_method VARCHAR(30), -- manual, paystack, mono, flutterwave
    encrypted_details TEXT, -- encrypted sensitive data
    consent_given BOOLEAN DEFAULT false,
    consent_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_bank_details_user ON user_bank_details (user_id);
;

-- Withdrawal Requests (disabled until launch)
CREATE TABLE IF NOT EXISTS xp_withdrawal_requests (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    xp_amount INTEGER NOT NULL,
    cash_amount NUMERIC(12,2) NOT NULL, -- calculated at request time
    conversion_rate NUMERIC(10,6) NOT NULL, -- XP to cash rate at request time
    fee_amount NUMERIC(12,2) DEFAULT 0,
    net_amount NUMERIC(12,2) NOT NULL,
    bank_details_id INTEGER REFERENCES user_bank_details(id) ON DELETE SET NULL,
    status VARCHAR(20) DEFAULT 'pending', -- pending, approved, processing, completed, rejected, cancelled
    requested_at TIMESTAMP DEFAULT NOW(),
    processed_at TIMESTAMP,
    processed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    rejection_reason TEXT,
    conversion_rate_locked NUMERIC(10,6) NOT NULL, -- locked rate for this withdrawal
    UNIQUE (user_id, status)
);
;

-- Partial unique index for active withdrawals only
CREATE UNIQUE INDEX IF NOT EXISTS ux_withdrawal_active_per_user ON xp_withdrawal_requests (user_id)
WHERE status IN ('pending', 'approved', 'processing');
;

CREATE INDEX IF NOT EXISTS ix_withdrawal_user ON xp_withdrawal_requests (user_id, status, requested_at DESC);
CREATE INDEX IF NOT EXISTS ix_withdrawal_status ON xp_withdrawal_requests (status, requested_at);
;

-- ===================================================================
-- 6. XP CONVERSION & RULES
-- ===================================================================

CREATE TABLE IF NOT EXISTS xp_conversion_rules (
    id SERIAL PRIMARY KEY,
    xp_per_currency_unit NUMERIC(10,6) NOT NULL, -- e.g., 100 XP = 1 NGN => 0.01
    currency VARCHAR(3) DEFAULT 'NGN',
    minimum_withdrawal_xp INTEGER DEFAULT 10000,
    minimum_withdrawal_cash NUMERIC(10,2) DEFAULT 100.00,
    fee_percentage NUMERIC(5,4) DEFAULT 0.0500, -- 5% fee
    fee_fixed NUMERIC(10,2) DEFAULT 0,
    daily_withdrawal_limit_xp INTEGER DEFAULT 50000,
    daily_withdrawal_limit_cash NUMERIC(10,2) DEFAULT 500.00,
    monthly_withdrawal_limit_xp INTEGER DEFAULT 200000,
    monthly_withdrawal_limit_cash NUMERIC(10,2) DEFAULT 2000.00,
    is_withdrawal_enabled BOOLEAN DEFAULT false, -- MASTER SWITCH
    withdrawal_message TEXT DEFAULT 'Withdrawals are coming soon! We are working on making this feature available.',
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    effective_until DATE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

-- Insert default conversion rule (withdrawals disabled)
INSERT INTO xp_conversion_rules (xp_per_currency_unit, currency, minimum_withdrawal_xp, minimum_withdrawal_cash, fee_percentage, is_withdrawal_enabled, withdrawal_message)
VALUES (100.000000, 'NGN', 10000, 100.00, 0.0500, false, 'Withdrawals are coming soon! We are finalizing the payment integration and will enable withdrawals soon. Your XP is safe and accumulating.')
ON CONFLICT DO NOTHING;
;

-- ===================================================================
-- 7. XP ACTIVITY TRIGGERS (Auto-award rules)
-- ===================================================================

CREATE TABLE IF NOT EXISTS xp_activity_triggers (
    id SERIAL PRIMARY KEY,
    event_type VARCHAR(50) NOT NULL UNIQUE, -- quiz_complete, flashcard_review, lesson_complete, streak_milestone, daily_login, material_upload, forum_post, forum_reply, status_post, call_complete, streak_7, streak_30, refer_friend
    xp_amount INTEGER NOT NULL DEFAULT 0,
    conditions JSONB DEFAULT '{}', -- {min_score: 70, min_duration: 300}
    cooldown_seconds INTEGER DEFAULT 0, -- prevent spam
    daily_cap INTEGER, -- max times per day
    is_active BOOLEAN DEFAULT true,
    description TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

-- Insert default activity triggers (separate inserts to avoid ON CONFLICT issues)
INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('quiz_complete', 50, '{"min_score": 50}', 300, 10, true, 'Complete a quiz with passing score')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('quiz_perfect', 100, '{"score": 100}', 0, 5, true, 'Perfect score on a quiz')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('flashcard_review', 5, '{"rating": "good"}', 60, 50, true, 'Review a flashcard (Good rating)')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('flashcard_easy', 3, '{"rating": "easy"}', 60, 50, true, 'Review a flashcard (Easy rating)')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('lesson_complete', 30, '{"duration_min": 120}', 600, 5, true, 'Complete an AI lesson')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('material_upload', 20, '{"mime_types": ["application/pdf", "application/msword"]}', 3600, 3, true, 'Upload study material')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('daily_login', 10, '{}', 86400, 1, true, 'Daily login bonus')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('streak_3', 50, '{"streak": 3}', 86400, 1, true, '3-day login streak')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('streak_7', 150, '{"streak": 7}', 86400, 1, true, '7-day login streak')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('streak_30', 500, '{"streak": 30}', 86400, 1, true, '30-day login streak')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('forum_post', 15, '{"min_length": 50}', 3600, 5, true, 'Create a forum post')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('forum_reply', 5, '{"min_length": 20}', 300, 20, true, 'Reply in forum')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('status_post', 10, '{}', 3600, 3, true, 'Post a status update')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('material_upload', 25, '{}', 3600, 3, true, 'Upload study material')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('ai_lesson_generate', 15, '{}', 600, 10, true, 'Generate an AI lesson')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('quiz_create', 20, '{"question_count": 5}', 3600, 3, true, 'Create a quiz')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

INSERT INTO xp_activity_triggers (event_type, xp_amount, conditions, cooldown_seconds, daily_cap, is_active, description) VALUES
    ('flashcard_create', 10, '{}', 3600, 10, true, 'Create a flashcard')
ON CONFLICT (event_type) DO UPDATE SET
    xp_amount = EXCLUDED.xp_amount,
    conditions = EXCLUDED.conditions,
    cooldown_seconds = EXCLUDED.cooldown_seconds,
    daily_cap = EXCLUDED.daily_cap,
    is_active = EXCLUDED.is_active,
    description = EXCLUDED.description,
    updated_at = NOW();
;

-- ===================================================================
-- 8. XP EVENTS LOG (for audit trail beyond ledger)
-- ===================================================================

CREATE TABLE IF NOT EXISTS xp_events (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type VARCHAR(50) NOT NULL,
    source_category VARCHAR(50),
    xp_amount INTEGER NOT NULL,
    trigger_id INTEGER REFERENCES xp_activity_triggers(id) ON DELETE SET NULL,
    mission_id INTEGER REFERENCES xp_missions(id) ON DELETE SET NULL,
    metadata JSONB DEFAULT '{}',
    ledger_id INTEGER REFERENCES xp_ledger(id) ON DELETE SET NULL, -- link to ledger entry
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_xp_events_user ON xp_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_xp_events_type ON xp_events (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_xp_events_ledger ON xp_events (ledger_id);
;
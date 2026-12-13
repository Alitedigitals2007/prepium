-- 007: Phase 8 — PWA, Offline, Performance & Security
-- Service worker, offline cache, sync, low-data mode, performance optimization, security hardening

-- ===================================================================
-- 1. OFFLINE SYNC & CACHING
-- ===================================================================

-- Offline queue for actions performed offline
CREATE TABLE IF NOT EXISTS offline_queue (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action_type VARCHAR(50) NOT NULL, -- create_course, submit_quiz, add_flashcard, update_profile, etc.
    payload JSONB NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL, -- prevents duplicate processing
    status VARCHAR(20) DEFAULT 'pending', -- pending, processing, completed, failed, conflict
    retry_count INTEGER DEFAULT 0,
    max_retries INTEGER DEFAULT 5,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    processed_at TIMESTAMP,
    UNIQUE (user_id, idempotency_key)
);
;

CREATE INDEX IF NOT EXISTS ix_offline_queue_user ON offline_queue (user_id, status, created_at);
CREATE INDEX IF NOT EXISTS ix_offline_queue_status ON offline_queue (status, created_at);
;

-- Synced entities tracking (what has been synced to server)
CREATE TABLE IF NOT EXISTS sync_state (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entity_type VARCHAR(50) NOT NULL, -- course, material, flashcard, quiz_attempt, etc.
    entity_id INTEGER NOT NULL,
    local_version INTEGER NOT NULL DEFAULT 1,
    server_version INTEGER DEFAULT 0,
    last_synced_at TIMESTAMP,
    local_checksum VARCHAR(64), -- hash of local data for conflict detection
    server_checksum VARCHAR(64),
    conflict_resolution VARCHAR(20) DEFAULT 'server_wins', -- server_wins, local_wins, merge, manual
    last_conflict_at TIMESTAMP,
    UNIQUE (user_id, entity_type, entity_id)
);
;

CREATE INDEX IF NOT EXISTS ix_sync_state_user ON sync_state (user_id, last_synced_at DESC);
CREATE INDEX IF NOT EXISTS ix_sync_state_conflict ON sync_state (user_id, conflict_resolution) WHERE conflict_resolution = 'manual';
;

-- Sync conflicts requiring manual resolution
CREATE TABLE IF NOT EXISTS sync_conflicts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entity_type VARCHAR(50) NOT NULL,
    entity_id INTEGER NOT NULL,
    local_data JSONB NOT NULL,
    server_data JSONB NOT NULL,
    local_checksum VARCHAR(64) NOT NULL,
    server_checksum VARCHAR(64) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending', -- pending, resolved_local, resolved_server, resolved_merge
    resolved_at TIMESTAMP,
    resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    resolution_data JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_sync_conflicts_user ON sync_conflicts (user_id, status, created_at);
;

-- ===================================================================
-- 2. SERVICE WORKER & CACHE MANAGEMENT
-- ===================================================================

-- Cache manifests (what to cache for offline)
CREATE TABLE IF NOT EXISTS cache_manifests (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL, -- app_shell, courses, materials, flashcards, quiz_questions, etc.
    version VARCHAR(50) NOT NULL,
    urls JSONB NOT NULL, -- array of URLs to cache
    cache_strategy VARCHAR(30) DEFAULT 'cache_first', -- cache_first, network_first, stale_while_revalidate, network_only
    max_age_seconds INTEGER DEFAULT 86400, -- 24 hours
    max_entries INTEGER DEFAULT 500,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

-- Cached resources tracking
CREATE TABLE IF NOT EXISTS cached_resources (
    id SERIAL PRIMARY KEY,
    manifest_id INTEGER NOT NULL REFERENCES cache_manifests(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    etag VARCHAR(100),
    content_hash VARCHAR(64),
    size_bytes BIGINT,
    content_type VARCHAR(100),
    cached_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP,
    access_count INTEGER DEFAULT 0,
    last_accessed_at TIMESTAMP,
    UNIQUE (manifest_id, url)
);
;

CREATE INDEX IF NOT EXISTS ix_cached_resources_manifest ON cached_resources (manifest_id, expires_at);
;

-- ===================================================================
-- 3. LOW-DATA MODE & DATA SAVER
-- ===================================================================

CREATE TABLE IF NOT EXISTS user_data_preferences (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    low_data_mode BOOLEAN DEFAULT false,
    image_quality VARCHAR(20) DEFAULT 'high', -- high, medium, low, auto
    video_autoplay BOOLEAN DEFAULT false,
    video_quality VARCHAR(20) DEFAULT 'auto', -- auto, 1080p, 720p, 480p, 360p
    preload_content BOOLEAN DEFAULT true, -- preload next lesson/material
    background_sync BOOLEAN DEFAULT true,
    wifi_only_downloads BOOLEAN DEFAULT false,
    wifi_only_sync BOOLEAN DEFAULT false,
    max_cache_size_mb INTEGER DEFAULT 500,
    auto_clear_cache_days INTEGER DEFAULT 30,
    reduced_motion BOOLEAN DEFAULT false,
    high_contrast BOOLEAN DEFAULT false,
    font_size_multiplier NUMERIC(3,2) DEFAULT 1.00,
    updated_at TIMESTAMP DEFAULT NOW()
);
;

-- ===================================================================
-- 4. PERFORMANCE MONITORING
-- ===================================================================

-- Page load performance metrics
CREATE TABLE IF NOT EXISTS performance_metrics (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    session_id VARCHAR(100),
    page_path VARCHAR(500) NOT NULL,
    metric_name VARCHAR(50) NOT NULL, -- TTFB, FCP, LCP, CLS, FID, INP, TTFB, DNS, TCP, SSL, DOM, load
    value NUMERIC(10,3) NOT NULL, -- in milliseconds or score
    rating VARCHAR(20), -- good, needs_improvement, poor
    device_type VARCHAR(20), -- mobile, tablet, desktop
    browser VARCHAR(50),
    connection_type VARCHAR(20), -- 4g, 3g, 2g, wifi, ethernet
    metadata JSONB DEFAULT '{}',
    recorded_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_perf_metrics_user ON performance_metrics (user_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS ix_perf_metrics_page ON performance_metrics (page_path, recorded_at DESC);
CREATE INDEX IF NOT EXISTS ix_perf_metrics_metric ON performance_metrics (metric_name, recorded_at DESC);
;

-- API response times
CREATE TABLE IF NOT EXISTS api_performance (
    id SERIAL PRIMARY KEY,
    endpoint VARCHAR(200) NOT NULL,
    method VARCHAR(10) NOT NULL,
    status_code INTEGER NOT NULL,
    response_time_ms INTEGER NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    user_agent TEXT,
    ip_hash VARCHAR(64), -- hashed IP for privacy
    error_message TEXT,
    recorded_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_api_perf_endpoint ON api_performance (endpoint, recorded_at DESC);
CREATE INDEX IF NOT EXISTS ix_api_perf_status ON api_performance (status_code, recorded_at DESC);
;

-- ===================================================================
-- 5. SECURITY HARDENING
-- ===================================================================

-- Security audit log
CREATE TABLE IF NOT EXISTS security_audit_log (
    id SERIAL PRIMARY KEY,
    event_type VARCHAR(50) NOT NULL, -- login_success, login_failed, password_change, 2fa_enabled, 2fa_disabled, account_locked, account_unlocked, password_reset, email_change, phone_change, 2fa_recovery, api_key_created, api_key_revoked, permission_change, role_change, data_export, data_deletion, bulk_action
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL, -- who performed the action
    ip_address INET,
    user_agent TEXT,
    location_country VARCHAR(60),
    location_city VARCHAR(100),
    success BOOLEAN NOT NULL,
    failure_reason VARCHAR(100),
    risk_level VARCHAR(20) DEFAULT 'low', -- low, medium, high, critical
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_sec_audit_user ON security_audit_log (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_sec_audit_type ON security_audit_log (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_sec_audit_risk ON security_audit_log (risk_level, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_sec_audit_actor ON security_audit_log (actor_id, created_at DESC);
;

-- Failed login attempts tracking (for brute force protection)
CREATE TABLE IF NOT EXISTS failed_login_attempts (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    ip_address INET NOT NULL,
    user_agent TEXT,
    attempt_count INTEGER DEFAULT 1,
    first_attempt_at TIMESTAMP DEFAULT NOW(),
    last_attempt_at TIMESTAMP DEFAULT NOW(),
    locked_until TIMESTAMP,
    is_locked BOOLEAN DEFAULT false,
    UNIQUE (email, ip_address)
);
;

CREATE INDEX IF NOT EXISTS ix_failed_login_ip ON failed_login_attempts (ip_address, last_attempt_at DESC);
CREATE INDEX IF NOT EXISTS ix_failed_login_email ON failed_login_attempts (email, last_attempt_at DESC);
;

-- Rate limiting rules (configurable)
CREATE TABLE IF NOT EXISTS rate_limit_rules (
    id SERIAL PRIMARY KEY,
    endpoint_pattern VARCHAR(200) NOT NULL, -- regex pattern
    method VARCHAR(10), -- GET, POST, etc. (NULL = all)
    max_requests INTEGER NOT NULL DEFAULT 100,
    window_seconds INTEGER NOT NULL DEFAULT 60,
    scope VARCHAR(20) DEFAULT 'ip', -- ip, user, global
    is_active BOOLEAN DEFAULT true,
    exempt_roles VARCHAR(50)[], -- roles exempt from this rule
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

-- CSP violation reports
CREATE TABLE IF NOT EXISTS csp_violations (
    id SERIAL PRIMARY KEY,
    document_uri TEXT,
    referrer TEXT,
    violated_directive VARCHAR(200),
    effective_directive VARCHAR(200),
    original_policy TEXT,
    blocked_uri TEXT,
    line_number INTEGER,
    column_number INTEGER,
    source_file TEXT,
    script_sample TEXT,
    user_agent TEXT,
    ip_hash VARCHAR(64),
    reported_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_csp_violations_time ON csp_violations (reported_at DESC);
CREATE INDEX IF NOT EXISTS ix_csp_violations_directive ON csp_violations (violated_directive, reported_at DESC);
;

-- ===================================================================
-- 6. CONTENT SECURITY & ABUSE PREVENTION
-- ===================================================================

-- Content hashes for duplicate detection
CREATE TABLE IF NOT EXISTS content_hashes (
    id SERIAL PRIMARY KEY,
    content_type VARCHAR(30) NOT NULL, -- feed_post, forum_post, message, material, question, flashcard
    content_hash VARCHAR(64) NOT NULL, -- SHA-256
    original_id INTEGER NOT NULL,
    content_type_ref VARCHAR(50) NOT NULL, -- table name reference
    duplicate_of INTEGER REFERENCES content_hashes(id) ON DELETE SET NULL,
    is_duplicate BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (content_type, content_hash)
);
;

CREATE INDEX IF NOT EXISTS ix_content_hashes_type ON content_hashes (content_type, content_hash);
CREATE INDEX IF NOT EXISTS ix_content_hashes_duplicate ON content_hashes (duplicate_of);
;

-- Spam/abuse patterns
CREATE TABLE IF NOT EXISTS abuse_patterns (
    id SERIAL PRIMARY KEY,
    pattern_type VARCHAR(30) NOT NULL, -- keyword, regex, user_behavior, rate_limit
    pattern TEXT NOT NULL,
    severity VARCHAR(20) DEFAULT 'medium', -- low, medium, high, critical
    action VARCHAR(30) DEFAULT 'flag', -- flag, block, shadow_ban, require_review
    is_active BOOLEAN DEFAULT true,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

-- User trust scores (for spam/abuse prevention)
CREATE TABLE IF NOT EXISTS user_trust_scores (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    score NUMERIC(4,2) DEFAULT 50.00, -- 0-100, higher = more trusted
    factors JSONB DEFAULT '{}', -- {spam_reports: 0, content_flags: 0, positive_actions: 10, ...}
    tier VARCHAR(20) DEFAULT 'standard', -- restricted, standard, trusted, verified
    last_updated TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_trust_tier ON user_trust_scores (tier, score DESC);
;

-- ===================================================================
-- 7. FEATURE FLAGS & A/B TESTING
-- ===================================================================

CREATE TABLE IF NOT EXISTS feature_flags (
    id SERIAL PRIMARY KEY,
    key VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    enabled BOOLEAN DEFAULT false,
    rollout_percentage INTEGER DEFAULT 0, -- 0-100
    target_roles VARCHAR(50)[], -- roles that get access regardless of rollout
    target_countries VARCHAR(50)[], -- country codes
    target_user_ids INTEGER[], -- specific users
    conditions JSONB DEFAULT '{}', -- custom conditions
    variants JSONB DEFAULT '{}', -- for A/B testing: {control: {}, variant_a: {}}
    start_date TIMESTAMP,
    end_date TIMESTAMP,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_feature_flags_enabled ON feature_flags (enabled, rollout_percentage);
;

-- Feature flag evaluations (for analytics)
CREATE TABLE IF NOT EXISTS feature_flag_evaluations (
    id SERIAL PRIMARY KEY,
    flag_key VARCHAR(100) NOT NULL REFERENCES feature_flags(key) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    variant VARCHAR(50) NOT NULL, -- control, variant_a, variant_b, etc.
    evaluated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (flag_key, user_id) -- one evaluation per user per flag
);
;

CREATE INDEX IF NOT EXISTS ix_ff_eval_flag ON feature_flag_evaluations (flag_key, variant);
CREATE INDEX IF NOT EXISTS ix_ff_eval_user ON feature_flag_evaluations (user_id, evaluated_at DESC);
;

-- ===================================================================
-- 8. ERROR TRACKING & DEBUGGING
-- ===================================================================

-- Application errors
CREATE TABLE IF NOT EXISTS application_errors (
    id SERIAL PRIMARY KEY,
    error_hash VARCHAR(64) NOT NULL, -- hash of error message + stack trace
    error_type VARCHAR(100), -- ReferenceError, TypeError, NetworkError, etc.
    message TEXT NOT NULL,
    stack_trace TEXT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    session_id VARCHAR(100),
    url TEXT,
    user_agent TEXT,
    browser_info JSONB DEFAULT '{}',
    device_info JSONB DEFAULT '{}',
    context JSONB DEFAULT '{}', -- component, action, props, state
    occurrence_count INTEGER DEFAULT 1,
    first_seen_at TIMESTAMP DEFAULT NOW(),
    last_seen_at TIMESTAMP DEFAULT NOW(),
    status VARCHAR(20) DEFAULT 'open', -- open, investigating, fixed, wont_fix, ignored
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMP,
    release_version VARCHAR(50),
    UNIQUE (error_hash)
);
;

CREATE INDEX IF NOT EXISTS ix_app_errors_status ON application_errors (status, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS ix_app_errors_hash ON application_errors (error_hash);
CREATE INDEX IF NOT EXISTS ix_app_errors_user ON application_errors (user_id, last_seen_at DESC);
;

-- ===================================================================
-- 9. ANALYTICS & BUSINESS INTELLIGENCE
-- ===================================================================

-- Daily aggregate metrics (materialized view data)
CREATE TABLE IF NOT EXISTS daily_metrics (
    id SERIAL PRIMARY KEY,
    metric_date DATE NOT NULL,
    metric_name VARCHAR(100) NOT NULL, -- dau, mau, retention_d1, retention_d7, retention_d30, avg_session_duration, quiz_completions, flashcard_reviews, lessons_generated, materials_uploaded, xp_awarded, messages_sent, calls_made, etc.
    value NUMERIC(20,4) NOT NULL,
    dimensions JSONB DEFAULT '{}', -- {platform: 'web', country: 'NG', university_id: 1}
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (metric_date, metric_name, dimensions)
);
;

CREATE INDEX IF NOT EXISTS ix_daily_metrics_date ON daily_metrics (metric_date DESC, metric_name);
CREATE INDEX IF NOT EXISTS ix_daily_metrics_name ON daily_metrics (metric_name, metric_date DESC);
;

-- Cohort analysis
CREATE TABLE IF NOT EXISTS cohort_analysis (
    id SERIAL PRIMARY KEY,
    cohort_type VARCHAR(30) NOT NULL, -- signup_month, signup_week, acquisition_channel
    cohort_key VARCHAR(100) NOT NULL, -- 2024-01, 2024-W01, organic, referral
    period_number INTEGER NOT NULL, -- 0 = signup period, 1 = first month after, etc.
    cohort_size INTEGER NOT NULL,
    retained_count INTEGER DEFAULT 0,
    retention_rate NUMERIC(5,4) DEFAULT 0,
    metric_value NUMERIC(20,4), -- avg XP, avg sessions, etc.
    calculated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (cohort_type, cohort_key, period_number)
);
;

CREATE INDEX IF NOT EXISTS ix_cohort_type ON cohort_analysis (cohort_type, cohort_key, period_number);
;

-- ===================================================================
-- 10. SYSTEM CONFIGURATION & MAINTENANCE
-- ===================================================================

-- System maintenance windows
CREATE TABLE IF NOT EXISTS maintenance_windows (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    start_time TIMESTAMP NOT NULL,
    end_time TIMESTAMP NOT NULL,
    recurrence VARCHAR(50), -- once, daily, weekly, monthly, cron expression
    affected_services VARCHAR(100)[], -- api, database, socket, email, push
    notify_users BOOLEAN DEFAULT true,
    notification_advance_hours INTEGER DEFAULT 24,
    is_active BOOLEAN DEFAULT true,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

-- Database vacuum/analyze tracking
CREATE TABLE IF NOT EXISTS db_maintenance_log (
    id SERIAL PRIMARY KEY,
    operation VARCHAR(50) NOT NULL, -- vacuum, analyze, reindex, vacuum_full, analyze_full
    table_name VARCHAR(100),
    status VARCHAR(20) NOT NULL, -- started, completed, failed, cancelled
    duration_seconds INTEGER,
    rows_affected BIGINT,
    dead_tuples_removed BIGINT,
    error_message TEXT,
    started_at TIMESTAMP DEFAULT NOW(),
    completed_at TIMESTAMP
);
;

CREATE INDEX IF NOT EXISTS ix_db_maintenance_table ON db_maintenance_log (table_name, started_at DESC);
CREATE INDEX IF NOT EXISTS ix_db_maintenance_status ON db_maintenance_log (status, started_at DESC);
;

-- ===================================================================
-- SEED DATA: Default feature flags
-- ===================================================================

INSERT INTO feature_flags (key, name, description, enabled, rollout_percentage, conditions, variants) VALUES
    ('offline_mode', 'Offline Mode', 'Enable offline access to courses and materials', true, 100, '{"requires_service_worker": true}', '{}'),
    ('low_data_mode', 'Low Data Mode', 'Reduce data usage for students on limited plans', true, 100, '{}', '{}'),
    ('offline_sync', 'Offline Sync', 'Sync offline actions when connectivity returns', true, 100, '{}', '{}'),
    ('push_notifications', 'Push Notifications', 'Enable push notifications for messages and reminders', true, 50, '{"requires_permission": true}', '{}'),
    ('offline_quiz', 'Offline Quiz', 'Take quizzes offline and sync results', true, 25, '{"requires_cached_questions": true}', '{}'),
    ('voice_notes', 'Voice Notes', 'Record and send voice messages', true, 30, '{}', '{}'),
    ('dark_mode', 'Dark Mode', 'Dark theme support', true, 100, '{}', '{}'),
    ('reduced_motion', 'Reduced Motion', 'Disable animations for accessibility', true, 100, '{}', '{}'),
    ('high_contrast', 'High Contrast', 'High contrast mode for accessibility', true, 100, '{}', '{}'),
    ('ai_lesson_strict', 'Strict AI Mode', 'AI lessons strictly from user materials', true, 100, '{}', '{}'),
    ('ai_lesson_enhanced', 'Enhanced AI Mode', 'AI lessons with supplementary explanations', true, 100, '{}', '{}'),
    ('offline_quiz_sync', 'Offline Quiz Sync', 'Sync quiz results when online', true, 100, '{}', '{}'),
    ('background_sync', 'Background Sync', 'Periodic background sync', true, 100, '{}', '{}'),
    ('service_worker_update', 'Service Worker Auto-Update', 'Auto-update service worker', true, 100, '{}', '{}'),
    ('background_fetch', 'Background Fetch', 'Periodic background fetch for updates', false, 0, '{}', '{}'),
    ('periodic_sync', 'Periodic Background Sync', 'Periodic sync registration', false, 0, '{}', '{}'),
    ('payment_enabled', 'Payment Enabled', 'Enable payment processing', false, 0, '{}', '{}'),
    ('withdrawal_enabled', 'XP Withdrawal Enabled', 'Enable XP to cash withdrawal', false, 0, '{}', '{}')
ON CONFLICT (key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    enabled = EXCLUDED.enabled,
    rollout_percentage = EXCLUDED.rollout_percentage,
    conditions = EXCLUDED.conditions,
    variants = EXCLUDED.variants,
    updated_at = NOW();
;
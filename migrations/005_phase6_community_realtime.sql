-- 005: Phase 6 — Community & Realtime
-- Feed, Status, Forums, Messages, Calls, Presence, Notifications, Moderation

-- ===================================================================
-- 1. FEED (Main Feed Posts)
-- ===================================================================

CREATE TABLE IF NOT EXISTS feed_posts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    content TEXT NOT NULL,
    media JSONB DEFAULT '[]',
    is_pinned BOOLEAN DEFAULT false,
    is_edited BOOLEAN DEFAULT false,
    edited_at TIMESTAMP,
    visibility VARCHAR(20) DEFAULT 'public',
    allow_comments BOOLEAN DEFAULT true,
    stats JSONB DEFAULT '{"likes": 0, "comments": 0, "shares": 0, "views": 0}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_feed_posts_user ON feed_posts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_feed_posts_course ON feed_posts (course_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_feed_posts_visibility ON feed_posts (visibility, created_at DESC);
;

-- Feed Post Likes/Reactions
CREATE TABLE IF NOT EXISTS feed_reactions (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reaction_type VARCHAR(20) DEFAULT 'like',
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (post_id, user_id, reaction_type)
);
;

CREATE INDEX IF NOT EXISTS ix_feed_reactions_post ON feed_reactions (post_id, reaction_type);
CREATE INDEX IF NOT EXISTS ix_feed_reactions_user ON feed_reactions (user_id, created_at DESC);
;

-- Feed Comments
CREATE TABLE IF NOT EXISTS feed_comments (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent_id INTEGER REFERENCES feed_comments(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_edited BOOLEAN DEFAULT false,
    edited_at TIMESTAMP,
    stats JSONB DEFAULT '{"likes": 0, "replies": 0}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_feed_comments_post ON feed_comments (post_id, created_at);
CREATE INDEX IF NOT EXISTS ix_feed_comments_user ON feed_comments (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_feed_comments_parent ON feed_comments (parent_id);
;

-- Comment Likes
CREATE TABLE IF NOT EXISTS feed_comment_likes (
    id SERIAL PRIMARY KEY,
    comment_id INTEGER NOT NULL REFERENCES feed_comments(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (comment_id, user_id)
);
;

CREATE INDEX IF NOT EXISTS ix_feed_comment_likes_comment ON feed_comment_likes (comment_id);
;

-- Feed Shares/Reposts
CREATE TABLE IF NOT EXISTS feed_shares (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    comment TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (post_id, user_id)
);
;

CREATE INDEX IF NOT EXISTS ix_feed_shares_post ON feed_shares (post_id);
CREATE INDEX IF NOT EXISTS ix_feed_shares_user ON feed_shares (user_id, created_at DESC);
;

-- ===================================================================
-- 2. STATUS (24-hour ephemeral content)
-- ===================================================================

CREATE TABLE IF NOT EXISTS statuses (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT,
    media JSONB DEFAULT '[]',
    background_color VARCHAR(7),
    font_style VARCHAR(30),
    privacy VARCHAR(20) DEFAULT 'friends',
    allowed_users INTEGER[],
    viewers JSONB DEFAULT '[]',
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_statuses_user ON statuses (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_statuses_expires ON statuses (expires_at);
;

-- Status Views
CREATE TABLE IF NOT EXISTS status_views (
    id SERIAL PRIMARY KEY,
    status_id INTEGER NOT NULL REFERENCES statuses(id) ON DELETE CASCADE,
    viewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    viewed_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (status_id, viewer_id)
);
;

CREATE INDEX IF NOT EXISTS ix_status_views_status ON status_views (status_id);
;

-- Status Reactions/Replies
CREATE TABLE IF NOT EXISTS status_reactions (
    id SERIAL PRIMARY KEY,
    status_id INTEGER NOT NULL REFERENCES statuses(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reaction_type VARCHAR(20) DEFAULT 'heart',
    reply_text TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (status_id, user_id)
);
;

CREATE INDEX IF NOT EXISTS ix_status_reactions_status ON status_reactions (status_id);
;

-- ===================================================================
-- 3. FORUMS
-- ===================================================================

CREATE TABLE IF NOT EXISTS forums (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(80) UNIQUE NOT NULL,
    description TEXT,
    icon VARCHAR(50),
    color VARCHAR(7),
    category VARCHAR(50),
    university_id INTEGER REFERENCES universities(id) ON DELETE CASCADE,
    faculty_id INTEGER REFERENCES faculties(id) ON DELETE SET NULL,
    department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    is_private BOOLEAN DEFAULT false,
    is_archived BOOLEAN DEFAULT false,
    moderators INTEGER[],
    settings JSONB DEFAULT '{}',
    stats JSONB DEFAULT '{"posts": 0, "members": 0}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_forums_category ON forums (category, university_id, is_archived);
CREATE INDEX IF NOT EXISTS ix_forums_university ON forums (university_id, is_archived);
;

-- Forum Membership
CREATE TABLE IF NOT EXISTS forum_members (
    id SERIAL PRIMARY KEY,
    forum_id INTEGER NOT NULL REFERENCES forums(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) DEFAULT 'member',
    joined_at TIMESTAMP DEFAULT NOW(),
    is_muted BOOLEAN DEFAULT false,
    muted_until TIMESTAMP,
    UNIQUE (forum_id, user_id)
);
;

CREATE INDEX IF NOT EXISTS ix_forum_members_forum ON forum_members (forum_id, role);
CREATE INDEX IF NOT EXISTS ix_forum_members_user ON forum_members (user_id);
;

-- Forum Posts
CREATE TABLE IF NOT EXISTS forum_posts (
    id SERIAL PRIMARY KEY,
    forum_id INTEGER NOT NULL REFERENCES forums(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(300) NOT NULL,
    content TEXT NOT NULL,
    is_anonymous BOOLEAN DEFAULT false,
    is_pinned BOOLEAN DEFAULT false,
    is_locked BOOLEAN DEFAULT false,
    is_approved BOOLEAN DEFAULT true,
    tags VARCHAR(100)[],
    stats JSONB DEFAULT '{"views": 0, "replies": 0, "likes": 0}',
    last_activity_at TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_forum_posts_forum ON forum_posts (forum_id, is_pinned DESC, last_activity_at DESC);
CREATE INDEX IF NOT EXISTS ix_forum_posts_user ON forum_posts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_forum_posts_approved ON forum_posts (forum_id, is_approved, last_activity_at DESC);
;

-- Forum Replies
CREATE TABLE IF NOT EXISTS forum_replies (
    id SERIAL PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent_id INTEGER REFERENCES forum_replies(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_anonymous BOOLEAN DEFAULT false,
    is_edited BOOLEAN DEFAULT false,
    edited_at TIMESTAMP,
    is_approved BOOLEAN DEFAULT true,
    stats JSONB DEFAULT '{"likes": 0, "replies": 0}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_forum_replies_post ON forum_replies (post_id, created_at);
CREATE INDEX IF NOT EXISTS ix_forum_replies_user ON forum_replies (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_forum_replies_parent ON forum_replies (parent_id);
;

-- Forum Post/Reply Likes
CREATE TABLE IF NOT EXISTS forum_likes (
    id SERIAL PRIMARY KEY,
    target_type VARCHAR(20) NOT NULL,
    target_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (target_type, target_id, user_id)
);
;

CREATE INDEX IF NOT EXISTS ix_forum_likes_target ON forum_likes (target_type, target_id);
;

-- ===================================================================
-- 4. MESSAGES (Direct & Group)
-- ===================================================================

CREATE TABLE IF NOT EXISTS conversations (
    id SERIAL PRIMARY KEY,
    type VARCHAR(20) NOT NULL DEFAULT 'direct',
    name VARCHAR(150),
    description TEXT,
    avatar_url TEXT,
    creator_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    settings JSONB DEFAULT '{}',
    is_archived BOOLEAN DEFAULT false,
    last_message_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_conversations_creator ON conversations (creator_id);
;

-- Conversation Members
CREATE TABLE IF NOT EXISTS conversation_members (
    id SERIAL PRIMARY KEY,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) DEFAULT 'member',
    joined_at TIMESTAMP DEFAULT NOW(),
    left_at TIMESTAMP,
    is_muted BOOLEAN DEFAULT false,
    muted_until TIMESTAMP,
    last_read_at TIMESTAMP DEFAULT NOW(),
    notification_preference VARCHAR(20) DEFAULT 'all',
    UNIQUE (conversation_id, user_id)
);
;

CREATE INDEX IF NOT EXISTS ix_conv_members_conv ON conversation_members (conversation_id, last_read_at);
CREATE INDEX IF NOT EXISTS ix_conv_members_user ON conversation_members (user_id, left_at);
;

-- Messages
CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reply_to_id INTEGER REFERENCES messages(id) ON DELETE SET NULL,
    kind VARCHAR(20) NOT NULL DEFAULT 'text',
    content TEXT,
    media JSONB,
    is_edited BOOLEAN DEFAULT false,
    edited_at TIMESTAMP,
    is_deleted BOOLEAN DEFAULT false,
    deleted_at TIMESTAMP,
    deleted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    system_event VARCHAR(50),
    metadata JSONB DEFAULT '{}',
    sent_at TIMESTAMP DEFAULT NOW(),
    delivered_at TIMESTAMP,
    read_at TIMESTAMP
);
;

CREATE INDEX IF NOT EXISTS ix_messages_conv ON messages (conversation_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS ix_messages_sender ON messages (sender_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS ix_messages_read ON messages (conversation_id, read_at) WHERE read_at IS NOT NULL;
;

-- Message Reactions
CREATE TABLE IF NOT EXISTS message_reactions (
    id SERIAL PRIMARY KEY,
    message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reaction_type VARCHAR(20) DEFAULT 'like',
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (message_id, user_id, reaction_type)
);
;

CREATE INDEX IF NOT EXISTS ix_message_reactions_msg ON message_reactions (message_id);
;

-- Message Read Receipts
CREATE TABLE IF NOT EXISTS message_reads (
    id SERIAL PRIMARY KEY,
    message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    read_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (message_id, user_id)
);
;

CREATE INDEX IF NOT EXISTS ix_message_reads_msg ON message_reads (message_id);
CREATE INDEX IF NOT EXISTS ix_message_reads_user ON message_reads (user_id, read_at DESC);
;

-- ===================================================================
-- 5. CALLS (Voice/Video)
-- ===================================================================

ALTER TABLE call_history
    ADD COLUMN IF NOT EXISTS conversation_id INTEGER REFERENCES conversations(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS call_id UUID DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS is_group BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS participants INTEGER[],
    ADD COLUMN IF NOT EXISTS recording_url TEXT,
    ADD COLUMN IF NOT EXISTS ended_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
;

CREATE INDEX IF NOT EXISTS ix_call_history_conv ON call_history (conversation_id, created_at DESC);
;

-- Call Recordings (metadata)
CREATE TABLE IF NOT EXISTS call_recordings (
    id SERIAL PRIMARY KEY,
    call_id UUID NOT NULL UNIQUE,
    conversation_id INTEGER REFERENCES conversations(id) ON DELETE SET NULL,
    recorder_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    file_size BIGINT,
    duration_seconds INTEGER,
    format VARCHAR(20),
    status VARCHAR(20) DEFAULT 'processing',
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_call_recordings_conv ON call_recordings (conversation_id, created_at DESC);
;

-- ===================================================================
-- 6. PRESENCE & NOTIFICATIONS
-- ===================================================================

-- User Presence
CREATE TABLE IF NOT EXISTS user_presence (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'offline',
    last_seen_at TIMESTAMP DEFAULT NOW(),
    device_type VARCHAR(30),
    platform VARCHAR(30),
    custom_status TEXT,
    updated_at TIMESTAMP DEFAULT NOW()
);
;

-- Notification Preferences (already in migration 002, extending)

-- Notifications
CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    body TEXT,
    link TEXT,
    image_url TEXT,
    data JSONB DEFAULT '{}',
    priority VARCHAR(20) DEFAULT 'normal',
    channels JSONB DEFAULT '["in_app", "push", "email"]',
    is_read BOOLEAN DEFAULT false,
    read_at TIMESTAMP,
    sent_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_notifications_user ON notifications (user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_notifications_type ON notifications (user_id, type, created_at DESC);
;

-- Notification Templates
CREATE TABLE IF NOT EXISTS notification_templates (
    id SERIAL PRIMARY KEY,
    key VARCHAR(100) UNIQUE NOT NULL,
    category_id INTEGER REFERENCES notification_categories(id) ON DELETE CASCADE,
    title_template VARCHAR(255) NOT NULL,
    body_template TEXT NOT NULL,
    available_variables JSONB DEFAULT '[]',
    channels JSONB DEFAULT '["in_app", "push", "email"]',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

-- ===================================================================
-- 7. MODERATION
-- ===================================================================

CREATE TABLE IF NOT EXISTS moderation_reports (
    id SERIAL PRIMARY KEY,
    reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type VARCHAR(30) NOT NULL,
    target_id INTEGER NOT NULL,
    reason VARCHAR(50) NOT NULL,
    description TEXT,
    status VARCHAR(20) DEFAULT 'pending',
    moderator_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    moderator_notes TEXT,
    action_taken VARCHAR(50),
    resolved_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_mod_reports_status ON moderation_reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_mod_reports_target ON moderation_reports (target_type, target_id);
CREATE INDEX IF NOT EXISTS ix_mod_reports_reporter ON moderation_reports (reporter_id, created_at DESC);
;

-- Moderation Actions Log
CREATE TABLE IF NOT EXISTS moderation_actions (
    id SERIAL PRIMARY KEY,
    report_id INTEGER REFERENCES moderation_reports(id) ON DELETE SET NULL,
    moderator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type VARCHAR(30) NOT NULL,
    target_id INTEGER NOT NULL,
    action VARCHAR(50) NOT NULL,
    reason TEXT,
    duration INTERVAL,
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_mod_actions_moderator ON moderation_actions (moderator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_mod_actions_target ON moderation_actions (target_type, target_id);
;

-- Content Moderation Queue (for AI/human review)
CREATE TABLE IF NOT EXISTS moderation_queue (
    id SERIAL PRIMARY KEY,
    target_type VARCHAR(30) NOT NULL,
    target_id INTEGER NOT NULL,
    flagged_by VARCHAR(20) DEFAULT 'ai',
    reason VARCHAR(100),
    confidence NUMERIC(4,2),
    content_snippet TEXT,
    status VARCHAR(20) DEFAULT 'pending',
    reviewer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_mod_queue_status ON moderation_queue (status, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_mod_queue_target ON moderation_queue (target_type, target_id);
;

-- ===================================================================
-- 8. USER BLOCKS & PRIVACY
-- ===================================================================

CREATE TABLE IF NOT EXISTS user_blocks (
    id SERIAL PRIMARY KEY,
    blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (blocker_id, blocked_id)
);
;

CREATE INDEX IF NOT EXISTS ix_user_blocks_blocker ON user_blocks (blocker_id);
CREATE INDEX IF NOT EXISTS ix_user_blocks_blocked ON user_blocks (blocked_id);
;
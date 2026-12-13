
;





CREATE TABLE IF NOT EXISTS courses (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code VARCHAR(30),
    title VARCHAR(200) NOT NULL,
    credit_units INTEGER DEFAULT 3,
    lecturer VARCHAR(150),
    university_id INTEGER REFERENCES universities(id) ON DELETE SET NULL,
    faculty_id INTEGER REFERENCES faculties(id) ON DELETE SET NULL,
    department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
    session_id INTEGER REFERENCES academic_sessions(id) ON DELETE SET NULL,
    semester_id INTEGER REFERENCES semesters(id) ON DELETE SET NULL,
    color VARCHAR(7) DEFAULT '#3b82f6',
    icon VARCHAR(50) DEFAULT 'fa-book',
    is_personal BOOLEAN DEFAULT false,
    is_archived BOOLEAN DEFAULT false,
    archived_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_courses_user ON courses (user_id, is_archived, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_courses_uni_session ON courses (university_id, session_id, semester_id);
;

CREATE TABLE IF NOT EXISTS course_timetable_links (
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    timetable_id INTEGER NOT NULL REFERENCES timetables(id) ON DELETE CASCADE,
    PRIMARY KEY (course_id, timetable_id)
);
;





CREATE TABLE IF NOT EXISTS materials (
    id SERIAL PRIMARY KEY,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    original_filename VARCHAR(255) NOT NULL,
    stored_filename VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    file_hash VARCHAR(64),
    title VARCHAR(255),
    description TEXT,
    status VARCHAR(30) DEFAULT 'uploading',
    processing_error TEXT,
    page_count INTEGER,
    ocr_confidence NUMERIC(4,2),
    uploaded_at TIMESTAMP DEFAULT NOW(),
    processed_at TIMESTAMP,
    archived_at TIMESTAMP
);
;

CREATE INDEX IF NOT EXISTS ix_materials_course ON materials (course_id, status, uploaded_at DESC);
CREATE INDEX IF NOT EXISTS ix_materials_user ON materials (user_id, uploaded_at DESC);
CREATE INDEX IF NOT EXISTS ix_materials_hash ON materials (file_hash) WHERE file_hash IS NOT NULL;
;

CREATE TABLE IF NOT EXISTS document_processing_jobs (
    id SERIAL PRIMARY KEY,
    material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    stage VARCHAR(30) NOT NULL DEFAULT 'queued',
    progress INTEGER DEFAULT 0,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    error TEXT,
    result JSONB,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_doc_jobs_material ON document_processing_jobs (material_id, stage);
;

CREATE TABLE IF NOT EXISTS document_chunks (
    id SERIAL PRIMARY KEY,
    material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    page_start INTEGER,
    page_end INTEGER,
    section_title VARCHAR(255),
    embedding_id VARCHAR(100),
    token_count INTEGER,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (material_id, chunk_index)
);
;

CREATE INDEX IF NOT EXISTS ix_doc_chunks_material ON document_chunks (material_id, chunk_index);
;





CREATE TABLE IF NOT EXISTS topics (
    id SERIAL PRIMARY KEY,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    parent_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
    material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    learning_objectives JSONB DEFAULT '[]',
    sort_order INTEGER DEFAULT 0,
    is_subtopic BOOLEAN DEFAULT false,
    source_pages VARCHAR(100),
    is_ai_generated BOOLEAN DEFAULT false,
    is_approved BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_topics_course ON topics (course_id, is_subtopic, sort_order);
CREATE INDEX IF NOT EXISTS ix_topics_parent ON topics (parent_id);
;

CREATE TABLE IF NOT EXISTS topic_sources (
    topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    page_start INTEGER,
    page_end INTEGER,
    confidence NUMERIC(4,2),
    PRIMARY KEY (topic_id, material_id)
);
;





CREATE TABLE IF NOT EXISTS lessons (
    id SERIAL PRIMARY KEY,
    topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    teaching_mode VARCHAR(20) DEFAULT 'enhanced',
    learning_objectives JSONB DEFAULT '[]',
    key_points JSONB DEFAULT '[]',
    worked_examples JSONB DEFAULT '[]',
    common_mistakes JSONB DEFAULT '[]',
    diagrams JSONB DEFAULT '[]',
    source_references JSONB DEFAULT '[]',
    word_count INTEGER,
    reading_time_minutes INTEGER,
    version INTEGER DEFAULT 1,
    is_published BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_lessons_topic ON lessons (topic_id, is_published);
CREATE INDEX IF NOT EXISTS ix_lessons_user ON lessons (user_id, created_at DESC);
;

CREATE TABLE IF NOT EXISTS lesson_sources (
    id SERIAL PRIMARY KEY,
    lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    chunk_ids INTEGER[],
    pages VARCHAR(100),
    confidence NUMERIC(4,2),
    is_primary BOOLEAN DEFAULT false
);
;

CREATE INDEX IF NOT EXISTS ix_lesson_sources_lesson ON lesson_sources (lesson_id);
;





CREATE TABLE IF NOT EXISTS question_banks (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
    topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    source_type VARCHAR(30) DEFAULT 'manual',
    source_material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
    is_public BOOLEAN DEFAULT false,
    is_verified BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_qbanks_user ON question_banks (user_id, course_id, topic_id);
CREATE INDEX IF NOT EXISTS ix_qbanks_public ON question_banks (is_public, is_verified);
;

DROP TABLE IF EXISTS questions;
CREATE TABLE questions (
    id SERIAL PRIMARY KEY,
    bank_id INTEGER NOT NULL REFERENCES question_banks(id) ON DELETE CASCADE,
    topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
    type VARCHAR(20) NOT NULL DEFAULT 'mcq',
    stem TEXT NOT NULL,
    options JSONB DEFAULT '[]',
    correct_answer TEXT,
    explanation TEXT,
    difficulty VARCHAR(20) DEFAULT 'medium',
    tags VARCHAR(100)[],
    source_material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
    source_pages VARCHAR(100),
    times_used INTEGER DEFAULT 0,
    times_correct INTEGER DEFAULT 0,
    is_ai_generated BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_questions_bank ON questions (bank_id, type, difficulty);
CREATE INDEX IF NOT EXISTS ix_questions_topic ON questions (topic_id);
;

CREATE TABLE IF NOT EXISTS quizzes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
    bank_id INTEGER REFERENCES question_banks(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    type VARCHAR(20) DEFAULT 'practice',
    settings JSONB DEFAULT '{}',
    question_ids INTEGER[] NOT NULL,
    total_questions INTEGER NOT NULL,
    max_score INTEGER NOT NULL,
    passing_score INTEGER,
    time_limit_seconds INTEGER,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP
);
;

CREATE INDEX IF NOT EXISTS ix_quizzes_user ON quizzes (user_id, type, created_at DESC);
;

CREATE TABLE IF NOT EXISTS quiz_attempts (
    id SERIAL PRIMARY KEY,
    quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(20) DEFAULT 'in_progress',
    started_at TIMESTAMP DEFAULT NOW(),
    submitted_at TIMESTAMP,
    time_spent_seconds INTEGER,
    score INTEGER,
    max_score INTEGER,
    percentage NUMERIC(5,2),
    passed BOOLEAN,
    answers JSONB NOT NULL DEFAULT '{}',
    current_question_index INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_qattempts_user ON quiz_attempts (user_id, status, started_at DESC);
CREATE INDEX IF NOT EXISTS ix_qattempts_quiz ON quiz_attempts (quiz_id, status);
;





CREATE TABLE IF NOT EXISTS flashcard_decks (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
    topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    source_type VARCHAR(30) DEFAULT 'manual',
    source_material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
    card_count INTEGER DEFAULT 0,
    is_public BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_decks_user ON flashcard_decks (user_id, course_id, created_at DESC);
;

CREATE TABLE IF NOT EXISTS flashcards (
    id SERIAL PRIMARY KEY,
    deck_id INTEGER NOT NULL REFERENCES flashcard_decks(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    hint TEXT,
    difficulty VARCHAR(20) DEFAULT 'medium',
    tags VARCHAR(100)[],
    is_ai_generated BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_flashcards_deck ON flashcards (deck_id, created_at);
CREATE INDEX IF NOT EXISTS ix_flashcards_user ON flashcards (user_id, created_at DESC);
;

CREATE TABLE IF NOT EXISTS flashcard_reviews (
    id SERIAL PRIMARY KEY,
    flashcard_id INTEGER NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    deck_id INTEGER NOT NULL REFERENCES flashcard_decks(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL,
    ease_factor NUMERIC(4,2) DEFAULT 2.5,
    interval_days INTEGER DEFAULT 0,
    next_review_at TIMESTAMP NOT NULL,
    reviewed_at TIMESTAMP DEFAULT NOW(),
    lapses INTEGER DEFAULT 0
);
;

CREATE INDEX IF NOT EXISTS ix_fcreviews_user_due ON flashcard_reviews (user_id, next_review_at);
CREATE INDEX IF NOT EXISTS ix_fcreviews_card ON flashcard_reviews (flashcard_id, reviewed_at DESC);
;





CREATE TABLE IF NOT EXISTS library_items (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_type VARCHAR(30) NOT NULL,
    source_id INTEGER NOT NULL,
    title VARCHAR(255),
    description TEXT,
    tags VARCHAR(100)[],
    is_favorite BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_libitems_user ON library_items (user_id, item_type, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_libitems_source ON library_items (item_type, source_id);
;





CREATE TABLE IF NOT EXISTS scanned_papers (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    original_filename VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT,
    mime_type VARCHAR(100),
    ocr_text TEXT,
    ocr_confidence NUMERIC(4,2),
    status VARCHAR(30) DEFAULT 'processing',
    total_questions INTEGER DEFAULT 0,
    processed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_scanned_user ON scanned_papers (user_id, created_at DESC);
;

CREATE TABLE IF NOT EXISTS scanned_questions (
    id SERIAL PRIMARY KEY,
    paper_id INTEGER NOT NULL REFERENCES scanned_papers(id) ON DELETE CASCADE,
    question_number INTEGER NOT NULL,
    stem TEXT NOT NULL,
    type VARCHAR(20) DEFAULT 'mcq',
    options JSONB DEFAULT '[]',
    correct_answer TEXT,
    explanation TEXT,
    topic_tag VARCHAR(100),
    confidence NUMERIC(4,2),
    is_reviewed BOOLEAN DEFAULT false,
    reviewer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);
;

CREATE INDEX IF NOT EXISTS ix_scanq_paper ON scanned_questions (paper_id, question_number);
;
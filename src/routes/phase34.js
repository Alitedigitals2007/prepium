const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const rateLimit = require('../middleware/rateLimit');
const ai = require('../services/ai');
const xpLib = require('../../lib/xp');
const multer = require('multer');
const crypto = require('crypto');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Auth middleware (copied from app.js)
const isAuth = (req, res, next) => {
    if (req.session.user) return next();
    if (req.xhr || req.headers.accept?.includes('json') || req.headers['content-type']?.includes('multipart') || req.headers['content-type']?.includes('json') || req.path.startsWith('/api/')) {
        return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    res.redirect('/login');
};

const isStudent = (req, res, next) => {
    if (req.session.user && !req.session.user.is_admin) return next();
    if (req.xhr || req.headers.accept?.includes('json') || req.path.startsWith('/api/')) {
        return res.status(403).json({ success: false, message: 'Students only' });
    }
    return res.redirect('/dashboard');
};

const isAdmin = (req, res, next) => {
    if (req.session.user && req.session.user.is_admin === true) return next();
    if (req.xhr || req.headers.accept?.includes('json') || req.path.startsWith('/api/')) {
        return res.status(403).json({ success: false, message: 'Admin access required' });
    }
    res.status(403).send("Access Denied: Admins Only");
};

// ==================== COURSES ====================
router.get('/courses', isAuth, async (req, res) => {
    try {
        const courses = await pool.query('SELECT * FROM courses WHERE user_id = $1 AND is_archived = false ORDER BY created_at DESC', [req.session.user.id]);
        res.json({ courses: courses.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/courses', isAuth, async (req, res) => {
    try {
        const { code, title, credit_units, lecturer, university_id, faculty_id, department_id, session_id, semester_id, color, icon, is_personal } = req.body;
        const r = await pool.query(`INSERT INTO courses (user_id, code, title, credit_units, lecturer, university_id, faculty_id, department_id, session_id, semester_id, color, icon, is_personal) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`, [req.session.user.id, code || null, title, credit_units || 3, lecturer || null, university_id || null, faculty_id || null, department_id || null, session_id || null, semester_id || null, color || '#3b82f6', icon || 'fa-book', is_personal || false]);
        res.json({ success: true, course: r.rows[0] });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

router.get('/courses/:id', isAuth, async (req, res) => {
    try {
        const course = await pool.query('SELECT * FROM courses WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!course.rows[0]) return res.status(404).json({ error: 'Not found' });
        const [topics, materials] = await Promise.all([
            pool.query('SELECT * FROM topics WHERE course_id = $1 AND is_subtopic = false ORDER BY sort_order', [req.params.id]),
            pool.query('SELECT * FROM materials WHERE course_id = $1 ORDER BY uploaded_at DESC', [req.params.id])
        ]);
        res.json({ course: course.rows[0], topics: topics.rows, materials: materials.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/courses/:id/archive', isAuth, async (req, res) => {
    try { await pool.query('UPDATE courses SET is_archived = true, archived_at = NOW() WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]); res.json({ success: true }); } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

router.delete('/courses/:id', isAuth, async (req, res) => {
    try { await pool.query('DELETE FROM courses WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]); res.json({ success: true }); } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// ==================== MATERIALS ====================
router.post('/materials/upload', isAuth, upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: 'No file provided' });
        const { course_id, title, description } = req.body;
        const course = await pool.query('SELECT id FROM courses WHERE id = $1 AND user_id = $2', [course_id, req.session.user.id]);
        if (!course.rows[0]) return res.status(403).json({ error: 'Course not found' });
        const fileHash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
        const existing = await pool.query('SELECT id FROM materials WHERE file_hash = $1 AND user_id = $2', [fileHash, req.session.user.id]);
        if (existing.rows[0]) return res.status(409).json({ error: 'File already uploaded', material_id: existing.rows[0].id });
        const storedFilename = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}_${req.file.originalname}`;
        const filePath = `materials/${req.session.user.id}/${storedFilename}`;
        const r = await pool.query(`INSERT INTO materials (course_id, user_id, original_filename, stored_filename, file_path, file_size, mime_type, file_hash, title, description, status) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'processing') RETURNING *`, [course_id, req.session.user.id, req.file.originalname, storedFilename, filePath, req.file.size, req.file.mimetype, fileHash, title || req.file.originalname, description || null]);
        const material = r.rows[0];
        await pool.query('INSERT INTO document_processing_jobs (material_id, stage) VALUES ($1, $2)', [material.id, 'queued']);
        res.json({ success: true, material });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/materials', isAuth, async (req, res) => {
    try {
        const { course_id, status } = req.query;
        let query = 'SELECT * FROM materials WHERE user_id = $1';
        const params = [req.session.user.id];
        if (course_id) { params.push(course_id); query += ` AND course_id = $${params.length}`; }
        if (status) { params.push(status); query += ` AND status = $${params.length}`; }
        query += ' ORDER BY uploaded_at DESC';
        const materials = await pool.query(query, params);
        res.json({ materials: materials.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/materials/:id', isAuth, async (req, res) => {
    try {
        const material = await pool.query('SELECT * FROM materials WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!material.rows[0]) return res.status(404).json({ error: 'Not found' });
        const [chunks, job] = await Promise.all([
            pool.query('SELECT chunk_index, content, page_start, page_end, section_title FROM document_chunks WHERE material_id = $1 ORDER BY chunk_index', [req.params.id]),
            pool.query('SELECT * FROM document_processing_jobs WHERE material_id = $1 ORDER BY created_at DESC LIMIT 1', [req.params.id])
        ]);
        res.json({ material: material.rows[0], chunks: chunks.rows, job: job.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/materials/:id', isAuth, async (req, res) => {
    try { await pool.query('DELETE FROM materials WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]); res.json({ success: true }); } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== TOPICS ====================
router.get('/courses/:courseId/topics', isAuth, async (req, res) => {
    try {
        const course = await pool.query('SELECT id FROM courses WHERE id = $1 AND user_id = $2', [req.params.courseId, req.session.user.id]);
        if (!course.rows[0]) return res.status(403).json({ error: 'Course not found' });
        const topics = await pool.query('SELECT * FROM topics WHERE course_id = $1 AND is_subtopic = false ORDER BY sort_order', [req.params.courseId]);
        const subtopics = await pool.query('SELECT * FROM topics WHERE course_id = $1 AND is_subtopic = true ORDER BY sort_order', [req.params.courseId]);
        res.json({ topics: topics.rows, subtopics: subtopics.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/courses/:courseId/topics', isAuth, async (req, res) => {
    try {
        const { title, description, learning_objectives, sort_order, material_id } = req.body;
        const course = await pool.query('SELECT id FROM courses WHERE id = $1 AND user_id = $2', [req.params.courseId, req.session.user.id]);
        if (!course.rows[0]) return res.status(403).json({ error: 'Course not found' });
        const maxOrder = await pool.query('SELECT COALESCE(MAX(sort_order), -1) + 1 as n FROM topics WHERE course_id = $1 AND is_subtopic = false', [req.params.courseId]);
        const r = await pool.query(`INSERT INTO topics (course_id, title, description, learning_objectives, sort_order, material_id, is_approved) VALUES ($1, $2, $3, $4, $5, $6, true) RETURNING *`, [req.params.courseId, title, description || null, learning_objectives || [], sort_order || maxOrder.rows[0].n, material_id || null]);
        res.json({ success: true, topic: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/topics/:id/subtopics', isAuth, async (req, res) => {
    try {
        const { title, description, learning_objectives, sort_order, material_id } = req.body;
        const topic = await pool.query('SELECT t.* FROM topics t JOIN courses c ON t.course_id = c.id WHERE t.id = $1 AND c.user_id = $2', [req.params.id, req.session.user.id]);
        if (!topic.rows[0]) return res.status(403).json({ error: 'Topic not found' });
        const maxOrder = await pool.query('SELECT COALESCE(MAX(sort_order), -1) + 1 as n FROM topics WHERE parent_id = $1', [req.params.id]);
        const r = await pool.query(`INSERT INTO topics (course_id, parent_id, title, description, learning_objectives, sort_order, material_id, is_subtopic, is_approved) VALUES ($1, $2, $3, $4, $5, $6, $7, true, true) RETURNING *`, [topic.rows[0].course_id, req.params.id, title, description || null, learning_objectives || [], sort_order || maxOrder.rows[0].n, material_id || null]);
        res.json({ success: true, subtopic: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/topics/:id', isAuth, async (req, res) => {
    try {
        const { title, description, learning_objectives, sort_order, is_approved } = req.body;
        const topic = await pool.query('SELECT t.* FROM topics t JOIN courses c ON t.course_id = c.id WHERE t.id = $1 AND c.user_id = $2', [req.params.id, req.session.user.id]);
        if (!topic.rows[0]) return res.status(403).json({ error: 'Topic not found' });
        const r = await pool.query(`UPDATE topics SET title = $1, description = $2, learning_objectives = $3, sort_order = $4, is_approved = $5, updated_at = NOW() WHERE id = $6 RETURNING *`, [title, description || null, learning_objectives || [], sort_order || 0, is_approved !== undefined ? is_approved : true, req.params.id]);
        res.json({ success: true, topic: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/topics/:id', isAuth, async (req, res) => {
    try {
        const topic = await pool.query('SELECT t.* FROM topics t JOIN courses c ON t.course_id = c.id WHERE t.id = $1 AND c.user_id = $2', [req.params.id, req.session.user.id]);
        if (!topic.rows[0]) return res.status(403).json({ error: 'Topic not found' });
        await pool.query('DELETE FROM topics WHERE id = $1', [req.params.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== PHASE 5: CGPA & SEMESTER MANAGEMENT ====================

router.get('/cgpa/profile', isAuth, async (req, res) => {
    try {
        const profile = await pool.query('SELECT * FROM cgpa_profiles WHERE user_id = $1', [req.session.user.id]);
        if (!profile.rows[0]) {
            // Create default profile
            const r = await pool.query('INSERT INTO cgpa_profiles (user_id) VALUES ($1) RETURNING *', [req.session.user.id]);
            return res.json({ profile: r.rows[0] });
        }
        res.json({ profile: profile.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/cgpa/profile', isAuth, async (req, res) => {
    try {
        const { grading_scale, prev_units, prev_points } = req.body;
        const r = await pool.query(
            `INSERT INTO cgpa_profiles (user_id, grading_scale, prev_units, prev_points)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (user_id) DO UPDATE SET
                 grading_scale = EXCLUDED.grading_scale,
                 prev_units = EXCLUDED.prev_units,
                 prev_points = EXCLUDED.prev_points,
                 updated_at = NOW()
             RETURNING *`,
            [req.session.user.id, grading_scale || 5, prev_units || 0, prev_points || 0]
        );
        res.json({ success: true, profile: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/cgpa/courses', isAuth, async (req, res) => {
    try {
        const courses = await pool.query('SELECT * FROM cgpa_courses WHERE user_id = $1 AND deleted = false ORDER BY level_scope, semester, created_at', [req.session.user.id]);
        res.json({ courses: courses.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/cgpa/courses', isAuth, async (req, res) => {
    try {
        const { course_code, title, credit_units, grade, level_scope, semester, session_id } = req.body;
        if (!title || !grade) return res.status(400).json({ error: 'Title and grade required' });
        const r = await pool.query(
            `INSERT INTO cgpa_courses (user_id, course_code, title, credit_units, grade, level_scope, semester, session_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
            [req.session.user.id, course_code || null, title, credit_units || 3, grade.toUpperCase(), level_scope || null, semester || null, session_id || null]
        );
        res.json({ success: true, course: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/cgpa/courses/:id', isAuth, async (req, res) => {
    try {
        const { course_code, title, credit_units, grade, level_scope, semester, session_id, is_hidden } = req.body;
        const r = await pool.query(
            `UPDATE cgpa_courses SET course_code = $1, title = $2, credit_units = $3, grade = $4, level_scope = $5, semester = $6, session_id = $7, is_hidden = $8, updated_at = NOW()
             WHERE id = $1 AND user_id = $9 RETURNING *`,
            [course_code, title, credit_units, grade?.toUpperCase(), level_scope, semester, session_id, is_hidden, req.params.id, req.session.user.id]
        );
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true, course: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/cgpa/courses/:id', isAuth, async (req, res) => {
    try {
        await pool.query('UPDATE cgpa_courses SET deleted = true WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/cgpa/semesters', isAuth, async (req, res) => {
    try {
        const semesters = await pool.query('SELECT * FROM cgpa_semesters WHERE user_id = $1 ORDER BY level_scope, semester', [req.session.user.id]);
        res.json({ semesters: semesters.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/cgpa/semesters', isAuth, async (req, res) => {
    try {
        const { name, level_scope, semester, session_id, start_date, end_date, is_current } = req.body;
        if (is_current) {
            await pool.query('UPDATE cgpa_semesters SET is_current = false WHERE user_id = $1', [req.session.user.id]);
        }
        const r = await pool.query(
            `INSERT INTO cgpa_semesters (user_id, name, level_scope, semester, session_id, start_date, end_date, is_current)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $6) RETURNING *`,
            [req.session.user.id, name, level_scope, semester, session_id || null, start_date || null, end_date || null, is_current || false]
        );
        res.json({ success: true, semester: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/cgpa/semesters/:id', isAuth, async (req, res) => {
    try {
        const { name, level_scope, semester, session_id, start_date, end_date, is_current, is_archived } = req.body;
        if (is_current) {
            await pool.query('UPDATE cgpa_semesters SET is_current = false WHERE user_id = $1', [req.session.user.id]);
        }
        const r = await pool.query(
            `UPDATE cgpa_semesters SET name = $1, level_scope = $2, semester = $3, session_id = $4, start_date = $5, end_date = $6, is_current = $7, is_archived = $8, updated_at = NOW()
             WHERE id = $9 AND user_id = $10 RETURNING *`,
            [name, level_scope, semester, session_id, start_date, end_date, is_current, is_archived, req.params.id, req.session.user.id]
        );
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true, semester: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/cgpa/semesters/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM cgpa_semesters WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== TIMETABLE ====================
router.get('/timetable', isAuth, async (req, res) => {
    try {
        const { session_id, semester_id } = req.query;
        let query = 'SELECT * FROM timetables WHERE user_id = $1 AND is_active = true';
        const params = [req.session.user.id];
        if (session_id) { params.push(session_id); query += ` AND session_id = $${params.length}`; }
        if (semester_id) { params.push(semester_id); query += ` AND semester_id = $${params.length}`; }
        query += ' ORDER BY day, start_time';
        const timetable = await pool.query(query, params);
        res.json({ timetable: timetable.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/timetable', isAuth, async (req, res) => {
    try {
        const { course_id, title, day, start_time, end_time, venue, lecturer, session_id, semester_id, recurrence, color } = req.body;
        const r = await pool.query(
            `INSERT INTO timetables (user_id, course_id, title, day, start_time, end_time, venue, lecturer, session_id, semester_id, recurrence, color)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
            [req.session.user.id, course_id || null, title, day, start_time, end_time, venue || null, lecturer || null, session_id || null, semester_id || null, recurrence || 'weekly', color || '#3b82f6']
        );
        res.json({ success: true, entry: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/timetable/:id', isAuth, async (req, res) => {
    try {
        const { title, day, start_time, end_time, venue, lecturer, session_id, semester_id, recurrence, color, is_active } = req.body;
        const r = await pool.query(
            `UPDATE timetables SET title = $1, day = $2, start_time = $3, end_time = $4, venue = $5, lecturer = $6, session_id = $7, semester_id = $8, recurrence = $9, color = $10, is_active = $11, updated_at = NOW()
             WHERE id = $12 AND user_id = $13 RETURNING *`,
            [title, day, start_time, end_time, venue || null, lecturer || null, session_id, semester_id, recurrence || 'weekly', color || '#3b82f6', is_active !== undefined ? is_active : true, req.params.id, req.session.user.id]
        );
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true, entry: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/timetable/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM timetables WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== READING PLAN ====================
router.get('/reading/settings', isAuth, async (req, res) => {
    try {
        const settings = await pool.query('SELECT * FROM reading_settings WHERE user_id = $1', [req.session.user.id]);
        if (!settings.rows[0]) {
            const r = await pool.query('INSERT INTO reading_settings (user_id) VALUES ($1) RETURNING *', [req.session.user.id]);
            return res.json({ settings: r.rows[0] });
        }
        res.json({ settings: settings.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/reading/settings', isAuth, async (req, res) => {
    try {
        const { preferred_start_time, preferred_end_time, session_duration_minutes, break_duration_minutes, max_sessions_per_day, preferred_days, auto_schedule } = req.body;
        const r = await pool.query(
            `INSERT INTO reading_settings (user_id, preferred_start_time, preferred_end_time, session_duration_minutes, break_duration_minutes, max_sessions_per_day, preferred_days, auto_schedule)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             ON CONFLICT (user_id) DO UPDATE SET
                 preferred_start_time = EXCLUDED.preferred_start_time,
                 preferred_end_time = EXCLUDED.preferred_end_time,
                 session_duration_minutes = EXCLUDED.session_duration_minutes,
                 break_duration_minutes = EXCLUDED.break_duration_minutes,
                 max_sessions_per_day = EXCLUDED.max_sessions_per_day,
                 preferred_days = EXCLUDED.preferred_days,
                 auto_schedule = EXCLUDED.auto_schedule,
                 updated_at = NOW()
             RETURNING *`,
            [req.session.user.id, preferred_start_time || '08:00', preferred_end_time || '22:00', session_duration_minutes || 60, break_duration_minutes || 10, max_sessions_per_day || 4, preferred_days || 'monday,tuesday,wednesday,thursday,friday,saturday,sunday', auto_schedule !== false]
        );
        res.json({ success: true, settings: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/reading/timetable', isAuth, async (req, res) => {
    try {
        const timetable = await pool.query('SELECT * FROM reading_timetables WHERE user_id = $1 ORDER BY day, start_time', [req.session.user.id]);
        res.json({ timetable: timetable.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/reading/timetable', isAuth, async (req, res) => {
    try {
        const { course_id, topic_id, day, start_time, end_time, session_type, notes } = req.body;
        const r = await pool.query(
            `INSERT INTO reading_timetables (user_id, course_id, topic_id, day, start_time, end_time, session_type, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
            [req.session.user.id, course_id || null, topic_id || null, day, start_time, end_time, session_type || 'reading', notes || null]
        );
        res.json({ success: true, entry: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/reading/timetable/:id', isAuth, async (req, res) => {
    try {
        const { day, start_time, end_time, session_type, notes, is_completed } = req.body;
        const r = await pool.query(
            `UPDATE reading_timetables SET day = $1, start_time = $2, end_time = $3, session_type = $3, notes = $4, is_completed = $5, completed_at = $6, updated_at = NOW()
             WHERE id = $7 AND user_id = $8 RETURNING *`,
            [day, start_time, end_time, req.body.session_type || 'reading', notes || null, is_completed || false, is_completed ? new Date() : null, req.params.id, req.session.user.id]
        );
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true, entry: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/reading/timetable/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM reading_timetables WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== TASKS & DEADLINES ====================
router.get('/tasks', isAuth, async (req, res) => {
    try {
        const { course_id, is_completed, task_type } = req.query;
        let query = 'SELECT * FROM tasks WHERE user_id = $1';
        const params = [req.session.user.id];
        if (course_id) { params.push(course_id); query += ` AND course_id = $${params.length}`; }
        if (is_completed !== undefined) { params.push(is_completed === 'true'); query += ` AND is_completed = $${params.length}`; }
        if (task_type) { params.push(task_type); query += ` AND task_type = $${params.length}`; }
        query += ' ORDER BY due_date NULLS LAST, due_time NULLS LAST, created_at DESC';
        const tasks = await pool.query(query, params);
        res.json({ tasks: tasks.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/tasks', isAuth, async (req, res) => {
    try {
        const { course_id, topic_id, title, description, task_type, priority, due_date, due_time, start_date, estimated_duration_minutes, reminders, attachments, related_task_id, recurrence } = req.body;
        if (!title) return res.status(400).json({ error: 'Title required' });
        const r = await pool.query(
            `INSERT INTO tasks (user_id, course_id, topic_id, title, description, task_type, priority, due_date, due_time, start_date, estimated_duration_minutes, reminders, attachments, related_task_id, recurrence)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING *`,
            [req.session.user.id, course_id || null, topic_id || null, title, description || null, task_type || 'assignment', priority || 'medium', due_date || null, due_time || null, start_date || null, estimated_duration_minutes || null, JSON.stringify(reminders || []), JSON.stringify(attachments || []), related_task_id || null, recurrence || null]
        );
        res.json({ success: true, task: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/tasks/:id', isAuth, async (req, res) => {
    try {
        const { title, description, task_type, priority, due_date, due_time, start_date, is_completed, estimated_duration_minutes, actual_duration_minutes, reminders, attachments, recurrence } = req.body;
        const r = await pool.query(
            `UPDATE tasks SET title = $1, description = $2, task_type = $3, priority = $4, due_date = $5, due_time = $6, start_date = $7, is_completed = $8, estimated_duration_minutes = $9, actual_duration_minutes = $10, reminders = $11, attachments = $12, recurrence = $13, completed_at = $14, updated_at = NOW()
             WHERE id = $15 AND user_id = $16 RETURNING *`,
            [title, description || null, task_type || 'assignment', priority || 'medium', due_date || null, due_time || null, start_date || null, is_completed || false, estimated_duration_minutes || null, actual_duration_minutes || null, JSON.stringify(reminders || []), JSON.stringify(attachments || []), recurrence || null, is_completed ? new Date() : null, req.params.id, req.session.user.id]
        );
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true, task: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/tasks/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/deadlines', isAuth, async (req, res) => {
    try {
        const { course_id, is_completed, category } = req.query;
        let query = 'SELECT * FROM deadlines WHERE user_id = $1';
        const params = [req.session.user.id];
        if (course_id) { params.push(course_id); query += ` AND course_id = $${params.length}`; }
        if (is_completed !== undefined) { params.push(is_completed === 'true'); query += ` AND is_completed = $${params.length}`; }
        if (category) { params.push(category); query += ` AND category = $${params.length}`; }
        query += ' ORDER BY due_date, due_time';
        const deadlines = await pool.query(query, params);
        res.json({ deadlines: deadlines.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/deadlines', isAuth, async (req, res) => {
    try {
        const { course_id, title, description, due_date, due_time, category, notify_before_days } = req.body;
        if (!title || !due_date) return res.status(400).json({ error: 'Title and due date required' });
        const r = await pool.query(
            `INSERT INTO deadlines (user_id, course_id, title, description, due_date, due_time, category, notify_before_days)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
            [req.session.user.id, course_id || null, title, description || null, due_date, due_time || null, category || 'academic', notify_before_days || 1]
        );
        res.json({ success: true, deadline: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/deadlines/:id', isAuth, async (req, res) => {
    try {
        const { title, description, due_date, due_time, category, is_completed, notify_before_days } = req.body;
        const r = await pool.query(
            `UPDATE deadlines SET title = $1, description = $2, due_date = $3, due_time = $4, category = $5, is_completed = $5, completed_at = $6, notify_before_days = $7, updated_at = NOW()
             WHERE id = $8 AND user_id = $9 RETURNING *`,
            [title, description || null, due_date || null, due_time || null, category || 'academic', is_completed || false, is_completed ? new Date() : null, notify_before_days || 1, req.params.id, req.session.user.id]
        );
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true, deadline: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/deadlines/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM deadlines WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== ACADEMIC INTELLIGENCE ====================
router.get('/academic/insights', isAuth, async (req, res) => {
    try {
        const insights = await pool.query('SELECT * FROM academic_insights WHERE user_id = $1 AND is_dismissed = false ORDER BY created_at DESC', [req.session.user.id]);
        res.json({ insights: insights.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/academic/insights/dismiss/:id', isAuth, async (req, res) => {
    try {
        await pool.query('UPDATE academic_insights SET is_dismissed = true, dismissed_at = NOW() WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/academic/study-plans', isAuth, async (req, res) => {
    try {
        const plans = await pool.query('SELECT * FROM study_plans WHERE user_id = $1 AND is_active = true ORDER BY updated_at DESC', [req.session.user.id]);
        res.json({ plans: plans.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/academic/study-plans', isAuth, async (req, res) => {
    try {
        const { title, period_type, items, ai_generated } = req.body;
        const r = await pool.query(
            `INSERT INTO study_plans (user_id, title, period_type, items, ai_generated)
             VALUES ($1, $2, $3, $4, $5) RETURNING *`,
            [req.session.user.id, title || 'My study plan', period_type || 'weekly', JSON.stringify(items || []), ai_generated || false]
        );
        res.json({ success: true, plan: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/academic/study-plans/:id', isAuth, async (req, res) => {
    try {
        const { title, period_type, items, is_active } = req.body;
        const r = await pool.query(
            `UPDATE study_plans SET title = $1, period_type = $2, items = $3, is_active = $4, updated_at = NOW()
             WHERE id = $5 AND user_id = $6 RETURNING *`,
            [title || 'My study plan', period_type || 'weekly', JSON.stringify(items || []), is_active !== false, req.params.id, req.session.user.id]
        );
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true, plan: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/academic/study-plans/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM study_plans WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== EXAM PREPARATION ====================
router.get('/exam-prep', isAuth, async (req, res) => {
    try {
        const plans = await pool.query('SELECT * FROM exam_prep_plans WHERE user_id = $1 AND is_active = true ORDER BY exam_date', [req.session.user.id]);
        res.json({ plans: plans.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/exam-prep', isAuth, async (req, res) => {
    try {
        const { course_id, exam_date, exam_title, topics, study_days_per_week, hours_per_day, start_date, end_date } = req.body;
        if (!course_id || !exam_date) return res.status(400).json({ error: 'Course and exam date required' });
        const r = await pool.query(
            `INSERT INTO exam_prep_plans (user_id, course_id, exam_date, exam_title, topics, study_days_per_week, hours_per_day, start_date, end_date)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
            [req.session.user.id, course_id, exam_date, exam_title || null, JSON.stringify(topics || []), study_days_per_week || 5, hours_per_day || 2.0, start_date || new Date(), end_date || null]
        );
        res.json({ success: true, plan: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/exam-prep/:id', isAuth, async (req, res) => {
    try {
        const { exam_date, exam_title, topics, study_days_per_week, hours_per_day, start_date, end_date, is_active, is_completed } = req.body;
        const r = await pool.query(
            `UPDATE exam_prep_plans SET exam_date = $1, exam_title = $2, topics = $3, study_days_per_week = $5, hours_per_day = $6, start_date = $7, end_date = $8, is_active = $9, is_completed = $10, completed_at = $11, updated_at = NOW()
             WHERE id = $12 AND user_id = $13 RETURNING *`,
            [exam_date, exam_title, JSON.stringify(topics || []), study_days_per_week || 5, hours_per_day || 2.0, start_date, end_date, is_active !== false, is_completed || false, is_completed ? new Date() : null, req.params.id, req.session.user.id]
        );
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true, plan: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/exam-prep/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM exam_prep_plans WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/exam-prep/:id/sessions', isAuth, async (req, res) => {
    try {
        const sessions = await pool.query('SELECT * FROM revision_sessions WHERE prep_plan_id = $1 ORDER BY scheduled_date, start_time', [req.params.id]);
        res.json({ sessions: sessions.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/exam-prep/:id/sessions', isAuth, async (req, res) => {
    try {
        const { course_id, topic_id, scheduled_date, start_time, end_time, duration_minutes, activity_type, status, notes } = req.body;
        const prepPlan = await pool.query('SELECT * FROM exam_prep_plans WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!prepPlan.rows[0]) return res.status(404).json({ error: 'Prep plan not found' });
        const r = await pool.query(
            `INSERT INTO revision_sessions (prep_plan_id, user_id, course_id, topic_id, scheduled_date, start_time, end_time, duration_minutes, activity_type, status, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
            [req.params.id, req.session.user.id, course_id || prepPlan.rows[0].course_id, topic_id || null, scheduled_date, start_time || null, end_time || null, duration_minutes || 60, activity_type || 'revision', status || 'pending', notes || null]
        );
        res.json({ success: true, session: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/revision-sessions/:id', isAuth, async (req, res) => {
    try {
        const { scheduled_date, start_time, end_time, duration_minutes, activity_type, status, notes } = req.body;
        const r = await pool.query(
            `UPDATE revision_sessions SET scheduled_date = $1, start_time = $2, end_time = $3, duration_minutes = $4, activity_type = $5, status = $6, notes = $7, completed_at = $8, updated_at = NOW()
             WHERE id = $9 AND user_id = $10 RETURNING *`,
            [scheduled_date, start_time || null, end_time || null, duration_minutes || 60, activity_type || 'revision', status || 'pending', notes || null, status === 'completed' ? new Date() : null, req.params.id, req.session.user.id]
        );
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true, session: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/revision-sessions/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM revision_sessions WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const { isAuth, isStudent } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// List all courses for the authenticated user
router.get('/', isAuth, async (req, res) => {
    try {
        const courses = await pool.query(
            'SELECT * FROM courses WHERE user_id = $1 AND is_archived = false ORDER BY created_at DESC',
            [req.session.user.id]
        );
        res.json({ courses: courses.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Create a new course
router.post('/', isAuth, async (req, res) => {
    try {
        const { code, title, credit_units, lecturer, university_id, faculty_id, department_id, session_id, semester_id, color, icon, is_personal } = req.body;
        const r = await pool.query(
            `INSERT INTO courses (user_id, code, title, credit_units, lecturer, university_id, faculty_id, department_id, session_id, semester_id, color, icon, is_personal)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
            [req.session.user.id, code || null, title, credit_units || 3, lecturer || null, university_id || null, faculty_id || null, department_id || null, session_id || null, semester_id || null, color || '#3b82f6', icon || 'fa-book', is_personal || false]
        );
        res.json({ success: true, course: r.rows[0] });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// Get a single course with topics and materials
router.get('/:id', isAuth, async (req, res) => {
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

// Archive a course
router.post('/:id/archive', isAuth, async (req, res) => {
    try {
        await pool.query('UPDATE courses SET is_archived = true, archived_at = NOW() WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// Delete a course
router.delete('/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM courses WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

module.exports = router;
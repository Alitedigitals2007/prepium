const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const { isAuth, isStudent } = require('../middleware/auth');

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Create a topic (course_id supplied in the body)
router.post('/', isAuth, async (req, res) => {
    try {
        const { course_id, title, description, learning_objectives, sort_order, material_id } = req.body;
        if (!course_id || !title) return res.status(400).json({ error: 'course_id and title are required' });
        const course = await pool.query('SELECT id FROM courses WHERE id = $1 AND user_id = $2', [course_id, req.session.user.id]);
        if (!course.rows[0]) return res.status(403).json({ error: 'Course not found' });

        let objectives = learning_objectives;
        if (typeof objectives === 'string') {
            objectives = objectives.split('\n').map(s => s.trim()).filter(Boolean);
        }
        const maxOrder = await pool.query('SELECT COALESCE(MAX(sort_order), -1) + 1 as n FROM topics WHERE course_id = $1 AND is_subtopic = false', [course_id]);
        const r = await pool.query(
            `INSERT INTO topics (course_id, title, description, learning_objectives, sort_order, material_id, is_approved)
             VALUES ($1, $2, $3, $4, $5, $6, true) RETURNING *`,
            [course_id, title, description || null, objectives || [], sort_order || maxOrder.rows[0].n, material_id || null]
        );
        res.json({ success: true, topic: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// List all topics for the authenticated user
router.get('/', isAuth, async (req, res) => {
    try {
        const topics = await pool.query(
            `SELECT t.*, c.code AS course_code, c.title AS course_title
             FROM topics t JOIN courses c ON t.course_id = c.id
             WHERE c.user_id = $1 ORDER BY c.created_at DESC, t.sort_order`,
            [req.session.user.id]
        );
        res.json({ topics: topics.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Get all topics and subtopics for a course
router.get('/course/:courseId', isAuth, async (req, res) => {
    try {
        const course = await pool.query('SELECT id FROM courses WHERE id = $1 AND user_id = $2', [req.params.courseId, req.session.user.id]);
        if (!course.rows[0]) return res.status(403).json({ error: 'Course not found' });

        const topics = await pool.query(
            'SELECT * FROM topics WHERE course_id = $1 AND is_subtopic = false ORDER BY sort_order',
            [req.params.courseId]
        );
        const subtopics = await pool.query(
            'SELECT * FROM topics WHERE course_id = $1 AND is_subtopic = true ORDER BY sort_order',
            [req.params.courseId]
        );
        res.json({ topics: topics.rows, subtopics: subtopics.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Create a new topic
router.post('/course/:courseId', isAuth, async (req, res) => {
    try {
        const { title, description, learning_objectives, sort_order, material_id } = req.body;
        const course = await pool.query('SELECT id FROM courses WHERE id = $1 AND user_id = $2', [req.params.courseId, req.session.user.id]);
        if (!course.rows[0]) return res.status(403).json({ error: 'Course not found' });

        const maxOrder = await pool.query('SELECT COALESCE(MAX(sort_order), -1) + 1 as n FROM topics WHERE course_id = $1 AND is_subtopic = false', [req.params.courseId]);
        const r = await pool.query(
            `INSERT INTO topics (course_id, title, description, learning_objectives, sort_order, material_id, is_approved)
             VALUES ($1, $2, $3, $4, $5, $6, true) RETURNING *`,
            [req.params.courseId, title, description || null, learning_objectives || [], sort_order || maxOrder.rows[0].n, material_id || null]
        );
        res.json({ success: true, topic: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Create a subtopic
router.post('/:id/subtopics', isAuth, async (req, res) => {
    try {
        const { title, description, learning_objectives, sort_order, material_id } = req.body;
        const topic = await pool.query(
            'SELECT t.* FROM topics t JOIN courses c ON t.course_id = c.id WHERE t.id = $1 AND c.user_id = $2',
            [req.params.id, req.session.user.id]
        );
        if (!topic.rows[0]) return res.status(403).json({ error: 'Topic not found' });

        const maxOrder = await pool.query('SELECT COALESCE(MAX(sort_order), -1) + 1 as n FROM topics WHERE parent_id = $1', [req.params.id]);
        const r = await pool.query(
            `INSERT INTO topics (course_id, parent_id, title, description, learning_objectives, sort_order, material_id, is_subtopic, is_approved)
             VALUES ($1, $2, $3, $4, $5, $6, $7, true, true) RETURNING *`,
            [topic.rows[0].course_id, req.params.id, title, description || null, learning_objectives || [], sort_order || maxOrder.rows[0].n, material_id || null]
        );
        res.json({ success: true, subtopic: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Update a topic
router.put('/:id', isAuth, async (req, res) => {
    try {
        const { title, description, learning_objectives, sort_order, is_approved } = req.body;
        const topic = await pool.query(
            'SELECT t.* FROM topics t JOIN courses c ON t.course_id = c.id WHERE t.id = $1 AND c.user_id = $2',
            [req.params.id, req.session.user.id]
        );
        if (!topic.rows[0]) return res.status(403).json({ error: 'Topic not found' });

        const r = await pool.query(
            `UPDATE topics SET title = $1, description = $2, learning_objectives = $3, sort_order = $4, is_approved = $5, updated_at = NOW()
             WHERE id = $6 RETURNING *`,
            [title, description || null, learning_objectives || [], sort_order || 0, is_approved !== undefined ? is_approved : true, req.params.id]
        );
        res.json({ success: true, topic: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Delete a topic
router.delete('/:id', isAuth, async (req, res) => {
    try {
        const topic = await pool.query(
            'SELECT t.* FROM topics t JOIN courses c ON t.course_id = c.id WHERE t.id = $1 AND c.user_id = $2',
            [req.params.id, req.session.user.id]
        );
        if (!topic.rows[0]) return res.status(403).json({ error: 'Topic not found' });
        await pool.query('DELETE FROM topics WHERE id = $1', [req.params.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
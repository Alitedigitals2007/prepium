const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const { isAuth, isStudent } = require('../middleware/auth');
const xpLib = require('../../lib/xp');

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Create a quiz
router.post('/', isAuth, async (req, res) => {
    try {
        const { course_id, topic_id, bank_id, title, description, type, settings, question_ids, time_limit_seconds, passing_score } = req.body;
        if (!question_ids || question_ids.length === 0) return res.status(400).json({ error: 'No questions selected' });

        const questions = await pool.query('SELECT id, type FROM questions WHERE id = ANY($1)', [question_ids]);
        let maxScore = 0;
        for (const q of questions.rows) {
            maxScore += q.type === 'essay' ? 0 : 1;
        }

        const r = await pool.query(
            `INSERT INTO quizzes (user_id, course_id, topic_id, bank_id, title, description, type, settings, question_ids, total_questions, max_score, passing_score, time_limit_seconds)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
            [req.session.user.id, course_id || null, topic_id || null, bank_id || null, title, description || '', type || 'practice', settings || {}, question_ids, question_ids.length, maxScore, passing_score || Math.ceil(maxScore * 0.6), time_limit_seconds || null]
        );
        res.json({ success: true, quiz: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// List quizzes
router.get('/', isAuth, async (req, res) => {
    try {
        const { course_id, type } = req.query;
        let query = 'SELECT * FROM quizzes WHERE user_id = $1 AND is_active = true';
        const params = [req.session.user.id];
        if (course_id) { params.push(course_id); query += ` AND course_id = $${params.length}`; }
        if (type) { params.push(type); query += ` AND type = $${params.length}`; }
        query += ' ORDER BY created_at DESC';
        const quizzes = await pool.query(query, params);
        res.json({ quizzes: quizzes.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Get quiz with questions for taking
router.get('/:id', isAuth, async (req, res) => {
    try {
        const quiz = await pool.query('SELECT * FROM quizzes WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!quiz.rows[0]) return res.status(404).json({ error: 'Not found' });

        const questions = await pool.query(
            'SELECT id, type, stem, options FROM questions WHERE id = ANY($1) ORDER BY array_position($1, id)',
            [quiz.rows[0].question_ids]
        );
        res.json({ quiz: quiz.rows[0], questions: questions.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Start quiz attempt
router.post('/:id/attempt', isAuth, async (req, res) => {
    try {
        const quiz = await pool.query('SELECT * FROM quizzes WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!quiz.rows[0]) return res.status(404).json({ error: 'Not found' });

        const existing = await pool.query('SELECT * FROM quiz_attempts WHERE quiz_id = $1 AND user_id = $2 AND status = $3', [req.params.id, req.session.user.id, 'in_progress']);
        if (existing.rows[0]) return res.json({ success: true, attempt: existing.rows[0], resumed: true });

        const r = await pool.query(
            'INSERT INTO quiz_attempts (quiz_id, user_id, status, started_at) VALUES ($1, $2, $3, NOW()) RETURNING *',
            [req.params.id, req.session.user.id, 'in_progress']
        );
        res.json({ success: true, attempt: r.rows[0], resumed: false });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Submit answer for a question
router.post('/attempts/:id/answer', isAuth, async (req, res) => {
    try {
        const { question_id, answer, time_spent } = req.body;
        const attempt = await pool.query('SELECT * FROM quiz_attempts WHERE id = $1 AND user_id = $2 AND status = $3', [req.params.id, req.session.user.id, 'in_progress']);
        if (!attempt.rows[0]) return res.status(404).json({ error: 'Attempt not found' });

        const question = await pool.query('SELECT * FROM questions WHERE id = $1', [question_id]);
        if (!question.rows[0]) return res.status(404).json({ error: 'Question not found' });

        let isCorrect = false;
        if (question.rows[0].type === 'mcq' || question.rows[0].type === 'true_false') {
            isCorrect = String(answer).trim().toLowerCase() === String(question.rows[0].correct_answer).trim().toLowerCase();
        } else if (question.rows[0].type === 'short_answer') {
            isCorrect = String(answer).trim().toLowerCase().includes(String(question.rows[0].correct_answer).trim().toLowerCase());
        }

        const currentAnswers = attempt.rows[0].answers || {};
        currentAnswers[question_id] = { answer, is_correct: isCorrect, time_spent: time_spent || 0 };

        await pool.query(
            'UPDATE quiz_attempts SET answers = $1, current_question_index = $2, updated_at = NOW() WHERE id = $3',
            [JSON.stringify(currentAnswers), Object.keys(currentAnswers).length, req.params.id]
        );

        res.json({ success: true, is_correct: isCorrect });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Submit quiz attempt
router.post('/attempts/:id/submit', isAuth, async (req, res) => {
    try {
        const attempt = await pool.query('SELECT * FROM quiz_attempts WHERE id = $1 AND user_id = $2 AND status = $3', [req.params.id, req.session.user.id, 'in_progress']);
        if (!attempt.rows[0]) return res.status(404).json({ error: 'Attempt not found' });

        const quiz = await pool.query('SELECT * FROM quizzes WHERE id = $1', [attempt.rows[0].quiz_id]);
        if (!quiz.rows[0]) return res.status(404).json({ error: 'Quiz not found' });

        const questions = await pool.query('SELECT * FROM questions WHERE id = ANY($1)', [quiz.rows[0].question_ids]);
        let score = 0;
        let answered = 0;

        const answers = attempt.rows[0].answers || {};
        for (const q of questions.rows) {
            const ans = answers[q.id];
            if (ans) {
                answered++;
                if (ans.is_correct) score++;
            }
        }

        const maxScore = quiz.rows[0].max_score;
        const percentage = maxScore > 0 ? (score / maxScore) * 100 : 0;
        const passed = percentage >= (quiz.rows[0].passing_score / quiz.rows[0].max_score * 100);
        const timeSpent = Math.floor((Date.now() - new Date(attempt.rows[0].started_at).getTime()) / 1000);

        await pool.query(
            `UPDATE quiz_attempts SET status = $1, submitted_at = NOW(), time_spent_seconds = $2, score = $3, max_score = $4, percentage = $5, passed = $6, updated_at = NOW() WHERE id = $7`,
            ['submitted', timeSpent, score, maxScore, percentage.toFixed(2), passed, req.params.id]
        );

        await xpLib.awardXP(pool, req.session.user.id, score * 10, 'quiz', `attempt_${req.params.id}`, `Quiz attempt: ${score}/${maxScore}`);

        res.json({ success: true, score, maxScore, percentage: percentage.toFixed(2), passed, timeSpent, correct: score, total: questions.rows.length });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Delete a quiz
router.delete('/:id', isAuth, async (req, res) => {
    try {
        const r = await pool.query('DELETE FROM quizzes WHERE id = $1 AND user_id = $2 RETURNING id', [req.params.id, req.session.user.id]);
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Get attempt details
router.get('/attempts/:id', isAuth, async (req, res) => {
    try {
        const attempt = await pool.query('SELECT * FROM quiz_attempts WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!attempt.rows[0]) return res.status(404).json({ error: 'Not found' });

        const quiz = await pool.query('SELECT * FROM quizzes WHERE id = $1', [attempt.rows[0].quiz_id]);
        const questions = await pool.query('SELECT id, type, stem, options, correct_answer, explanation FROM questions WHERE id = ANY($1)', [quiz.rows[0].question_ids]);

        res.json({ attempt: attempt.rows[0], quiz: quiz.rows[0], questions: questions.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
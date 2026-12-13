const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const { isAuth, isStudent } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const ai = require('../services/ai');

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ==================== QUESTION BANKS ====================
router.get('/question-banks', isAuth, async (req, res) => {
    try {
        const { course_id, topic_id } = req.query;
        let query = 'SELECT * FROM question_banks WHERE user_id = $1';
        const params = [req.session.user.id];
        if (course_id) { params.push(course_id); query += ` AND course_id = $${params.length}`; }
        if (topic_id) { params.push(topic_id); query += ` AND topic_id = $${params.length}`; }
        query += ' ORDER BY created_at DESC';
        const banks = await pool.query(query, params);
        res.json({ banks: banks.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/question-banks', isAuth, async (req, res) => {
    try {
        const { course_id, topic_id, name, description, source_type, source_material_id } = req.body;
        const r = await pool.query(
            `INSERT INTO question_banks (user_id, course_id, topic_id, name, description, source_type, source_material_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
            [req.session.user.id, course_id || null, topic_id || null, name, description || '', source_type || 'manual', source_material_id || null]
        );
        res.json({ success: true, bank: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/question-banks/:id/questions', isAuth, async (req, res) => {
    try {
        const bank = await pool.query('SELECT * FROM question_banks WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!bank.rows[0]) return res.status(404).json({ error: 'Not found' });

        const questions = await pool.query(
            'SELECT * FROM questions WHERE bank_id = $1 ORDER BY created_at DESC',
            [req.params.id]
        );
        res.json({ questions: questions.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// AI bulk generate questions for a bank
router.post('/question-banks/:id/generate', isAuth, rateLimit(12, 60000), async (req, res) => {
    try {
        const { count, difficulty, types, topic_ids, material_ids } = req.body;
        const bank = await pool.query('SELECT * FROM question_banks WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!bank.rows[0]) return res.status(404).json({ error: 'Bank not found' });

        let materials = [];
        if (material_ids && material_ids.length > 0) {
            const mats = await pool.query('SELECT * FROM materials WHERE id = ANY($1) AND user_id = $2', [material_ids, req.session.user.id]);
            materials = mats.rows;
        } else {
            const mats = await pool.query('SELECT * FROM materials WHERE course_id = $1 AND status = $2 AND user_id = $3', [bank.rows[0].course_id, 'ready', req.session.user.id]);
            materials = mats.rows;
        }

        let context = '';
        if (materials.length === 0) {
            const topic = String(req.body.topic || bank.rows[0].name || '').trim();
            if (!topic) return res.status(400).json({ error: 'No source materials available. Upload a material or provide a topic.' });
            context = 'Generate questions covering the topic: ' + topic;
        } else {
            for (const mat of materials) {
                const chunks = await pool.query('SELECT content FROM document_chunks WHERE material_id = $1 ORDER BY chunk_index LIMIT 30', [mat.id]);
                context += chunks.rows.map(c => c.content).join('\n\n');
            }
        }

        const targetCount = Math.min(count || 10, 20);
        const prompt = `Generate ${targetCount} high-quality ${bank.rows[0].name} questions from the provided source material.

Requirements:
- Question types: ${types ? types.join(', ') : 'mcq, true_false, short_answer'}
- Difficulty: ${difficulty || 'mixed (easy/medium/hard)'}
- Each question must be accurate to the source material
- Include clear explanations for correct answers
- For MCQ: 4 options (A, B, C, D) with exactly one correct
- For true/false: statement with true/false answer and explanation
- For short_answer: question with expected answer and explanation

Context:
${context}

Return JSON array of questions with this structure:
[
  {"type": "mcq", "stem": "...", "options": [{"id":"A","text":"...","is_correct":true},{"id":"B","text":"...","is_correct":false},{"id":"C","text":"...","is_correct":false},{"id":"D","text":"...","is_correct":false}], "correct_answer": "A", "explanation": "...", "difficulty": "medium"},
  {"type": "true_false", "stem": "...", "correct_answer": "true", "explanation": "...", "difficulty": "easy"},
  ...
]`;

        const aiRes = await ai.studyPromptJSON(prompt);
        if (aiRes.text.startsWith('AI error')) return res.json({ success: false, error: aiRes.text });

        let questions = [];
        try {
            const parsed = JSON.parse(aiRes.text.trim());
            if (Array.isArray(parsed)) questions = parsed;
            else if (parsed && typeof parsed === 'object') questions = parsed.items || parsed.questions || Object.values(parsed).find(v => Array.isArray(v)) || [];
        } catch {
            return res.json({ success: false, error: 'Invalid AI response format' });
        }
        if (!Array.isArray(questions) || questions.length === 0) return res.json({ success: false, error: 'AI returned no questions. Please try again.' });

        const results = [];
        for (const q of questions.slice(0, targetCount)) {
            const r = await pool.query(
                `INSERT INTO questions (bank_id, topic_id, type, stem, options, correct_answer, explanation, difficulty, is_ai_generated)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true) RETURNING *`,
                [bank.rows[0].id, q.topic_id || null, q.type, q.stem, JSON.stringify(q.options || []), q.correct_answer, q.explanation || '', q.difficulty || 'medium']
            );
            results.push(r.rows[0]);
        }

        res.json({ success: true, generated: results.length, questions: results });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Create a single question
router.post('/', isAuth, rateLimit(12, 60000), async (req, res) => {
    try {
        const { bank_id, topic_id, type, stem, options, correct_answer, explanation, difficulty, tags, source_material_id, source_pages } = req.body;
        const bank = await pool.query('SELECT * FROM question_banks WHERE id = $1 AND user_id = $2', [bank_id, req.session.user.id]);
        if (!bank.rows[0]) return res.status(403).json({ error: 'Bank not found' });

        const r = await pool.query(
            `INSERT INTO questions (bank_id, topic_id, type, stem, options, correct_answer, explanation, difficulty, tags, source_material_id, source_pages, is_ai_generated)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true) RETURNING *`,
            [bank_id, topic_id || null, type || 'mcq', stem, options || [], correct_answer, explanation || '', difficulty || 'medium', tags || [], source_material_id || null, source_pages || null]
        );
        res.json({ success: true, question: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
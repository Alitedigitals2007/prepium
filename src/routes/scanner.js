const express = require('express');
const router = express.Router();
const multer = require('multer');
const crypto = require('crypto');
const pool = require('../db/pool');
const { isAuth, isStudent } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 25 * 1024 * 1024 }
});

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Upload a scanned paper
router.post('/scanned-papers', isAuth, upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: 'No file provided' });
        const { course_id } = req.body;

        const fileHash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
        const existing = await pool.query('SELECT id FROM scanned_papers WHERE user_id = $1 AND file_hash = $2', [req.session.user.id, fileHash]);
        if (existing.rows[0]) return res.status(409).json({ error: 'Paper already scanned', paper_id: existing.rows[0].id });

        const storedFilename = `scan_${Date.now()}_${crypto.randomBytes(8).toString('hex')}_${req.file.originalname}`;
        const filePath = `scans/${req.session.user.id}/${storedFilename}`;

        const r = await pool.query(
            `INSERT INTO scanned_papers (user_id, course_id, original_filename, file_path, file_size, mime_type, status)
             VALUES ($1, $2, $3, $4, $5, $6, 'processing') RETURNING *`,
            [req.session.user.id, course_id || null, req.file.originalname, filePath, req.file.size, req.file.mimetype]
        );

        const paper = r.rows[0];
        res.json({ success: true, paper });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// List scanned papers
router.get('/scanned-papers', isAuth, async (req, res) => {
    try {
        const papers = await pool.query('SELECT * FROM scanned_papers WHERE user_id = $1 ORDER BY created_at DESC', [req.session.user.id]);
        res.json({ papers: papers.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Get scanned paper with questions
router.get('/scanned-papers/:id', isAuth, async (req, res) => {
    try {
        const paper = await pool.query('SELECT * FROM scanned_papers WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!paper.rows[0]) return res.status(404).json({ error: 'Not found' });
        const questions = await pool.query('SELECT * FROM scanned_questions WHERE paper_id = $1 ORDER BY question_number', [req.params.id]);
        res.json({ paper: paper.rows[0], questions: questions.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Delete a scanned paper (DELETE API and POST from the management form)
async function deleteScannedPaper(req, res) {
    try {
        const r = await pool.query('DELETE FROM scanned_papers WHERE id = $1 AND user_id = $2 RETURNING id', [req.params.id, req.session.user.id]);
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        if (req.method === 'POST') return res.redirect('/scanner');
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
}
router.delete('/scanned-papers/:id', isAuth, deleteScannedPaper);
router.post('/scanned-papers/:id', isAuth, deleteScannedPaper);

// Delete a scanned question
router.delete('/scanned-questions/:id', isAuth, async (req, res) => {
    try {
        const q = await pool.query(
            'SELECT sq.id FROM scanned_questions sq JOIN scanned_papers sp ON sq.paper_id = sp.id WHERE sq.id = $1 AND sp.user_id = $2',
            [req.params.id, req.session.user.id]
        );
        if (!q.rows[0]) return res.status(404).json({ error: 'Not found' });
        await pool.query('DELETE FROM scanned_questions WHERE id = $1', [req.params.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Process scanned paper (OCR) - placeholder
router.post('/scanned-papers/:id/process', isAuth, rateLimit(6, 60000), async (req, res) => {
    try {
        const paper = await pool.query('SELECT * FROM scanned_papers WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!paper.rows[0]) return res.status(404).json({ error: 'Not found' });

        res.json({ success: false, error: 'OCR processing not yet implemented. Requires Tesseract.js or cloud OCR integration.' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Update scanned question (review/correct)
router.put('/scanned-questions/:id', isAuth, async (req, res) => {
    try {
        const { stem, type, options, correct_answer, explanation, topic_tag, is_reviewed } = req.body;
        const q = await pool.query(
            'SELECT sq.* FROM scanned_questions sq JOIN scanned_papers sp ON sq.paper_id = sp.id WHERE sq.id = $1 AND sp.user_id = $2',
            [req.params.id, req.session.user.id]
        );
        if (!q.rows[0]) return res.status(404).json({ error: 'Not found' });

        const r = await pool.query(
            `UPDATE scanned_questions SET stem = $1, type = $2, options = $3, correct_answer = $4, explanation = $5, topic_tag = $6, is_reviewed = $7, reviewed_at = CASE WHEN $7 = true THEN NOW() ELSE reviewed_at END WHERE id = $8 RETURNING *`,
            [stem, type, options || [], correct_answer, explanation || '', topic_tag || null, is_reviewed || false, req.params.id]
        );
        res.json({ success: true, question: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Convert reviewed scanned questions to quiz
router.post('/scanned-papers/:id/convert-to-quiz', isAuth, async (req, res) => {
    try {
        const paper = await pool.query('SELECT * FROM scanned_papers WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!paper.rows[0]) return res.status(404).json({ error: 'Not found' });

        const questions = await pool.query('SELECT * FROM scanned_questions WHERE paper_id = $1 AND is_reviewed = true', [req.params.id]);
        if (questions.rows.length === 0) return res.status(400).json({ error: 'No reviewed questions to convert' });

        const bankRes = await pool.query(
            `INSERT INTO question_banks (user_id, course_id, name, description, source_type, source_material_id)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
            [req.session.user.id, paper.rows[0].course_id, `Scanned: ${paper.rows[0].original_filename}`, `Converted from scanned paper ${paper.rows[0].id}`, 'scanned', paper.rows[0].id]
        );
        const bankId = bankRes.rows[0].id;

        const questionIds = [];
        for (const q of questions.rows) {
            const r = await pool.query(
                `INSERT INTO questions (bank_id, type, stem, options, correct_answer, explanation, difficulty, is_ai_generated)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, false) RETURNING id`,
                [bankId, q.type, q.stem, q.options || [], q.correct_answer, q.explanation || '', 'medium']
            );
            questionIds.push(r.rows[0].id);
        }

        const quizRes = await pool.query(
            `INSERT INTO quizzes (user_id, course_id, bank_id, title, type, question_ids, total_questions, max_score, passing_score)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
            [req.session.user.id, paper.rows[0].course_id, bankId, `Quiz from ${paper.rows[0].original_filename}`, 'practice', questionIds, questionIds.length, questionIds.length, Math.ceil(questionIds.length * 0.6)]
        );

        res.json({ success: true, quiz: quizRes.rows[0], bank: bankRes.rows[0], questions: questionIds.length });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
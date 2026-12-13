const express = require('express');
const router = express.Router();
const multer = require('multer');
const crypto = require('crypto');
const pool = require('../db/pool');
const { isAuth, isStudent } = require('../middleware/auth');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 25 * 1024 * 1024 }
});

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Upload a material
router.post('/upload', isAuth, upload.single('file'), async (req, res) => {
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

        const r = await pool.query(
            `INSERT INTO materials (course_id, user_id, original_filename, stored_filename, file_path, file_size, mime_type, file_hash, title, description, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'processing') RETURNING *`,
            [course_id, req.session.user.id, req.file.originalname, storedFilename, filePath, req.file.size, req.file.mimetype, fileHash, title || req.file.originalname, description || null]
        );

        const material = r.rows[0];

        await pool.query(
            'INSERT INTO document_processing_jobs (material_id, stage) VALUES ($1, $2)',
            [material.id, 'queued']
        );

        res.json({ success: true, material });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// List materials
router.get('/', isAuth, async (req, res) => {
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

// Get a single material with chunks and processing job
router.get('/:id', isAuth, async (req, res) => {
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

// Retry processing for a material
router.post('/:id/retry', isAuth, async (req, res) => {
    try {
        const material = await pool.query(
            `UPDATE materials SET status = 'processing', processing_error = NULL
             WHERE id = $1 AND user_id = $2 RETURNING *`,
            [req.params.id, req.session.user.id]
        );
        if (!material.rows[0]) return res.status(404).json({ error: 'Not found' });
        await pool.query(
            'INSERT INTO document_processing_jobs (material_id, stage) VALUES ($1, $2)',
            [req.params.id, 'queued']
        );
        res.json({ success: true, material: material.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Delete a material
router.delete('/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM materials WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
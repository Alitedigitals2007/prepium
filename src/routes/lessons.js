const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const { isAuth, isStudent } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// List lessons for the authenticated user
router.get('/', isAuth, async (req, res) => {
    try {
        const lessons = await pool.query(
            `SELECT l.*, t.title AS topic_title, c.code AS course_code
             FROM lessons l
             JOIN topics t ON l.topic_id = t.id
             JOIN courses c ON t.course_id = c.id
             WHERE c.user_id = $1 ORDER BY l.created_at DESC`,
            [req.session.user.id]
        );
        res.json({ lessons: lessons.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Get lesson for a topic
router.get('/topic/:topicId', isAuth, async (req, res) => {
    try {
        const topic = await pool.query(
            'SELECT t.* FROM topics t JOIN courses c ON t.course_id = c.id WHERE t.id = $1 AND c.user_id = $2',
            [req.params.topicId, req.session.user.id]
        );
        if (!topic.rows[0]) return res.status(403).json({ error: 'Topic not found' });

        const lesson = await pool.query('SELECT * FROM lessons WHERE topic_id = $1 ORDER BY version DESC LIMIT 1', [req.params.topicId]);
        if (!lesson.rows[0]) return res.status(404).json({ error: 'Lesson not generated yet' });

        const sources = await pool.query('SELECT * FROM lesson_sources WHERE lesson_id = $1', [lesson.rows[0].id]);
        res.json({ lesson: lesson.rows[0], sources: sources.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Generate lesson with AI
router.post('/topic/:topicId/generate', isAuth, rateLimit(12, 60000), async (req, res) => {
    try {
        const topic = await pool.query(
            'SELECT t.* FROM topics t JOIN courses c ON t.course_id = c.id WHERE t.id = $1 AND c.user_id = $2',
            [req.params.topicId, req.session.user.id]
        );
        if (!topic.rows[0]) return res.status(403).json({ error: 'Topic not found' });

        const { teaching_mode, material_ids } = req.body;
        const mode = teaching_mode || 'enhanced';

        let materials = [];
        if (material_ids && material_ids.length > 0) {
            const mats = await pool.query('SELECT * FROM materials WHERE id = ANY($1) AND user_id = $2', [material_ids, req.session.user.id]);
            materials = mats.rows;
        } else {
            const mats = await pool.query('SELECT * FROM materials WHERE course_id = $1 AND status = $2 AND user_id = $3', [topic.rows[0].course_id, 'ready', req.session.user.id]);
            materials = mats.rows;
        }

        if (materials.length === 0) return res.status(400).json({ error: 'No source materials available. Upload materials first.' });

        let context = '';
        const sourceRefs = [];
        for (const mat of materials) {
            const chunks = await pool.query('SELECT content, section_title, page_start, page_end FROM document_chunks WHERE material_id = $1 ORDER BY chunk_index LIMIT 50', [mat.id]);
            for (const chunk of chunks.rows) {
                context += `[Source: ${mat.original_filename}, Pages: ${chunk.page_start || '?'}-${chunk.page_end || '?'}, Section: ${chunk.section_title || 'N/A'}]\n${chunk.content}\n\n`;
                sourceRefs.push({ material_id: mat.id, pages: `${chunk.page_start || 1}-${chunk.page_end || '?'}`, section: chunk.section_title });
            }
        }

        const prompt = `You are an expert tutor. Create a comprehensive lesson for the topic "${topic.rows[0].title}"${topic.rows[0].description ? ` (${topic.rows[0].description})` : ''}. 

Teaching mode: ${mode === 'strict' ? 'STRICTLY FROM SOURCE MATERIALS' : 'ENHANCED LEARNING (use materials as foundation, add clarity and examples)'}

Requirements:
- Topic title and clear learning objectives
- Definitions and explanations
- Step-by-step breakdowns
- Equations and symbol explanations where relevant
- Worked examples
- Common mistakes and misconceptions
- Short recap / key points
- Suggested questions for self-checking
- Reference source materials clearly

Source materials:
${context}

Return JSON only with this structure:
{
  "title": "...",
  "content": "full lesson markdown/HTML",
  "teaching_mode": "${mode}",
  "learning_objectives": ["obj1", "obj2"],
  "key_points": ["point1", "point2"],
  "worked_examples": [{"title": "...", "steps": ["step1", "step2"], "solution": "..."}],
  "common_mistakes": ["mistake1", "mistake2"],
  "diagrams": [{"title": "...", "description": "..."}],
  "source_references": [...]
}`;

        const aiRes = await require('../services/ai').studyPromptJSON(prompt);
        if (aiRes.text.startsWith('AI error')) return res.json({ success: false, error: aiRes.text });

        let lessonData;
        try {
            lessonData = JSON.parse(aiRes.text.trim());
        } catch {
            return res.json({ success: false, error: 'Invalid AI response format' });
        }

        const r = await pool.query(
            `INSERT INTO lessons (topic_id, course_id, user_id, title, content, teaching_mode, learning_objectives, key_points, worked_examples, common_mistakes, diagrams, source_references, word_count, reading_time_minutes)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
            [
                req.params.topicId,
                topic.rows[0].course_id,
                req.session.user.id,
                lessonData.title || topic.rows[0].title,
                lessonData.content,
                mode,
                lessonData.learning_objectives || [],
                lessonData.key_points || [],
                lessonData.worked_examples || [],
                lessonData.common_mistakes || [],
                lessonData.diagrams || [],
                lessonData.source_references || sourceRefs,
                Math.round(lessonData.content.split(/\s+/).length),
                Math.ceil(lessonData.content.split(/\s+/).length / 200)
            ]
        );

        const lesson = r.rows[0];

        for (const src of sourceRefs) {
            await pool.query(
                'INSERT INTO lesson_sources (lesson_id, material_id, pages, confidence) VALUES ($1, $2, $3, $4)',
                [lesson.id, src.material_id, src.pages, 0.9]
            );
        }

        res.json({ success: true, lesson, sources: sourceRefs });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
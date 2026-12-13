const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const { isAuth, isStudent } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const ai = require('../services/ai');
const xpLib = require('../../lib/xp');

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// List flashcard decks
router.get('/flashcard-decks', isAuth, async (req, res) => {
    try {
        const { course_id, topic_id } = req.query;
        let query = 'SELECT d.*, COUNT(f.id) as card_count FROM flashcard_decks d LEFT JOIN flashcards f ON f.deck_id = d.id WHERE d.user_id = $1';
        const params = [req.session.user.id];
        if (course_id) { params.push(course_id); query += ` AND d.course_id = $${params.length}`; }
        if (topic_id) { params.push(topic_id); query += ` AND d.topic_id = $${params.length}`; }
        query += ' GROUP BY d.id ORDER BY d.created_at DESC';
        const decks = await pool.query(query, params);
        res.json({ decks: decks.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Create a flashcard deck
router.post('/flashcard-decks', isAuth, async (req, res) => {
    try {
        const { course_id, topic_id, name, description, source_type, source_material_id } = req.body;
        const r = await pool.query(
            `INSERT INTO flashcard_decks (user_id, course_id, topic_id, name, description, source_type, source_material_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
            [req.session.user.id, course_id || null, topic_id || null, name, description || '', source_type || 'manual', source_material_id || null]
        );
        res.json({ success: true, deck: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Get cards for a deck
router.get('/flashcard-decks/:id/cards', isAuth, async (req, res) => {
    try {
        const deck = await pool.query('SELECT * FROM flashcard_decks WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!deck.rows[0]) return res.status(404).json({ error: 'Not found' });

        const cards = await pool.query('SELECT * FROM flashcards WHERE deck_id = $1 ORDER BY created_at', [req.params.id]);
        res.json({ deck: deck.rows[0], cards: cards.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Add a card to a deck
router.post('/flashcard-decks/:id/cards', isAuth, async (req, res) => {
    try {
        const { front, back, hint, difficulty, tags } = req.body;
        const deck = await pool.query('SELECT * FROM flashcard_decks WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!deck.rows[0]) return res.status(404).json({ error: 'Deck not found' });

        const r = await pool.query(
            `INSERT INTO flashcards (deck_id, user_id, topic_id, front, back, hint, difficulty, tags, is_ai_generated)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false) RETURNING *`,
            [req.params.id, req.session.user.id, deck.rows[0].topic_id || null, front, back, hint || '', difficulty || 'medium', tags || []]
        );

        await pool.query('UPDATE flashcard_decks SET card_count = card_count + 1 WHERE id = $1', [req.params.id]);
        res.json({ success: true, card: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Delete a flashcard deck
router.delete('/flashcard-decks/:id', isAuth, async (req, res) => {
    try {
        const r = await pool.query('DELETE FROM flashcard_decks WHERE id = $1 AND user_id = $2 RETURNING id', [req.params.id, req.session.user.id]);
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// AI generate flashcards
router.post('/flashcard-decks/:id/generate', isAuth, rateLimit(12, 60000), async (req, res) => {
    try {
        const { count, material_ids, difficulty } = req.body;
        const deck = await pool.query('SELECT * FROM flashcard_decks WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        if (!deck.rows[0]) return res.status(404).json({ error: 'Deck not found' });

        let materials = [];
        if (material_ids && material_ids.length > 0) {
            const mats = await pool.query('SELECT * FROM materials WHERE id = ANY($1) AND user_id = $2', [material_ids, req.session.user.id]);
            materials = mats.rows;
        } else if (deck.rows[0].source_material_id) {
            const mat = await pool.query('SELECT * FROM materials WHERE id = $1 AND user_id = $2', [deck.rows[0].source_material_id, req.session.user.id]);
            if (mat.rows[0]) materials = [mat.rows[0]];
        } else {
            const mats = await pool.query('SELECT * FROM materials WHERE course_id = $1 AND status = $2 AND user_id = $3', [deck.rows[0].course_id, 'ready', req.session.user.id]);
            materials = mats.rows;
        }

        let context = '';
        if (materials.length === 0) {
            // Fall back to topic-based generation when no source material is ready.
            const topic = String(req.body.topic || deck.rows[0].name || '').trim();
            if (!topic) return res.status(400).json({ error: 'No source materials available. Upload a material or provide a topic.' });
            context = 'Generate flashcards covering the topic: ' + topic;
        } else {
            for (const mat of materials) {
                const chunks = await pool.query('SELECT content FROM document_chunks WHERE material_id = $1 ORDER BY chunk_index LIMIT 30', [mat.id]);
                context += chunks.rows.map(c => c.content).join('\n\n');
            }
        }

        const targetCount = Math.min(count || 20, 50);
        const prompt = `Generate ${targetCount} flashcards from the provided source material.

Requirements:
- Each card: clear question/term on front, concise answer on back
- Difficulty: ${difficulty || 'mixed'}
- Focus on key concepts, definitions, formulas, and important facts
- Front should be a question or term, back should be the answer/explanation
- Keep answers concise but complete

Source material:
${context}

Return JSON array:
[{"front": "...", "back": "...", "hint": "...", "difficulty": "medium", "tags": ["tag1"]}, ...]`;

        const aiRes = await require('../services/ai').studyPromptJSON(prompt);
        if (aiRes.text.startsWith('AI error')) return res.json({ success: false, error: aiRes.text });

        let cards = [];
        try {
            const parsed = JSON.parse(aiRes.text.trim());
            if (Array.isArray(parsed)) cards = parsed;
            else if (parsed && typeof parsed === 'object') {
                cards = parsed.items || parsed.cards || parsed.flashcards || Object.values(parsed).find(v => Array.isArray(v)) || [];
            }
        } catch {
            return res.json({ success: false, error: 'Invalid AI response format' });
        }
        if (!Array.isArray(cards) || cards.length === 0) return res.json({ success: false, error: 'AI returned no flashcards. Please try again.' });

        const results = [];
        for (const card of cards.slice(0, targetCount)) {
            const r = await pool.query(
                `INSERT INTO flashcards (deck_id, user_id, topic_id, front, back, hint, difficulty, tags, is_ai_generated)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true) RETURNING *`,
                [deck.rows[0].id, req.session.user.id, deck.rows[0].topic_id || null, card.front, card.back, card.hint || '', card.difficulty || 'medium', card.tags || []]
            );
            results.push(r.rows[0]);
        }

        await pool.query('UPDATE flashcard_decks SET card_count = card_count + $1 WHERE id = $2', [results.length, deck.rows[0].id]);
        res.json({ success: true, generated: results.length, cards: results });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// SM-2 flashcard review
router.post('/flashcards/review', isAuth, async (req, res) => {
    try {
        const { flashcard_id, rating, deck_id } = req.body;
        const card = await pool.query('SELECT f.*, d.id as deck_id FROM flashcards f JOIN flashcard_decks d ON f.deck_id = d.id WHERE f.id = $1 AND f.user_id = $2', [flashcard_id, req.session.user.id]);
        if (!card.rows[0]) return res.status(404).json({ error: 'Card not found' });

        let ease_factor = card.rows[0].ease_factor == null ? 2.5 : parseFloat(card.rows[0].ease_factor);
        let interval_days = card.rows[0].interval_days || 0;
        let lapses = card.rows[0].lapses || 0;

        if (rating === 0) {
            interval_days = 0;
            ease_factor = Math.max(1.3, ease_factor - 0.2);
            lapses++;
        } else if (rating === 1) {
            if (interval_days === 0) interval_days = 1;
            else if (interval_days === 1) interval_days = 3;
            else interval_days = Math.round(interval_days * 1.2);
            ease_factor = Math.max(1.3, ease_factor - 0.15);
        } else if (rating === 2) {
            if (interval_days === 0) interval_days = 1;
            else if (interval_days === 1) interval_days = 6;
            else interval_days = Math.round(interval_days * ease_factor);
            ease_factor = Math.min(2.5, ease_factor + 0.1);
        } else if (rating === 3) {
            if (interval_days === 0) interval_days = 1;
            else if (interval_days === 1) interval_days = 6;
            else interval_days = Math.round(interval_days * ease_factor * 1.3);
            ease_factor = Math.min(2.5, ease_factor + 0.15);
        }

        const nextReview = new Date();
        nextReview.setDate(nextReview.getDate() + interval_days);

        await pool.query(
            `INSERT INTO flashcard_reviews (flashcard_id, user_id, deck_id, rating, ease_factor, interval_days, next_review_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [flashcard_id, req.session.user.id, deck_id || card.rows[0].deck_id, rating, ease_factor, interval_days, nextReview]
        );

        await pool.query(
            `UPDATE flashcards SET ease_factor = $1, interval_days = $2, next_review_at = $3, lapses = $4 WHERE id = $5`,
            [ease_factor, interval_days, nextReview, lapses, flashcard_id]
        );

        await xpLib.awardXP(pool, req.session.user.id, 2, 'flashcard', `review_${flashcard_id}`, `Flashcard review`);

        res.json({ success: true, next_review_at: nextReview, interval_days, ease_factor });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Get due flashcards
router.get('/flashcards/due', isAuth, async (req, res) => {
    try {
        const { deck_id, limit } = req.query;
        let query = `
            SELECT f.*
            FROM flashcards f
            WHERE f.user_id = $1 AND (f.next_review_at IS NULL OR f.next_review_at <= NOW())
        `;
        const params = [req.session.user.id];
        if (deck_id) { params.push(deck_id); query += ` AND f.deck_id = $${params.length}`; }
        query += ` ORDER BY f.next_review_at ASC NULLS FIRST, f.created_at ASC LIMIT ${parseInt(limit) || 20}`;

        const due = await pool.query(query, params);
        res.json({ due: due.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
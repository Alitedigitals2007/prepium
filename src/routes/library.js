const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const { isAuth, isStudent } = require('../middleware/auth');

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// List library items
router.get('/', isAuth, async (req, res) => {
    try {
        const { item_type, limit, offset } = req.query;
        let query = 'SELECT * FROM library_items WHERE user_id = $1';
        const params = [req.session.user.id];
        if (item_type) { params.push(item_type); query += ` AND item_type = $${params.length}`; }
        query += ` ORDER BY created_at DESC LIMIT ${parseInt(limit) || 50} OFFSET ${parseInt(offset) || 0}`;
        const items = await pool.query(query, params);
        res.json({ items: items.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Add item to library
router.post('/', isAuth, async (req, res) => {
    try {
        const { item_type, source_id, title, description, tags } = req.body;
        const r = await pool.query(
            'INSERT INTO library_items (user_id, item_type, source_id, title, description, tags) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
            [req.session.user.id, item_type, source_id, title || '', description || '', tags || []]
        );
        res.json({ success: true, item: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Remove from library
router.delete('/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM library_items WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Toggle favorite
router.post('/:id/favorite', isAuth, async (req, res) => {
    try {
        const { is_favorite } = req.body;
        const r = await pool.query('UPDATE library_items SET is_favorite = $1 WHERE id = $2 AND user_id = $3 RETURNING *', [is_favorite, req.params.id, req.session.user.id]);
        if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
        res.json({ success: true, item: r.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
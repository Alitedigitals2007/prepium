const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const rateLimit = require('../middleware/rateLimit');
const pool = require('../db/pool');

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// GET: Signup page
router.get('/signup', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM universities ORDER BY name ASC');
        res.render('signup', { universities: result.rows });
    } catch (err) {
        console.error("Error loading schools:", err);
        res.render('signup', { universities: [] });
    }
});

// POST: Create account
router.post('/auth/signup', rateLimit(5, 60000), async (req, res) => {
    const { fullname, email, password, university_id } = req.body;

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const uniId = university_id ? parseInt(university_id, 10) || null : null;

        await pool.query(
            'INSERT INTO users (fullname, email, password, university_id, has_paid) VALUES ($1, $2, $3, $4, $5)',
            [fullname, email.toLowerCase(), hashedPassword, uniId, true]
        );

        res.redirect('/login?msg=Account created! You now have full access.');
    } catch (err) {
        console.error("Signup Error:", err);
        res.redirect('/signup?error=Error creating account.');
    }
});

// GET: Login page
router.get('/login', async (req, res) => {
    try {
        const r = await pool.query(`SELECT value FROM app_config WHERE key = 'login_notice'`);
        let notice = null;
        if (r.rows.length) {
            const parsed = JSON.parse(r.rows[0].value);
            if (parsed && parsed.message) notice = { message: parsed.message, link: parsed.link || '', label: parsed.label || 'Read More' };
        }
        res.render('login', { error: null, notice });
    } catch (e) {
        res.render('login', { error: null, notice: null });
    }
});

// POST: Login handler
router.post('/auth/login', rateLimit(10, 60000), async (req, res) => {
    const { email, password } = req.body;
    const isAjax = req.xhr || (req.headers.accept && req.headers.accept.includes('json'));

    try {
        const result = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
        const user = result.rows[0];

        if (!user) {
            if (isAjax) return res.status(401).json({ success: false, message: 'Invalid email or password' });
            return res.render('login', { error: 'Invalid email or password', notice: null });
        }

        const bcrypt = require('bcryptjs');
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            if (isAjax) return res.status(401).json({ success: false, message: 'Invalid email or password' });
            return res.render('login', { error: 'Invalid email or password', notice: null });
        }

        if (!user.is_active) {
            if (isAjax) return res.status(403).json({ success: false, message: 'Account is deactivated' });
            return res.render('login', { error: 'Account is deactivated', notice: null });
        }

        req.session.user = {
            id: user.id,
            fullname: user.fullname,
            email: user.email,
            university_id: user.university_id,
            is_admin: !!user.is_admin,
            has_paid: true
        };

        // Update last login
        await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);

        if (isAjax) return res.json({ success: true, redirect: user.is_admin ? '/admin/dashboard' : '/dashboard' });
        return res.redirect(user.is_admin ? '/admin/dashboard' : '/dashboard');
    } catch (err) {
        console.error("Critical Login Error:", err);
        if (isAjax) return res.status(500).json({ success: false, message: "A server error occurred. Please try again." });
        return res.render('login', { error: "A server error occurred. Please try again.", notice: null });
    }
});

// GET: Logout
router.get('/logout', (req, res) => {
    req.session.destroy(() => {
        res.redirect('/login?msg=Logged out successfully');
    });
});

// GET: Forgot password page
router.get('/forgot-password', (req, res) => {
    res.render('forgot-password', { error: null });
});

// POST: Forgot password
router.post('/forgot-password', rateLimit(3, 3600000), async (req, res) => {
    const { email } = req.body;
    try {
        const result = await pool.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
        if (result.rows.length === 0) {
            return res.render('forgot-password', { error: 'If this email exists, a reset link has been sent.' });
        }
        // TODO: Send reset email
        res.render('forgot-password', { error: 'If this email exists, a reset link has been sent.' });
    } catch (err) {
        console.error('Forgot password error:', err);
        res.render('forgot-password', { error: 'Something went wrong. Please try again.' });
    }
});

// GET: Reset password page
router.get('/reset-password', (req, res) => {
    res.render('reset-password', { error: null, token: req.query.token });
});

// POST: Reset password
router.post('/reset-password', async (req, res) => {
    // Implementation here
    res.redirect('/login?msg=Password reset successful');
});

module.exports = router;
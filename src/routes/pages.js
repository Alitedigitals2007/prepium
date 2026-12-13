'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const pool = require('../db/pool');
const { isAuth, isAdmin } = require('../middleware/auth');

const router = express.Router();
const avatarUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 1.5 * 1024 * 1024 }
});

function pageError(res, err) {
    console.error('[pages]', err && err.message ? err.message : err);
    res.status(500).send('Something went wrong. Please try again.');
}

async function loadUser(id) {
    const r = await pool.query(
        `SELECT u.*, un.name AS university_name
         FROM users u LEFT JOIN universities un ON un.id = u.university_id
         WHERE u.id = $1`,
        [id]
    );
    return r.rows[0] || null;
}

function notifPrefs(row) {
    return {
        in_app_enabled: row ? row.in_app_enabled !== false : true,
        push_enabled: row ? row.push_enabled !== false : true,
        email_enabled: row ? row.email_enabled === true : false,
        quiet_hours_start: row ? row.quiet_hours_start : null,
        quiet_hours_end: row ? row.quiet_hours_end : null,
        timezone: row && row.timezone ? row.timezone : 'Africa/Lagos'
    };
}

// ==================== Study pages ====================

router.get('/materials', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const status = req.query.status || '';
        const [materials, courses] = await Promise.all([
            pool.query('SELECT * FROM materials WHERE user_id = $1 ORDER BY uploaded_at DESC', [uid]),
            pool.query('SELECT id, code, title FROM courses WHERE user_id = $1 ORDER BY code', [uid])
        ]);
        await res.render('study-materials', { user: req.session.user, materials: materials.rows, courses: courses.rows, status });
    } catch (err) { pageError(res, err); }
});

router.get('/topics', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const [topics, courses, materials] = await Promise.all([
            pool.query(
                `SELECT t.* FROM topics t JOIN courses c ON t.course_id = c.id
                 WHERE c.user_id = $1 ORDER BY c.code, t.sort_order`, [uid]
            ),
            pool.query('SELECT id, code, title FROM courses WHERE user_id = $1 ORDER BY code', [uid]),
            pool.query("SELECT id, title, status FROM materials WHERE user_id = $1 ORDER BY uploaded_at DESC", [uid])
        ]);
        await res.render('study-topics', { user: req.session.user, topics: topics.rows, subtopics: [], courses: courses.rows, materials: materials.rows });
    } catch (err) { pageError(res, err); }
});

router.get('/scanner', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const [papers, courses] = await Promise.all([
            pool.query('SELECT * FROM scanned_papers WHERE user_id = $1 ORDER BY created_at DESC', [uid]),
            pool.query('SELECT id, code, title FROM courses WHERE user_id = $1 ORDER BY code', [uid])
        ]);
        let selectedPaper = null;
        let scannedQuestions = [];
        const paperId = parseInt(req.query.paper, 10);
        if (paperId) {
            const p = await pool.query('SELECT * FROM scanned_papers WHERE id = $1 AND user_id = $2', [paperId, uid]);
            selectedPaper = p.rows[0] || null;
            if (selectedPaper) {
                const q = await pool.query('SELECT * FROM scanned_questions WHERE paper_id = $1 ORDER BY question_number, id', [paperId]);
                scannedQuestions = q.rows;
            }
        }
        await res.render('scanner', {
            user: req.session.user,
            scannedPapers: papers.rows,
            scannedQuestions,
            selectedPaper,
            courses: courses.rows
        });
    } catch (err) { pageError(res, err); }
});

router.get('/library/personal', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const itemType = (req.query.type || '').toString();
        const searchQuery = (req.query.q || '').toString().trim();
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const perPage = 24;
        const params = [uid];
        let where = 'WHERE user_id = $1';
        if (itemType) { params.push(itemType); where += ` AND item_type = $${params.length}`; }
        if (searchQuery) { params.push('%' + searchQuery + '%'); where += ` AND (title ILIKE $${params.length} OR description ILIKE $${params.length})`; }

        const [items, count] = await Promise.all([
            pool.query(`SELECT * FROM library_items ${where} ORDER BY created_at DESC LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`, params),
            pool.query(`SELECT COUNT(*) FROM library_items ${where}`, params)
        ]);
        const total = parseInt(count.rows[0].count, 10) || 0;
        await res.render('library', {
            user: req.session.user,
            items: items.rows,
            itemType,
            searchQuery,
            nextPage: page * perPage < total ? page + 1 : null
        });
    } catch (err) { pageError(res, err); }
});

// The new flashcards list page
router.get('/study/flashcards', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const [decks, courses, materials, topics] = await Promise.all([
            pool.query('SELECT * FROM flashcard_decks WHERE user_id = $1 ORDER BY updated_at DESC', [uid]),
            pool.query('SELECT id, code, title FROM courses WHERE user_id = $1 ORDER BY code', [uid]),
            pool.query("SELECT id, title, status FROM materials WHERE user_id = $1 ORDER BY uploaded_at DESC", [uid]),
            pool.query('SELECT * FROM topics WHERE is_approved = true ORDER BY title', [])
        ]);
        const cardStats = await pool.query(
            `SELECT COUNT(*) AS total,
                    0 AS due,
                    0 AS mastered
             FROM flashcards WHERE deck_id = ANY($1::int[])`,
            [decks.rows.map(d => d.id)]
        );
        const s = cardStats.rows[0] || {};
        const selectedCourse = req.query.course_id || '';
        await res.render('study-flashcards', {
            user: req.session.user,
            decks: decks.rows,
            totalCards: parseInt(s.total, 10) || 0,
            dueCount: parseInt(s.due, 10) || 0,
            masteredCount: parseInt(s.mastered, 10) || 0,
            courses: courses.rows,
            materials: materials.rows,
            topics: topics.rows,
            selectedCourse
        });
    } catch (err) { pageError(res, err); }
});

router.get('/study/quizzes', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const [quizzes, banks, scannedPapers, courses, materials] = await Promise.all([
            pool.query('SELECT * FROM quizzes WHERE user_id = $1 ORDER BY created_at DESC', [uid]),
            pool.query('SELECT * FROM question_banks WHERE user_id = $1 ORDER BY created_at DESC', [uid]),
            pool.query('SELECT * FROM scanned_papers WHERE user_id = $1 ORDER BY created_at DESC', [uid]),
            pool.query('SELECT id, code, title FROM courses WHERE user_id = $1 ORDER BY code', [uid]),
            pool.query("SELECT id, title, status FROM materials WHERE user_id = $1 ORDER BY uploaded_at DESC", [uid])
        ]);
        const quizType = req.query.type || '';
        await res.render('study-quiz', {
            user: req.session.user,
            quizzes: quizzes.rows,
            banks: banks.rows,
            scannedPapers: scannedPapers.rows,
            questions: [],
            courses: courses.rows,
            materials: materials.rows,
            quizType
        });
    } catch (err) { pageError(res, err); }
});


// Call History
router.get('/call-history', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const callType = (req.query.type || '').toString();
        const callStatus = (req.query.status || '').toString();
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const perPage = 20;
        const params = [uid];
        let where = 'WHERE (caller_id = $1 OR callee_id = $1)';
        if (callType) { params.push(callType); where += ` AND call_type = ${params.length}`; }
        if (callStatus) { params.push(callStatus); where += ` AND status = ${params.length}`; }

        const [calls, count] = await Promise.all([
            pool.query(`
                SELECT ch.*, 
                       CASE WHEN ch.caller_id = $1 THEN ch.callee_id ELSE ch.caller_id END AS other_id,
                       CASE WHEN ch.caller_id = $1 THEN 'outgoing' ELSE 'incoming' END AS direction
                FROM call_history ch
                ${where}
                ORDER BY ch.started_at DESC NULLS LAST
                LIMIT ${perPage} OFFSET ${(page - 1) * perPage}
            `, params),
            pool.query(`SELECT COUNT(*) FROM call_history ${where}`, params)
        ]);
        const total = parseInt(count.rows[0].count, 10) || 0;
        // Fetch other user names
        const otherIds = [...new Set(calls.rows.map(c => c.other_id).filter(Boolean))];
        let nameMap = {};
        if (otherIds.length) {
            const users = await pool.query('SELECT id, fullname FROM users WHERE id = ANY($1)', [otherIds]);
            nameMap = Object.fromEntries(users.rows.map(u => [u.id, u.fullname]));
        }
        const callsWithNames = calls.rows.map(c => ({
            ...c,
            other_name: nameMap[c.other_id] || 'Unknown',
            direction: c.caller_id === uid ? 'outgoing' : 'incoming'
        }));
        res.render('call-history', {
            user: req.session.user,
            calls: callsWithNames,
            callType,
            callStatus,
            nextPage: page * perPage < total ? page + 1 : null
        });
    } catch (err) { pageError(res, err); }
});

// ==================== Settings ====================

router.get('/settings', isAuth, (req, res) => res.redirect('/settings/profile'));

router.get('/settings/profile', isAuth, async (req, res) => {
    try {
        const [user, universities] = await Promise.all([
            loadUser(req.session.user.id),
            pool.query('SELECT id, name FROM universities WHERE is_active IS NOT FALSE ORDER BY name')
        ]);
        await res.render('settings/profile', { user: user || req.session.user, universities: universities.rows });
    } catch (err) { pageError(res, err); }
});

router.post('/settings/profile', isAuth, avatarUpload.single('avatar'), async (req, res) => {
    try {
        const uid = req.session.user.id;
        const { fullname, email, bio, date_of_birth, gender } = req.body;
        const existing = await pool.query('SELECT email FROM users WHERE id = $1', [uid]);
        if (email && email.toLowerCase() !== String(existing.rows[0].email).toLowerCase()) {
            const taken = await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2', [email, uid]);
            if (taken.rows[0]) return res.redirect('/settings/profile?msg=' + encodeURIComponent('That email is already in use'));
        }
        let avatarUrl = null;
        if (req.file) {
            avatarUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
        }
        await pool.query(
            `UPDATE users SET fullname = COALESCE($1, fullname), email = COALESCE($2, email),
                    bio = $3, date_of_birth = $4, gender = $5,
                    avatar_url = COALESCE($6, avatar_url), updated_at = NOW()
             WHERE id = $7`,
            [fullname || null, email ? email.toLowerCase() : null, bio || null,
                date_of_birth || null, gender || null, avatarUrl, uid]
        );
        req.session.user.fullname = fullname || req.session.user.fullname;
        if (email) req.session.user.email = email.toLowerCase();
        res.redirect('/settings/profile?msg=' + encodeURIComponent('Profile updated'));
    } catch (err) { pageError(res, err); }
});

router.post('/settings/profile/university', isAuth, async (req, res) => {
    try {
        const { university_id, faculty_id, department_id, level, matric_number } = req.body;
        await pool.query(
            `UPDATE users SET university_id = $1, faculty_id = $2, department_id = $3,
                    level = $4, matric_number = $5, updated_at = NOW() WHERE id = $6`,
            [university_id || null, faculty_id || null, department_id || null,
                level || null, matric_number || null, req.session.user.id]
        );
        req.session.user.university_id = university_id || null;
        res.redirect('/settings/profile?msg=' + encodeURIComponent('Academic information saved'));
    } catch (err) { pageError(res, err); }
});

router.post('/settings/profile/delete', isAuth, async (req, res) => {
    try {
        await pool.query(
            `UPDATE users SET is_active = false, deleted_at = NOW(), email = CONCAT('deleted-', id, '@prepium.local') WHERE id = $1`,
            [req.session.user.id]
        );
        req.session.destroy(() => res.redirect('/'));
    } catch (err) { pageError(res, err); }
});

router.get('/settings/security', isAuth, async (req, res) => {
    try {
        const user = await loadUser(req.session.user.id);
        await res.render('settings/security', { user: user || req.session.user });
    } catch (err) { pageError(res, err); }
});

router.post('/settings/security/password', isAuth, async (req, res) => {
    try {
        const { current_password, new_password, confirm_password } = req.body;
        if (!new_password || new_password.length < 8 || new_password !== confirm_password) {
            return res.redirect('/settings/security?msg=' + encodeURIComponent('Passwords do not match or are too short'));
        }
        const r = await pool.query('SELECT password FROM users WHERE id = $1', [req.session.user.id]);
        const ok = await bcrypt.compare(current_password || '', r.rows[0].password || '');
        if (!ok) return res.redirect('/settings/security?msg=' + encodeURIComponent('Current password is incorrect'));
        const hash = await bcrypt.hash(new_password, 10);
        await pool.query('UPDATE users SET password = $1, updated_at = NOW() WHERE id = $2', [hash, req.session.user.id]);
        res.redirect('/settings/security?msg=' + encodeURIComponent('Password updated'));
    } catch (err) { pageError(res, err); }
});

router.post('/settings/security/2fa', isAuth, async (req, res) => {
    try {
        const enable = req.body.action === 'enable';
        await pool.query('UPDATE users SET two_factor_enabled = $1, updated_at = NOW() WHERE id = $2', [enable, req.session.user.id]);
        res.redirect('/settings/security?msg=' + encodeURIComponent(enable ? 'Two-factor authentication enabled' : 'Two-factor authentication disabled'));
    } catch (err) { pageError(res, err); }
});

router.post('/settings/security/regenerate-recovery', isAuth, (req, res) => {
    res.redirect('/settings/security?msg=' + encodeURIComponent('Recovery codes are not enabled for this account'));
});

router.post('/settings/security/sessions', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const rows = await pool.query('SELECT sid FROM user_sessions');
        for (const row of rows.rows) {
            if (row.sid === req.sessionID) continue;
            try {
                const sess = typeof row.sess === 'string' ? JSON.parse(row.sess) : row.sess;
                if (sess && sess.user && Number(sess.user.id) === Number(uid)) {
                    await pool.query('DELETE FROM user_sessions WHERE sid = $1', [row.sid]);
                }
            } catch (_) { /* ignore malformed session */ }
        }
        res.redirect('/settings/security?msg=' + encodeURIComponent('Other sessions ended'));
    } catch (err) { pageError(res, err); }
});

router.get('/settings/devices', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const devices = await pool.query('SELECT * FROM user_devices WHERE user_id = $1 ORDER BY last_seen_at DESC NULLS LAST', [uid]);
        const sessions = [];
        const rows = await pool.query('SELECT sid, sess, expire FROM user_sessions');
        for (const row of rows.rows) {
            try {
                const sess = typeof row.sess === 'string' ? JSON.parse(row.sess) : row.sess;
                if (!sess || !sess.user || Number(sess.user.id) !== Number(uid)) continue;
                sessions.push({
                    id: row.sid,
                    user_agent: sess.user_agent || null,
                    is_current: row.sid === req.sessionID,
                    created_at: new Date(new Date(row.expire).getTime() - 24 * 60 * 60 * 1000),
                    last_activity_at: sess.last_activity || null,
                    ip_address: sess.ip_address || null,
                    location_city: null,
                    location_country: null
                });
            } catch (_) { /* ignore malformed session */ }
        }
        await res.render('settings/devices', { user: req.session.user, devices: devices.rows, sessions });
    } catch (err) { pageError(res, err); }
});

router.post('/settings/devices/trust/:id', isAuth, async (req, res) => {
    try {
        await pool.query('UPDATE user_devices SET is_trusted = true WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.redirect('/settings/devices');
    } catch (err) { pageError(res, err); }
});

router.post('/settings/devices/revoke/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM user_devices WHERE id = $1 AND user_id = $2', [req.params.id, req.session.user.id]);
        res.redirect('/settings/devices');
    } catch (err) { pageError(res, err); }
});

router.post('/settings/sessions/revoke/:sid', isAuth, async (req, res) => {
    try {
        if (req.params.sid !== req.sessionID) {
            await pool.query('DELETE FROM user_sessions WHERE sid = $1', [req.params.sid]);
        }
        res.redirect('/settings/devices');
    } catch (err) { pageError(res, err); }
});

router.post('/settings/sessions/revoke-all', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const rows = await pool.query('SELECT sid, sess FROM user_sessions');
        for (const row of rows.rows) {
            if (row.sid === req.sessionID) continue;
            try {
                const sess = typeof row.sess === 'string' ? JSON.parse(row.sess) : row.sess;
                if (sess && sess.user && Number(sess.user.id) === Number(uid)) {
                    await pool.query('DELETE FROM user_sessions WHERE sid = $1', [row.sid]);
                }
            } catch (_) { /* ignore */ }
        }
        res.redirect('/settings/devices');
    } catch (err) { pageError(res, err); }
});

router.get('/settings/notifications', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const [cats, prefRes] = await Promise.all([
            pool.query('SELECT * FROM notification_categories ORDER BY sort_order, id'),
            pool.query('SELECT * FROM notification_preferences WHERE user_id = $1', [uid])
        ]);
        const rows = prefRes.rows || [];
        const byCategory = new Map();
        const legacy = rows.length && Object.prototype.hasOwnProperty.call(rows[0], 'category_id');
        rows.forEach(r => { if (r.category_id) byCategory.set(Number(r.category_id), r); });
        const fallback = rows.find(r => !r.category_id) || null;
        const categories = cats.rows.map(cat => ({
            ...cat,
            prefs: notifPrefs(legacy ? byCategory.get(Number(cat.id)) : fallback)
        }));
        await res.render('settings/notifications', { user: req.session.user, categories });
    } catch (err) { pageError(res, err); }
});

router.post('/settings/notifications', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const cats = await pool.query('SELECT id FROM notification_categories ORDER BY id');
        const prefRes = await pool.query('SELECT * FROM notification_preferences WHERE user_id = $1', [uid]);
        const legacy = prefRes.rows.length && !Object.prototype.hasOwnProperty.call(prefRes.rows[0], 'category_id');
        if (legacy) {
            const inApp = cats.rows.some(c => req.body[`cat_${c.id}_in_app`] === 'on');
            const push = cats.rows.some(c => req.body[`cat_${c.id}_push`] === 'on');
            const email = cats.rows.some(c => req.body[`cat_${c.id}_email`] === 'on');
            if (prefRes.rows[0]) {
                await pool.query(
                    'UPDATE notification_preferences SET email_enabled = $1, push_enabled = $2, community_updates = $3, updated_at = NOW() WHERE user_id = $4',
                    [email, push, inApp, uid]
                );
            } else {
                await pool.query(
                    'INSERT INTO notification_preferences (user_id, email_enabled, push_enabled, community_updates) VALUES ($1, $2, $3, $4)',
                    [uid, email, push, inApp]
                );
            }
        } else {
            for (const c of cats.rows) {
                const inApp = req.body[`cat_${c.id}_in_app`] === 'on';
                const push = req.body[`cat_${c.id}_push`] === 'on';
                const email = req.body[`cat_${c.id}_email`] === 'on';
                const quietStart = req.body[`cat_${c.id}_quiet_start`] || null;
                const quietEnd = req.body[`cat_${c.id}_quiet_end`] || null;
                const timezone = req.body[`cat_${c.id}_timezone`] || 'Africa/Lagos';
                await pool.query(
                    `INSERT INTO notification_preferences
                        (user_id, category_id, in_app_enabled, push_enabled, email_enabled, quiet_hours_start, quiet_hours_end, timezone, updated_at)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
                     ON CONFLICT (user_id, category_id) DO UPDATE SET
                        in_app_enabled = EXCLUDED.in_app_enabled,
                        push_enabled = EXCLUDED.push_enabled,
                        email_enabled = EXCLUDED.email_enabled,
                        quiet_hours_start = EXCLUDED.quiet_hours_start,
                        quiet_hours_end = EXCLUDED.quiet_hours_end,
                        timezone = EXCLUDED.timezone,
                        updated_at = NOW()`,
                    [uid, c.id, inApp, push, email, quietStart, quietEnd, timezone]
                );
            }
        }
        res.redirect('/settings/notifications?msg=' + encodeURIComponent('Notification preferences saved'));
    } catch (err) { pageError(res, err); }
});

router.get('/settings/privacy', isAuth, async (req, res) => {
    try {
        const user = await loadUser(req.session.user.id);
        await res.render('settings/privacy', { user: user || req.session.user });
    } catch (err) { pageError(res, err); }
});

function boolOn(v) { return v === 'on' || v === 'true'; }

router.post('/settings/privacy/profile', isAuth, async (req, res) => {
    try {
        await pool.query(
            `UPDATE users SET profile_public = $1, show_university = $2, show_faculty = $3,
                    show_department = $4, show_level = $5, show_activity = $6, updated_at = NOW()
             WHERE id = $7`,
            [boolOn(req.body.profile_public), boolOn(req.body.show_university), boolOn(req.body.show_faculty),
                boolOn(req.body.show_department), boolOn(req.body.show_level), boolOn(req.body.show_activity), req.session.user.id]
        );
        res.redirect('/settings/privacy?msg=' + encodeURIComponent('Privacy settings saved'));
    } catch (err) { pageError(res, err); }
});

router.post('/settings/privacy/community', isAuth, async (req, res) => {
    try {
        await pool.query(
            `UPDATE users SET feed_public = $1, status_public = $2, forum_public = $3,
                    allow_mentions = $4, updated_at = NOW() WHERE id = $5`,
            [boolOn(req.body.feed_public), boolOn(req.body.status_public), boolOn(req.body.forum_public),
                boolOn(req.body.allow_mentions), req.session.user.id]
        );
        res.redirect('/settings/privacy?msg=' + encodeURIComponent('Community privacy saved'));
    } catch (err) { pageError(res, err); }
});

router.post('/settings/privacy/data', isAuth, async (req, res) => {
    try {
        await pool.query(
            'UPDATE users SET analytics_opt_out = $1, personalization_opt_out = $2, updated_at = NOW() WHERE id = $3',
            [boolOn(req.body.analytics_opt_out), boolOn(req.body.personalization_opt_out), req.session.user.id]
        );
        res.redirect('/settings/privacy?msg=' + encodeURIComponent('Data preferences saved'));
    } catch (err) { pageError(res, err); }
});

router.post('/settings/privacy/export', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const [user, courses, materials, quizzes, decks] = await Promise.all([
            loadUser(uid),
            pool.query('SELECT * FROM courses WHERE user_id = $1', [uid]),
            pool.query('SELECT * FROM materials WHERE user_id = $1', [uid]),
            pool.query('SELECT * FROM quizzes WHERE user_id = $1', [uid]),
            pool.query('SELECT * FROM flashcard_decks WHERE user_id = $1', [uid])
        ]);
        if (user) delete user.password;
        res.setHeader('Content-Disposition', 'attachment; filename="prepium-data.json"');
        res.json({ exported_at: new Date().toISOString(), user, courses: courses.rows, materials: materials.rows, quizzes: quizzes.rows, flashcard_decks: decks.rows });
    } catch (err) { pageError(res, err); }
});

router.post('/settings/privacy/delete', isAuth, async (req, res) => {
    try {
        if ((req.body.delete_confirmation || '').trim().toUpperCase() !== 'DELETE') {
            return res.redirect('/settings/privacy?msg=' + encodeURIComponent('Type DELETE to confirm'));
        }
        await pool.query(
            `UPDATE users SET is_active = false, deleted_at = NOW(), email = CONCAT('deleted-', id, '@prepium.local') WHERE id = $1`,
            [req.session.user.id]
        );
        req.session.destroy(() => res.redirect('/'));
    } catch (err) { pageError(res, err); }
});

// ==================== Admin: academic structure ====================

router.get('/admin/universities/:id/faculties', isAdmin, async (req, res) => {
    try {
        const [uni, faculties] = await Promise.all([
            pool.query('SELECT * FROM universities WHERE id = $1', [req.params.id]),
            pool.query('SELECT * FROM faculties WHERE university_id = $1 ORDER BY sort_order, name', [req.params.id])
        ]);
        if (!uni.rows[0]) return res.status(404).send('University not found');
        await res.render('admin/faculties', { user: req.session.user, university: uni.rows[0], faculties: faculties.rows });
    } catch (err) { pageError(res, err); }
});

router.post('/admin/faculties/add', isAdmin, async (req, res) => {
    try {
        const { university_id, name, slug, code, description, sort_order } = req.body;
        await pool.query(
            'INSERT INTO faculties (university_id, name, slug, code, description, sort_order) VALUES ($1, $2, $3, $4, $5, $6)',
            [university_id, name, slug, code || null, description || null, parseInt(sort_order, 10) || 0]
        );
        res.redirect(`/admin/universities/${university_id}/faculties`);
    } catch (err) { pageError(res, err); }
});

router.post('/admin/faculties/edit', isAdmin, async (req, res) => {
    try {
        const { id, university_id, name, slug, code, description, sort_order, is_active } = req.body;
        await pool.query(
            `UPDATE faculties SET name = $1, slug = $2, code = $3, description = $4,
                    sort_order = $5, is_active = $6, updated_at = NOW() WHERE id = $7`,
            [name, slug, code || null, description || null, parseInt(sort_order, 10) || 0, is_active === 'true' || is_active === 'on', id]
        );
        res.redirect(`/admin/universities/${university_id}/faculties`);
    } catch (err) { pageError(res, err); }
});

router.post('/admin/faculties/delete/:id', isAdmin, async (req, res) => {
    try {
        await pool.query('DELETE FROM faculties WHERE id = $1', [req.params.id]);
        res.redirect(`/admin/universities/${req.body.university_id}/faculties`);
    } catch (err) { pageError(res, err); }
});

router.get('/admin/faculties/:id/departments', isAdmin, async (req, res) => {
    try {
        const [faculty, departments] = await Promise.all([
            pool.query('SELECT f.*, u.name AS university_name FROM faculties f JOIN universities u ON u.id = f.university_id WHERE f.id = $1', [req.params.id]),
            pool.query('SELECT * FROM departments WHERE faculty_id = $1 ORDER BY sort_order, name', [req.params.id])
        ]);
        if (!faculty.rows[0]) return res.status(404).send('Faculty not found');
        await res.render('admin/departments', { user: req.session.user, faculty: faculty.rows[0], departments: departments.rows });
    } catch (err) { pageError(res, err); }
});

router.post('/admin/departments/add', isAdmin, async (req, res) => {
    try {
        const { faculty_id, university_id, name, slug, code, degree_type, duration_years, sort_order, description } = req.body;
        await pool.query(
            `INSERT INTO departments (faculty_id, university_id, name, slug, code, degree_type, duration_years, sort_order, description)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [faculty_id, university_id || null, name, slug, code || null, degree_type || 'bsc',
                parseInt(duration_years, 10) || 4, parseInt(sort_order, 10) || 0, description || null]
        );
        res.redirect(`/admin/faculties/${faculty_id}/departments`);
    } catch (err) { pageError(res, err); }
});

router.post('/admin/departments/edit', isAdmin, async (req, res) => {
    try {
        const { id, faculty_id, name, slug, code, degree_type, duration_years, sort_order, description, is_active } = req.body;
        await pool.query(
            `UPDATE departments SET name = $1, slug = $2, code = $3, degree_type = $4,
                    duration_years = $5, sort_order = $6, description = $7, is_active = $8, updated_at = NOW()
             WHERE id = $9`,
            [name, slug, code || null, degree_type || 'bsc', parseInt(duration_years, 10) || 4,
                parseInt(sort_order, 10) || 0, description || null, is_active === 'true' || is_active === 'on', id]
        );
        res.redirect(`/admin/faculties/${faculty_id}/departments`);
    } catch (err) { pageError(res, err); }
});

router.post('/admin/departments/delete/:id', isAdmin, async (req, res) => {
    try {
        await pool.query('DELETE FROM departments WHERE id = $1', [req.params.id]);
        res.redirect(`/admin/faculties/${req.body.faculty_id}/departments`);
    } catch (err) { pageError(res, err); }
});

router.get('/admin/universities/:id/sessions', isAdmin, async (req, res) => {
    try {
        const [uni, sessions] = await Promise.all([
            pool.query('SELECT * FROM universities WHERE id = $1', [req.params.id]),
            pool.query('SELECT * FROM academic_sessions WHERE university_id = $1 ORDER BY start_date DESC NULLS LAST, id DESC', [req.params.id])
        ]);
        if (!uni.rows[0]) return res.status(404).send('University not found');
        await res.render('admin/sessions', { user: req.session.user, university: uni.rows[0], sessions: sessions.rows });
    } catch (err) { pageError(res, err); }
});

router.post('/admin/sessions/add', isAdmin, async (req, res) => {
    try {
        const { university_id, name, slug, start_date, end_date, is_current } = req.body;
        if (is_current === 'on' || is_current === 'true') {
            await pool.query('UPDATE academic_sessions SET is_current = false WHERE university_id = $1', [university_id]);
        }
        await pool.query(
            'INSERT INTO academic_sessions (university_id, name, slug, start_date, end_date, is_current) VALUES ($1, $2, $3, $4, $5, $6)',
            [university_id, name, slug, start_date || null, end_date || null, is_current === 'on' || is_current === 'true']
        );
        res.redirect(`/admin/universities/${university_id}/sessions`);
    } catch (err) { pageError(res, err); }
});

router.post('/admin/sessions/edit', isAdmin, async (req, res) => {
    try {
        const { id, university_id, name, slug, start_date, end_date, is_current, is_active } = req.body;
        if (is_current === 'on' || is_current === 'true') {
            await pool.query('UPDATE academic_sessions SET is_current = false WHERE university_id = $1', [university_id]);
        }
        await pool.query(
            `UPDATE academic_sessions SET name = $1, slug = $2, start_date = $3, end_date = $4,
                    is_current = $5, is_active = $6 WHERE id = $7`,
            [name, slug, start_date || null, end_date || null,
                is_current === 'on' || is_current === 'true', is_active === 'on' || is_active === 'true', id]
        );
        res.redirect(`/admin/universities/${university_id}/sessions`);
    } catch (err) { pageError(res, err); }
});

router.post('/admin/sessions/delete/:id', isAdmin, async (req, res) => {
    try {
        await pool.query('DELETE FROM academic_sessions WHERE id = $1', [req.params.id]);
        res.redirect(`/admin/universities/${req.body.university_id}/sessions`);
    } catch (err) { pageError(res, err); }
});

router.get('/admin/sessions/:id/semesters', isAdmin, async (req, res) => {
    try {
        const [session, semesters] = await Promise.all([
            pool.query('SELECT s.*, u.name AS university_name FROM academic_sessions s JOIN universities u ON u.id = s.university_id WHERE s.id = $1', [req.params.id]),
            pool.query('SELECT * FROM semesters WHERE session_id = $1 ORDER BY sort_order, id', [req.params.id])
        ]);
        if (!session.rows[0]) return res.status(404).send('Session not found');
        await res.render('admin/semesters', { user: req.session.user, session: session.rows[0], semesters: semesters.rows });
    } catch (err) { pageError(res, err); }
});

router.post('/admin/semesters/add', isAdmin, async (req, res) => {
    try {
        const { session_id, name, slug, start_date, end_date, exam_start_date, exam_end_date, sort_order, is_current } = req.body;
        if (is_current === 'on' || is_current === 'true') {
            await pool.query('UPDATE semesters SET is_current = false WHERE session_id = $1', [session_id]);
        }
        await pool.query(
            `INSERT INTO semesters (session_id, name, slug, start_date, end_date, exam_start_date, exam_end_date, sort_order, is_current)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [session_id, name, slug, start_date || null, end_date || null, exam_start_date || null,
                exam_end_date || null, parseInt(sort_order, 10) || 0, is_current === 'on' || is_current === 'true']
        );
        res.redirect(`/admin/sessions/${session_id}/semesters`);
    } catch (err) { pageError(res, err); }
});

router.post('/admin/semesters/edit', isAdmin, async (req, res) => {
    try {
        const { id, session_id, name, slug, start_date, end_date, exam_start_date, exam_end_date, sort_order, is_current, is_active } = req.body;
        if (is_current === 'on' || is_current === 'true') {
            await pool.query('UPDATE semesters SET is_current = false WHERE session_id = $1', [session_id]);
        }
        await pool.query(
            `UPDATE semesters SET name = $1, slug = $2, start_date = $3, end_date = $4,
                    exam_start_date = $5, exam_end_date = $6, sort_order = $7,
                    is_current = $8, is_active = $9 WHERE id = $10`,
            [name, slug, start_date || null, end_date || null, exam_start_date || null, exam_end_date || null,
                parseInt(sort_order, 10) || 0, is_current === 'on' || is_current === 'true',
                is_active === 'on' || is_active === 'true', id]
        );
        res.redirect(`/admin/sessions/${session_id}/semesters`);
    } catch (err) { pageError(res, err); }
});

router.post('/admin/semesters/delete/:id', isAdmin, async (req, res) => {
    try {
        await pool.query('DELETE FROM semesters WHERE id = $1', [req.params.id]);
        res.redirect(`/admin/sessions/${req.body.session_id}/semesters`);
    } catch (err) { pageError(res, err); }
});

// ==================== Admin: roles & permissions ====================

router.get('/admin/roles', isAdmin, async (req, res) => {
    try {
        const [roles, permissions] = await Promise.all([
            pool.query(
                `SELECT r.*, COALESCE(
                    (SELECT json_agg(json_build_object('id', p.id, 'name', p.name, 'key', p.key, 'category', p.category) ORDER BY p.category, p.name)
                     FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = r.id), '[]'::json) AS permissions
                 FROM roles r ORDER BY r.is_system DESC, r.display_name`
            ),
            pool.query('SELECT * FROM permissions ORDER BY category, name')
        ]);
        await res.render('admin/roles', { user: req.session.user, roles: roles.rows, permissions: permissions.rows });
    } catch (err) { pageError(res, err); }
});

router.post('/admin/roles/create', isAdmin, async (req, res) => {
    try {
        const { name, display_name, description } = req.body;
        await pool.query(
            'INSERT INTO roles (name, display_name, description, is_system) VALUES ($1, $2, $3, false)',
            [name, display_name, description || null]
        );
        res.redirect('/admin/roles');
    } catch (err) { pageError(res, err); }
});

router.post('/admin/roles/permissions', isAdmin, async (req, res) => {
    try {
        const roleId = parseInt(req.body.role_id, 10);
        let ids = req.body.permission_ids || [];
        if (!Array.isArray(ids)) ids = [ids];
        ids = ids.map(Number).filter(Boolean);
        await pool.query('DELETE FROM role_permissions WHERE role_id = $1', [roleId]);
        for (const pid of ids) {
            await pool.query('INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [roleId, pid]);
        }
        res.redirect('/admin/roles');
    } catch (err) { pageError(res, err); }
});

router.get('/admin/user-roles', isAdmin, async (req, res) => {
    try {
        const search = (req.query.search || '').toString().trim();
        const role = (req.query.role || '').toString();
        const scope = (req.query.scope || '').toString();
        const params = [];
        const where = [];
        if (search) { params.push('%' + search + '%'); where.push(`(u.fullname ILIKE $${params.length} OR u.email ILIKE $${params.length})`); }
        if (role) { params.push(role); where.push(`r.name = $${params.length}`); }
        if (scope) { params.push(scope); where.push(`ur.scope_type = $${params.length}`); }
        const [userRoles, roles, users] = await Promise.all([
            pool.query(
                `SELECT ur.*, u.fullname, u.email, r.name AS role_name, r.display_name AS role_display,
                        gb.fullname AS granted_by_name, un.name AS university_name
                 FROM user_roles ur
                 JOIN users u ON u.id = ur.user_id
                 JOIN roles r ON r.id = ur.role_id
                 LEFT JOIN users gb ON gb.id = ur.granted_by
                 LEFT JOIN universities un ON un.id = ur.scope_id AND ur.scope_type = 'university'
                 ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
                 ORDER BY ur.granted_at DESC`,
                params
            ),
            pool.query('SELECT id, name, display_name FROM roles ORDER BY display_name'),
            pool.query("SELECT id, fullname, email FROM users WHERE deleted_at IS NULL ORDER BY fullname LIMIT 500")
        ]);
        await res.render('admin/user-roles', {
            user: req.session.user,
            userRoles: userRoles.rows.map(r => ({ ...r, granted_by: r.granted_by_name })),
            roles: roles.rows,
            users: users.rows,
            search,
            role,
            scope
        });
    } catch (err) { pageError(res, err); }
});

router.post('/admin/user-roles/assign', isAdmin, async (req, res) => {
    try {
        const { user_id, role_id, scope_type, scope_id, expires_at } = req.body;
        await pool.query(
            `INSERT INTO user_roles (user_id, role_id, scope_type, scope_id, granted_by, expires_at, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, true)`,
            [user_id, role_id, scope_type || 'global', scope_type === 'global' ? null : (scope_id || null), req.session.user.id, expires_at || null]
        );
        res.redirect('/admin/user-roles');
    } catch (err) { pageError(res, err); }
});

router.post('/admin/user-roles/revoke', isAdmin, async (req, res) => {
    try {
        await pool.query('UPDATE user_roles SET is_active = false WHERE id = $1', [req.body.id]);
        res.redirect('/admin/user-roles');
    } catch (err) { pageError(res, err); }
});


// Home Dashboard (new personalized start page)
router.get('/', isAuth, async (req, res) => {
  try {
    const uid = req.session.user.id;
    // Reuse dashboard data logic
    const [userRes, notifCheck, historyRes, studyStatsRes, quizStatsRes, streakRes, aiQuizRes, recentQuizRes] = await Promise.all([
      pool.query('SELECT has_paid, current_streak, quiz_attempts, migrated_free, migrated_at, migrated_locked FROM users WHERE id = $1', [uid]),
      pool.query(`SELECT
          (SELECT COUNT(*) FROM notifications n WHERE NOT EXISTS (SELECT 1 FROM notification_reads r WHERE r.notification_id = n.id AND r.user_id = $1))
        + (SELECT COUNT(*) FROM user_notifications WHERE user_id = $1 AND is_read = false) AS count`, [uid]),
      pool.query(`SELECT score, subject, TO_CHAR(taken_at, 'Mon DD, HH24:MI') as time FROM results WHERE user_id = $1 ORDER BY taken_at DESC LIMIT 5`, [uid]),
      pool.query('SELECT COALESCE(SUM(elapsed_seconds), 0) as t, COUNT(*) as s FROM study_sessions WHERE user_id = $1 AND status = $2', [uid, 'completed']),
      pool.query(`SELECT (SELECT COUNT(*) FROM quiz_results WHERE user_id = $1) + (SELECT COUNT(*) FROM results WHERE user_id = $1) as c,
        (SELECT COALESCE(AVG(pct), 0) FROM (
          SELECT (score::float / NULLIF(total_questions, 0) * 100) as pct FROM quiz_results WHERE user_id = $1 AND total_questions > 0
          UNION ALL SELECT (score::float / NULLIF(total_questions, 0) * 100) as pct FROM results WHERE user_id = $1 AND total_questions > 0
        ) q) as avg`, [uid]),
      pool.query('SELECT current_streak FROM login_streaks WHERE user_id = $1', [uid]),
      pool.query('SELECT COUNT(*) FROM quiz_results WHERE user_id = $1 AND subject_id IS NULL', [uid]),
      pool.query(`SELECT COALESCE(s.name, qr.title, 'Quiz') as subject, qr.score, qr.total_questions, TO_CHAR(qr.created_at, 'YYYY-MM-DD') as date_taken
        FROM quiz_results qr LEFT JOIN subjects s ON qr.subject_id = s.id WHERE qr.user_id = $1
        UNION ALL SELECT 'General Quiz' as subject, score, total_questions, TO_CHAR(taken_at, 'YYYY-MM-DD') as date_taken FROM results WHERE user_id = $1 ORDER BY date_taken DESC LIMIT 1`, [uid])
    ]);
    const userData = userRes.rows[0];
    const unreadNotifs = parseInt(notifCheck.rows[0].count) || 0;
    const streak = parseInt(streakRes.rows[0]?.current_streak) || 0;
    const studySessions = parseInt(studyStatsRes.rows[0].s) || 0;
    const quizCount = parseInt(quizStatsRes.rows[0].c) || 0;
    const avgScore = Math.round(parseFloat(quizStatsRes.rows[0].avg) || 0);
    const aiQuizCount = parseInt(aiQuizRes.rows[0].count) || 0;
    const recentQuiz = recentQuizRes.rows[0] || null;

    // Next action logic (simplified from dashboard)
    const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
    const [resumeRes, deadlinesRes, flashcardRes, planRes, tasksRes, footprintRes, weakRes] = await Promise.all([
      pool.query(`SELECT a.id, a.question_count, a.created_at, c.course_name FROM study_quiz_attempts a LEFT JOIN study_courses c ON c.id = a.course_id WHERE a.user_id = $1 AND a.status = 'in_progress' ORDER BY a.created_at DESC LIMIT 1`, [uid]),
      pool.query('SELECT id, title, due_date, due_time FROM deadlines WHERE user_id = $1 AND (due_date + due_time) > NOW() ORDER BY due_date ASC, due_time ASC LIMIT 4', [uid]),
      pool.query('SELECT COUNT(*) AS c FROM study_flashcards WHERE user_id = $1', [uid]),
      pool.query('SELECT course, course_code, start_time, end_time FROM reading_timetables WHERE user_id = $1 AND day = $2 ORDER BY start_time LIMIT 4', [uid, todayName]),
      pool.query('SELECT COUNT(*) AS c FROM daily_task_items WHERE user_id = $1 AND task_date = CURRENT_DATE AND is_done = false', [uid]),
      pool.query('SELECT (SELECT COUNT(*) FROM results WHERE user_id = $1) AS r, (SELECT COUNT(*) FROM study_sessions WHERE user_id = $1) AS s, (SELECT COUNT(*) FROM study_courses WHERE user_id = $1) AS c', [uid]),
      pool.query('SELECT subject, AVG(score::float / NULLIF(total_questions,0) * 100) AS avg_pct, COUNT(*) AS attempts FROM results WHERE user_id = $1 AND total_questions > 0 GROUP BY subject HAVING COUNT(*) >= 2 AND AVG(score::float / NULLIF(total_questions,0) * 100) < 60 ORDER BY avg_pct ASC LIMIT 2', [uid])
    ]);

    const resumeAttempt = resumeRes.rows[0] || null;
    const upcomingDeadlinesList = deadlinesRes.rows;
    const flashcardCount = parseInt(flashcardRes.rows[0].c) || 0;
    const todayPlan = planRes.rows;
    const pendingTasks = parseInt(tasksRes.rows[0].c) || 0;
    const footprint = footprintRes.rows[0] || { r: 0, s: 0, c: 0 };
    const isNewUser = (parseInt(footprint.r) || 0) === 0 && (parseInt(footprint.s) || 0) === 0 && (parseInt(footprint.c) || 0) === 0;
    const weakSubjects = weakRes.rows.map(w => ({ subject: w.subject, avg_pct: Math.round(parseFloat(w.avg_pct)), attempts: parseInt(w.attempts) }));

    let nextAction = null;
    if (resumeAttempt) nextAction = { icon: 'fa-play', title: 'Continue your quiz', sub: (resumeAttempt.course_name || 'Practice quiz') + ' · ' + (resumeAttempt.question_count || 10) + ' questions', href: '/study/quiz/' + resumeAttempt.id, cta: 'Resume' };
    else if (upcomingDeadlinesList.length > 0) { const d = upcomingDeadlinesList[0]; const due = new Date(d.due_date); const days = Math.ceil((due - new Date(new Date().toDateString())) / 86400000); nextAction = { icon: 'fa-hourglass-half', title: d.title, sub: days <= 0 ? 'Due today' : (days === 1 ? 'Due tomorrow' : 'Due in ' + days + ' days'), href: '/deadlines', cta: 'View' }; }
    else if (flashcardCount > 0) nextAction = { icon: 'fa-clone', title: 'Review your flashcards', sub: flashcardCount + ' card' + (flashcardCount === 1 ? '' : 's') + ' saved across your courses', href: '/study', cta: 'Revise' };
    else if (weakSubjects.length > 0) nextAction = { icon: 'fa-bullseye', title: 'Practise ' + weakSubjects[0].subject, sub: 'Average ' + weakSubjects[0].avg_pct + '% over ' + weakSubjects[0].attempts + ' attempts', href: '/study', cta: 'Practise' };
    else if (todayPlan.length > 0) nextAction = { icon: 'fa-book-open', title: "Follow today's reading plan", sub: todayPlan.length + ' session' + (todayPlan.length === 1 ? '' : 's') + ' scheduled for ' + todayName, href: '/reading-timetable', cta: 'Start' };
    else if (pendingTasks > 0) nextAction = { icon: 'fa-tasks', title: 'Complete today\'s tasks', sub: pendingTasks + ' task' + (pendingTasks === 1 ? '' : 's') + ' still open', href: '/daily-task', cta: 'Open' };

    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

    res.render('home-dashboard', {
      user: req.session.user,
      greeting,
      unreadNotifs,
      history: historyRes.rows,
      streak,
      studySessions,
      quizCount,
      avgScore,
      aiQuizCount,
      recentQuiz,
      nextAction,
      upcomingDeadlinesList,
      todayPlan,
      todayName,
      pendingTasks,
      flashcardCount,
      weakSubjects,
      isNewUser
    });
  } catch (err) { pageError(res, err); }
});


module.exports = router;

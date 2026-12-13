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
        const [uni, faculties, departments] = await Promise.all([
            pool.query('SELECT * FROM universities WHERE id = $1', [req.params.id]),
            pool.query('SELECT * FROM faculties WHERE university_id = $1 ORDER BY sort_order, name', [req.params.id]),
            pool.query('SELECT * FROM departments WHERE university_id = $1 ORDER BY faculty_id, sort_order, name', [req.params.id])
        ]);
        if (!uni.rows[0]) return res.status(404).send('University not found');
        const byFaculty = {};
        departments.rows.forEach(d => { (byFaculty[d.faculty_id] = byFaculty[d.faculty_id] || []).push(d); });
        const facultiesWithDepts = faculties.rows.map(f => ({ ...f, departments: byFaculty[f.id] || [] }));
        await res.render('admin/faculties', { user: req.session.user, university: uni.rows[0], faculties: facultiesWithDepts });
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



// ==================== Planner ====================
router.get('/planner', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const ym = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : new Date().toISOString().slice(0, 7);
        const [year, monthIdx] = ym.split('-').map((n, i) => i === 1 ? parseInt(n, 10) - 1 : parseInt(n, 10));
        const monthStart = new Date(Date.UTC(year, monthIdx, 1));
        const monthEnd = new Date(Date.UTC(year, monthIdx + 1, 0, 23, 59, 59));
        const fmt = (d) => d.toISOString().slice(0, 10);
        const prevMonth = fmt(new Date(Date.UTC(year, monthIdx - 1, 1))).slice(0, 7);
        const nextMonth = fmt(new Date(Date.UTC(year, monthIdx + 1, 1))).slice(0, 7);
        const monthLabel = monthStart.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

        const weekdayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
        const todayName = weekdayNames[new Date().getDay()];

        const [todayTasksRes, deadlinesRes, upcomingRes, readingTodayRes, readingAllRes, goalsRes, monthTasksRes, monthGoalsRes] = await Promise.all([
            pool.query('SELECT * FROM daily_task_items WHERE user_id = $1 AND task_date = CURRENT_DATE ORDER BY created_at', [uid]),
            pool.query('SELECT * FROM deadlines WHERE user_id = $1 AND due_date BETWEEN $2 AND $3 ORDER BY due_date, due_time', [uid, fmt(monthStart), fmt(monthEnd)]),
            pool.query('SELECT * FROM deadlines WHERE user_id = $1 AND due_date >= CURRENT_DATE ORDER BY due_date, due_time LIMIT 8', [uid]),
            pool.query('SELECT * FROM reading_timetables WHERE user_id = $1 AND day = $2 ORDER BY start_time', [uid, todayName]),
            pool.query('SELECT * FROM reading_timetables WHERE user_id = $1 ORDER BY day, start_time', [uid]),
            pool.query('SELECT * FROM personal_goals WHERE user_id = $1 AND is_completed = false ORDER BY target_date NULLS LAST LIMIT 8', [uid]),
            pool.query('SELECT * FROM daily_task_items WHERE user_id = $1 AND task_date BETWEEN $2 AND $3 ORDER BY task_date', [uid, fmt(monthStart), fmt(monthEnd)]),
            pool.query('SELECT * FROM personal_goals WHERE user_id = $1 AND target_date BETWEEN $2 AND $3', [uid, fmt(monthStart), fmt(monthEnd)])
        ]);

        // Calendar events keyed by YYYY-MM-DD
        const eventsByDay = {};
        const addEv = (key, kind, label) => { (eventsByDay[key] = eventsByDay[key] || []).push({ kind, label }); };
        monthTasksRes.rows.forEach(t => addEv(fmt(new Date(t.task_date)), 'task', t.task_label));
        deadlinesRes.rows.forEach(d => addEv(fmt(new Date(d.due_date)), 'deadline', d.title));
        monthGoalsRes.rows.forEach(g => { if (g.target_date) addEv(fmt(new Date(g.target_date)), 'goal', g.goal); });
        readingAllRes.rows.forEach(r => {
            const targetDow = weekdayNames.indexOf(r.day);
            if (targetDow < 0) return;
            for (let d = new Date(monthStart); d <= monthEnd; d.setDate(d.getDate() + 1)) {
                if (d.getUTCDay() === targetDow) addEv(fmt(d), 'reading', r.course || 'Reading');
            }
        });

        // Build 6-week (Mon-first) grid
        const firstDow = (monthStart.getUTCDay() + 6) % 7; // Monday = 0
        const gridStart = new Date(monthStart); gridStart.setUTCDate(gridStart.getUTCDate() - firstDow);
        const todayKey = fmt(new Date());
        const calendarWeeks = [];
        let week = [];
        for (let i = 0; i < 42; i++) {
            const d = new Date(gridStart); d.setUTCDate(d.getUTCDate() + i);
            const key = fmt(d);
            week.push({
                date: key,
                dayNum: d.getUTCDate(),
                inMonth: d.getUTCMonth() === monthIdx,
                isToday: key === todayKey,
                events: eventsByDay[key] || []
            });
            if (week.length === 7) { calendarWeeks.push(week); week = []; }
        }

        let nextAction = null;
        if (todayTasksRes.rows.some(t => !t.is_done)) {
            const pending = todayTasksRes.rows.filter(t => !t.is_done).length;
            nextAction = { title: 'Finish today\'s tasks', sub: pending + ' task' + (pending === 1 ? '' : 's') + ' still open', href: '/daily-task', cta: 'Open tasks' };
        } else if (readingTodayRes.rows.length) {
            nextAction = { title: 'Reading today: ' + readingTodayRes.rows[0].course, sub: readingTodayRes.rows.length + ' session(s) scheduled', href: '/reading-timetable', cta: 'View plan' };
        } else if (upcomingRes.rows[0]) {
            nextAction = { title: upcomingRes.rows[0].title, sub: 'Due ' + new Date(upcomingRes.rows[0].due_date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), href: '/deadlines', cta: 'See deadlines' };
        }

        res.render('planner', {
            user: req.session.user,
            todayTasks: todayTasksRes.rows,
            upcomingDeadlines: upcomingRes.rows,
            readingToday: readingTodayRes.rows,
            goals: goalsRes.rows,
            calendarWeeks,
            monthLabel,
            prevMonth,
            nextMonth,
            nextAction
        });
    } catch (err) { pageError(res, err); }
});


// ==================== XSP Rewards ====================
async function xspMissionProgress(pool, uid, metric) {
    try {
        if (metric === 'study_minutes') {
            const r = await pool.query('SELECT COALESCE(SUM(duration_minutes),0)::int AS n FROM study_sessions WHERE user_id = $1 AND session_date = CURRENT_DATE', [uid]);
            return r.rows[0].n || 0;
        }
        if (metric === 'quiz') {
            const r = await pool.query("SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = $1 AND created_at::date = CURRENT_DATE AND submitted_at IS NOT NULL", [uid]);
            return r.rows[0].n || 0;
        }
        if (metric === 'flashcards') {
            const r = await pool.query('SELECT COUNT(*)::int AS n FROM flashcard_reviews WHERE user_id = $1 AND reviewed_at::date = CURRENT_DATE', [uid]);
            return r.rows[0].n || 0;
        }
    } catch (e) { /* fall through */ }
    return 0;
}

async function xspAutoClaim(pool, uid) {
    const xpLib = require('../../lib/xp');
    const today = new Date().toISOString().slice(0, 10);
    const missions = (await pool.query('SELECT * FROM xsp_missions WHERE is_active = true ORDER BY sort_order, id')).rows;
    const completions = (await pool.query('SELECT mission_id FROM xsp_mission_completions WHERE user_id = $1 AND period_date = CURRENT_DATE', [uid])).rows;
    const doneSet = new Set(completions.map(c => c.mission_id));
    for (const m of missions) {
        if (doneSet.has(m.id)) continue;
        const progress = await xspMissionProgress(pool, uid, m.metric);
        if (progress >= (m.target || 1)) {
            await xpLib.awardXP(pool, uid, m.xp_reward || 0, 'xsp_mission', m.slug + '_' + today, 'XSP mission: ' + m.title).catch(() => {});
            await pool.query('INSERT INTO xsp_mission_completions (user_id, mission_id, period_date, progress, completed_at) VALUES ($1,$2,$3,$4,NOW()) ON CONFLICT DO NOTHING', [uid, m.id, today, progress]).catch(() => {});
            doneSet.add(m.id);
        }
    }
    return { missions, doneSet, today };
}

router.get('/xsp', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const period = ['daily','weekly','monthly','all'].includes(req.query.period) ? req.query.period : 'weekly';
        const schoolFilter = req.query.school === '1';
        const { missions, doneSet } = await xspAutoClaim(pool, uid);

        const enriched = [];
        for (const m of missions) {
            const progress = doneSet.has(m.id) ? (m.target || 0) : await xspMissionProgress(pool, uid, m.metric);
            enriched.push({ ...m, progress, completed: doneSet.has(m.id) });
        }

        const me = (await pool.query('SELECT xp, university_id FROM users WHERE id = $1', [uid])).rows[0] || {};
        const history = (await pool.query('SELECT amount, source_type, description, created_at FROM xp_ledger WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20', [uid])).rows;

        let lbSql, lbParams = [];
        if (period === 'all') {
            if (schoolFilter && me.university_id) {
                lbSql = 'SELECT id AS user_id, xp AS points, fullname FROM users WHERE xp > 0 AND university_id = $1 ORDER BY points DESC LIMIT 20';
                lbParams = [me.university_id];
            } else {
                lbSql = 'SELECT id AS user_id, xp AS points, fullname FROM users WHERE xp > 0 ORDER BY points DESC LIMIT 20';
            }
        } else {
            const range = period === 'daily' ? "l.created_at::date = CURRENT_DATE" : period === 'weekly' ? "l.created_at >= CURRENT_DATE - INTERVAL '7 days'" : "l.created_at >= CURRENT_DATE - INTERVAL '30 days'";
            lbSql = 'SELECT l.user_id, SUM(l.amount)::int AS points, u.fullname FROM xp_ledger l JOIN users u ON u.id = l.user_id WHERE ' + range;
            lbParams = [];
            if (schoolFilter && me.university_id) { lbSql += ' AND u.university_id = $1'; lbParams = [me.university_id]; }
            lbSql += ' GROUP BY l.user_id, u.fullname ORDER BY points DESC LIMIT 20';
        }
        const leaderboard = (await pool.query(lbSql, lbParams)).rows;

        const bankRes = await pool.query('SELECT bank_name, account_name, account_number FROM user_bank_details WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1', [uid]).catch(() => ({ rows: [] }));

        res.render('xsp', {
            user: req.session.user,
            balance: me.xp || 0,
            missions: enriched,
            history,
            leaderboard,
            period,
            schoolFilter,
            bankDetails: bankRes.rows[0] || null
        });
    } catch (err) { pageError(res, err); }
});

router.post('/api/xsp/claim', isAuth, async (req, res) => {
    try {
        await xspAutoClaim(pool, req.session.user.id);
        res.redirect('/xsp');
    } catch (err) { pageError(res, err); }
});

router.post('/api/xsp/bank-details', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const bank_name = String(req.body.bank_name || '').trim().slice(0, 80);
        const account_name = String(req.body.account_name || '').trim().slice(0, 80);
        const account_number = String(req.body.account_number || '').replace(/[^0-9]/g, '').slice(-4);
        const consent = req.body.consent === 'on' || req.body.consent === 'true';
        if (!bank_name || !account_name || account_number.length !== 4 || !consent) return res.status(400).send('Please complete all fields and give consent.');
        await pool.query(
            'INSERT INTO user_bank_details (user_id, bank_name, account_name, account_number, consent_given, consent_at) VALUES ($1,$2,$3,$4,true,NOW())',
            [uid, bank_name, account_name, account_number]
        );
        res.redirect('/xsp');
    } catch (err) { pageError(res, err); }
});


// ==================== Budget Tracker ====================
async function ensureBudgetsTable() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS budgets (
            user_id INTEGER NOT NULL,
            month VARCHAR(7) NOT NULL,
            amount NUMERIC NOT NULL DEFAULT 0,
            updated_at TIMESTAMP DEFAULT NOW(),
            PRIMARY KEY (user_id, month)
        )`);
}

router.get('/budget', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const monthKey = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : new Date().toISOString().slice(0, 7);
        const [year, monthIdx] = monthKey.split('-').map((n, i) => i === 1 ? parseInt(n, 10) - 1 : parseInt(n, 10));
        const monthStart = new Date(Date.UTC(year, monthIdx, 1));
        const monthEnd = new Date(Date.UTC(year, monthIdx + 1, 0, 23, 59, 59));
        const fmt = (d) => d.toISOString().slice(0, 10);
        const prevMonth = fmt(new Date(Date.UTC(year, monthIdx - 1, 1))).slice(0, 7);
        const nextMonth = fmt(new Date(Date.UTC(year, monthIdx + 1, 1))).slice(0, 7);
        const monthLabel = monthStart.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
        const searchQ = String(req.query.q || '').trim();

        const params = [uid, fmt(monthStart), fmt(monthEnd)];
        let txSql = 'SELECT * FROM expenses WHERE user_id = $1 AND created_at::date BETWEEN $2 AND $3';
        if (searchQ) {
            params.push('%' + searchQ.toLowerCase() + '%');
            txSql += ' AND (LOWER(note) LIKE $' + params.length + ' OR LOWER(category) LIKE $' + params.length + ')';
        }
        txSql += ' ORDER BY created_at DESC LIMIT 100';

        const [txRes, totalsRes, catRes] = await Promise.all([
            pool.query(txSql, params),
            pool.query("SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END),0) AS income, COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END),0) AS expenses FROM expenses WHERE user_id = $1 AND created_at::date BETWEEN $2 AND $3", [uid, fmt(monthStart), fmt(monthEnd)]),
            pool.query("SELECT category, SUM(amount) AS total, COUNT(*)::int AS count FROM expenses WHERE user_id = $1 AND type = 'expense' AND created_at::date BETWEEN $2 AND $3 GROUP BY category ORDER BY total DESC", [uid, fmt(monthStart), fmt(monthEnd)])
        ]);
        const totals = {
            income: parseFloat(totalsRes.rows[0].income) || 0,
            expenses: parseFloat(totalsRes.rows[0].expenses) || 0
        };
        totals.balance = totals.income - totals.expenses;
        const maxCat = catRes.rows.length ? parseFloat(catRes.rows[0].total) : 0;
        const byCategory = catRes.rows.map(c => ({ ...c, pct: maxCat > 0 ? Math.round(parseFloat(c.total) / maxCat * 100) : 0 }));

        await ensureBudgetsTable();
        const limitRes = await pool.query('SELECT amount FROM budgets WHERE user_id = $1 AND month = $2', [uid, monthKey]);

        res.render('budget', {
            user: req.session.user,
            monthKey, monthLabel, prevMonth, nextMonth,
            totals, byCategory,
            transactions: txRes.rows,
            monthlyLimit: limitRes.rows[0] ? parseFloat(limitRes.rows[0].amount) : 0,
            searchQ
        });
    } catch (err) { pageError(res, err); }
});

router.post('/api/budget/add', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const type = req.body.type === 'income' ? 'income' : 'expense';
        const amount = parseFloat(req.body.amount);
        const category = String(req.body.category || 'Other').trim().slice(0, 60) || 'Other';
        const note = String(req.body.note || '').trim().slice(0, 200);
        if (!Number.isFinite(amount) || amount <= 0) return res.status(400).send('Enter a valid amount.');
        await pool.query('INSERT INTO expenses (user_id, amount, category, type, note) VALUES ($1,$2,$3,$4,$5)', [uid, amount, category, type, note]);
        res.redirect('/budget');
    } catch (err) { pageError(res, err); }
});

router.post('/api/budget/delete/:id', isAuth, async (req, res) => {
    try {
        await pool.query('DELETE FROM expenses WHERE id = $1 AND user_id = $2', [parseInt(req.params.id, 10), req.session.user.id]);
        res.redirect('/budget');
    } catch (err) { pageError(res, err); }
});

router.post('/api/budget/set-limit', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const month = /^\d{4}-\d{2}$/.test(req.body.month || '') ? req.body.month : new Date().toISOString().slice(0, 7);
        const amount = parseFloat(req.body.amount) || 0;
        await ensureBudgetsTable();
        await pool.query('INSERT INTO budgets (user_id, month, amount) VALUES ($1,$2,$3) ON CONFLICT (user_id, month) DO UPDATE SET amount = EXCLUDED.amount, updated_at = NOW()', [uid, month, amount]);
        res.redirect('/budget?month=' + month);
    } catch (err) { pageError(res, err); }
});

router.get('/api/budget/export.csv', isAuth, async (req, res) => {
    try {
        const rows = (await pool.query('SELECT created_at, type, category, amount, note FROM expenses WHERE user_id = $1 ORDER BY created_at DESC', [req.session.user.id])).rows;
        const esc = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
        const lines = ['Date,Type,Category,Amount,Note'].concat(rows.map(r => [new Date(r.created_at).toISOString().slice(0, 10), r.type, r.category, r.amount, r.note].map(esc).join(',')));
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="budget-export.csv"');
        res.send(lines.join('\n'));
    } catch (err) { pageError(res, err); }
});



// ==================== Career Profile ====================
async function ensureCareerTable() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS career_profiles (
            user_id INTEGER PRIMARY KEY,
            skills TEXT DEFAULT '',
            interests TEXT DEFAULT '',
            projects TEXT DEFAULT '',
            achievements TEXT DEFAULT '',
            certificates TEXT DEFAULT '',
            volunteer TEXT DEFAULT '',
            career_interests TEXT DEFAULT '',
            updated_at TIMESTAMP DEFAULT NOW()
        )`);
}

router.get('/career', isAuth, async (req, res) => {
    try {
        await ensureCareerTable();
        const r = await pool.query('SELECT * FROM career_profiles WHERE user_id = $1', [req.session.user.id]);
        res.render('career', { user: req.session.user, profile: r.rows[0] || {} });
    } catch (err) { pageError(res, err); }
});

router.post('/api/career/save', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        await ensureCareerTable();
        const clean = (v, max) => String(v || '').trim().slice(0, max);
        const fields = {
            skills: clean(req.body.skills, 1000),
            interests: clean(req.body.interests, 1000),
            projects: clean(req.body.projects, 2000),
            achievements: clean(req.body.achievements, 2000),
            certificates: clean(req.body.certificates, 2000),
            volunteer: clean(req.body.volunteer, 2000),
            career_interests: clean(req.body.career_interests, 1000)
        };
        await pool.query(
            `INSERT INTO career_profiles (user_id, skills, interests, projects, achievements, certificates, volunteer, career_interests)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
             ON CONFLICT (user_id) DO UPDATE SET skills = EXCLUDED.skills, interests = EXCLUDED.interests, projects = EXCLUDED.projects, achievements = EXCLUDED.achievements, certificates = EXCLUDED.certificates, volunteer = EXCLUDED.volunteer, career_interests = EXCLUDED.career_interests, updated_at = NOW()`,
            [uid, fields.skills, fields.interests, fields.projects, fields.achievements, fields.certificates, fields.volunteer, fields.career_interests]
        );
        res.redirect('/career');
    } catch (err) { pageError(res, err); }
});



// ==================== Global Search page ====================
router.get('/search', isAuth, async (req, res) => {
    try {
        const q = String(req.query.q || '').trim();
        const results = [];
        if (q.length >= 1) {
            const pattern = '%' + q.toLowerCase() + '%';
            const push = (title, url, icon, category) => {
                if (title && String(title).toLowerCase().includes(q.toLowerCase())) {
                    results.push({ title: String(title), url, icon, category });
                }
            };
            const run = async (sql, makeUrl, icon, category) => {
                try {
                    const r = await pool.query(sql, [pattern]);
                    r.rows.forEach(row => push(row.title, makeUrl(row), icon, category));
                } catch (e) { /* skip */ }
            };
            await run('SELECT id, course_name AS title FROM study_courses WHERE course_name ILIKE $1 LIMIT 10', r => '/study?course=' + r.id, 'fa-book', 'Courses');
            await run('SELECT id, subtopic_name AS title FROM study_subtopics WHERE subtopic_name ILIKE $1 LIMIT 10', r => '/study/subtopic/' + r.id, 'fa-layer-group', 'Subtopics');
            await run('SELECT id, fullname AS title FROM users WHERE (fullname ILIKE $1 OR email ILIKE $1) LIMIT 10', () => '/settings/profile', 'fa-user', 'People');
            await run('SELECT id, title FROM materials WHERE title ILIKE $1 LIMIT 10', () => '/materials', 'fa-file-alt', 'Materials');
            await run('SELECT id, title FROM quizzes WHERE title ILIKE $1 LIMIT 10', () => '/study/quizzes', 'fa-list-check', 'Quizzes');
            await run('SELECT id, name AS title FROM flashcard_decks WHERE name ILIKE $1 LIMIT 10', () => '/study/flashcards', 'fa-layer-group', 'Flashcard decks');
            await run('SELECT id, title FROM library_items WHERE title ILIKE $1 LIMIT 10', () => '/library/personal', 'fa-book-open', 'Library');
            await run('SELECT id, title FROM deadlines WHERE title ILIKE $1 LIMIT 10', () => '/deadlines', 'fa-calendar-check', 'Deadlines');
            await run('SELECT id, goal AS title FROM personal_goals WHERE goal ILIKE $1 LIMIT 10', () => '/daily-task', 'fa-bullseye', 'Goals');
            await run('SELECT id, exam_title AS title FROM exam_prep_plans WHERE exam_title ILIKE $1 LIMIT 10', () => '/exam-prep', 'fa-file-alt', 'Exam prep plans');
        }
        const groupsMap = {};
        results.forEach(r => { (groupsMap[r.category] = groupsMap[r.category] || []).push(r); });
        const groups = Object.keys(groupsMap).map(category => ({ category, items: groupsMap[category] }));
        res.render('search', { user: req.session.user, q, groups });
    } catch (err) { pageError(res, err); }
});



// ==================== Forums ====================
router.get('/forums', isAuth, async (req, res) => {
    try {
        const uid = req.session.user.id;
        const forumId = parseInt(req.query.forum, 10) || null;
        let selectedForum = null;
        let posts = [];
        if (forumId) {
            const fr = await pool.query('SELECT * FROM forums WHERE id = $1 AND is_archived = false', [forumId]);
            selectedForum = fr.rows[0] || null;
            if (selectedForum) {
                const pr = await pool.query(
                    `SELECT p.*, u.fullname AS author_name,
                            (SELECT COUNT(*) FROM forum_replies r WHERE r.post_id = p.id) AS reply_count
                     FROM forum_posts p LEFT JOIN users u ON u.id = p.user_id
                     WHERE p.forum_id = $1 AND p.parent_id IS NULL
                     ORDER BY p.is_pinned DESC, p.last_activity_at DESC NULLS LAST, p.created_at DESC LIMIT 50`, [forumId]);
                posts = pr.rows;
            }
        }
        const forumsRes = await pool.query(
            `SELECT f.*, (SELECT COUNT(*) FROM forum_posts p WHERE p.forum_id = f.id) AS post_count
             FROM forums f WHERE f.is_archived = false ORDER BY f.name`);
        res.render('forums', { user: req.session.user, forums: forumsRes.rows, selectedForum, posts });
    } catch (err) { pageError(res, err); }
});

router.post('/forums/:id/posts', isAuth, async (req, res) => {
    try {
        const forumId = parseInt(req.params.id, 10);
        const title = String(req.body.title || '').trim().slice(0, 200);
        const body = String(req.body.body || '').trim().slice(0, 4000);
        if (!forumId || !title || !body) return res.status(400).send('Title and message are required.');
        const fr = await pool.query('SELECT id FROM forums WHERE id = $1 AND is_archived = false', [forumId]);
        if (!fr.rows.length) return res.status(404).send('Forum not found');
        await pool.query('INSERT INTO forum_posts (forum_id, user_id, title, body, content, is_approved) VALUES ($1,$2,$3,$4,$4,true)',
            [forumId, req.session.user.id, title, body]);
        res.redirect('/forums?forum=' + forumId);
    } catch (err) { pageError(res, err); }
});


module.exports = router;

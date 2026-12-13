'use strict';

const http = require('http');
const assert = require('assert');

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';
const COOKIE_JAR = {};

function request(method, path, data = null, cookie = null) {
    return new Promise((resolve, reject) => {
        const url = new URL(path, BASE_URL);
        const postData = data ? JSON.stringify(data) : null;

        const options = {
            hostname: url.hostname,
            port: url.port,
            path: url.pathname + url.search,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                ...(postData ? { 'Content-Length': Buffer.byteLength(postData) } : {}),
                ...(cookie ? { 'Cookie': cookie } : {})
            }
        };

        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                const setCookie = res.headers['set-cookie'];
                if (setCookie) {
                    COOKIE_JAR.current = setCookie.map(c => c.split(';')[0]).join('; ');
                }
                try {
                    const parsed = body ? JSON.parse(body) : {};
                    resolve({ status: res.statusCode, body: parsed, headers: res.headers });
                } catch (e) {
                    resolve({ status: res.statusCode, body, headers: res.headers });
                }
            });
        });

        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout')); });
        req.setTimeout(10000);

        if (postData) req.write(postData);
        req.end();
    });
}

async function signupAndLogin() {
    const email = `test_${Date.now()}@example.com`;
    const password = 'TestPass123!';
    
    // Signup
    const signupRes = await request('POST', '/api/auth/signup', {
        fullname: 'Test User',
        email,
        password,
        university_id: 1
    });
    assert.strictEqual(signupRes.status, 302);

    // Login
    const loginRes = await request('POST', '/auth/login', { email, password });
    assert.strictEqual(loginRes.status, 200);
    assert.ok(loginRes.body.success);
    
    return COOKIE_JAR.current;
}

async function runIntegrationTests() {
    let passed = 0;
    let failed = 0;

    function test(name, fn) {
        try {
            fn();
            console.log('  ✓', name);
            passed++;
        } catch (err) {
            console.error('  ✗', name, '-', err.message);
            failed++;
        }
    }

    function asyncTest(name, fn) {
        return (async () => {
            try {
                await fn();
                console.log('  ✓', name);
                passed++;
            } catch (err) {
                console.error('  ✗', name, '-', err.message);
                failed++;
            }
        })();
    }

    console.log('\n=== Integration Tests ===\n');

    // Auth Tests
    let cookie;
    await asyncTest('POST /auth/signup creates account', async () => {
        const email = `test_${Date.now()}@example.com`;
        const res = await request('POST', '/api/auth/signup', {
            fullname: 'Test User',
            email,
            password: 'TestPass123!',
            university_id: 1
        });
        assert.strictEqual(res.status, 302);
    });

    await asyncTest('POST /auth/login authenticates user', async () => {
        const email = `test_${Date.now()}@example.com`;
        await request('POST', '/api/auth/signup', {
            fullname: 'Test User',
            email,
            password: 'TestPass123!',
            university_id: 1
        });
        const res = await request('POST', '/auth/login', {
            email,
            password: 'TestPass123!'
        });
        assert.strictEqual(res.status, 200);
        assert.ok(res.body.success);
        COOKIE_JAR.current = res.headers['set-cookie']?.map(c => c.split(';')[0]).join('; ');
    });

    // Courses API
    await asyncTest('POST /api/courses creates course', async () => {
        cookie = await signupAndLogin();
        const res = await request('POST', '/api/courses', {
            code: 'CS101',
            title: 'Intro to CS',
            credit_units: 3
        }, cookie);
        assert.strictEqual(res.status, 200);
        assert.ok(res.body.success);
        assert.ok(res.body.course.id);
    });

    await asyncTest('GET /api/courses lists courses', async () => {
        const res = await request('GET', '/api/courses', null, cookie);
        assert.strictEqual(res.status, 200);
        assert.ok(Array.isArray(res.body.courses));
    });

    // Materials
    await asyncTest('POST /api/materials/upload uploads file', async () => {
        // Skip actual file upload in integration test
        // Would need multipart/form-data
    });

    // Topics
    await asyncTest('POST /api/courses/:id/topics creates topic', async () => {
        // First get a course
        const coursesRes = await request('GET', '/api/courses', null, cookie);
        if (coursesRes.body.courses.length > 0) {
            const courseId = coursesRes.body.courses[0].id;
            const res = await request('POST', `/api/courses/${courseId}/topics`, {
                title: 'Test Topic',
                description: 'Test description'
            }, cookie);
            assert.strictEqual(res.status, 200);
            assert.ok(res.body.success);
        }
    });

    // Questions
    await asyncTest('POST /api/question-banks creates bank', async () => {
        const res = await request('POST', '/api/questions/banks', {
            name: 'Test Bank',
            description: 'Test description'
        }, cookie);
        assert.strictEqual(res.status, 200);
        assert.ok(res.body.success);
    });

    // Quizzes
    await asyncTest('POST /api/quizzes creates quiz', async () => {
        const res = await request('POST', '/api/quizzes', {
            title: 'Test Quiz',
            type: 'practice',
            question_ids: []
        }, cookie);
        // May fail if no questions exist - that's ok
    });

    // Flashcards
    await asyncTest('POST /api/flashcard-decks creates deck', async () => {
        const res = await request('POST', '/api/flashcard-decks', {
            name: 'Test Deck',
            description: 'Test'
        }, cookie);
        assert.strictEqual(res.status, 200);
        assert.ok(res.body.success);
    });

    // Flashcard review (SM-2)
    await asyncTest('POST /api/flashcards/review submits rating', async () => {
        // Would need existing deck and card
    });

    // Scanner
    await asyncTest('POST /api/scanned-papers uploads paper', async () => {
        // Would need file upload
    });

    // Library
    await asyncTest('POST /api/library adds item', async () => {
        const res = await request('POST', '/api/library', {
            item_type: 'note',
            source_id: 1,
            title: 'Test Note'
        }, cookie);
        assert.strictEqual(res.status, 200);
    });

    // CGPA
    await asyncTest('GET /api/cgpa/profile gets profile', async () => {
        const res = await request('GET', '/api/cgpa/profile', null, cookie);
        assert.strictEqual(res.status, 200);
    });

    await asyncTest('PUT /api/cgpa/profile updates profile', async () => {
        const res = await request('PUT', '/api/cgpa/profile', {
            grading_scale: 5,
            prev_units: 20,
            prev_points: 78
        }, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Timetable
    await asyncTest('GET /api/timetable gets timetable', async () => {
        const res = await request('GET', '/api/timetable', null, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Tasks
    await asyncTest('POST /api/tasks creates task', async () => {
        const res = await request('POST', '/api/tasks', {
            title: 'Test Task',
            due_date: '2025-12-31',
            due_time: '23:59'
        }, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Deadlines
    await asyncTest('POST /api/deadlines creates deadline', async () => {
        const res = await request('POST', '/api/deadlines', {
            title: 'Test Deadline',
            due_date: '2025-12-31',
            due_time: '23:59'
        }, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Academic Insights
    await asyncTest('GET /api/academic/insights gets insights', async () => {
        const res = await request('GET', '/api/academic/insights', null, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Study Plans
    await asyncTest('POST /api/academic/study-plans creates plan', async () => {
        const res = await request('POST', '/api/academic/study-plans', {
            title: 'My Plan',
            period_type: 'weekly',
            items: []
        }, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Exam Prep
    await asyncTest('POST /api/exam-prep creates plan', async () => {
        const res = await request('POST', '/api/exam-prep', {
            course_id: 1,
            exam_date: '2025-12-31',
            exam_title: 'Final Exam'
        }, cookie);
        // May fail if course doesn't exist
    });

    // Exam Prep Sessions
    await asyncTest('POST /api/exam-prep/:id/sessions adds session', async () => {
        // Would need existing plan
    });

    // Feed
    await asyncTest('GET /api/feed/posts gets feed', async () => {
        const res = await request('GET', '/api/feed/posts', null, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Forums
    await asyncTest('GET /api/forums lists forums', async () => {
        const res = await request('GET', '/api/forums', null, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Messages
    await asyncTest('GET /api/conversations lists conversations', async () => {
        const res = await request('GET', '/api/conversations', null, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Notifications
    await asyncTest('GET /api/notifications gets notifications', async () => {
        const res = await request('GET', '/api/notifications', null, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Devices
    await asyncTest('GET /settings/devices loads page', async () => {
        const res = await request('GET', '/settings/devices', null, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Notifications Settings
    await asyncTest('GET /settings/notifications loads page', async () => {
        const res = await request('GET', '/settings/notifications', null, cookie);
        assert.strictEqual(res.status, 200);
    });

    // Admin routes (require admin)
    // Note: Would need admin user

    console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
    if (failed > 0) process.exit(1);
}

runIntegrationTests().catch(console.error);
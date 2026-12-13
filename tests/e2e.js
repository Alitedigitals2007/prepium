'use strict';

const http = require('http');
const assert = require('assert');

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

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
                ...(data ? { 'Content-Length': Buffer.byteLength(JSON.stringify(data)) } : {}),
                ...(cookie ? { 'Cookie': cookie } : {})
            }
        };

        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                const setCookie = res.headers['set-cookie'];
                let cookie = null;
                if (setCookie) {
                    cookie = setCookie.map(c => c.split(';')[0]).join('; ');
                }
                try {
                    const parsed = body ? JSON.parse(body) : {};
                    resolve({ status: res.statusCode, body: parsed, headers: res.headers, cookie });
                } catch (e) {
                    resolve({ status: res.statusCode, body, headers: res.headers, cookie });
                }
            });
        });

        req.on('error', reject);
        req.setTimeout(10000);
        if (data) req.write(JSON.stringify(data));
        req.end();
    });
}

async function runE2ETests() {
    let passed = 0;
    let failed = 0;

    function test(name, fn) {
        try {
            fn();
            console.log('  ✓', name);
            return true;
        } catch (err) {
            console.error('  ✗', name, '-', err.message);
            return false;
        }
    }

    async function asyncTest(name, fn) {
        try {
            await fn();
            console.log('  ✓', name);
            return true;
        } catch (err) {
            console.error('  ✗', name, '-', err.message);
            return false;
        }
    }

    console.log('\n=== E2E Tests ===\n');

    let cookie = null;
    let userId = null;

    // Test 1: Full signup flow
    const email = `e2e_${Date.now()}@example.com`;
    const password = 'TestPass123!';
    
    await (async () => {
        try {
            const res = await request('POST', '/auth/signup', {
                fullname: 'E2E Test User',
                email,
                password,
                university_id: 1
            });
            assert.strictEqual(res.status, 302);
            console.log('  ✓ Signup redirects to login');
        } catch (err) {
            console.error('  ✗ Signup -', err.message);
            return;
        }
    })();

    // Login
    await (async () => {
        try {
            const res = await request('POST', '/auth/login', { email, password });
            assert.strictEqual(res.status, 200);
            assert.ok(res.body.success);
            console.log('  ✓ Login successful');
        } catch (err) {
            console.error('  ✗ Login -', err.message);
            return;
        }
    })();

    // Get cookie from login
    const loginRes = await request('POST', '/auth/login', { email, password });
    if (loginRes.headers['set-cookie']) {
        cookie = loginRes.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
    }

    // Test dashboard loads
    await (async () => {
        try {
            const res = await request('GET', '/', null, cookie);
            assert.strictEqual(res.status, 200);
            console.log('  ✓ Dashboard loads');
        } catch (err) {
            console.error('  ✗ Dashboard -', err.message);
        }
    })();

    // Test study course page
    await (async () => {
        try {
            const res = await request('GET', '/study', null, cookie);
            assert.strictEqual(res.status, 200);
            console.log('  ✓ Study hub loads');
        } catch (err) {
            console.error('  ✗ Study hub -', err.message);
        }
    })();

    // Test materials page
    await (async () => {
        try {
            const res = await request('GET', '/materials', null, cookie);
            assert.strictEqual(res.status, 200);
            console.log('  ✓ Materials page loads');
        } catch (err) {
            console.error('  ✗ Materials -', err.message);
        }
    })();

    // Test topics page
    await (async () => {
        try {
            const res = await request('GET', '/topics', null, cookie);
            assert.strictEqual(res.status, 200);
            console.log('  ✓ Topics page loads');
        } catch (err) {
            console.error('  ✗ Topics -', err.message);
        }
    })();

    // Test quiz page
    await (async () => {
        try {
            const res = await request('GET', '/study/quizzes', null, cookie);
            assert.strictEqual(res.status, 200);
            console.log('  ✓ Quiz page loads');
        } catch (err) {
            console.error('  ✗ Quiz -', err.message);
        }
    })();

    // Test flashcards page
    await (async () => {
        try {
            const res = await request('GET', '/study/flashcards', null, cookie);
            assert.strictEqual(res.status, 200);
            console.log('  ✓ Flashcards page loads');
        } catch (err) {
            console.error('  ✗ Flashcards -', err.message);
        }
    })();

    // Test scanner page
    await (async () => {
        try {
            const res = await request('GET', '/scanner', null, cookie);
            assert.strictEqual(res.status, 200);
            console.log('  ✓ Scanner page loads');
        } catch (err) {
            console.error('  ✗ Scanner -', err.message);
        }
    })();

    // Test library page
    await (async () => {
        try {
            const res = await request('GET', '/library', null, cookie);
            assert.strictEqual(res.status, 200);
            console.log('  ✓ Library page loads');
        } catch (err) {
            console.error('  ✗ Library -', err.message);
        }
    })();

    // Test profile page
    await (async () => {
        try {
            const res = await request('GET', '/profile', null, cookie);
            assert.strictEqual(res.status, 200);
            console.log('  ✓ Profile page loads');
        } catch (err) {
            console.error('  ✗ Profile -', err.message);
        }
    })();

    // Test settings pages
    const settingsPages = ['/settings/profile', '/settings/security', '/settings/devices', '/settings/notifications', '/settings/privacy'];
    for (const page of settingsPages) {
        await (async () => {
            try {
                const res = await request('GET', page, null, cookie);
                assert.strictEqual(res.status, 200);
                console.log(`  ✓ ${page} loads`);
            } catch (err) {
                console.error(`  ✗ ${page} -`, err.message);
            }
        })();
    }

    // Test chat page
    await (async () => {
        try {
            const res = await request('GET', '/chat', null, cookie);
            assert.strictEqual(res.status, 200);
            console.log('  ✓ Chat page loads');
        } catch (err) {
            console.error('  ✗ Chat -', err.message);
        }
    })();

    // Test notifications page
    await (async () => {
        try {
            const res = await request('GET', '/notifications', null, cookie);
            assert.strictEqual(res.status, 200);
            console.log('  ✓ Notifications page loads');
        } catch (err) {
            console.error('  ✗ Notifications -', err.message);
        }
    })();

    // Test logout
    await (async () => {
        try {
            const res = await request('GET', '/logout', null, cookie);
            assert.strictEqual(res.status, 302);
            console.log('  ✓ Logout works');
        } catch (err) {
            console.error('  ✗ Logout -', err.message);
        }
    })();

    // Test 404 page
    await (async () => {
        try {
            const res = await request('GET', '/nonexistent-page', null, cookie);
            assert.strictEqual(res.status, 404);
            console.log('  ✓ 404 page works');
        } catch (err) {
            console.error('  ✗ 404 -', err.message);
        }
    })();

    console.log('\n=== E2E Tests Complete ===');
}

runE2ETests().catch(console.error);
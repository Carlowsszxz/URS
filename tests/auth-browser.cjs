// Run with Node.js and Playwright installed: node tests/auth-browser.cjs
// Auth is mocked; these tests never contact Supabase or send email.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/URS\//, '/');
    const file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404).end();
        return;
    }
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.end(fs.readFileSync(file));
});

async function run() {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ headless: true });
    let passed = 0;
    async function scenario(name, settings, callback) {
        const context = await browser.newContext();
        await context.addInitScript(settings => {
            window.__test = { calls: [], ...settings };
            localStorage.setItem('learning-progress', 'preserve-me');
            if (settings.cachedEmail) localStorage.setItem('userEmail', 'cached@example.com');
        }, settings);
        await context.route('**/*', async route => {
            const url = route.request().url();
            if (url === base + '/home.html') {
                return route.fulfill({ contentType: 'text/html', body: '<h1>Signed in destination</h1>' });
            }
            if (url.includes('cdn.jsdelivr.net/npm/@supabase/supabase-js')) {
                return route.fulfill({ contentType: 'text/javascript', body: `
                    const t = window.__test;
                    const user = t.user ? { id: 'test-user', email: 'test@example.com' } : null;
                    window.supabase = { createClient: () => ({ auth: {
                        async getUser() { if(t.delay) await new Promise(r=>setTimeout(r,t.delay)); return {data:{user},error:null}; },
                        async getSession() {
                            if(t.delay) await new Promise(r=>setTimeout(r,t.delay));
                            const session = user && t.sessionFromGetSession !== false ? {user} : null;
                            return {data:{session},error:null};
                        },
                        onAuthStateChange(callback) {
                            const timer = setTimeout(() => callback(user ? 'PASSWORD_RECOVERY' : 'INITIAL_SESSION', user ? {user} : null), t.eventDelay || t.delay || 0);
                            return {data:{subscription:{unsubscribe(){clearTimeout(timer);}}}};
                        },
                        async resetPasswordForEmail(email, options) {
                            t.calls.push({method:'recover',email,options});
                            if(t.sendDelay) await new Promise(r=>setTimeout(r,t.sendDelay));
                            return {error:t.sendError || null};
                        },
                        async signInWithPassword(input) {t.calls.push({method:'login',input}); return {data:{},error:{message:'Invalid login credentials'}};},
                        async signUp(input) {t.calls.push({method:'signup',input}); return {data:{user:{}},error:null};},
                        async updateUser(input) {t.calls.push({method:'update',input}); return {error:t.updateError || null};},
                        async signOut(options) {t.calls.push({method:'signout',options}); return {error:t.signOutError || null};}
                    }})};
                ` });
            }
            if (!url.startsWith(base)) return route.abort();
            return route.continue();
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        try {
            await callback(page, base);
            assert.deepEqual(errors, [], 'No uncaught page errors');
            console.log(`PASS ${name}`);
            passed++;
        } finally { await context.close(); }
    }
    const calls = page => page.evaluate(() => window.__test.calls);
    const openForgot = async (page, prefix = '') => {
        await page.goto(base + prefix + '/index.html');
        await page.locator('.forgot-password').click();
        await page.locator('#forgotEmail').fill('test@example.com');
    };
    const fillReset = async page => {
        await page.locator('#newPassword').fill('NewPassword123');
        await page.locator('#confirmPassword').fill('NewPassword123');
    };
    try {
        await scenario('stale cached email stays on login without revoking sessions', { cachedEmail: true }, async page => {
            await page.goto(base + '/index.html');
            await page.waitForTimeout(150);
            assert.ok(page.url().endsWith('/index.html'));
            assert.equal((await calls(page)).length, 0);
        });
        await scenario('confirmation session is accepted without cached email', { user: true }, async page => {
            await page.goto(base + '/index.html');
            await page.waitForURL('**/home.html');
            assert.equal(await page.evaluate(() => localStorage.getItem('userEmail')), 'test@example.com');
        });
        await scenario('recovery keeps deployment subfolder and shows success', {}, async page => {
            await openForgot(page, '/URS');
            await page.locator('#forgotPasswordForm button').click();
            await page.waitForFunction(() => !document.getElementById('resetSuccessMessage').classList.contains('hidden'));
            assert.equal((await calls(page))[0].options.redirectTo, base + '/URS/reset-password.html');
            assert.equal(await page.locator('#forgotPasswordForm').isVisible(), false);
            await page.locator('#closeForgotPasswordModal').click();
            await page.locator('.forgot-password').click();
            assert.equal(await page.locator('#forgotPasswordForm').isVisible(), true);
        });
        await scenario('SMTP failure never shows success and permits retry', { sendError: { code:'unexpected_failure', message:'Error sending recovery email' } }, async page => {
            await openForgot(page);
            await page.locator('#forgotPasswordForm button').click();
            await page.waitForFunction(() => document.getElementById('forgotEmailError').textContent);
            assert.match(await page.locator('#forgotEmailError').textContent(), /Error sending recovery email/);
            assert.equal(await page.locator('#resetSuccessMessage').isVisible(), false);
            assert.equal(await page.locator('#forgotPasswordForm button').isEnabled(), true);
        });
        await scenario('invalid recovery address is rejected before calling provider', {}, async page => {
            await openForgot(page);
            await page.locator('#forgotEmail').fill('invalid');
            await page.locator('#forgotPasswordForm button').click();
            assert.equal((await calls(page)).length, 0);
        });
        await scenario('duplicate recovery submissions send only one request', { sendDelay: 250 }, async page => {
            await openForgot(page);
            await page.locator('#forgotPasswordForm').evaluate(form => {
                form.dispatchEvent(new Event('submit', {cancelable:true}));
                form.dispatchEvent(new Event('submit', {cancelable:true}));
            });
            assert.equal((await calls(page)).length, 1);
        });
        await scenario('existing six-character password reaches provider', {}, async page => {
            await page.goto(base + '/index.html');
            await page.locator('#email').fill('test@example.com');
            await page.locator('#password').fill('Ab1234');
            await page.locator('#termsAgreement').check();
            await page.locator('#loginButton').click();
            await page.waitForFunction(() => window.__test.calls.some(c => c.method === 'login'));
        });
        await scenario('terms requirement is enforced before login', {}, async page => {
            await page.goto(base + '/index.html');
            await page.locator('#email').fill('test@example.com');
            await page.locator('#password').fill('Ab1234');
            await page.locator('#loginButton').click();
            assert.equal((await calls(page)).length, 0);
        });
        await scenario('registration confirmation returns to deployed subfolder', {}, async page => {
            await page.goto(base + '/URS/register.html');
            for (const [id,value] of Object.entries({studentId:'TEST',fullName:'Test User',email:'test@example.com',password:'Password123',confirmPassword:'Password123'})) {
                await page.locator('#' + id).fill(value);
            }
            await page.locator('#registerBtn').click();
            await page.waitForFunction(() => window.__test.calls.some(c => c.method === 'signup'));
            assert.equal((await calls(page))[0].input.options.emailRedirectTo, base + '/URS/index.html');
        });
        await scenario('invalid reset session hides form and cannot update password', {}, async page => {
            await page.goto(base + '/reset-password.html');
            assert.equal(await page.locator('#resetPasswordForm').isVisible(), false);
            assert.equal(await page.locator('#resetError').isVisible(), true);
            await page.locator('#resetPasswordForm').evaluate(form => form.dispatchEvent(new Event('submit', {cancelable:true})));
            assert.equal((await calls(page)).length, 0);
        });
        await scenario('reset waits for session validation and stylesheet loads', { user:true, delay:500 }, async page => {
            await page.goto(base + '/reset-password.html');
            assert.equal(await page.locator('#resetPasswordForm').isVisible(), false);
            await page.locator('#resetPasswordForm').waitFor({state:'visible'});
            assert.ok(await page.evaluate(() => [...document.styleSheets].some(s => s.href?.endsWith('/Styles/styles.css') && s.cssRules.length)));
        });
        await scenario('reset accepts recovery event when the first session read is empty', { user:true, sessionFromGetSession:false, eventDelay:100 }, async page => {
            await page.goto(base + '/reset-password.html');
            await page.locator('#resetPasswordForm').waitFor({state:'visible'});
            assert.equal(await page.locator('#resetError').isVisible(), false);
        });
        await scenario('reset validates password before update', {user:true}, async page => {
            await page.goto(base + '/reset-password.html');
            await page.locator('#newPassword').fill('short');
            await page.locator('#confirmPassword').fill('short');
            await page.locator('#resetPasswordForm button[type=submit]').click();
            assert.equal((await calls(page)).length, 0);
            await page.locator('#newPassword').fill('Password123');
            await page.locator('#resetPasswordForm button[type=submit]').click();
            assert.equal((await calls(page)).length, 0);
        });
        await scenario('successful reset signs out locally and preserves learning data', {user:true}, async page => {
            await page.goto(base + '/reset-password.html');
            await fillReset(page);
            await page.locator('#resetPasswordForm button[type=submit]').click();
            await page.waitForFunction(() => window.__test.calls.some(c=>c.method==='signout'));
            assert.deepEqual((await calls(page)).map(c=>c.method), ['update','signout']);
            assert.equal((await calls(page))[1].options.scope, 'local');
            assert.equal(await page.evaluate(() => localStorage.getItem('learning-progress')), 'preserve-me');
            assert.equal(await page.locator('#resetPasswordForm').isVisible(), false);
        });
        await scenario('password update failure remains actionable', {user:true,updateError:{message:'Password update rejected'}}, async page => {
            await page.goto(base + '/reset-password.html');
            await fillReset(page);
            await page.locator('#resetPasswordForm button[type=submit]').click();
            await page.waitForFunction(() => !document.getElementById('resetError').classList.contains('hidden'));
            assert.equal(await page.locator('#resetSuccess').isVisible(), false);
            assert.equal(await page.locator('#resetPasswordForm button[type=submit]').isEnabled(), true);
        });
        console.log(`${passed} browser regression checks passed (mocked Auth).`);
    } finally {
        await browser.close();
        await new Promise(resolve => server.close(resolve));
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; server.close(); });

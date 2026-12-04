// Run with local Chrome and Playwright (or PLAYWRIGHT_MODULE). Backend is mocked.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { mock, server } = require('./responsive-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve(process.argv[2] || path.join(require('node:os').tmpdir(), 'urs-home-functional-qa'));

async function run() {
    fs.mkdirSync(output, { recursive: true });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ headless: true, channel: 'chrome' });
    const signOutCalls = [];
    async function contextFor(mode = 'authenticated', reducedMotion = 'reduce') {
        const context = await browser.newContext({ reducedMotion });
        await context.exposeFunction('recordSignOut', options => signOutCalls.push(options));
        await context.addInitScript(`if (location.pathname === '/home.html') {` + mock + `
            window.supabaseClient.auth.signOut = async options => {
                await window.recordSignOut(options); return { error: null };
            };
            if (${JSON.stringify(mode)} === 'missingEmail') {
                localStorage.removeItem('userEmail');
                window.supabaseClient.auth.onAuthStateChange = () => ({data:{subscription:{unsubscribe(){}}}});
            }
            if (${JSON.stringify(mode)} === 'missingSession') window.supabaseClient.auth.getSession = async () => ({data:{session:null}});
            if (${JSON.stringify(mode)} === 'sessionError') window.supabaseClient.auth.getSession = async () => { throw Error('Test session error'); };
        }`);
        await context.route('**/*', route => {
            const url = route.request().url();
            if (url.startsWith(base)) {
                // Destination placeholders verify navigation without running unrelated pages.
                if (/\/(index|course|first-mass|games)\.html$/.test(url)) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Destination</title><h1>Destination</h1>' });
                return route.continue();
            }
            if (url.includes('supabase-js')) return route.fulfill({ contentType: 'text/javascript', body: '' });
            return route.abort();
        });
        return context;
    }
    try {
        const context = await contextFor();
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(base + '/home.html');
        await page.waitForSelector('.fact.active');
        await page.evaluate(() => document.fonts.ready);
        assert.ok(page.url().endsWith('/home.html'), 'Authenticated visitor stays on homepage');
        await page.clock.install();
        assert.equal(await page.locator('.facts-section button, .fact-dot, #factCounter').count(), 0, 'No controls, progress dots, or numbering');
        assert.equal(await page.locator('.fact').count(), 9, 'All nine original facts are present');
        assert.equal(await page.locator('.fact.active').evaluate(e => getComputedStyle(e).transitionDuration), '0s', 'Reduced motion disables fading');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'mainContent', 'Keyboard skip link reaches main content');

        for (const width of [320,375,600,601,768,900,901,1024,1280,1440,1920]) {
            await page.setViewportSize({ width, height: 900 });
            const carousel = page.locator('#factsCarousel');
            const height = await carousel.evaluate(e => e.clientHeight);
            for (let i = 0; i < 9; i++) {
                assert.equal(await page.locator('.fact.active').count(), 1);
                assert.equal(await page.locator('.fact[aria-hidden="false"]').count(), 1);
                const clipped = await page.locator('.fact.active').evaluate(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1);
                assert.equal(clipped, false, `Fact ${i+1} fits at ${width}px`);
                assert.equal(await carousel.evaluate(e => e.clientHeight), height, 'Fact changes do not shift the layout');
                await page.clock.fastForward(6000);
                await page.waitForFunction(() => document.querySelectorAll('.fact.active').length === 1);
            }
            assert.match(await page.locator('.fact.active h2').innerText(), /A man of many talents/, 'The loop returns to the first of nine facts');
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
            if ([375,768,1024,1440].includes(width)) {
                await page.evaluate(() => window.scrollTo(0,0));
                assert.ok(await page.locator('.skip-link').evaluate(e => e.getBoundingClientRect().bottom <= 0), 'Skip link stays offscreen until focused');
                await page.screenshot({ path: path.join(output, `home-${width}-full.png`), fullPage: true, animations: 'disabled' });
            }
        }
        // Sweep intermediate browser sizes, including both sides of each breakpoint.
        for (let width = 320; width <= 1920; width += 40) {
            await page.setViewportSize({ width, height: 700 });
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px: no overflow`);
        }
        const design = await page.evaluate(() => {
            const body = getComputedStyle(document.body);
            const heading = getComputedStyle(document.querySelector('.hero-title'));
            const root = getComputedStyle(document.documentElement);
            return {
                bodyFont: body.fontFamily, headingFont: heading.fontFamily,
                burgundy: body.getPropertyValue('--burgundy').trim(),
                appBurgundy: root.getPropertyValue('--app-burgundy').trim(),
                headerHeight: document.querySelector('.header-container').clientHeight,
                labels: document.querySelectorAll('.seal-label').length
            };
        });
        assert.equal(design.headingFont, design.bodyFont, 'Landing page uses the shared system font');
        assert.match(design.bodyFont, /Segoe UI/, 'Shared typography stylesheet is active');
        assert.equal(design.burgundy, design.appBurgundy, 'Landing palette follows shared app tokens');
        assert.equal(design.headerHeight, 72, 'Compact system header');
        assert.equal(design.labels, 0, 'Decorative seal labels removed');
        await page.setViewportSize({ width: 812, height: 375 });
        for (const cta of ['.home-button--primary', '.home-button--secondary']) {
            await page.evaluate(() => window.scrollTo(0, 0));
            await page.locator(cta).click();
            assert.ok(page.url().endsWith('#topics'), 'Both hero actions lead to explore');
        }
        assert.ok(page.url().endsWith('#topics'));
        assert.ok((await page.locator('#navigationTitle').boundingBox()).y >= (await page.locator('.header').boundingBox()).height, 'Sticky header does not cover anchor title');
        for (const destination of ['course.html','first-mass.html','games.html']) {
            await page.locator(`.nav-menu [href="${destination}"]`).click();
            assert.ok(page.url().endsWith('/' + destination), `Navigation reaches ${destination}`);
            await page.goto(base + '/home.html');
        }
        await page.evaluate(() => { localStorage.setItem('test-extra', 'value'); sessionStorage.setItem('test-extra', 'value'); });
        await page.locator('.logout-btn').click();
        await page.waitForURL(base + '/index.html');
        assert.deepEqual(signOutCalls, [{ scope: 'global' }]);
        assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0,0], 'Logout clears stored session data');
        assert.deepEqual(errors, [], 'No browser runtime errors');
        await context.close();

        for (const mode of ['missingEmail','missingSession','sessionError']) {
            const context = await contextFor(mode);
            const page = await context.newPage();
            await page.goto(base + '/home.html');
            await page.waitForURL(base + '/index.html');
            await context.close();
        }
        const rotating = await contextFor('authenticated', 'no-preference');
        const reading = await rotating.newPage();
        await reading.goto(base + '/home.html');
        await reading.waitForSelector('.fact.active');
        await reading.locator('.facts-section').hover();
        await reading.waitForFunction(() => document.querySelector('.fact.active h2').textContent === 'The Cavite Mutiny');
        await reading.waitForTimeout(180);
        const fading = await reading.locator('.fact').evaluateAll(slides => slides.slice(0, 2).map(e => Number(getComputedStyle(e).opacity)));
        assert.ok(fading.every(opacity => opacity > 0 && opacity < 1), 'Outgoing and incoming facts crossfade');
        await reading.waitForTimeout(700);
        assert.equal(await reading.locator('.fact.active').evaluate(e => getComputedStyle(e).opacity), '1', 'New fact finishes fading in');
        assert.equal(await reading.locator('.fact').first().evaluate(e => getComputedStyle(e).visibility), 'hidden', 'Outgoing fact finishes fading out');
        assert.equal(await reading.locator('.facts-section button, .fact-dot, #factCounter').count(), 0);
        await rotating.close();
        console.log('PASS homepage: nine facts loop at 11 widths, no controls or numbering, crossfade, reduced motion, 41 intermediate widths, links, keyboard access, auth redirects and logout.');
        console.log('Screenshots: ' + output);
    } finally {
        await browser.close();
        server.close();
    }
}
run().catch(error => { console.error(error); server.close(); process.exitCode = 1; });

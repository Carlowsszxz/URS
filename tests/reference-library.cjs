// Read-only browser checks for the library, shared icons, and labeled sign-out.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { mock, server, root } = require('./responsive-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.join(require('node:os').tmpdir(), 'urs-reference-library-qa');

async function run() {
    fs.mkdirSync(output, { recursive: true });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ headless: true, channel: 'chrome' });
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    await context.addInitScript(mock);
    const icons = await context.request.get('https://unpkg.com/lucide@0.468.0/dist/umd/lucide.js').then(r => r.text());
    await context.route('**/*', route => {
        const url = route.request().url();
        if (url.startsWith(base)) return route.continue();
        if (url.includes('supabase-js')) return route.fulfill({ contentType: 'text/javascript', body: mock });
        if (url.includes('unpkg.com/lucide')) return route.fulfill({ contentType: 'text/javascript', body: icons });
        return route.abort();
    });
    try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(base + '/reference.html');
        await page.waitForSelector('.sidebar-nav');
        const cards = page.locator('.reference-card:visible');
        assert.equal(await cards.count(), 6);
        await page.locator('[data-filter="books"]').click();
        assert.equal(await cards.count(), 2);
        await page.locator('#referenceSearch').fill('Alporha');
        assert.equal(await cards.count(), 1);
        assert.equal(await page.locator('[data-count]:visible').innerText(), '1 title');
        await page.locator('[data-filter="videos"]').click();
        assert.equal(await cards.count(), 0, 'Category changes preserve and combine with search');
        assert.ok(await page.locator('#referenceEmpty').isVisible());
        await page.locator('#resetReferences').click();
        assert.equal(await cards.count(), 6);
        assert.equal(await page.locator('[aria-pressed="true"]').innerText(), 'All resources');
        await page.locator('#referenceSearch').fill('Rizal');
        assert.equal(await cards.count(), 1, 'Only the matching video appears');
        await page.locator('#referenceSearch').fill('[');
        assert.equal(await cards.count(), 0, 'Search punctuation is treated as plain text');
        await page.locator('#resetReferences').click();
        await page.locator('.book-citation summary').first().focus();
        await page.keyboard.press('Enter');
        assert.ok(await page.locator('.citation-content').first().isVisible(), 'Book details open with keyboard');
        await page.keyboard.press('Enter');
        await page.locator('.page-title h1').click();
        const links = await page.locator('.resource-link').evaluateAll(links => links.map(a => ({ href: a.href, rel: a.rel, target: a.target })));
        assert.equal(links.length, 4);
        links.forEach(a => { assert.ok(a.href.startsWith('https://youtu.be/')); assert.equal(a.target, '_blank'); assert.ok(a.rel.includes('noopener')); });
        for (const width of [320, 375, 640, 768, 1024, 1280, 1440, 1920]) {
            await page.setViewportSize({ width, height: 1000 });
            await page.waitForTimeout(200);
            const bounds = await page.evaluate(() => {
                const button = document.querySelector('.header-logout-btn').getBoundingClientRect();
                return { overflow: document.documentElement.scrollWidth > innerWidth + 1, button: { x: button.x, right: button.right, width: button.width, height: button.height }, label: getComputedStyle(document.querySelector('.logout-label')).display };
            });
            assert.equal(bounds.overflow, false, `No page overflow at ${width}`);
            assert.ok(bounds.button.x >= 0 && bounds.button.right <= width, `Sign-out fits at ${width}`);
            assert.notEqual(bounds.label, 'none');
            if ([375, 1440].includes(width)) {
                await page.locator('.main-content').evaluate(e => e.scrollTop = 0);
                await page.screenshot({ path: path.join(output, `reference-${width}.png`) });
            }
        }
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.locator('.library-section[data-category="videos"]').scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(output, 'reference-videos-1440.png') });
        // Shared source, geometry, and stroke prevent home/sidebar drift.
        const navigation = ['radio', 'book-open', 'calendar'];
        const sidebarUses = await page.locator('.sidebar-nav [data-nav-icon]').evaluateAll(icons => icons.map(i => [i.dataset.navIcon, i.querySelector('use').getAttribute('href')]));
        await page.goto(base + '/home.html');
        for (const name of navigation) {
            assert.equal(await page.locator(`.nav-menu [data-nav-icon="${name}"] use`).getAttribute('href'), sidebarUses.find(([key]) => key === name)[1]);
        }
        assert.ok(await page.locator('.logout-label').isVisible());
        await page.screenshot({ path: path.join(output, 'home-1440.png') });

        // Check both current and legacy headers: the sign-out label stays visible.
        const labeledFiles = fs.readdirSync(root).filter(file => file.endsWith('.html') && (fs.readFileSync(path.join(root, file), 'utf8').includes('logout-label') || fs.readFileSync(path.join(root, file), 'utf8').includes('JS/shared-app-shell.js')));
        for (const file of labeledFiles) {
            await page.goto(base + '/' + file);
            for (const width of [375, 1440]) {
                await page.setViewportSize({ width, height: 1000 });
                await page.waitForTimeout(120);
                assert.ok(await page.locator('.logout-label').isVisible(), `${file} has a visible sign-out label at ${width}`);
                const fits = await page.locator('.logout-label').evaluate(e => {
                    const r = e.getBoundingClientRect();
                    const button = e.closest('button').getBoundingClientRect();
                    return r.left >= button.left && r.right <= button.right && button.left >= 0 && button.right <= innerWidth;
                });
                assert.ok(fits, `${file}: sign-out label fits its button and screen at ${width}`);
            }
        }
        // Verify the shared sign-out still makes one global call and redirects.
        await page.goto(base + '/reference.html');
        await page.evaluate(() => {
            window.logoutCalls = [];
            window.supabaseClient.auth.signOut = async options => { window.logoutCalls.push(options); return { error: new Error('Test failure') }; };
        });
        await page.locator('.logout-btn').click();
        await page.waitForFunction(() => !document.querySelector('.logout-btn').disabled);
        assert.equal(await page.locator('.logout-label').innerText(), 'Sign out');
        assert.deepEqual(await page.evaluate(() => window.logoutCalls), [{ scope: 'global' }]);
        await page.evaluate(() => { window.supabaseClient.auth.signOut = async () => ({ error: null }); });
        await page.locator('.logout-btn').click();
        await page.waitForURL(base + '/index.html');
        assert.deepEqual(errors, [], 'No runtime errors');
        console.log(`PASS library search, filters, empty state, book details, links, 8 widths, home/sidebar symbols, ${labeledFiles.length} page labels at 2 widths, and logout. Screenshots: ${output}`);
    } finally {
        await browser.close();
        server.close();
    }
}
run().catch(error => { console.error(error); server.close(); process.exitCode = 1; });

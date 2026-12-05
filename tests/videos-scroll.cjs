// Exercise real wheel scrolling, including attempts to scroll beyond both ends.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { mock, server } = require('./responsive-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.join(require('node:os').tmpdir(), 'urs-videos-scroll-qa');

function inspect() {
    const main = document.querySelector('.main-content');
    const root = document.scrollingElement;
    const bg = e => e ? getComputedStyle(e).backgroundColor : null;
    const box = e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height }; };
    return {
        viewport: [innerWidth, innerHeight], windowScroll: scrollY,
        rootHeight: root.scrollHeight, rootClient: root.clientHeight,
        mainScroll: main.scrollTop, mainHeight: main.scrollHeight, mainClient: main.clientHeight,
        mainBox: box(main), headerBox: box(document.querySelector('.header')),
        background: { root: bg(document.documentElement), body: bg(document.body), main: bg(main) },
        layers: document.elementsFromPoint(innerWidth * .7, innerHeight * .7).slice(0, 5).map(e => ({ tag: e.tagName, cls: e.className, bg: bg(e) }))
    };
}

async function run() {
    fs.mkdirSync(output, { recursive: true });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ headless: true, channel: 'chrome' });
    const context = await browser.newContext();
    await context.addInitScript(mock);
    const icons = await context.request.get('https://unpkg.com/lucide@0.468.0/dist/umd/lucide.js').then(r => r.text());
    await context.route('**/*', route => {
        const url = route.request().url();
        if (url.startsWith(base)) return route.continue();
        if (url.includes('supabase-js')) return route.fulfill({ contentType: 'text/javascript', body: mock });
        if (url.includes('unpkg.com/lucide')) return route.fulfill({ contentType: 'text/javascript', body: icons });
        if (url.startsWith('https://www.youtube.com/embed/')) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Video player</title><button>Play</button>' });
        return route.abort();
    });
    const results = [];
    try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        function assertPinned(state, label) {
            assert.equal(state.windowScroll, 0, label + ': outer page must not scroll');
            assert.ok(state.rootHeight <= state.rootClient + 1, label + ': hidden text must not enlarge the document');
            assert.equal(state.headerBox.top, 0, label + ': header stays at the top');
            assert.equal(state.mainBox.top, state.headerBox.bottom, label + ': content stays below the header');
            assert.equal(state.mainBox.bottom, state.viewport[1], label + ': content still fills the screen');
        }
        for (const [width, height] of [[1440, 900], [1280, 900], [1024, 900], [768, 900], [375, 900], [1440, 500], [375, 600]]) {
            await page.setViewportSize({ width, height });
            for (const mode of ['poster', 'playing', 'filtered']) {
                await page.goto(base + '/videos.html');
                await page.waitForTimeout(150);
                if (mode === 'playing') await page.locator('#watchPreview').click();
                if (mode === 'filtered') await page.locator('#videoSearch').fill('Rizal');
                await page.locator('.main-content').evaluate(e => e.scrollTop = 0);
                const label = `${width}x${height} ${mode}`;
                assertPinned(await page.evaluate(inspect), label);
                await page.mouse.move(width * .7, height - 80);
                for (const delta of [8000, 8000, 8000, -24000, -24000]) {
                    await page.mouse.wheel(0, delta);
                    await page.waitForTimeout(180);
                    const state = { mode, delta, ...await page.evaluate(inspect) };
                    results.push(state);
                    assertPinned(state, label);
                    if (delta > 0) {
                        assert.equal(state.mainScroll, state.mainHeight - state.mainClient, label + ': footer is reachable');
                    } else {
                        assert.equal(state.mainScroll, 0, label + ': reverse scrolling reaches the player');
                    }
                }
                if (mode === 'poster' && height === 900) {
                    await page.locator('.main-content').evaluate(e => e.scrollTop = e.scrollHeight);
                    await page.screenshot({ path: path.join(output, `scroll-${width}.png`) });
                }
                // End/Home use the same scroll container for keyboard users.
                await page.locator('.main-content').focus();
                await page.keyboard.press('Control+End');
                await page.waitForTimeout(180);
                assertPinned(await page.evaluate(inspect), label + ' keyboard End');
                await page.keyboard.press('Control+Home');
                await page.waitForTimeout(180);
                assertPinned(await page.evaluate(inspect), label + ' keyboard Home');
            }
            console.log(`PASS ${width}x${height}: poster, playback, filters, repeated wheel scrolling, and keyboard navigation`);
        }
        assert.deepEqual(errors, [], 'No browser runtime errors');
        fs.writeFileSync(path.join(output, 'scroll-measurements.json'), JSON.stringify(results, null, 2));
        console.log(`${results.length} scroll checks passed. Screenshots: ${output}`);
    } finally { await browser.close(); server.close(); }
}
run().catch(error => { console.error(error); server.close(); process.exitCode = 1; });

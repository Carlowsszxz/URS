// Read-only checks: backend and embedded YouTube documents are mocked.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { mock, server } = require('./responsive-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.join(require('node:os').tmpdir(), 'urs-videos-library-qa');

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
        if (url.startsWith('https://i.ytimg.com/')) return route.continue();
        if (url.startsWith('https://www.youtube.com/embed/')) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Video player fixture</title><button>Play</button>' });
        return route.abort();
    });
    try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(base + '/videos.html');
        await page.waitForSelector('.sidebar-nav');
        assert.equal(await page.locator('.sidebar-nav [aria-current="page"]').innerText(), 'Videos');
        const cards = page.locator('.video-card:visible');
        assert.equal(await cards.count(), 4);
        assert.equal(await page.locator('iframe').count(), 0, 'Player loads only when requested');
        assert.deepEqual(await cards.evaluateAll(es => es.map(e => e.dataset.videoId)), ['qQgYPV-mAUY', '5CwmcUCwuv8', 'Dtc9q_V8_hs', 'YPLn_u0x5k4']);
        assert.equal(await page.locator('#watchTitle').innerText(), 'First Mass (1521)');
        assert.equal(await page.locator('.video-select[aria-pressed="true"]').count(), 1);
        for (const topic of ['early', 'colonial', 'revolution', 'rizal']) {
            await page.locator(`[data-video-filter="${topic}"]`).click();
            assert.equal(await cards.count(), 1);
            assert.equal(await cards.getAttribute('data-topic'), topic);
            assert.equal(await page.locator('#videoCount').innerText(), '1 video');
        }
        await page.locator('[data-video-filter="all"]').click();
        await page.locator('#videoSearch').fill('Xiao');
        assert.equal(await cards.count(), 3, 'Creator search works');
        await page.locator('[data-video-filter="early"]').click();
        assert.equal(await cards.count(), 0, 'Search and topic filters combine');
        assert.ok(await page.locator('#videoEmpty').isVisible());
        await page.locator('#resetVideos').click();
        assert.equal(await cards.count(), 4);
        await page.locator('#videoSearch').fill('Butuan Limasawa');
        assert.equal(await cards.count(), 1, 'Search supports multiple words in the description');
        await page.locator('#videoSearch').fill('[');
        assert.equal(await cards.count(), 0, 'Punctuation remains literal');
        await page.locator('#resetVideos').click();

        const first = page.locator('.video-card').first();
        const second = page.locator('.video-card').nth(1);
        await page.locator('#watchPreview').focus();
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('iframe').count(), 1);
        assert.equal(await page.locator('#watchPreview').isVisible(), false);
        assert.match(await page.locator('#watchPlayer iframe').getAttribute('src'), /qQgYPV-mAUY\?autoplay=1&rel=0$/);
        await second.locator('.video-select').focus();
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('iframe').count(), 1, 'Only one video plays at a time');
        assert.match(await page.locator('#watchPlayer iframe').getAttribute('src'), /5CwmcUCwuv8\?autoplay=1&rel=0$/);
        assert.equal(await second.locator('.video-select').getAttribute('aria-pressed'), 'true');
        assert.equal(await first.locator('.video-select').getAttribute('aria-pressed'), 'false');
        assert.equal(await page.locator('#watchTitle').innerText(), 'Cavite Mutiny (1872)');
        assert.equal(await page.locator('#watchCreator').innerText(), 'Xiao Time');
        assert.match(await page.locator('#watchDescription').innerText(), /armed uprising/);
        assert.ok(await page.locator('#watchExternal').getAttribute('href').then(href => href.endsWith('/5CwmcUCwuv8')));
        assert.ok((await page.locator('#watchPlayer').boundingBox()).y >= 64, 'Selection brings the large player into view below the header');
        // Re-selecting the active video does not restart playback.
        await page.locator('#watchPlayer iframe').evaluate(e => e.dataset.testPlaying = 'true');
        await second.locator('.video-select').click();
        assert.equal(await page.locator('#watchPlayer iframe').getAttribute('data-test-playing'), 'true');
        await page.locator('#stopVideo').click();
        assert.equal(await page.locator('iframe').count(), 0);
        assert.ok(await page.locator('#watchPreview').isVisible());
        assert.equal(await page.locator('#watchPreview').getAttribute('aria-label'), 'Play Cavite Mutiny (1872)');
        await first.locator('.video-select').click();
        await page.locator('[data-video-filter="rizal"]').click();
        assert.equal(await page.locator('iframe').count(), 1, 'Browsing filters leaves the separate player running');
        assert.equal(await page.locator('#watchTitle').innerText(), 'First Mass (1521)');
        await page.locator('#videoSearch').fill('no matching topic');
        assert.ok(await page.locator('#videoEmpty').isVisible());
        assert.equal(await page.locator('iframe').count(), 1, 'Empty collection results leave the player intact');
        await page.locator('#resetVideos').click();
        for (const card of await page.locator('.video-card').all()) {
            await card.locator('.video-select').click();
            assert.equal(await page.locator('#watchTitle').innerText(), await card.locator('h3').innerText());
            assert.ok((await page.locator('#watchPlayer iframe').getAttribute('src')).includes(await card.getAttribute('data-video-id')));
            assert.equal(await page.locator('.video-select[aria-pressed="true"]').count(), 1);
        }
        await page.locator('#stopVideo').click();
        await first.locator('.video-select').click();
        await page.locator('#stopVideo').click();
        await page.locator('[data-video-filter="all"]').click();
        const external = await page.locator('.video-external-link').evaluateAll(es => es.map(e => ({ href: e.href, target: e.target, rel: e.rel })));
        external.forEach(a => { assert.ok(a.href.startsWith('https://youtu.be/')); assert.equal(a.target, '_blank'); assert.ok(a.rel.includes('noopener')); });
        await page.locator('.page-title h1').click();
        for (const width of [320, 375, 640, 768, 800, 801, 1024, 1280, 1440, 1920]) {
            await page.setViewportSize({ width, height: 1000 });
            await page.waitForTimeout(160);
            const fits = await page.locator('.video-card').evaluateAll(es => es.every(e => e.scrollWidth <= e.clientWidth + 1));
            assert.ok(fits, `Cards fit at ${width}`);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `Page fits at ${width}`);
            const player = await page.locator('#watchPlayer').boundingBox();
            assert.ok(Math.abs(player.width / player.height - 16 / 9) < 0.01, `Player keeps 16:9 at ${width}`);
            const content = await page.locator('.reference-library').boundingBox();
            assert.ok(Math.abs(player.width - content.width) < 2, `Player fills the content width at ${width}`);
            if (width === 1440) assert.ok(player.width >= 1000 && player.height >= 560, 'Desktop player is comfortable without fullscreen');
            await page.locator('#watchPreview').click();
            const frame = await page.locator('#watchPlayer iframe').boundingBox();
            assert.ok(Math.abs(frame.width - player.width) <= 2 && Math.abs(frame.height - player.height) <= 2, `Embedded playback fills the stage at ${width}`);
            await page.locator('#stopVideo').click();
            if ([375, 1440].includes(width)) {
                await page.locator('.main-content').evaluate(e => e.scrollTop = 0);
                await page.screenshot({ path: path.join(output, `videos-${width}.png`) });
                await page.locator('.video-study-guide').scrollIntoViewIfNeeded();
                await page.screenshot({ path: path.join(output, `videos-guide-${width}.png`) });
            }
        }
        assert.deepEqual(errors, []);
        // Missing thumbnails leave the themed poster and its play control usable.
        await page.route('https://i.ytimg.com/**', route => route.abort());
        await page.reload();
        await page.waitForFunction(() => document.getElementById('watchPoster').src.includes('/hqdefault.jpg'));
        assert.ok(await page.locator('#watchPreview').isVisible());
        await page.locator('#watchPreview').click();
        assert.equal(await page.locator('#watchPlayer iframe').count(), 1);
        console.log(`PASS large 16:9 player, four video selections, keyboard playback, search/filter independence, stop/restart, thumbnail fallback, external links, and 10 viewport widths. Screenshots: ${output}`);
    } finally {
        await browser.close();
        server.close();
    }
}
run().catch(error => { console.error(error); server.close(); process.exitCode = 1; });

// Real feed rendering and delete handlers with a mocked backend; no live posts are changed.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { server, mock } = require('./responsive-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.join(require('node:os').tmpdir(), 'urs-post-delete-qa');

async function run() {
    fs.mkdirSync(output, { recursive: true });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ headless: true, channel: 'chrome' });
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    await context.addInitScript(mock);
    const response = await context.request.get('https://unpkg.com/lucide@0.468.0/dist/umd/lucide.js');
    const icons = await response.text();
    await context.route('**/*', route => {
        const url = route.request().url();
        if (url.startsWith(base)) return route.continue();
        if (url.includes('supabase-js')) return route.fulfill({ contentType: 'text/javascript', body: '' });
        if (url.includes('unpkg.com/lucide')) return route.fulfill({ contentType: 'text/javascript', body: icons });
        return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.goto(base + '/course.html');
        await page.waitForTimeout(350);
        await page.evaluate(() => {
            const feed = Object.create(CourseInterface.prototype);
            feed.currentUser = { id: 'responsive-qa' };
            const row = (id, author_id, extra = {}) => ({
                id, author_id, author_name: author_id === 'responsive-qa' ? 'Your Account' : 'Another Learner',
                author_email: 'qa@example.com', author_avatar_url: '/Images/favicon.png',
                content: 'A history discussion for reviewing post controls.', created_at: new Date().toISOString(), ...extra
            });
            const state = window.deleteTest = {
                feed, requests: [], notices: [], fail: false,
                rows: [row('mine', 'responsive-qa'), row('other', 'another-user'),
                    row('shared-mine', 'responsive-qa', { original_post_id: 'original-other', original_author_id: 'another-user' }),
                    row('shared-other', 'another-user', { original_post_id: 'original-mine', original_author_id: 'responsive-qa' })]
            };
            const container = document.getElementById('posts-container') || document.createElement('div');
            container.id = 'posts-container';
            document.querySelector('.discussion-section').append(container);
            state.render = () => {
                container.replaceChildren(...state.rows.map(post => feed.createPostElement(post)));
                window.lucide.createIcons();
            };
            feed.showNotification = (message, type) => state.notices.push({ message, type });
            feed.loadPostsFromDatabase = async () => state.render();
            const originalFrom = window.supabaseClient.from.bind(window.supabaseClient);
            window.supabaseClient.from = table => {
                const original = originalFrom(table);
                if (table !== 'posts') return original;
                return new Proxy(original, { get(target, key) {
                    if (key !== 'delete') return target[key];
                    return () => {
                        const filters = [];
                        const query = {
                            eq(column, value) { filters.push([column, value]); return query; },
                            then(resolve) {
                                state.requests.push(filters);
                                if (state.fail) return Promise.resolve(resolve({ error: { message: 'Mock deletion failed' } }));
                                state.rows = state.rows.filter(post => !filters.every(([column, value]) => post[column] === value));
                                return Promise.resolve(resolve({ error: null }));
                            }
                        };
                        return query;
                    };
                }});
            };
            state.render();
        });
        const card = id => page.locator(`.post-card[data-post-id="${id}"]`);
        assert.equal(await card('mine').getByRole('button', { name: 'Delete post' }).count(), 1);
        assert.equal(await card('other').locator('.delete-post-btn, .post-menu-btn').count(), 0);
        assert.equal(await card('shared-mine').locator('.delete-post-btn').count(), 1);
        assert.equal(await card('shared-other').locator('.delete-post-btn').count(), 0);
        assert.equal(await page.locator('.shared-post-content .delete-post-btn, .post-menu-btn').count(), 0);
        assert.equal(await card('mine').locator('.delete-post-btn svg.lucide-trash-2').count(), 1, 'Trash icon renders');
        for (const width of [375, 768, 1440]) {
            await page.setViewportSize({ width, height: 1100 });
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
            await page.screenshot({ path: path.join(output, `feed-delete-${width}.png`), fullPage: true });
        }
        // A fabricated event cannot delete another author's row.
        await page.evaluate(async () => {
            const state = window.deleteTest;
            await state.feed.handleDeletePost({ preventDefault() {}, currentTarget: {} }, state.rows[1]);
            state.feed.currentUser = null;
            if (state.feed.renderDeletePostButton(state.rows[0]) !== '') throw Error('Signed-out delete control');
            state.feed.currentUser = { id: 'responsive-qa' };
        });
        assert.equal(await page.evaluate(() => deleteTest.requests.length), 0);
        page.once('dialog', dialog => dialog.dismiss());
        await card('mine').getByRole('button', { name: 'Delete post' }).click();
        assert.equal(await page.evaluate(() => deleteTest.requests.length), 0, 'Cancel preserves the post');
        await page.evaluate(() => { deleteTest.fail = true; });
        page.once('dialog', dialog => dialog.accept());
        await card('mine').getByRole('button', { name: 'Delete post' }).click();
        await page.waitForFunction(() => deleteTest.requests.length === 1);
        await page.waitForFunction(() => !document.querySelector('[data-post-id="mine"] .delete-post-btn').disabled);
        assert.equal(await card('mine').count(), 1, 'Failed deletion preserves the post and allows retry');
        await page.evaluate(() => { deleteTest.fail = false; });
        page.once('dialog', dialog => dialog.accept());
        await card('mine').getByRole('button', { name: 'Delete post' }).click();
        await page.waitForFunction(() => !document.querySelector('.post-card[data-post-id="mine"]'));
        page.once('dialog', dialog => dialog.accept());
        await card('shared-mine').getByRole('button', { name: 'Delete post' }).click();
        await page.waitForFunction(() => !document.querySelector('.post-card[data-post-id="shared-mine"]'));
        assert.deepEqual(await page.evaluate(() => deleteTest.requests), [
            [['id', 'mine'], ['author_id', 'responsive-qa']],
            [['id', 'mine'], ['author_id', 'responsive-qa']],
            [['id', 'shared-mine'], ['author_id', 'responsive-qa']]
        ], 'Deletes are owner-filtered and shared entries delete once using the correct ID');
        assert.equal(await card('other').count(), 1);
        assert.equal(await card('shared-other').count(), 1);
        assert.deepEqual(errors, []);
        console.log('PASS: owner-only trash controls, regular/shared posts, no placeholder dots, cancellation, error retry, single delete requests, owner filters, and responsive feed.');
        console.log('Screenshots: ' + output);
    } finally { await browser.close(); server.close(); }
}
run().catch(error => { console.error(error); server.close(); process.exitCode = 1; });

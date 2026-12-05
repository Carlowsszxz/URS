// Real feed and comment controls with an in-memory backend; no live data is changed.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { server, mock } = require('./responsive-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.join(require('node:os').tmpdir(), 'urs-course-comments-qa');

async function run() {
    fs.mkdirSync(output, { recursive: true });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ headless: true, channel: 'chrome' });
    const context = await browser.newContext({ reducedMotion: 'reduce', timezoneId: 'Asia/Manila' });
    await context.addInitScript(mock);
    const icons = await (await context.request.get('https://unpkg.com/lucide@0.468.0/dist/umd/lucide.js')).text();
    await context.route('**/*', route => {
        const url = route.request().url();
        if (url.startsWith(base)) return route.continue();
        if (url.includes('unpkg.com/lucide')) return route.fulfill({ contentType: 'text/javascript', body: icons });
        if (url.includes('supabase-js')) return route.fulfill({ contentType: 'text/javascript', body: '' });
        return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.goto(base + '/course.html');
        await page.waitForTimeout(250);
        await page.evaluate(() => {
            const feed = Object.create(CourseInterface.prototype);
            feed.currentUser = { id: 'responsive-qa', email: 'qa@example.com', user_metadata: { full_name: 'Carlos Pogi' } };
            feed.feedProfileMap = new Map(['responsive-qa', 'celia', 'miguel', 'althea'].map((id, i) => [id, {
                id, full_name: ['Carlos Pogi', 'Celia Santos', 'Miguel Reyes', 'Althea Cruz'][i], avatar_url: '/Images/favicon.png'
            }]));
            feed.isSpamAction = () => false;
            const ago = minutes => new Date(Date.now() - minutes * 60000).toISOString();
            const comment = (id, author_id, content, parent_comment_id = null, minutes = 60) => ({
                id, post_id: 1, author_id, author_name: feed.feedProfileMap.get(author_id).full_name,
                author_email: `${author_id}@example.com`, content, parent_comment_id, image_url: null, created_at: ago(minutes)
            });
            const state = window.commentsTest = {
                feed, requests: [], uploads: [], removals: [], fail: '', legacy: false, nextId: 10,
                comments: [comment(1, 'celia', 'Kaya niyo yan! Matagal na rin naman kayong naghahanda.'),
                    comment(2, 'miguel', 'Tama! Basta confident lang sa sarili. Kaya natin to!', 1, 45),
                    comment(3, 'althea', 'Good luck, Geraldine! Rooting for you and the team!', null, 32),
                    comment(4, 'althea', 'You have got this!', 1, 30), comment(5, 'celia', 'See you at the defense.', 1, 25)],
                likes: [{ comment_id: 1, user_id: 'another-user' }]
            };
            window.supabaseClient.from = table => {
                const filters = [];
                let action = 'select', values, columns = '';
                const query = {
                    select(value) { columns = value || ''; return query; },
                    insert(value) { action = 'insert'; values = value; return query; },
                    update(value) { action = 'update'; values = value; return query; },
                    delete() { action = 'delete'; return query; },
                    eq(key, value) { filters.push(row => String(row[key]) === String(value)); return query; },
                    in(key, value) { filters.push(row => value.map(String).includes(String(row[key]))); return query; },
                    order() { return query; },
                    async then(resolve) {
                        state.requests.push({ table, action, values });
                        await new Promise(resolve => setTimeout(resolve, 45));
                        if (state.legacy && table === 'comments' && columns.includes('parent_comment_id')) return resolve({ error: { code: '42703' } });
                        if (state.fail === `${table}:${action}`) return resolve({ error: { message: 'Expected test failure' } });
                        let rows = table === 'comments' ? state.comments : table === 'comment_likes' ? state.likes : [];
                        if (action === 'insert' && table === 'comments') {
                            const row = { ...values[0], id: state.nextId++, created_at: new Date().toISOString() };
                            state.comments.push(row);
                        }
                        if (action === 'insert' && table === 'comment_likes') state.likes.push(values);
                        if (action === 'delete' && table === 'comment_likes') state.likes = state.likes.filter(row => !filters.every(test => test(row)));
                        if (action === 'delete' && table === 'comments') {
                            const deleted = state.denyDelete ? [] : state.comments.filter(row => filters.every(test => test(row)) && row.author_id === feed.currentUser.id);
                            const ids = new Set(deleted.map(row => row.id));
                            state.comments.filter(row => ids.has(row.parent_comment_id)).forEach(row => ids.add(row.id));
                            state.comments = state.comments.filter(row => !ids.has(row.id));
                            state.likes = state.likes.filter(row => !ids.has(row.comment_id));
                            return resolve({ data: deleted.map(row => ({ id: row.id })), error: null });
                        }
                        if (action === 'select') rows = rows.filter(row => filters.every(test => test(row)));
                        return resolve({ data: rows, error: null, count: rows.length });
                    }
                };
                return query;
            };
            window.supabaseClient.storage.from = bucket => ({
                async upload(name, file) {
                    state.uploads.push({ bucket, name, type: file.type });
                    return { error: state.fail === 'upload' ? { message: 'Expected upload failure' } : null };
                },
                getPublicUrl: () => ({ data: { publicUrl: location.origin + '/Images/favicon.png' } }),
                async remove(paths) { state.removals.push(...paths); return { error: null }; }
            });
            const container = document.getElementById('posts-container') || document.createElement('div');
            container.id = 'posts-container';
            document.querySelector('.discussion-section').append(container);
            container.replaceChildren(...[1, 2].map(id => feed.createPostElement({
                id, author_id: 'responsive-qa', author_name: id === 1 ? 'Geraldine Teballa Albina' : 'Marvin Dela Cruz',
                author_email: 'qa@example.com', content: id === 1 ? 'goodluck sa defense, gais' : 'Sino po may summary ng Katipunan? Need ko for tomorrow’s class.',
                created_at: ago(120 * id), comments_count: id === 1 ? 5 : 0, likes_count: 24
            }, false, feed.feedProfileMap)));
            window.lucide.createIcons();
        });
        const card = id => page.locator(`.post-card[data-post-id="${id}"]`);
        const first = card(1);
        await first.getByRole('button', { name: 'Show comments', exact: true }).click();
        await first.locator('.feed-comment-row').nth(2).waitFor();
        assert.equal(await page.locator('#commentsModal').count(), 0, 'Comments open inline');
        assert.equal(await first.locator('.feed-comment-replies .feed-comment-row').count(), 1);
        assert.equal(await first.locator('.feed-comment-submit').isDisabled(), true);
        assert.equal(await page.evaluate(() => commentsTest.feed.commentTimeAgo(new Date(Date.now() - 45 * 60000).toISOString().replace('Z', ''))), '45 minutes ago', 'Legacy UTC timestamps have correct relative time in Manila');
        await first.getByRole('button', { name: 'View 2 more replies', exact: true }).click();
        assert.equal(await first.locator('.feed-comment-replies .feed-comment-row').count(), 3);
        await first.getByRole('button', { name: 'Hide replies', exact: true }).click();
        assert.equal(await first.locator('.feed-comment-replies .feed-comment-row').count(), 1);

        for (const width of [375, 768, 945, 1440]) {
            await page.setViewportSize({ width, height: 950 });
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
            const overflow = await first.locator('.post-comments').evaluate(section => [...section.querySelectorAll('*')].filter(e => {
                if (!e.getClientRects().length || e instanceof SVGElement) return false;
                const r = e.getBoundingClientRect(), parent = section.getBoundingClientRect();
                return r.right > parent.right + 1 || r.left < parent.left - 1;
            }).map(e => e.className));
            assert.deepEqual(overflow, [], `No comment overflow at ${width}px`);
            await page.screenshot({ path: path.join(output, `comments-${width}.png`) });
        }
        await page.setViewportSize({ width: 1440, height: 950 });
        const input = first.getByRole('textbox', { name: 'Write a comment', exact: true });
        await input.fill('My unsent draft');
        await first.getByRole('button', { name: 'Hide comments', exact: true }).click();
        assert.equal(await first.locator('.post-comments').isVisible(), false);
        await first.getByRole('button', { name: 'Show comments', exact: true }).click();
        assert.equal(await input.inputValue(), 'My unsent draft');
        await card(2).getByRole('button', { name: 'Show comments', exact: true }).click();
        await card(2).locator('.feed-comments-empty').waitFor();
        assert.equal(await card(2).getByRole('textbox').inputValue(), '', 'Separate post drafts');

        const like = first.locator('[data-comment-id="1"] > .feed-comment-bubble .feed-comment-like');
        await like.click();
        await page.waitForFunction(() => document.querySelector('[data-comment-id="1"] .feed-comment-like').getAttribute('aria-pressed') === 'true');
        assert.equal(await like.locator('span').textContent(), '2');
        await like.click();
        await page.waitForFunction(() => document.querySelector('[data-comment-id="1"] .feed-comment-like').getAttribute('aria-pressed') === 'false');
        assert.equal(await like.locator('span').textContent(), '1');
        await page.evaluate(() => { commentsTest.fail = 'comment_likes:insert'; });
        await like.click();
        await first.getByRole('status').filter({ hasText: 'Could not save your like' }).waitFor();
        assert.equal(await like.getAttribute('aria-pressed'), 'false');
        assert.equal(await like.locator('span').textContent(), '1');

        await page.evaluate(() => { commentsTest.fail = 'comments:insert'; });
        await first.getByRole('button', { name: 'Comment', exact: true }).click();
        await first.getByRole('status').filter({ hasText: 'Your draft is saved here' }).waitFor();
        assert.equal(await input.inputValue(), 'My unsent draft');
        await page.evaluate(() => { commentsTest.fail = ''; });
        await input.fill('<img src=x onerror="window.commentXss=true">');
        await input.press('Enter');
        await first.locator('form').evaluate(form => form.requestSubmit());
        await first.locator('[data-comment-id="10"]').waitFor();
        assert.equal(await page.evaluate(() => commentsTest.requests.filter(request => request.table === 'comments' && request.action === 'insert' && request.values[0].content.includes('onerror')).length), 1, 'Repeated submit does not duplicate comments');
        assert.equal(await first.locator('[data-comment-id="10"] .feed-comment-text').textContent(), '<img src=x onerror="window.commentXss=true">');
        assert.equal(await page.evaluate(() => window.commentXss), undefined);
        assert.equal(await first.locator('.comment-btn span').textContent(), '6');
        assert.equal(await first.locator('.post-comments').isVisible(), true);
        assert.equal(await input.inputValue(), '');
        assert.equal(await first.locator('.feed-comment-submit').isDisabled(), true);

        await first.locator('[data-comment-id="2"]').getByRole('button', { name: 'Reply to Miguel Reyes' }).click();
        await first.getByRole('textbox', { name: 'Write a reply', exact: true }).fill('Thanks for the encouragement!');
        await first.getByRole('button', { name: 'Reply', exact: true }).last().click();
        await first.locator('[data-comment-id="11"]').waitFor();
        assert.equal(await page.evaluate(() => commentsTest.comments.find(c => c.id === 11).parent_comment_id), 1, 'Reply to reply stays in root thread');
        assert.equal(await first.locator('.feed-comment-replies [data-comment-id="11"]').count(), 1);

        const file = { name: 'image.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(__dirname, '..', 'Images', 'favicon.png')) };
        await first.locator('input[type="file"]').setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('bad') });
        await first.getByRole('status').filter({ hasText: 'Choose a PNG' }).waitFor();
        await first.locator('input[type="file"]').setInputFiles(file);
        assert.equal(await first.locator('.feed-comment-image-preview').isVisible(), true);
        await first.getByRole('button', { name: 'Remove image', exact: true }).click();
        assert.equal(await first.locator('.feed-comment-image-preview').isVisible(), false);
        await first.locator('input[type="file"]').setInputFiles(file);
        await page.evaluate(() => { commentsTest.fail = 'comments:insert'; });
        await first.getByRole('button', { name: 'Comment', exact: true }).click();
        await first.getByRole('status').filter({ hasText: 'Your draft is saved here' }).waitFor();
        assert.equal(await first.locator('.feed-comment-image-preview').isVisible(), true);
        await page.waitForFunction(() => commentsTest.removals.length === 1);
        await page.evaluate(() => { commentsTest.fail = ''; });
        await first.getByRole('button', { name: 'Comment', exact: true }).click();
        await first.locator('[data-comment-id="12"] .feed-comment-attachment').waitFor();
        assert.equal(await page.evaluate(() => commentsTest.comments.find(c => c.id === 12).content), '', 'Image-only comment persists');
        assert.equal(await first.locator('.feed-comment-image-preview').isVisible(), false);
        assert.equal(await first.locator('.comment-btn span').textContent(), '8');

        // Only the author can delete; cancellation, denied writes, and failures retain the comment.
        assert.equal(await first.locator('[data-comment-id="1"] > .feed-comment-bubble .feed-comment-delete').count(), 0);
        await page.evaluate(async () => {
            const section = document.querySelector('[data-post-id="1"] .post-comments');
            await commentsTest.feed.deleteComment(section, commentsTest.comments.find(row => row.id === 1));
        });
        assert.equal(await page.evaluate(() => commentsTest.requests.filter(r => r.table === 'comments' && r.action === 'delete').length), 0);
        const deleteComment = first.locator('[data-comment-id="10"]').getByRole('button', { name: 'Delete your comment', exact: true });
        page.once('dialog', dialog => dialog.dismiss());
        await deleteComment.click();
        assert.equal(await page.evaluate(() => commentsTest.requests.filter(r => r.table === 'comments' && r.action === 'delete').length), 0);
        await page.evaluate(() => { commentsTest.fail = 'comments:delete'; });
        page.once('dialog', dialog => dialog.accept());
        await deleteComment.click();
        await first.getByRole('status').filter({ hasText: 'Could not delete your comment' }).waitFor();
        assert.equal(await deleteComment.isEnabled(), true);
        assert.equal(await first.locator('.comment-btn span').textContent(), '8');
        await page.evaluate(() => { commentsTest.fail = ''; commentsTest.denyDelete = true; });
        page.once('dialog', dialog => dialog.accept());
        await deleteComment.click();
        await first.getByRole('status').filter({ hasText: 'Could not delete your comment' }).waitFor();
        assert.equal(await deleteComment.isEnabled(), true, 'A zero-row deletion is not reported as success');
        await page.evaluate(() => { commentsTest.denyDelete = false; });

        // Replies have their own delete control and update the root's reply count.
        page.once('dialog', dialog => dialog.accept());
        await first.locator('[data-comment-id="11"]').getByRole('button', { name: 'Delete your reply', exact: true }).click();
        await first.getByRole('status').filter({ hasText: 'Comment deleted.' }).waitFor();
        assert.equal(await first.locator('[data-comment-id="11"]').count(), 0);
        assert.equal(await first.locator('.comment-btn span').textContent(), '7');
        await page.evaluate(async () => {
            const section = document.querySelector('[data-post-id="1"] .post-comments');
            const reply = { ...commentsTest.comments.find(row => row.id === 2), id: 90, parent_comment_id: 10 };
            commentsTest.comments.push(reply);
            commentsTest.likes.push({ comment_id: 90, user_id: 'another-user' });
            await commentsTest.feed.loadCommentsForPost(1, section);
            commentsTest.feed.setCommentReply(section, reply);
        });
        await first.getByRole('textbox', { name: 'Write a reply', exact: true }).fill('Keep this draft');
        await page.setViewportSize({ width: 375, height: 950 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        await page.screenshot({ path: path.join(output, 'comment-delete-375.png') });
        const beforeDelete = await page.evaluate(() => commentsTest.requests.filter(r => r.table === 'comments' && r.action === 'delete').length);
        page.once('dialog', async dialog => {
            assert.equal(dialog.message(), 'Delete this comment and all its replies?');
            await dialog.accept();
        });
        await deleteComment.click();
        await page.evaluate(() => {
            const section = document.querySelector('[data-post-id="1"] .post-comments');
            commentsTest.feed.deleteComment(section, commentsTest.comments.find(row => row.id === 10));
        });
        await first.getByRole('status').filter({ hasText: 'Comment deleted.' }).waitFor();
        assert.equal(await page.evaluate(() => commentsTest.requests.filter(r => r.table === 'comments' && r.action === 'delete').length), beforeDelete + 1, 'Repeated deletion is ignored while pending');
        assert.equal(await first.locator('[data-comment-id="10"], [data-comment-id="90"]').count(), 0);
        assert.equal(await first.locator('.comment-btn span').textContent(), '6');
        assert.equal(await input.inputValue(), 'Keep this draft');
        assert.equal(await first.locator('.feed-reply-context').isVisible(), false, 'Deleting a reply target clears the reply context');
        assert.equal(await page.evaluate(() => commentsTest.likes.some(row => row.comment_id === 90)), false);
        page.once('dialog', dialog => dialog.accept());
        await first.locator('[data-comment-id="12"]').getByRole('button', { name: 'Delete your comment', exact: true }).click();
        await first.getByRole('status').filter({ hasText: 'Comment deleted.' }).waitFor();
        assert.equal(await first.locator('[data-comment-id="12"]').count(), 0, 'Image-only comments can be deleted');

        // Legacy schema still reads and posts text, without advertising unavailable interactions.
        await page.evaluate(async () => {
            commentsTest.legacy = true;
            const section = document.querySelector('[data-post-id="2"] .post-comments');
            await commentsTest.feed.loadCommentsForPost(2, section);
        });
        assert.equal(await card(2).locator('.feed-comment-image-picker').isVisible(), false);
        await card(2).getByRole('textbox').fill('Legacy text comment');
        await card(2).getByRole('button', { name: 'Comment', exact: true }).click();
        await card(2).locator('[data-comment-id="13"]').waitFor();
        assert.equal(await card(2).locator('.feed-comment-reply, .feed-comment-like').count(), 0);
        page.once('dialog', dialog => dialog.accept());
        await card(2).getByRole('button', { name: 'Delete your comment', exact: true }).click();
        await card(2).getByRole('status').filter({ hasText: 'Comment deleted.' }).waitFor();
        assert.equal(await card(2).locator('.comment-btn span').textContent(), '0');
        assert.equal(await card(2).locator('.feed-comments-empty').count(), 1);
        assert.equal(await page.evaluate(() => commentsTest.requests.some(r => r.table === 'posts' && r.action === 'update' && r.values.comments_count === 0)), true, 'Legacy deletion syncs the post count');

        // A failed fetch offers a retry and remains scoped to its own post.
        await page.evaluate(async () => {
            commentsTest.fail = 'comments:select';
            const section = document.querySelector('[data-post-id="2"] .post-comments');
            await commentsTest.feed.loadCommentsForPost(2, section);
        });
        await card(2).getByRole('button', { name: 'Try again' }).waitFor();
        await page.evaluate(() => { commentsTest.fail = ''; });
        await card(2).getByRole('button', { name: 'Try again' }).click();
        await page.waitForFunction(() => !document.querySelector('[data-post-id="2"] .feed-comments-list').getAttribute('aria-busy').includes('true'));
        assert.deepEqual(errors, []);
        console.log('PASS: inline threads, responsive layout, independent drafts, hide/show, reply expansion, likes and rollback, safe text, failed submission retry, nested replies, image validation/removal/upload/cleanup, owner-only deletion, cancellation, deletion failures and retry, duplicate deletion guard, reply cascades, counters, legacy fallback, and fetch retry.');
        console.log('Screenshots: ' + output);
    } finally { await browser.close(); server.close(); }
}
run().catch(error => { console.error(error); server.close(); process.exitCode = 1; });

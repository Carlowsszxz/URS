// Run against real page/database helpers with fixture-only Supabase reads and writes.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { server } = require('./responsive-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.join(require('node:os').tmpdir(), 'urs-concept-map-qa');
const fixture = () => {
    const state = window.mapFixture = {
        user: { id: 'map-user', email: 'learner@example.com', user_metadata: { full_name: 'Maria Santos' } },
        maps: [{ id: 'map-a', root_word: 'Philippine History', description: 'Explore the ideas, people, and events that shaped a nation.', is_active: true }, { id: 'map-b', root_word: 'Katipunan', description: 'Connect people and ideas in the revolutionary movement.', is_active: true }],
        nodes: [], writes: [], reads: [], failRead: false, failWrite: false, readDelays: {}, writeDelay: 0
    };
    const node = (id, word, parent_id = null) => ({ id, map_id: 'map-a', user_id: 'author-' + id, word, parent_id, color: '#193f68', relationship_label: parent_id ? 'part of' : 'explores', user_name: 'Student ' + id, position_x: null, position_y: null, created_at: '2026-12-04T09:00:00Z' });
    state.makeNode = node;
    state.nodes.push(node('reform', 'Reform Movement'), node('literature', 'Literature', 'reform'), node('revolution', 'Revolution'), node('independence', 'Independence', 'revolution'), { ...node('bonifacio', 'Andres Bonifacio'), map_id: 'map-b' });
    function query(table) {
        let filters = [], action = 'read', payload, single = false;
        const q = new Proxy({}, { get(_, key) {
            if (key === 'then') return resolve => {
                const matches = row => filters.every(([column, value]) => row[column] === value);
                if (action === 'read') {
                    state.reads.push({ table, filters: [...filters] });
                    const data = table === 'concept_maps' ? state.maps.filter(matches) : state.nodes.filter(matches);
                    const result = (state.failRead || (state.failNodeRead && table === 'concept_nodes_with_users')) ? { error: { message: 'Mock read failed' }, data: null } : { data: single ? (data[0] || null) : structuredClone(data), error: null };
                    const map = filters.find(([column]) => column === 'map_id')?.[1];
                    return new Promise(done => setTimeout(() => done(resolve(result)), state.readDelays[map] || 0));
                }
                state.writes.push({ action, table, filters: [...filters], payload: payload && structuredClone(payload) });
                let result;
                if (state.failWrite) result = { data: null, error: { message: 'Mock save failed' } };
                else if (action === 'insert') {
                    const row = Array.isArray(payload) ? payload[0] : payload;
                    if (state.nodes.some(node => node.map_id === row.map_id && node.user_id === row.user_id)) result = { data: null, error: { code: '23505', message: 'One contribution per map' } };
                    else { const saved = { ...row, id: 'mine-' + state.writes.length, user_name: 'Maria Santos', created_at: new Date().toISOString() }; state.nodes.push(saved); result = { data: saved, error: null }; }
                } else {
                    const rows = state.nodes.filter(matches);
                    if (!rows.length || rows.some(row => row.user_id !== state.user?.id)) result = { data: null, error: { code: 'PGRST116', message: 'No owned row' } };
                    else {
                        if (action === 'update') rows.forEach(row => Object.assign(row, payload));
                        else { const ids = new Set(rows.map(row => row.id)); state.nodes = state.nodes.filter(row => !ids.has(row.id)); state.nodes.forEach(row => { if (ids.has(row.parent_id)) row.parent_id = null; }); }
                        result = { data: single ? rows[0] : rows, error: null };
                    }
                }
                return new Promise(done => setTimeout(() => done(resolve(result)), state.writeDelay));
            };
            if (key === 'eq') return (column, value) => { filters.push([column, value]); return q; };
            if (key === 'single' || key === 'maybeSingle') return () => { single = true; return q; };
            if (key === 'insert' || key === 'update') return data => { action = key; payload = data; return q; };
            if (key === 'delete') return () => { action = key; return q; };
            return () => q;
        }});
        return q;
    }
    const client = { auth: {
        getUser: async () => ({ data: { user: state.user }, error: null }),
        getSession: async () => ({ data: { session: state.user ? { user: state.user } : null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signOut: async options => { state.signOut = options; return { error: null }; }
    }, from: query };
    window.supabaseClient = client; window.supabase = { createClient: () => client };
};
async function run() {
    fs.mkdirSync(output, { recursive: true });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ headless: true, channel: 'chrome' });
    async function newContext(setup) {
        const context = await browser.newContext({ reducedMotion: 'reduce', acceptDownloads: true });
        await context.addInitScript(fixture);
        if (setup) await context.addInitScript(setup);
        await context.route('**/*', route => {
            const url = route.request().url();
            if (url.startsWith(base)) return route.continue();
            if (url.includes('supabase-js')) return route.fulfill({ contentType: 'text/javascript', body: '' });
            return route.abort();
        });
        return context;
    }
    const context = await newContext(); const page = await context.newPage(); const errors = [];
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', async dialog => { console.log('Unexpected dialog: ' + dialog.message()); await dialog.dismiss(); });
    const loaded = () => page.waitForFunction(() => ready() && !blocked());
    const writes = () => page.evaluate(() => mapFixture.writes.length);
    const waitDialogClosed = () => page.waitForFunction(() => !document.getElementById('addWordModal').open && !mapState.saving);
    const openAdd = async () => { await page.locator('#addWord').click(); await page.locator('#addWordModal').waitFor({ state: 'visible' }); };
    try {
        await page.goto(base + '/structured-concept-map.html'); await loaded();
        assert.equal(await page.locator('.map-node').count(), 5);
        assert.equal(await page.locator('.connection-line').count(), 4);
        assert.equal(await page.locator('#nodeCount').innerText(), '4');
        assert.equal(await page.evaluate(() => getComputedStyle(document.body).fontFamily === getComputedStyle(document.querySelector('h1')).fontFamily), true);
        for (const width of [320, 375, 600, 768, 1024, 1280, 1440, 1920]) {
            await page.setViewportSize({ width, height: 1000 });
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `No overflow at ${width}`);
            const clipped = await page.evaluate(() => {
                const view = document.getElementById('conceptMap').viewBox.baseVal;
                return [...document.querySelectorAll('.node-shape')].some(node => { const box = node.getBBox(); return box.x < view.x || box.y < view.y || box.x + box.width > view.x + view.width + 1 || box.y + box.height > view.y + view.height + 1; });
            });
            assert.equal(clipped, false, `Fit view contains every node at ${width}`);
            if ([375, 768, 1440].includes(width)) await page.screenshot({ path: path.join(output, `concept-map-${width}.png`), fullPage: true });
        }
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.evaluate(() => new Promise(requestAnimationFrame));
        await page.locator('#fitMap').click();
        const viewBefore = await page.locator('#conceptMap').getAttribute('viewBox');
        await page.locator('#zoomIn').click(); assert.notEqual(await page.locator('#conceptMap').getAttribute('viewBox'), viewBefore);
        await page.locator('#fitMap').click(); assert.equal(await page.locator('#conceptMap').getAttribute('viewBox'), viewBefore);
        // Other learners' words can be selected but cannot be edited or dragged.
        await page.locator('#wordList [data-node-id="reform"]').click();
        assert.equal(await page.locator('#detailTitle').innerText(), 'Reform Movement');
        assert.equal(await page.locator('#detailActions').isVisible(), false);
        await page.evaluate(async () => { await persistPosition(conceptMapData.nodes.find(node => node.id === 'reform'), null); openWordDialog(conceptMapData.nodes.find(node => node.id === 'reform')); });
        assert.equal(await page.locator('#addWordModal').isVisible(), false, 'Direct calls cannot edit another learner');
        const otherBefore = await page.evaluate(() => JSON.stringify(conceptMapData.nodes[0]));
        const otherBox = await page.locator('.map-node[data-node-id="reform"]').boundingBox();
        await page.mouse.move(otherBox.x + 40, otherBox.y + 20); await page.mouse.down(); await page.mouse.move(otherBox.x + 90, otherBox.y + 60); await page.mouse.up();
        assert.equal(await page.evaluate(() => JSON.stringify(conceptMapData.nodes[0])), otherBefore);
        assert.equal(await writes(), 0);
        await openAdd(); await page.locator('#relatedWord').fill('  literature  ');
        await page.locator('#saveWord').press('Enter');
        await page.locator('#formError').waitFor({ state: 'visible' }); assert.equal(await writes(), 0);
        await page.locator('#relatedWord').fill('Philippine History'); await page.locator('#saveWord').press('Enter'); assert.equal(await writes(), 0);
        // Failed validation reads and failed saves retain the form and never claim success.
        await page.locator('#relatedWord').fill('National Identity');
        await page.evaluate(() => { mapFixture.failRead = true; }); await page.locator('#saveWord').press('Enter');
        await page.waitForFunction(() => !mapState.saving); assert.equal(await writes(), 0);
        await page.evaluate(() => { mapFixture.failRead = false; mapFixture.failWrite = true; }); await page.locator('#saveWord').press('Enter');
        await page.waitForFunction(() => !mapState.saving); assert.equal(await writes(), 1);
        assert.equal(await page.locator('#relatedWord').inputValue(), 'National Identity');
        await page.evaluate(() => { mapFixture.failWrite = false; mapFixture.writeDelay = 70; });
        await page.locator('#parentNode').selectOption('reform'); await page.locator('#relationshipLabel').fill('inspired');
        await page.evaluate(() => { document.getElementById('wordForm').requestSubmit(); document.getElementById('wordForm').requestSubmit(); });
        await waitDialogClosed(); assert.equal(await writes(), 2, 'Double submission produces one write');
        const mine = await page.evaluate(() => ownNode().id);
        assert.equal(await page.locator('#addWordLabel').innerText(), 'Edit your word');
        assert.equal(await page.evaluate(() => ownNode().parentId), 'reform');
        // Editing excludes the node and descendants; full-parent accounting excludes itself.
        await page.evaluate(id => { mapFixture.nodes.push({ ...mapFixture.makeNode('my-child', 'Citizenship', id), user_id: 'another-learner' }); }, mine);
        await page.locator('#refreshMap').click(); await loaded(); await openAdd();
        assert.equal(await page.locator(`#parentNode option[value="${mine}"]`).count(), 0);
        assert.equal(await page.locator('#parentNode option[value="my-child"]').count(), 0);
        await page.evaluate(() => { const option = new Option('Injected descendant', 'my-child'); document.getElementById('parentNode').append(option); document.getElementById('parentNode').value = 'my-child'; });
        await page.locator('#saveWord').press('Enter'); await page.waitForFunction(() => !mapState.saving);
        assert.match(await page.locator('#formError').innerText(), /descendant/); assert.equal(await writes(), 2);
        await page.locator('#parentNode').selectOption('reform'); await page.locator('#relatedWord').fill('Shared Identity'); await page.locator('#saveWord').press('Enter'); await waitDialogClosed();
        assert.equal(await page.evaluate(() => ownNode().word), 'Shared Identity');
        assert.equal(await writes(), 3);
        // A cancelled edit/delete never becomes a mutation.
        await openAdd(); await page.keyboard.press('Escape'); assert.equal(await writes(), 3);
        await page.locator('#wordList [data-node-id="' + mine + '"]').click(); await page.locator('#deleteWord').click(); await page.locator('#cancelDelete').press('Enter'); assert.equal(await writes(), 3);
        // Moving your word persists, while a rejected move restores the previous position.
        const myGroup = () => page.locator('.map-node[data-node-id="' + mine + '"]');
        const box = await myGroup().boundingBox();
        await page.mouse.move(box.x + 40, box.y + 20); await page.mouse.down(); await page.mouse.move(box.x + 90, box.y + 55, { steps: 4 }); await page.mouse.up();
        await page.waitForFunction(() => !mapState.saving && !mapState.drag); assert.equal(await writes(), 4);
        assert.ok(await page.evaluate(() => Boolean(ownNode().customPosition)));
        const savedPosition = await page.evaluate(() => JSON.stringify(ownNode().customPosition));
        await page.locator('#refreshMap').click(); await loaded();
        assert.equal(await page.evaluate(() => JSON.stringify(ownNode().customPosition)), savedPosition);
        await page.evaluate(() => { mapFixture.failWrite = true; });
        await myGroup().focus(); await page.keyboard.press('ArrowRight'); await page.waitForFunction(() => !mapState.saving);
        assert.equal(await page.evaluate(() => JSON.stringify(ownNode().customPosition)), savedPosition, 'Failed position write rolls back');
        await page.evaluate(() => { mapFixture.failWrite = false; });
        await page.locator('#resetPosition').click(); await page.waitForFunction(() => !mapState.saving);
        assert.equal(await page.evaluate(() => ownNode().customPosition), null);
        assert.equal(await page.evaluate(() => ownNode().parentId), 'reform', 'Position reset preserves the connection');
        await page.evaluate(id => { const row = mapFixture.nodes.find(row => row.id === id); row.position_x = 0; row.position_y = 0; }, mine);
        await page.locator('#refreshMap').click(); await loaded();
        assert.deepEqual(await page.evaluate(() => ownNode().customPosition), { x: 0, y: 0 }, 'Saved zero coordinates survive loading');
        // Exports contain usable links/IDs and a fully styled, uncropped image.
        await page.locator('#exportMenu summary').click();
        const jsonDownload = page.waitForEvent('download'); await page.locator('#exportJSON').click();
        const json = await jsonDownload; const jsonPath = path.join(output, json.suggestedFilename()); await json.saveAs(jsonPath);
        const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        assert.equal(data.nodes.length, 6); assert.ok(data.nodes.every(node => node.id));
        assert.ok(data.nodes.every(node => node.parentId === 'root' || data.nodes.some(parent => parent.id === node.parentId)));
        await page.locator('#exportMenu summary').click();
        const imageDownload = page.waitForEvent('download'); await page.locator('#exportPNG').click();
        const png = await imageDownload; const pngPath = path.join(output, png.suggestedFilename()); await png.saveAs(pngPath);
        const bytes = fs.readFileSync(pngPath); assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
        assert.ok(bytes.readUInt32BE(16) > 500 && bytes.readUInt32BE(20) > 500);
        assert.ok(bytes.length > 15000, 'PNG contains rendered map content');
        // A failed refresh preserves already loaded words and is retryable.
        await page.evaluate(() => { mapFixture.failRead = true; });
        await page.locator('#refreshMap').click(); await page.waitForFunction(() => !mapState.loading);
        assert.equal(await page.locator('#nodeCount').innerText(), '6'); assert.equal(await page.locator('#mapError').isVisible(), true);
        await page.evaluate(() => { mapFixture.failRead = false; }); await page.locator('#retryLoad').click(); await loaded();
        // Deleting your word preserves other users' children and reconnects them to the topic.
        await page.locator('#wordList [data-node-id="' + mine + '"]').click(); await page.locator('#deleteWord').click();
        await page.evaluate(() => { mapFixture.failWrite = true; });
        await page.locator('#confirmDelete').press('Enter'); await page.waitForFunction(() => !mapState.saving);
        assert.equal(await page.locator('#deleteError').isVisible(), true);
        assert.equal(await page.locator('#deleteWordModal').isVisible(), true);
        await page.evaluate(() => { mapFixture.failWrite = false; });
        await page.locator('#confirmDelete').press('Enter'); await page.waitForFunction(() => !mapState.saving && !document.getElementById('deleteWordModal').open);
        assert.equal(await page.locator('#nodeCount').innerText(), '5');
        assert.equal(await page.evaluate(() => conceptMapData.nodes.find(node => node.id === 'my-child').parentId), 'root');
        assert.equal(await page.locator('#addWordLabel').innerText(), 'Add your word');
        const ownerWrites = await page.evaluate(() => mapFixture.writes.filter(write => write.action !== 'insert'));
        assert.ok(ownerWrites.every(write => write.filters.some(([column, value]) => column === 'user_id' && value === 'map-user')));
        // A full root still allows editing your existing attachment, but rejects a new attachment.
        await page.evaluate(() => {
            mapFixture.nodes = Array.from({ length: 15 }, (_, i) => mapFixture.makeNode('full-' + i, 'Idea ' + i));
            mapFixture.nodes[0].user_id = 'map-user';
        });
        await page.locator('#refreshMap').click(); await loaded(); await openAdd();
        assert.equal(await page.locator('#parentNode option[value="root"]').isDisabled(), false, 'Editing at capacity excludes the existing edge');
        await page.keyboard.press('Escape');
        await page.evaluate(() => { mapFixture.nodes[0].user_id = 'other-owner'; });
        await page.locator('#refreshMap').click(); await loaded(); await openAdd();
        assert.equal(await page.locator('#parentNode option[value="root"]').isDisabled(), true);
        await page.keyboard.press('Escape');
        // Legacy cycles and missing parents are safe to display and do not mutate any rows.
        const countBeforeRepair = await writes();
        await page.evaluate(() => { mapFixture.nodes = [mapFixture.makeNode('cycle-a', 'Cycle A', 'cycle-b'), mapFixture.makeNode('cycle-b', 'Cycle B', 'cycle-a'), mapFixture.makeNode('orphan', '<img src=x onerror=alert(1)>', 'missing')]; });
        await page.locator('#refreshMap').click(); await loaded();
        assert.equal(await page.locator('.map-node').count(), 4); assert.equal(await writes(), countBeforeRepair);
        assert.equal(await page.locator('#conceptMap img').count(), 0);
        assert.ok(await page.evaluate(() => descendants('cycle-b').has('cycle-a')), 'Cycle validation also considers the original saved connections');
        assert.ok(await page.evaluate(() => [...mapState.positions.values()].every(point => Number.isFinite(point.x) && Number.isFinite(point.y))));
        // A delayed result from the previous topic must not overwrite the current topic.
        await page.evaluate(() => { mapFixture.readDelays['map-a'] = 300; });
        await page.locator('#refreshMap').click(); await page.locator('#mapSelector').selectOption('map-b'); await loaded();
        await page.waitForTimeout(350);
        assert.equal(await page.locator('#mapTitle').innerText(), 'Katipunan'); assert.equal(await page.locator('#nodeCount').innerText(), '0');
        // Previous fixture edits removed the map-b row; a root-only map stays usable.
        assert.equal(await page.locator('.map-node').count(), 1); assert.equal(await page.locator('#addWord').isEnabled(), true);
        assert.deepEqual(errors, []);
        await context.close();
        const mobileContext = await newContext(); const mobile = await mobileContext.newPage();
        await mobile.setViewportSize({ width: 375, height: 800 });
        await mobile.clock.install();
        await mobile.goto(base + '/structured-concept-map.html'); await mobile.waitForFunction(() => ready() && !blocked());
        await mobile.locator('#addWord').click();
        assert.ok((await mobile.locator('#addWordModal').boundingBox()).width <= 375);
        await mobile.locator('#relatedWord').fill('Community');
        await mobile.locator('#saveWord').press('Enter');
        await mobile.waitForFunction(() => !document.getElementById('addWordModal').open && !blocked());
        const mobileId = await mobile.evaluate(() => ownNode().id);
        await mobile.locator('#wordList [data-node-id="' + mobileId + '"]').focus();
        await mobile.keyboard.press('Enter');
        assert.equal(await mobile.evaluate(() => document.activeElement.dataset.nodeId), mobileId, 'List selection preserves keyboard focus');
        const readable = await mobile.locator('.map-node[data-node-id="' + mobileId + '"] .node-shape').boundingBox();
        assert.ok(readable.width > 150, 'Selecting a word from the list brings it into a readable view on mobile');
        await mobile.locator('#conceptMap').scrollIntoViewIfNeeded();
        const touchBox = await mobile.locator('.map-node[data-node-id="' + mobileId + '"]').boundingBox();
        const cdp = await mobileContext.newCDPSession(mobile);
        await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
        const start = { x: touchBox.x + 50, y: touchBox.y + 25 };
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + 35, y: start.y + 25 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await mobile.waitForFunction(() => !blocked() && Boolean(ownNode().customPosition));
        assert.equal(await mobile.evaluate(() => mapFixture.writes.filter(write => write.action === 'update').length), 1, 'Touch drag saves once');
        await cdp.detach();
        await mobile.locator('#addWord').click();
        const readsBefore = await mobile.evaluate(() => mapFixture.reads.length);
        await mobile.clock.fastForward(31000);
        assert.equal(await mobile.evaluate(() => mapFixture.reads.length), readsBefore, 'Auto-refresh leaves an open edit form alone');
        await mobile.keyboard.press('Escape');
        await mobile.clock.fastForward(30000); await mobile.clock.runFor(20);
        assert.ok(await mobile.evaluate(before => mapFixture.reads.length > before, readsBefore), 'Auto-refresh resumes once the edit form is closed');
        await mobileContext.close();
        for (const mode of ['empty', 'read-error', 'nodes-error', 'signed-out']) {
            const isolated = await newContext(mode === 'empty' ? () => { mapFixture.maps = []; } : mode === 'read-error' ? () => { mapFixture.failRead = true; } : mode === 'nodes-error' ? () => { mapFixture.failNodeRead = true; } : () => { mapFixture.user = null; });
            const view = await isolated.newPage(); await view.goto(base + '/structured-concept-map.html');
            if (mode === 'signed-out') await view.waitForURL(base + '/index.html');
            else {
                await view.waitForFunction(() => !document.getElementById('mapOverlay').textContent.startsWith('Loading'));
                assert.equal(await view.locator('#addWord').isDisabled(), true);
                if (mode === 'read-error' || mode === 'nodes-error') {
                    await view.evaluate(() => { mapFixture.failRead = false; mapFixture.failNodeRead = false; }); await view.locator('#retryLoad').click();
                    await view.waitForFunction(() => ready() && !blocked()); assert.equal(await view.locator('#nodeCount').innerText(), '4');
                }
            }
            await isolated.close();
        }
        console.log('PASS concept map: ownership, add/edit/delete, duplicates/cycles/capacity, failed reads/writes, mouse/touch drag and rollback, keyboard access, preserved/zero positions, exports, stale topic responses, auto-refresh, empty/error states, authentication, and eight responsive widths.');
        console.log('Artifacts: ' + output);
    } catch (error) {
        console.log('Browser errors: ' + JSON.stringify(errors));
        console.log('Page: ' + page.url());
        await page.screenshot({ path: path.join(output, 'failure.png'), timeout: 2000 }).catch(() => {});
        throw error;
    } finally { await browser.close(); server.close(); }
}
run().catch(error => { console.error(error); server.close(); process.exitCode = 1; });

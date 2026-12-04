// Concept-map state, ownership, and asynchronous topic loading.
'use strict';
const MAX_CHILDREN_PER_PARENT = 15;
const SVG_NS = 'http://www.w3.org/2000/svg';
let currentUser = null;
let currentUserName = '';
let currentMapId = null;
let availableMaps = [];
let conceptMapData = { rootWord: 'Concept map', nodes: [] };
const mapState = {
    loadedMapId: null, loading: false, saving: false, request: 0,
    selectedId: 'root', positions: new Map(), bounds: null, camera: null,
    drag: null, editId: null, deleteId: null, noticeTimer: null, autoRefresh: null
};
const byId = id => document.getElementById(id);
const ownNode = () => conceptMapData.nodes.find(node => node.userId === currentUser?.id);
const owns = node => Boolean(node && currentUser?.id && node.userId === currentUser.id);
const ready = () => Boolean(currentUser && currentMapId && mapState.loadedMapId === currentMapId);
const blocked = () => mapState.loading || mapState.saving || Boolean(mapState.drag);
const safeColor = color => /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#7d3537';
const cleanWord = value => String(value || '').trim().replace(/\s+/g, ' ');
const sameWord = value => cleanWord(value).normalize('NFKC').toLocaleLowerCase();
function notify(message) {
    clearTimeout(mapState.noticeTimer);
    byId('mapStatus').textContent = message;
    mapState.noticeTimer = setTimeout(() => { byId('mapStatus').textContent = ''; }, 6000);
}
function showError(message) {
    byId('mapErrorText').textContent = message;
    byId('mapError').hidden = !message;
}
function formError(message, id = 'formError') {
    byId(id).textContent = message;
    byId(id).hidden = !message;
}
function syncControls() {
    const unavailable = !ready() || blocked();
    const mine = ready() ? ownNode() : null;
    byId('addWord').disabled = unavailable;
    byId('addWordLabel').textContent = mine ? 'Edit your word' : 'Add your word';
    byId('contributionTitle').textContent = mine ? mine.word : 'Make a connection';
    byId('contributionDescription').textContent = mine ? 'Your idea is on the map. Select it to see its connection, or edit it here.' : 'Add your idea to this topic. You can update it as your understanding grows.';
    byId('mapSelector').disabled = mapState.saving || Boolean(mapState.drag) || !availableMaps.length;
    byId('refreshMap').disabled = !currentMapId || blocked();
    ['exportJSON', 'exportPNG', 'fitMap', 'zoomIn', 'zoomOut', 'editWord', 'deleteWord', 'resetPosition'].forEach(id => { byId(id).disabled = unavailable; });
    ['saveWord', 'confirmDelete', 'closeWordDialog', 'cancelWordDialog', 'cancelDelete', 'relatedWord', 'parentNode', 'relationshipLabel'].forEach(id => { byId(id).disabled = mapState.saving; });
    byId('wordForm').querySelectorAll('.color-option').forEach(button => { button.disabled = mapState.saving; });
    byId('saveWord').textContent = mapState.saving ? 'Saving...' : (mapState.editId ? 'Save changes' : 'Add word');
    byId('confirmDelete').textContent = mapState.saving ? 'Deleting...' : 'Delete word';
    byId('mapViewport').setAttribute('aria-busy', String(mapState.loading));
}
async function checkAuthentication() {
    try {
        const { data, error } = await window.supabaseClient.auth.getUser();
        if (error || !data?.user) throw new Error('Sign in required');
        currentUser = data.user;
        currentUserName = currentUser.user_metadata?.full_name || currentUser.email || 'Learner';
        return true;
    } catch (error) { window.location.href = 'index.html'; return false; }
}
async function logout() {
    byId('signOut').disabled = true;
    try {
        localStorage.clear(); sessionStorage.clear();
        await window.supabaseClient.auth.signOut({ scope: 'global' });
    } catch { console.warn('Sign-out could not reach the server. Local session data was cleared.'); } finally { window.location.href = 'index.html'; }
}
function readSavedTopic() {
    try { return localStorage.getItem('currentMapId'); } catch { return null; }
}
async function loadAvailableMaps() {
    byId('mapOverlay').hidden = false;
    byId('mapOverlay').textContent = 'Loading your map...';
    const result = await ConceptMapDB.getConceptMaps();
    if (!result.success) {
        showError('Topics could not be loaded. Please try again.');
        byId('mapSelector').replaceChildren(new Option('Unable to load topics', ''));
        byId('mapOverlay').textContent = 'Your map will appear here when the connection is restored.';
        syncControls(); return;
    }
    availableMaps = (result.data || []).filter(map => map.id && map.root_word);
    byId('mapSelector').replaceChildren(...availableMaps.map(map => new Option(map.root_word, String(map.id))));
    if (!availableMaps.length) {
        currentMapId = null; showError('');
        byId('mapSelector').append(new Option('No topics available', ''));
        byId('mapDescription').textContent = 'No active concept maps are available yet.';
        byId('mapOverlay').textContent = 'There are no active topics yet. Please check back later.';
        syncControls(); return;
    }
    const saved = readSavedTopic();
    byId('mapSelector').value = availableMaps.some(map => String(map.id) === saved) ? saved : String(availableMaps[0].id);
    await switchMap();
}
async function switchMap() {
    if (mapState.saving || mapState.drag) return;
    byId('addWordModal').close(); byId('deleteWordModal').close();
    currentMapId = byId('mapSelector').value;
    mapState.request++; mapState.loadedMapId = null; mapState.selectedId = 'root'; mapState.camera = null;
    conceptMapData.nodes = [];
    const topic = availableMaps.find(map => String(map.id) === currentMapId);
    conceptMapData.rootWord = topic?.root_word || 'Concept map';
    byId('mapTitle').textContent = conceptMapData.rootWord;
    byId('mapDescription').textContent = topic?.description || 'Connect ideas and explore this topic together.';
    byId('lastUpdated').textContent = 'Not yet loaded';
    byId('conceptMap').replaceChildren();
    byId('mapOverlay').hidden = false; byId('mapOverlay').textContent = 'Loading this topic...';
    showError(''); updateSidebar();
    try { localStorage.setItem('currentMapId', currentMapId); } catch { /* Selection works without storage. */ }
    await loadMapData(false, true);
}
// Repair invalid legacy links for display only; never rewrite other learners' rows.
function normaliseNodes(rows) {
    const nodes = []; const ids = new Set();
    for (const row of rows || []) {
        if (!row.id || ids.has(String(row.id))) continue;
        ids.add(String(row.id));
        const x = row.position_x == null ? NaN : Number(row.position_x);
        const y = row.position_y == null ? NaN : Number(row.position_y);
        nodes.push({
            id: String(row.id), word: cleanWord(row.word) || 'Untitled idea', color: safeColor(row.color),
            parentId: row.parent_id ? String(row.parent_id) : 'root', savedParentId: row.parent_id ? String(row.parent_id) : 'root', relationship: String(row.relationship_label || ''),
            addedBy: row.user_name || (row.user_id === currentUser?.id ? currentUserName : 'Learner'),
            userId: row.user_id, createdAt: row.created_at,
            customPosition: Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 20000 && Math.abs(y) <= 20000 ? { x, y } : null
        });
    }
    const lookup = new Map(nodes.map(node => [node.id, node])); let repaired = false;
    for (const node of nodes) {
        const seen = new Set([node.id]); let parent = node.parentId;
        while (parent !== 'root') {
            if (seen.has(parent) || !lookup.has(parent)) { node.parentId = 'root'; repaired = true; break; }
            seen.add(parent); parent = lookup.get(parent).parentId;
        }
    }
    return { nodes, repaired };
}
async function loadMapData(isRefresh = false, force = false) {
    if (!currentMapId || (!force && (mapState.loading || mapState.drag))) return false;
    const mapId = currentMapId; const request = ++mapState.request;
    mapState.loading = true; syncControls();
    try {
        const result = await ConceptMapDB.getMapNodes(mapId);
        if (request !== mapState.request || mapId !== currentMapId) return false;
        if (!result.success) throw new Error(result.error || 'Unable to load words');
        const data = normaliseNodes(result.data);
        conceptMapData.nodes = data.nodes; mapState.loadedMapId = mapId;
        if (!data.nodes.some(node => node.id === mapState.selectedId)) mapState.selectedId = 'root';
        byId('mapOverlay').hidden = true;
        byId('lastUpdated').textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        showError(''); renderMap(!isRefresh || !mapState.camera); updateSidebar();
        if (data.repaired) notify('Some disconnected words are shown under the topic so you can still explore them.');
        return true;
    } catch (error) {
        if (request === mapState.request && mapId === currentMapId) {
            showError(ready() ? 'The map could not be refreshed. Your last loaded map is still shown.' : 'This map could not be loaded. Please try again.');
            if (!ready()) byId('mapOverlay').textContent = 'Unable to load this map. Use Try again above.';
        }
        return false;
    } finally { if (request === mapState.request) { mapState.loading = false; syncControls(); } }
}
function getChildrenCount(parentId, excludeId = null, nodes = conceptMapData.nodes) {
    return nodes.filter(node => node.parentId === parentId && node.id !== excludeId).length;
}
function descendants(id, nodes = conceptMapData.nodes) {
    const found = new Set(); const queue = [id];
    for (let i = 0; i < queue.length; i++) for (const node of nodes) if ((node.savedParentId ?? node.parentId) === queue[i] && !found.has(node.id)) { found.add(node.id); queue.push(node.id); }
    return found;
}

// Stable tree layout: children occupy separate rows and parents sit between them.
function calculateLayout() {
    const children = new Map([['root', []]]);
    conceptMapData.nodes.forEach(node => { children.set(node.id, []); });
    conceptMapData.nodes.forEach(node => { children.get(node.parentId)?.push(node.id); });
    const positions = new Map(); const stack = [{ id: 'root', depth: 0, visited: false }]; let leaf = 0;
    while (stack.length) {
        const item = stack.pop(); const branch = children.get(item.id) || [];
        if (!item.visited && branch.length) {
            stack.push({ ...item, visited: true });
            for (let i = branch.length - 1; i >= 0; i--) stack.push({ id: branch[i], depth: item.depth + 1, visited: false });
        } else {
            const y = branch.length ? (positions.get(branch[0]).y + positions.get(branch[branch.length - 1]).y) / 2 : 110 + leaf++ * 150;
            positions.set(item.id, { x: 150 + item.depth * 320, y });
        }
    }
    conceptMapData.nodes.forEach(node => { if (node.customPosition) positions.set(node.id, { ...node.customPosition }); });
    mapState.positions = positions;
    const points = [...positions.values()];
    const left = Math.min(...points.map(p => p.x)) - 160; const top = Math.min(...points.map(p => p.y)) - 100;
    const right = Math.max(...points.map(p => p.x)) + 160; const bottom = Math.max(...points.map(p => p.y)) + 100;
    mapState.bounds = { x: left, y: top, width: Math.max(500, right - left), height: Math.max(300, bottom - top) };
}
function svgElement(tag, attrs = {}, text) {
    const element = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value));
    if (text != null) element.textContent = text;
    return element;
}
function wrapText(value, length = 22, maximum = 3) {
    const words = String(value).split(/\s+/); const lines = []; let line = '';
    for (let word of words) {
        while (word.length > length) {
            if (line) { lines.push(line); line = ''; }
            lines.push(word.slice(0, length)); word = word.slice(length);
        }
        if (line && line.length + word.length + 1 > length) { lines.push(line); line = ''; }
        line += (line ? ' ' : '') + word;
    }
    if (line) lines.push(line);
    if (lines.length > maximum) { lines.length = maximum; lines[maximum - 1] = lines[maximum - 1].slice(0, length - 3) + '...'; }
    return lines;
}
function drawNode(id, word, person, color, position, root = false) {
    const own = !root && owns(conceptMapData.nodes.find(node => node.id === id));
    const group = svgElement('g', { class: 'map-node' + (own ? ' own-node' : '') + (id === mapState.selectedId ? ' selected' : ''), 'data-node-id': id, tabindex: '0', role: 'button', 'aria-label': root ? word + ', topic' : word + ', ' + (own ? 'your contribution' : 'by ' + person), 'aria-pressed': id === mapState.selectedId });
    const { x, y } = position; const width = root ? 220 : 210;
    group.append(svgElement('title', {}, word + (root ? '' : ' - ' + person)));
    group.append(svgElement('rect', { class: 'node-shape', x: x - width / 2, y: y - 54, width, height: 108, rx: 7, fill: root ? '#7d3537' : '#fffdf9', stroke: root ? '#603033' : '#ded2c5' }));
    if (!root) group.append(svgElement('rect', { x: x - width / 2 + 10, y: y - 38, width: 4, height: 76, rx: 2, fill: color }));
    const lines = wrapText(word, root ? 23 : 21, 3);
    const text = svgElement('text', { x, y: y - (lines.length - 1) * 9 - (root ? 0 : 8), 'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: root ? '#fffdf9' : '#3e2118', 'font-size': 16, 'font-weight': 600 });
    lines.forEach((line, i) => text.append(svgElement('tspan', { x, dy: i ? 19 : 0 }, line)));
    group.append(text);
    if (!root) {
        const byline = own ? 'Your contribution' : person;
        group.append(svgElement('text', { x, y: y + 36, 'text-anchor': 'middle', fill: '#756860', 'font-size': 12 }, byline.length > 25 ? byline.slice(0, 22) + '...' : byline));
    }
    return group;
}
function renderMap(fit = false) {
    calculateLayout(); const svg = byId('conceptMap'); const defs = svgElement('defs');
    const marker = svgElement('marker', { id: 'edge-arrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
    marker.append(svgElement('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: '#b2a08f' })); defs.append(marker);
    const fragment = document.createDocumentFragment(); fragment.append(defs);
    const edges = svgElement('g', { 'aria-hidden': 'true' });
    for (const node of conceptMapData.nodes) {
        const parent = mapState.positions.get(node.parentId) || mapState.positions.get('root');
        const position = mapState.positions.get(node.id);
        const dx = position.x - parent.x; const dy = position.y - parent.y;
        let path;
        if (Math.abs(dx) >= 260 || Math.abs(dy) < 115) {
            const direction = dx >= 0 ? 1 : -1;
            const startX = parent.x + (node.parentId === 'root' ? 110 : 105) * direction;
            const endX = position.x - 112 * direction; const middle = (startX + endX) / 2;
            path = `M${startX},${parent.y} C${middle},${parent.y} ${middle},${position.y} ${endX},${position.y}`;
        } else {
            const direction = dy >= 0 ? 1 : -1;
            const startY = parent.y + 54 * direction; const endY = position.y - 62 * direction;
            const middle = (startY + endY) / 2;
            path = `M${parent.x},${startY} C${parent.x},${middle} ${position.x},${middle} ${position.x},${endY}`;
        }
        edges.append(svgElement('path', { class: 'connection-line', 'data-parent-id': node.parentId, 'data-child-id': node.id, d: path, fill: 'none', stroke: '#b9a998', 'stroke-width': 1.8, 'marker-end': 'url(#edge-arrow)' }));
        if (node.relationship) {
            const label = node.relationship.length > 28 ? node.relationship.slice(0, 25) + '...' : node.relationship;
            const x = (parent.x + position.x) / 2; const y = (parent.y + position.y) / 2;
            edges.append(svgElement('rect', { x: x - label.length * 3.4 - 5, y: y - 12, width: label.length * 6.8 + 10, height: 22, rx: 3, fill: '#f8f5ef' }));
            const text = svgElement('text', { x, y, fill: '#756860', 'font-size': 12, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, label);
            text.append(svgElement('title', {}, node.relationship)); edges.append(text);
        }
    }
    fragment.append(edges, drawNode('root', conceptMapData.rootWord, '', '#7d3537', mapState.positions.get('root'), true));
    for (const node of conceptMapData.nodes) fragment.append(drawNode(node.id, node.word, node.addedBy, node.color, mapState.positions.get(node.id)));
    svg.replaceChildren(fragment);
    if (fit || !mapState.camera) fitMap(); else applyCamera();
}
function applyCamera() {
    const view = mapState.camera;
    if (view) byId('conceptMap').setAttribute('viewBox', `${view.x} ${view.y} ${view.width} ${view.height}`);
}
function fitMap() {
    if (!mapState.bounds) return;
    const bounds = mapState.bounds;
    const ratio = byId('conceptMap').clientWidth / Math.max(1, byId('conceptMap').clientHeight);
    const width = Math.max(bounds.width, bounds.height * ratio); const height = width / ratio;
    mapState.camera = { x: bounds.x + bounds.width / 2 - width / 2, y: bounds.y + bounds.height / 2 - height / 2, width, height }; applyCamera();
}
function zoomMap(factor) {
    if (!ready() || blocked() || !mapState.camera) return;
    const view = mapState.camera;
    const width = Math.max(250, Math.min(30000, view.width * factor)); const height = width * view.height / view.width;
    mapState.camera = { x: view.x + (view.width - width) / 2, y: view.y + (view.height - height) / 2, width, height }; applyCamera();
}
function selectNode(id, focusView = false) {
    if (!ready() || mapState.saving) return;
    mapState.selectedId = id;
    if (focusView && mapState.positions.has(id) && mapState.camera) {
        const position = mapState.positions.get(id);
        const ratio = mapState.camera.height / mapState.camera.width;
        const width = Math.min(mapState.camera.width, Math.max(320, byId('conceptMap').clientWidth));
        const height = width * ratio;
        mapState.camera = { x: position.x - width / 2, y: position.y - height / 2, width, height };
        applyCamera();
    }
    byId('conceptMap').querySelectorAll('.map-node').forEach(node => { node.classList.toggle('selected', node.dataset.nodeId === id); node.setAttribute('aria-pressed', String(node.dataset.nodeId === id)); });
    updateSidebar();
}
function updateSidebar() {
    const focusedWord = document.activeElement?.closest('#wordList [data-node-id]')?.dataset.nodeId;
    const nodes = conceptMapData.nodes;
    byId('nodeCount').textContent = nodes.length; byId('listCount').textContent = nodes.length;
    byId('listEmpty').hidden = nodes.length > 0;
    const list = byId('wordList'); list.replaceChildren();
    for (const node of nodes) {
        const li = document.createElement('li'); const button = document.createElement('button');
        button.type = 'button'; button.className = 'word-list-button'; button.dataset.nodeId = node.id;
        button.setAttribute('aria-pressed', String(node.id === mapState.selectedId)); button.append(document.createTextNode(node.word));
        if (owns(node)) { const label = document.createElement('span'); label.textContent = 'Yours'; button.append(label); }
        li.append(button); list.append(li);
    }
    const selected = nodes.find(node => node.id === mapState.selectedId);
    byId('detailTitle').textContent = selected?.word || conceptMapData.rootWord;
    byId('detailDescription').textContent = selected ? (owns(selected) ? 'Your contribution. Edit its word, connection, or color below.' : 'A contribution from another learner. Explore its relationship below.') : 'The topic is the starting point for this shared map.';
    const fields = byId('detailFields'); fields.replaceChildren();
    const entries = selected ? [['Added by', selected.addedBy], ['Connected to', selected.parentId === 'root' ? conceptMapData.rootWord : nodes.find(node => node.id === selected.parentId)?.word || conceptMapData.rootWord], ['Relationship', selected.relationship || 'Not specified'], ['Direct connections', getChildrenCount(selected.id) + ' of ' + MAX_CHILDREN_PER_PARENT]] : [['Direct connections', getChildrenCount('root') + ' of ' + MAX_CHILDREN_PER_PARENT]];
    for (const [label, value] of entries) { const dt = document.createElement('dt'); const dd = document.createElement('dd'); dt.textContent = label; dd.textContent = value; fields.append(dt, dd); }
    byId('detailActions').hidden = !owns(selected); byId('resetPosition').hidden = !selected?.customPosition;
    byId('mapHint').textContent = !nodes.length ? 'Be the first to connect an idea to this topic.' : 'Select a word, or choose one from the list. Use zoom for a closer look.';
    syncControls();
    if (focusedWord) [...list.querySelectorAll('button')].find(button => button.dataset.nodeId === focusedWord)?.focus({ preventScroll: true });
}

// Explicit forms replace the old right-click confirm/prompt actions.
function setColor(color) {
    const selected = safeColor(color); byId('wordForm').dataset.color = selected;
    byId('wordForm').querySelectorAll('.color-option').forEach(button => { const active = button.dataset.color.toLowerCase() === selected.toLowerCase(); button.classList.toggle('selected', active); button.setAttribute('aria-pressed', String(active)); });
}
function openWordDialog(node = null) {
    if (!ready() || blocked() || (node && !owns(node))) return;
    if (!node && ownNode()) node = ownNode();
    mapState.editId = node?.id || null;
    byId('wordForm').reset(); formError('');
    byId('wordDialogTitle').textContent = node ? 'Edit your word' : 'Add your word';
    byId('saveWord').textContent = node ? 'Save changes' : 'Add word';
    byId('modalRootWord').textContent = conceptMapData.rootWord;
    byId('relatedWord').value = node?.word || ''; byId('relationshipLabel').value = node?.relationship || '';
    byId('wordForm').querySelector('[data-custom-color]')?.remove();
    if (node && ![...byId('wordForm').querySelectorAll('.color-option')].some(button => button.dataset.color.toLowerCase() === node.color.toLowerCase())) {
        const swatch = document.createElement('button'); swatch.type = 'button'; swatch.className = 'color-option'; swatch.dataset.color = node.color; swatch.dataset.customColor = 'true'; swatch.style.setProperty('--swatch', node.color); swatch.setAttribute('aria-label', 'Saved node color'); byId('wordForm').querySelector('.color-swatches').append(swatch);
    }
    setColor(node?.color || '#7d3537');
    const excluded = node ? descendants(node.id) : new Set(); if (node) excluded.add(node.id);
    const options = [{ id: 'root', word: conceptMapData.rootWord }, ...conceptMapData.nodes.filter(item => !excluded.has(item.id))];
    byId('parentNode').replaceChildren(...options.map(parent => {
        const count = getChildrenCount(parent.id, node?.id);
        const option = new Option(`${parent.word} (${count}/${MAX_CHILDREN_PER_PARENT} connections)`, parent.id);
        option.disabled = count >= MAX_CHILDREN_PER_PARENT; return option;
    }));
    const desired = node?.parentId || 'root';
    const available = [...byId('parentNode').options].find(option => option.value === desired && !option.disabled) || [...byId('parentNode').options].find(option => !option.disabled);
    byId('parentNode').value = available?.value || ''; updateParentCapacityInfo();
    byId('addWordModal').showModal(); byId('relatedWord').focus();
}
function updateParentCapacityInfo() {
    const value = byId('parentNode').value;
    byId('capacityInfo').textContent = value ? `${MAX_CHILDREN_PER_PARENT - getChildrenCount(value, mapState.editId)} direct connections available.` : 'Every available connection is full. Refresh to check for changes.';
    byId('saveWord').disabled = !value || mapState.saving;
}
async function saveWord(event) {
    event.preventDefault(); if (!ready() || blocked()) return;
    const mapId = currentMapId; const editId = mapState.editId;
    const word = cleanWord(byId('relatedWord').value); const relationship = cleanWord(byId('relationshipLabel').value);
    const parentId = byId('parentNode').value; const color = safeColor(byId('wordForm').dataset.color);
    if (!word || word.length > 100 || relationship.length > 100) { formError('Use a word or phrase of up to 100 characters. Relationship labels can also use up to 100 characters.'); return; }
    formError(''); mapState.saving = true; syncControls();
    try {
        // A failed validation read must never be treated as an empty map.
        const latest = await ConceptMapDB.getMapNodes(mapId);
        if (!latest.success) throw new Error('We could not check the latest contributions. Please try again.');
        const nodes = normaliseNodes(latest.data).nodes;
        const existing = nodes.find(node => node.userId === currentUser.id); const edited = nodes.find(node => node.id === editId);
        if (editId && !owns(edited)) throw new Error('Your word is no longer available. Close this dialog and refresh the map.');
        if (!editId && existing) throw new Error('You already have a contribution on this topic. Close this dialog and refresh to edit it.');
        if (sameWord(word) === sameWord(conceptMapData.rootWord) || nodes.some(node => node.id !== editId && sameWord(node.word) === sameWord(word))) throw new Error('This word is already on the map. Choose a different idea.');
        if (!parentId || (parentId !== 'root' && !nodes.some(node => node.id === parentId))) throw new Error('That connection is no longer available. Close this dialog and refresh the map.');
        if (editId && (parentId === editId || descendants(editId, nodes).has(parentId))) throw new Error('A word cannot connect to itself or to one of its descendants.');
        if (getChildrenCount(parentId, editId, nodes.map(node => ({ ...node, parentId: node.savedParentId }))) >= MAX_CHILDREN_PER_PARENT) throw new Error('That word already has 15 connections. Choose another connection.');
        const payload = { word, color, parentId, relationship };
        const result = editId ? await ConceptMapDB.updateNode(editId, currentUser.id, payload) : await ConceptMapDB.addNode(mapId, currentUser.id, payload);
        if (!result.success) throw new Error(result.error || 'Your word could not be saved. Please try again.');
        mapState.selectedId = String(result.data?.id || editId || 'root'); byId('addWordModal').close();
        const refreshed = await loadMapData(true);
        notify(refreshed ? (editId ? 'Your changes are saved.' : 'Your word is now on the map.') : 'Your word was saved. Refresh to see the latest map.');
    } catch (error) { formError(error.message); }
    finally { mapState.saving = false; syncControls(); if (byId('addWordModal').open) updateParentCapacityInfo(); }
}
function openDeleteDialog() {
    if (!ready() || blocked()) return;
    const node = conceptMapData.nodes.find(item => item.id === mapState.selectedId); if (!owns(node)) return;
    mapState.deleteId = node.id;
    const count = getChildrenCount(node.id);
    byId('deleteDescription').textContent = `Delete "${node.word}"?` + (count ? ' Its connected words will stay on the map and connect directly to the topic.' : ' You can add a new contribution afterward.');
    formError('', 'deleteError'); byId('deleteWordModal').showModal();
}
async function deleteWord(event) {
    event.preventDefault(); if (!ready() || blocked()) return;
    const node = conceptMapData.nodes.find(item => item.id === mapState.deleteId); if (!owns(node)) return;
    mapState.saving = true; syncControls(); formError('', 'deleteError');
    try {
        const result = await ConceptMapDB.deleteNode(node.id, currentUser.id);
        if (!result.success) throw new Error(result.error || 'Your word could not be deleted. Please try again.');
        byId('deleteWordModal').close(); mapState.selectedId = 'root';
        const refreshed = await loadMapData(true);
        notify(refreshed ? 'Your word was deleted. Other contributions are unchanged.' : 'Your word was deleted. Refresh to see the latest map.');
    } catch (error) { formError(error.message, 'deleteError'); }
    finally { mapState.saving = false; syncControls(); }
}
function pointerPosition(event) {
    const matrix = byId('conceptMap').getScreenCTM();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : { x: 0, y: 0 };
}
function startPointer(event) {
    if (!ready() || blocked() || (event.button !== 0 && event.pointerType !== 'touch')) return;
    const id = event.target.closest('.map-node')?.dataset.nodeId; if (id) selectNode(id);
    const node = conceptMapData.nodes.find(item => item.id === id); if (id && !owns(node)) return;
    const point = pointerPosition(event);
    mapState.drag = { pointerId: event.pointerId, id: node?.id || null, mapId: currentMapId, start: point, clientX: event.clientX, clientY: event.clientY, moved: false, original: node?.customPosition ? { ...node.customPosition } : null, position: node ? { ...mapState.positions.get(node.id) } : null, camera: { ...mapState.camera } };
    byId('conceptMap').setPointerCapture(event.pointerId); syncControls(); event.preventDefault();
}
function movePointer(event) {
    const drag = mapState.drag; if (!drag || drag.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) < 4 && !drag.moved) return;
    drag.moved = true; const point = pointerPosition(event);
    if (drag.id) {
        const node = conceptMapData.nodes.find(item => item.id === drag.id); if (!owns(node)) return;
        node.customPosition = { x: Math.max(-20000, Math.min(20000, point.x - drag.start.x + drag.position.x)), y: Math.max(-20000, Math.min(20000, point.y - drag.start.y + drag.position.y)) }; renderMap(false);
    } else {
        const rect = byId('conceptMap').getBoundingClientRect();
        mapState.camera = { ...drag.camera, x: drag.camera.x - (event.clientX - drag.clientX) * drag.camera.width / rect.width, y: drag.camera.y - (event.clientY - drag.clientY) * drag.camera.height / rect.height }; applyCamera();
    }
}
async function finishPointer(event, cancel = false) {
    const drag = mapState.drag; if (!drag || event.pointerId !== drag.pointerId) return;
    mapState.drag = null;
    if (byId('conceptMap').hasPointerCapture(event.pointerId)) byId('conceptMap').releasePointerCapture(event.pointerId);
    const node = conceptMapData.nodes.find(item => item.id === drag.id);
    if (drag.id && drag.moved && owns(node) && drag.mapId === currentMapId) {
        if (cancel) { node.customPosition = drag.original; renderMap(false); }
        else await persistPosition(node, drag.original);
    }
    syncControls();
}
async function persistPosition(node, previous) {
    if (!ready() || !owns(node) || mapState.saving) return;
    mapState.saving = true; syncControls();
    try {
        const result = node.customPosition ? await ConceptMapDB.updateNodePosition(node.id, currentUser.id, node.customPosition.x, node.customPosition.y) : await ConceptMapDB.updateNode(node.id, currentUser.id, { position_x: null, position_y: null });
        if (!result.success) throw new Error('Your position could not be saved. The word has been returned to its previous position.');
        notify('Your word position is saved.');
    } catch (error) { node.customPosition = previous; renderMap(false); notify(error.message); }
    finally { mapState.saving = false; updateSidebar(); }
}
async function resetPosition() {
    if (!ready() || blocked()) return;
    const node = conceptMapData.nodes.find(item => item.id === mapState.selectedId); if (!owns(node)) return;
    const previous = node.customPosition; node.customPosition = null; renderMap(false); await persistPosition(node, previous);
}
async function nodeKeydown(event) {
    const id = event.target.closest('.map-node')?.dataset.nodeId; if (!id || !ready() || blocked()) return;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectNode(id); return; }
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    const node = conceptMapData.nodes.find(item => item.id === id); if (!delta || !owns(node)) return;
    event.preventDefault();
    const previous = node.customPosition ? { ...node.customPosition } : null; const position = node.customPosition || mapState.positions.get(id); const amount = event.shiftKey ? 30 : 10;
    node.customPosition = { x: position.x + delta[0] * amount, y: position.y + delta[1] * amount };
    renderMap(false); [...byId('conceptMap').querySelectorAll('.map-node')].find(group => group.dataset.nodeId === id)?.focus();
    await persistPosition(node, previous);
}

// Exports preserve node IDs and render the entire map, including off-screen words.
function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportFilename(extension) {
    return 'concept-map-' + conceptMapData.rootWord.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() + '.' + extension;
}
function exportAsJSON() {
    if (!ready() || blocked()) return;
    const data = { version: 2, mapId: currentMapId, rootWord: conceptMapData.rootWord, exportedBy: currentUserName, exportedAt: new Date().toISOString(), nodes: conceptMapData.nodes.map(node => ({ id: node.id, word: node.word, color: node.color, parentId: node.parentId, relationship: node.relationship, addedBy: node.addedBy, customPosition: node.customPosition })) };
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), exportFilename('json'));
    byId('exportMenu').open = false;
}
async function exportAsImage() {
    if (!ready() || blocked()) return;
    const original = byId('conceptMap'); const clone = original.cloneNode(true); const bounds = mapState.bounds;
    const scale = Math.min(2, 4096 / Math.max(bounds.width, bounds.height));
    const width = Math.ceil(bounds.width * scale); const height = Math.ceil(bounds.height * scale);
    clone.setAttribute('width', width); clone.setAttribute('height', height);
    clone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);
    const originals = [original, ...original.querySelectorAll('*')]; const copies = [clone, ...clone.querySelectorAll('*')];
    originals.forEach((element, i) => {
        const computed = getComputedStyle(element);
        for (const property of ['fill', 'stroke', 'stroke-width', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'opacity']) copies[i].style.setProperty(property, computed.getPropertyValue(property));
    });
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' }));
    try {
        const image = new Image();
        await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('The map image could not be generated. Please try again.')); image.src = url; });
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height + 90;
        const context = canvas.getContext('2d');
        context.fillStyle = '#f8f5ef'; context.fillRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = '#3e2118'; context.font = 'bold 22px sans-serif'; context.fillText(conceptMapData.rootWord, 22, 32);
        context.font = '14px sans-serif'; context.fillText('RPH Interactive Learning Hub | ' + currentUserName, 22, 58);
        context.drawImage(image, 0, 90, width, height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error('The image could not be saved. Please try again.');
        downloadBlob(blob, exportFilename('png')); byId('exportMenu').open = false;
    } catch (error) { notify(error.message); }
    finally { URL.revokeObjectURL(url); }
}
function setupEvents() {
    byId('signOut').addEventListener('click', logout);
    byId('mapSelector').addEventListener('change', switchMap);
    byId('refreshMap').addEventListener('click', () => loadMapData(true));
    byId('retryLoad').addEventListener('click', () => availableMaps.length ? loadMapData() : loadAvailableMaps());
    byId('addWord').addEventListener('click', () => openWordDialog());
    byId('editWord').addEventListener('click', () => openWordDialog(conceptMapData.nodes.find(node => node.id === mapState.selectedId)));
    byId('deleteWord').addEventListener('click', openDeleteDialog);
    byId('resetPosition').addEventListener('click', resetPosition);
    byId('wordForm').addEventListener('submit', saveWord);
    byId('deleteForm').addEventListener('submit', deleteWord);
    byId('parentNode').addEventListener('change', updateParentCapacityInfo);
    byId('wordForm').addEventListener('click', event => { const color = event.target.closest('.color-option'); if (color && !mapState.saving) setColor(color.dataset.color); });
    byId('wordList').addEventListener('click', event => { const button = event.target.closest('[data-node-id]'); if (button) selectNode(button.dataset.nodeId, true); });
    for (const [button, dialog] of [['closeWordDialog', 'addWordModal'], ['cancelWordDialog', 'addWordModal'], ['cancelDelete', 'deleteWordModal']]) byId(button).addEventListener('click', () => { if (!mapState.saving) byId(dialog).close(); });
    for (const id of ['addWordModal', 'deleteWordModal']) byId(id).addEventListener('cancel', event => { if (mapState.saving) event.preventDefault(); });
    byId('fitMap').addEventListener('click', fitMap);
    byId('zoomIn').addEventListener('click', () => zoomMap(.8));
    byId('zoomOut').addEventListener('click', () => zoomMap(1.25));
    byId('exportJSON').addEventListener('click', exportAsJSON);
    byId('exportPNG').addEventListener('click', exportAsImage);
    const svg = byId('conceptMap');
    svg.addEventListener('pointerdown', startPointer); svg.addEventListener('pointermove', movePointer);
    svg.addEventListener('pointerup', event => finishPointer(event));
    svg.addEventListener('pointercancel', event => finishPointer(event, true));
    svg.addEventListener('keydown', nodeKeydown);
    svg.addEventListener('click', event => { const node = event.target.closest('.map-node'); if (node) selectNode(node.dataset.nodeId); });
    svg.addEventListener('wheel', event => { if (event.ctrlKey || event.metaKey) { event.preventDefault(); zoomMap(event.deltaY > 0 ? 1.15 : .85); } }, { passive: false });
    document.addEventListener('click', event => { if (!event.target.closest('.export-menu')) byId('exportMenu').open = false; });
    window.addEventListener('resize', () => { if (ready() && !mapState.drag) fitMap(); });
    window.addEventListener('pagehide', () => clearInterval(mapState.autoRefresh));
    window.addEventListener('pageshow', () => { if (currentUser) startAutoRefresh(); });
}
function startAutoRefresh() {
    clearInterval(mapState.autoRefresh);
    mapState.autoRefresh = setInterval(() => {
        if (ready() && !blocked() && !document.hidden && !byId('addWordModal').open && !byId('deleteWordModal').open) loadMapData(true);
    }, 30000);
}
document.addEventListener('DOMContentLoaded', async () => {
    setupEvents(); syncControls();
    if (!await checkAuthentication()) return;
    await loadAvailableMaps(); startAutoRefresh();
});

/* Shared public display for game rankings. Identity queries live in DB.enrichLeaderboard. */
(() => {
    const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
    function placeholder(name = 'User') {
        const initial = Array.from(name.trim())[0]?.toUpperCase() || '?';
        return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="#f3ece4"/><text x="24" y="31" text-anchor="middle" font-family="Arial,sans-serif" font-size="22" fill="#7d3537">${escape(initial)}</text></svg>`);
    }
    function avatar(value, name) {
        try {
            const url = new URL(value || '', document.baseURI);
            if (value && ['https:', 'http:'].includes(url.protocol)) return url.href;
        } catch (_) { /* Invalid URLs use the same local initials placeholder. */ }
        return placeholder(name);
    }
    function renderEntry(entry, index, currentUserId, options = {}) {
        const rank = index + 1;
        const name = entry.user_name || 'User';
        const current = entry.user_id === currentUserId;
        const score = options.score ?? Number(entry.score || 0).toLocaleString();
        return `<div class="leaderboard-entry rph-leaderboard__entry${current ? ' current-user' : ''}" data-rank="${rank}">
            <span class="rph-leaderboard__rank" aria-label="Rank ${rank}">${rank <= 3 ? '<i data-lucide="trophy" aria-hidden="true"></i>' : ''}<span>${rank}</span></span>
            <img class="rph-leaderboard__avatar" src="${escape(avatar(entry.avatar_url, name))}" data-avatar-fallback="${escape(placeholder(name))}" alt="${escape(name)}" width="40" height="40" referrerpolicy="no-referrer">
            <div class="rph-leaderboard__info">
                <div class="rph-leaderboard__name">${escape(name)}${current ? ' <span class="rph-leaderboard__you">You</span>' : ''}</div>
                ${options.detail ? `<div class="rph-leaderboard__detail">${escape(options.detail)}</div>` : ''}
            </div>
            <div class="rph-leaderboard__result">${options.grade ? `<span class="rph-leaderboard__grade">${escape(options.grade)}</span>` : ''}<strong>${escape(score)}</strong></div>
        </div>`;
    }
    const attached = new WeakSet();
    function renderList(container, entries, currentUserId, describe = () => ({})) {
        container.classList.add('rph-leaderboard');
        if (!attached.has(container)) {
            container.addEventListener('error', event => {
                const image = event.target;
                if (image.matches?.('img[data-avatar-fallback]')) {
                    const fallback = image.dataset.avatarFallback;
                    delete image.dataset.avatarFallback;
                    image.src = fallback;
                }
            }, true);
            attached.add(container);
        }
        container.innerHTML = entries.length
            ? entries.map((entry, index) => renderEntry(entry, index, currentUserId, describe(entry))).join('')
            : '<p class="rph-leaderboard__status">No scores yet. Be the first to play!</p>';
        window.lucide?.createIcons();
    }
    function showError(container) {
        container.classList.add('rph-leaderboard');
        container.innerHTML = '<p class="rph-leaderboard__status" role="alert">Unable to load the leaderboard or player profiles. Please try again.</p>';
    }
    function watch(refresh, container, poll = true) {
        let pending = false;
        const update = async () => {
            if (pending || document.hidden || !container?.getClientRects().length) return;
            pending = true;
            try { await refresh(); } finally { pending = false; }
        };
        window.addEventListener('rph:profile-updated', update);
        window.addEventListener('focus', update);
        window.addEventListener('storage', event => {
            if (event.key?.startsWith('profile')) update();
        });
        document.addEventListener('visibilitychange', update);
        if (poll) window.setInterval(update, 30000);
    }
    window.RPHLeaderboard = { renderEntry, renderList, showError, watch };
})();

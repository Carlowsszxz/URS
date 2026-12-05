(() => {
    'use strict';

    const search = document.getElementById('videoSearch');
    const filters = Array.from(document.querySelectorAll('[data-video-filter]'));
    const cards = Array.from(document.querySelectorAll('[data-video-id]'));
    const empty = document.getElementById('videoEmpty');
    const count = document.getElementById('videoCount');
    const status = document.getElementById('videoStatus');
    const searchText = new Map(cards.map(card => [card, card.textContent.toLocaleLowerCase().replace(/\s+/g, ' ')]));
    let selectedTopic = 'all';
    let activeCard = null;

    function closePlayer(card, returnFocus = false) {
        card.querySelector('iframe')?.remove();
        card.querySelector('.video-preview-button').hidden = false;
        const button = card.querySelector('.video-watch-button');
        button.setAttribute('aria-pressed', 'false');
        button.querySelector('span').textContent = 'Watch video';
        activeCard = null;
        if (returnFocus) button.focus({ preventScroll: true });
    }

    function togglePlayer(card, focusPlayer = false) {
        if (activeCard === card) {
            closePlayer(card, true);
            return;
        }
        if (activeCard) closePlayer(activeCard);

        const frame = document.createElement('iframe');
        frame.src = `https://www.youtube.com/embed/${encodeURIComponent(card.dataset.videoId)}?autoplay=1&rel=0`;
        frame.title = card.querySelector('h3').textContent;
        frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        frame.allowFullscreen = true;
        card.querySelector('.video-preview-button').hidden = true;
        card.querySelector('.video-stage').appendChild(frame);
        const button = card.querySelector('.video-watch-button');
        button.setAttribute('aria-pressed', 'true');
        button.querySelector('span').textContent = 'Close player';
        activeCard = card;
        if (focusPlayer) frame.focus();
    }

    function updateVideos() {
        const terms = search.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
        let visible = 0;
        cards.forEach(card => {
            const matchesTopic = selectedTopic === 'all' || selectedTopic === card.dataset.topic;
            const matchesSearch = terms.every(term => searchText.get(card).includes(term));
            card.hidden = !matchesTopic || !matchesSearch;
            if (card.hidden && activeCard === card) closePlayer(card);
            if (!card.hidden) visible++;
        });
        filters.forEach(button => {
            const active = button.dataset.videoFilter === selectedTopic;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        const message = `${visible} ${visible === 1 ? 'video' : 'videos'}`;
        count.textContent = message;
        status.textContent = `${message} found.`;
        empty.hidden = visible !== 0;
    }

    cards.forEach(card => {
        card.querySelector('.video-preview-button').addEventListener('click', () => togglePlayer(card, true));
        card.querySelector('.video-watch-button').addEventListener('click', () => togglePlayer(card));
    });
    search.addEventListener('input', updateVideos);
    filters.forEach(button => button.addEventListener('click', () => {
        selectedTopic = button.dataset.videoFilter;
        updateVideos();
    }));
    document.getElementById('resetVideos').addEventListener('click', () => {
        selectedTopic = 'all';
        search.value = '';
        updateVideos();
        search.focus();
    });

    updateVideos();
    if (window.lucide) window.lucide.createIcons();
})();

(() => {
    'use strict';

    const search = document.getElementById('videoSearch');
    const filters = Array.from(document.querySelectorAll('[data-video-filter]'));
    const cards = Array.from(document.querySelectorAll('[data-video-id]'));
    const empty = document.getElementById('videoEmpty');
    const count = document.getElementById('videoCount');
    const status = document.getElementById('videoStatus');
    const watchSection = document.getElementById('videoWatch');
    const player = document.getElementById('watchPlayer');
    const preview = document.getElementById('watchPreview');
    const poster = document.getElementById('watchPoster');
    const stopButton = document.getElementById('stopVideo');
    const watchStatus = document.getElementById('watchStatus');
    const searchText = new Map(cards.map(card => [card, card.textContent.toLocaleLowerCase().replace(/\s+/g, ' ')]));
    let selectedTopic = 'all';
    let selectedCard = cards[0];

    // YouTube does not supply a high-resolution thumbnail for every upload.
    function useStandardPoster() {
        if (poster.src.includes('/maxresdefault.jpg')) {
            poster.src = `https://i.ytimg.com/vi/${selectedCard.dataset.videoId}/hqdefault.jpg`;
        } else {
            poster.hidden = true;
        }
    }
    poster.addEventListener('error', useStandardPoster);
    poster.addEventListener('load', () => {
        if (poster.naturalWidth < 320) useStandardPoster();
        else poster.hidden = false;
    });

    function stopPlayer(returnFocus = false) {
        player.querySelector('iframe')?.remove();
        preview.hidden = false;
        stopButton.hidden = true;
        if (returnFocus) preview.focus({ preventScroll: true });
    }

    function playSelectedVideo() {
        let frame = player.querySelector('iframe');
        if (!frame) {
            frame = document.createElement('iframe');
            frame.src = `https://www.youtube.com/embed/${encodeURIComponent(selectedCard.dataset.videoId)}?autoplay=1&rel=0`;
            frame.title = selectedCard.querySelector('h3').textContent;
            frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
            frame.allowFullscreen = true;
            preview.hidden = true;
            player.appendChild(frame);
            stopButton.hidden = false;
        }
        frame.focus({ preventScroll: true });
    }

    function selectVideo(card, startPlayback = false) {
        const changed = selectedCard !== card;
        if (changed) stopPlayer();
        selectedCard = card;
        const title = card.querySelector('h3').textContent;
        const creator = card.querySelector('.video-tile-creator').textContent;
        document.getElementById('watchTitle').textContent = title;
        document.getElementById('watchTopic').textContent = card.dataset.label;
        document.getElementById('watchMeta').textContent = card.dataset.meta;
        document.getElementById('watchCreator').textContent = creator;
        document.getElementById('watchPosterCreator').textContent = creator;
        document.getElementById('watchDescription').textContent = card.querySelector('[data-description]').textContent;
        document.getElementById('watchExternal').href = `https://youtu.be/${card.dataset.videoId}`;
        preview.className = `library-video-art library-video-art--${card.dataset.color} video-watch-preview`;
        preview.setAttribute('aria-label', `Play ${title}`);
        if (changed || !poster.hasAttribute('src')) {
            poster.hidden = true;
            poster.src = `https://i.ytimg.com/vi/${card.dataset.videoId}/maxresdefault.jpg`;
        }
        cards.forEach(item => {
            const selected = item === card;
            item.classList.toggle('is-selected', selected);
            item.querySelector('.video-select').setAttribute('aria-pressed', String(selected));
            item.querySelector('.video-selection-label').hidden = !selected;
        });
        if (startPlayback) {
            playSelectedVideo();
            watchStatus.textContent = `Now watching: ${title}.`;
            const main = watchSection.closest('.main-content');
            const top = main.scrollTop + watchSection.getBoundingClientRect().top - main.getBoundingClientRect().top - 20;
            main.scrollTo({
                top: Math.max(0, top),
                behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
            });
        }
    }

    // Browsing the collection must not interrupt the separate viewing area.
    function updateVideos() {
        const terms = search.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
        let visible = 0;
        cards.forEach(card => {
            const matchesTopic = selectedTopic === 'all' || selectedTopic === card.dataset.topic;
            card.hidden = !matchesTopic || !terms.every(term => searchText.get(card).includes(term));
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

    cards.forEach(card => card.querySelector('.video-select').addEventListener('click', () => selectVideo(card, true)));
    preview.addEventListener('click', playSelectedVideo);
    stopButton.addEventListener('click', () => stopPlayer(true));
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

    selectVideo(selectedCard);
    updateVideos();
    if (window.lucide) window.lucide.createIcons();
})();

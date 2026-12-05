(() => {
    'use strict';

    const search = document.getElementById('referenceSearch');
    const filters = Array.from(document.querySelectorAll('[data-filter]'));
    const sections = Array.from(document.querySelectorAll('.library-section'));
    const empty = document.getElementById('referenceEmpty');
    const status = document.getElementById('referenceStatus');
    let selectedType = 'all';

    // Cache plain search text: citations can expand without changing the results.
    const resources = sections.map(section => ({
        section,
        category: section.dataset.category,
        count: section.querySelector('[data-count]'),
        cards: Array.from(section.querySelectorAll('.reference-card'), card => ({
            card,
            text: card.textContent.toLocaleLowerCase().replace(/\s+/g, ' ')
        }))
    }));

    function updateResources() {
        const terms = search.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
        let total = 0;
        resources.forEach(({ section, category, count, cards }) => {
            const matchesType = selectedType === 'all' || selectedType === category;
            let visible = 0;
            cards.forEach(({ card, text }) => {
                card.hidden = !matchesType || !terms.every(term => text.includes(term));
                if (!card.hidden) visible++;
            });
            section.hidden = visible === 0;
            count.textContent = `${visible} ${category === 'books' ? (visible === 1 ? 'title' : 'titles') : (visible === 1 ? 'video' : 'videos')}`;
            total += visible;
        });
        filters.forEach(button => {
            const active = button.dataset.filter === selectedType;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        empty.hidden = total !== 0;
        status.textContent = `${total} ${total === 1 ? 'resource' : 'resources'} found.`;
    }

    search.addEventListener('input', updateResources);
    filters.forEach(button => button.addEventListener('click', () => {
        selectedType = button.dataset.filter;
        updateResources();
    }));
    document.getElementById('resetReferences').addEventListener('click', () => {
        search.value = '';
        selectedType = 'all';
        updateResources();
        search.focus();
    });

    updateResources();
    if (window.lucide) window.lucide.createIcons();
})();

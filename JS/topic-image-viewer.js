(function initializeTopicImageViewer() {
    'use strict';

    const PHOTOSWIPE_VERSION = '5.4.4';
    const GALLERY_SELECTOR = '[data-topic-gallery]';
    const IMAGE_LINK_SELECTOR = 'a.topic-image-link';
    const LIGHTBOX_MODULE_URL = `https://cdn.jsdelivr.net/npm/photoswipe@${PHOTOSWIPE_VERSION}/dist/photoswipe-lightbox.esm.min.js`;
    const CORE_MODULE_URL = `https://cdn.jsdelivr.net/npm/photoswipe@${PHOTOSWIPE_VERSION}/dist/photoswipe.esm.min.js`;
    const CORE_STYLES_URL = `https://cdn.jsdelivr.net/npm/photoswipe@${PHOTOSWIPE_VERSION}/dist/photoswipe.css`;

    let lightbox = null;
    let lightboxLoadPromise = null;
    let savedScrollPosition = null;
    let stagePadding = null;

    function loadCoreStyles() {
        const existingStyles = document.querySelector('link[data-photoswipe-core]');
        if (existingStyles) {
            return existingStyles.sheet
                ? Promise.resolve()
                : new Promise((resolve, reject) => {
                    existingStyles.addEventListener('load', resolve, { once: true });
                    existingStyles.addEventListener('error', reject, { once: true });
                });
        }

        return new Promise((resolve, reject) => {
            const stylesheet = document.createElement('link');
            stylesheet.rel = 'stylesheet';
            stylesheet.href = CORE_STYLES_URL;
            stylesheet.dataset.photoswipeCore = PHOTOSWIPE_VERSION;
            stylesheet.addEventListener('load', resolve, { once: true });
            stylesheet.addEventListener('error', reject, { once: true });

            const themeStyles = document.querySelector('link[href*="topic-image-viewer.css"]');
            if (themeStyles) {
                themeStyles.before(stylesheet);
            } else {
                document.head.appendChild(stylesheet);
            }
        });
    }

    function getImageDetails(slide) {
        const link = slide?.data?.element;
        const container = link?.closest('.infographic-wrapper');
        const topic = document.querySelector('.topic-header');
        const label = topic?.querySelector('.topic-subtitle')?.textContent.trim() || '';
        const captionTitle = container?.querySelector('.infographic-caption h4')?.textContent.trim() || '';
        const pageTitle = topic?.querySelector('h1')?.textContent.trim() || '';
        const heading = captionTitle && captionTitle !== label ? captionTitle : pageTitle || captionTitle;
        let description = link?.dataset.pswpCaption
            || link?.closest('.slide')?.dataset.description
            || link?.querySelector('img')?.alt || '';
        let title = link?.querySelector('img')?.alt || heading;
        let date = label.match(/\(([^)]+)\)/)?.[1] || '';
        const colon = description.indexOf(':');
        if (colon > 0) {
            const prefix = description.slice(0, colon);
            const body = description.slice(colon + 1).trim();
            if (/^(January|February|March|April|May|June|July|August|September|October|November|December|\d{3,4})\b/i.test(prefix)) {
                date = prefix;
                const sentences = body.match(/^(.+?[.!?])\s+(.+)$/s);
                title = sentences ? sentences[1] : heading;
                description = sentences ? sentences[2] : body;
            } else {
                title = prefix;
                description = body;
            }
        }
        // All copy is taken verbatim from the current page, including sparse
        // document captions and lesson years when a slide has no specific date.
        return { label, heading, title, date, description };
    }

    const icon = paths => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

    function registerModal() {
        const pswp = lightbox?.pswp;
        if (!pswp) return;

        pswp.ui.registerElement({
            name: 'topic-panel',
            order: 0,
            isButton: false,
            appendTo: 'root',
            html: `
                <header class="topic-viewer__header">
                    <div class="topic-viewer__heading">
                        <p class="topic-viewer__label"></p>
                        <h2 class="topic-viewer__title" id="topicViewerTitle"></h2>
                    </div>
                    <div class="topic-viewer__actions">
                        <span class="topic-viewer__counter" aria-live="polite" aria-atomic="true"></span>
                        <button type="button" class="topic-viewer__button pswp__button--zoom" data-action="zoom" aria-label="Zoom image" aria-pressed="false" title="Zoom image">${icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M7.5 10.5h6"/><path class="topic-viewer__plus" d="M10.5 7.5v6"/>')}</button>
                        <button type="button" class="topic-viewer__button pswp__button--close" data-action="close" aria-label="Close image viewer" title="Close image viewer">${icon('<path d="m6 6 12 12M18 6 6 18"/>')}</button>
                    </div>
                </header>
                <div class="topic-viewer__stage">
                    <button type="button" class="topic-viewer__button topic-viewer__arrow pswp__button--arrow--prev" data-action="previous" aria-label="Previous image" title="Previous image">${icon('<path d="m14 6-6 6 6 6"/>')}</button>
                    <button type="button" class="topic-viewer__button topic-viewer__arrow pswp__button--arrow--next" data-action="next" aria-label="Next image" title="Next image">${icon('<path d="m10 6 6 6-6 6"/>')}</button>
                </div>
                <nav class="topic-viewer__dots" aria-label="Image pagination"></nav>
                <footer class="topic-viewer__footer">
                    <div class="topic-viewer__copy" tabindex="0" role="region" aria-label="Image details">
                        <p class="topic-viewer__date"></p>
                        <h3 class="topic-viewer__image-title"></h3>
                        <p class="topic-viewer__description" id="topicViewerDescription"></p>
                    </div>
                    <button type="button" class="topic-viewer__full-size" data-action="full-size" title="Inspect this image at its original resolution">
                        <span class="topic-viewer__button">${icon('<path d="M14 3h7v7M21 3l-11 11"/><path d="M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>')}</span>
                        <span>View full size</span>
                    </button>
                </footer>`,
            onInit: panel => {
                const surface = document.createElement('div');
                surface.className = 'pswp__topic-surface pswp__hide-on-close';
                surface.setAttribute('aria-hidden', 'true');
                pswp.element.appendChild(surface);
                pswp.element.setAttribute('aria-modal', 'true');
                pswp.element.setAttribute('aria-labelledby', 'topicViewerTitle');
                pswp.element.setAttribute('aria-describedby', 'topicViewerDescription');
                pswp.on('beforeResize', measureStage);

                const dots = panel.querySelector('.topic-viewer__dots');
                for (let index = 0; index < pswp.getNumItems(); index++) {
                    const dot = document.createElement('button');
                    dot.type = 'button';
                    dot.className = 'topic-viewer__dot';
                    dot.dataset.index = index;
                    dot.setAttribute('aria-label', `View image ${index + 1} of ${pswp.getNumItems()}`);
                    dots.appendChild(dot);
                }

                const updateDetails = () => {
                    const index = pswp.currSlide ? pswp.currIndex : (pswp.options.index || 0);
                    const details = getImageDetails(pswp.currSlide || { data: pswp.getItemData(index) });
                    for (const [key, selector] of Object.entries({ label: '.topic-viewer__label', heading: '.topic-viewer__title', title: '.topic-viewer__image-title', date: '.topic-viewer__date', description: '.topic-viewer__description' })) {
                        const element = panel.querySelector(selector);
                        element.textContent = details[key];
                        element.hidden = !details[key];
                    }
                    panel.querySelector('.topic-viewer__counter').textContent = `${index + 1} of ${pswp.getNumItems()}`;
                    Array.from(dots.children).forEach((dot, dotIndex) => {
                        dot.setAttribute('aria-current', String(dotIndex === index));
                    });
                    // A changed caption can alter the available image height.
                    if (pswp.opener.isOpen) pswp.updateSize(true);
                };
                panel.addEventListener('click', event => {
                    const button = event.target.closest('button');
                    if (!button) return;
                    if (button.dataset.index !== undefined) pswp.goTo(Number(button.dataset.index));
                    switch (button.dataset.action) {
                        case 'close': pswp.close(); break;
                        case 'zoom': pswp.toggleZoom(); break;
                        case 'previous': pswp.prev(); break;
                        case 'next': pswp.next(); break;
                        case 'full-size': pswp.currSlide?.zoomTo(1, undefined, pswp.options.zoomAnimationDuration); break;
                    }
                });
                // Reading the caption must not trigger PhotoSwipe's wheel zoom.
                panel.addEventListener('wheel', event => event.stopPropagation(), { passive: true });
                panel.querySelector('.topic-viewer__copy').addEventListener('keydown', event => {
                    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) event.stopPropagation();
                });
                pswp.element.addEventListener('click', event => {
                    if (event.target === pswp.bg || event.target === pswp.element) pswp.close();
                });
                pswp.on('change', updateDetails);
                // Populate copy before PhotoSwipe calculates its first fitted pan.
                updateDetails();
                const positionDots = () => {
                    const slide = pswp.currSlide;
                    if (!slide) return;
                    const zoomed = slide.currZoomLevel > slide.zoomLevels.initial + 0.01;
                    const imageBottom = slide.pan.y + slide.height * slide.currZoomLevel;
                    const belowImage = imageBottom - panel.getBoundingClientRect().top + 6;
                    const offset = zoomed ? 0 : Math.min(0, belowImage - dots.offsetTop);
                    dots.style.transform = `translateY(${offset}px)`;
                };
                pswp.on('openingAnimationEnd', positionDots);
                pswp.on('resize', positionDots);
                pswp.on('zoomPanUpdate', () => {
                    const slide = pswp.currSlide;
                    const zoomed = slide && slide.currZoomLevel > slide.zoomLevels.initial + 0.01;
                    const button = panel.querySelector('[data-action="zoom"]');
                    panel.classList.toggle('topic-viewer--zoomed', Boolean(zoomed));
                    button.setAttribute('aria-pressed', String(Boolean(zoomed)));
                    button.setAttribute('aria-label', zoomed ? 'Fit image' : 'Zoom image');
                    button.title = zoomed ? 'Fit image' : 'Zoom image';
                    positionDots();
                });
            }
        });
    }

    function measureStage() {
        const pswp = lightbox?.pswp;
        const stage = pswp?.element.querySelector('.topic-viewer__stage');
        if (!stage) return;
        const rect = stage.getBoundingClientRect();
        const bottom = Math.max(0, pswp.element.clientHeight - rect.bottom);
        const right = Math.max(0, pswp.element.clientWidth - rect.right);
        pswp.element.style.setProperty('--viewer-stage-clip', `${rect.top}px ${right}px ${bottom}px ${rect.left}px`);
        const gutter = pswp.element.clientWidth <= 600 ? 12 : 64;
        stagePadding = { top: rect.top + 12, bottom: bottom + 12, left: rect.left + gutter, right: right + gutter };
    }

    function getStagePadding() {
        // PhotoSwipe calls this frequently during gestures; measure only when
        // the viewport or caption layout changes, outside its gesture loop.
        return stagePadding || { top: 80, bottom: 120, left: 64, right: 64 };
    }

    function restorePageScroll() {
        document.documentElement.classList.remove('topic-image-viewer-open');
        document.dispatchEvent(new CustomEvent('topic-image-viewer:close'));

        if (!savedScrollPosition) return;

        const { x, y, containers, trigger } = savedScrollPosition;
        savedScrollPosition = null;
        requestAnimationFrame(() => {
            trigger?.focus({ preventScroll: true });
            containers.forEach(({ element, left, top }) => element.scrollTo({ left, top, behavior: 'instant' }));
            window.scrollTo({ left: x, top: y, behavior: 'instant' });
        });
    }

    async function loadLightbox() {
        if (lightbox) return lightbox;
        if (lightboxLoadPromise) return lightboxLoadPromise;

        lightboxLoadPromise = Promise.all([
            loadCoreStyles(),
            import(LIGHTBOX_MODULE_URL)
        ]).then(([, lightboxModule]) => {
            const PhotoSwipeLightbox = lightboxModule.default;

            lightbox = new PhotoSwipeLightbox({
                gallery: GALLERY_SELECTOR,
                children: IMAGE_LINK_SELECTOR,
                pswpModule: () => import(CORE_MODULE_URL),
                mainClass: 'pswp--topic-modal',
                bgOpacity: 0.64,
                close: false,
                zoom: false,
                arrowPrev: false,
                arrowNext: false,
                counter: false,
                preloader: false,
                bgClickAction: false,
                imageClickAction: 'zoom',
                tapAction: false,
                doubleTapAction: 'zoom',
                wheelToZoom: true,
                initialZoomLevel: 'fit',
                secondaryZoomLevel: 1,
                maxZoomLevel: 4,
                showHideAnimationType: 'zoom',
                returnFocus: true,
                escKey: true,
                arrowKeys: true,
                trapFocus: true,
                indexIndicatorSep: ' / ',
                closeTitle: 'Close image viewer',
                zoomTitle: 'Zoom image',
                arrowPrevTitle: 'Previous image',
                arrowNextTitle: 'Next image',
                errorMsg: 'This image could not be loaded.',
                paddingFn: getStagePadding
            });

            lightbox.on('beforeOpen', () => {
                stagePadding = null;
                savedScrollPosition = {
                    x: window.scrollX,
                    y: window.scrollY,
                    containers: Array.from(document.querySelectorAll('.main-content')).map(element => ({
                        element, left: element.scrollLeft, top: element.scrollTop
                    })),
                    trigger: lightbox.pswp?.getItemData(lightbox.pswp.options.index || 0)?.element
                };
                document.documentElement.classList.add('topic-image-viewer-open');
                document.dispatchEvent(new CustomEvent('topic-image-viewer:open'));
            });
            lightbox.on('uiRegister', registerModal);
            lightbox.on('destroy', restorePageScroll);
            lightbox.init();

            return lightbox;
        }).catch((error) => {
            lightboxLoadPromise = null;
            console.error('Unable to load the topic image viewer:', error);
            throw error;
        });

        return lightboxLoadPromise;
    }

    function markGalleriesReady() {
        document.querySelectorAll(GALLERY_SELECTOR).forEach((gallery) => {
            gallery.querySelectorAll(IMAGE_LINK_SELECTOR).forEach((link) => {
                const image = link.querySelector('img');
                if (!image) return;

                link.setAttribute('aria-label', `Open ${image.alt || 'educational image'} in image viewer`);
                link.title = 'Open image viewer';
            });
        });
    }

    document.addEventListener('click', async (event) => {
        const link = event.target.closest(IMAGE_LINK_SELECTOR);
        if (!link || !link.closest(GALLERY_SELECTOR)) return;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        if (lightbox) {
            // Once initialized, PhotoSwipe's gallery listener handles subsequent clicks.
            return;
        }

        event.preventDefault();
        link.classList.add('is-loading');
        link.setAttribute('aria-busy', 'true');

        try {
            const activeLightbox = await loadLightbox();
            const gallery = link.closest(GALLERY_SELECTOR);
            const galleryLinks = Array.from(gallery.querySelectorAll(IMAGE_LINK_SELECTOR));
            const index = galleryLinks.indexOf(link);

            activeLightbox.loadAndOpen(
                Math.max(index, 0),
                { gallery },
                { x: event.clientX, y: event.clientY }
            );
        } catch (error) {
            // The original image remains available if the viewer CDN cannot be reached.
            window.location.assign(link.href);
        } finally {
            link.classList.remove('is-loading');
            link.removeAttribute('aria-busy');
        }
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', markGalleriesReady, { once: true });
    } else {
        markGalleriesReady();
    }
})();

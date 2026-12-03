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

    function getCaptionText(slide) {
        const link = slide?.data?.element;
        return link?.dataset.pswpCaption
            || link?.closest('.slide')?.dataset.description
            || link?.querySelector('img')?.alt
            || '';
    }

    function registerCaption() {
        const pswp = lightbox?.pswp;
        if (!pswp) return;

        pswp.ui.registerElement({
            name: 'topic-caption',
            order: 9,
            isButton: false,
            appendTo: 'root',
            html: '',
            onInit: (captionElement, activePhotoSwipe) => {
                const updateCaption = () => {
                    const caption = getCaptionText(activePhotoSwipe.currSlide);
                    captionElement.textContent = caption;
                    captionElement.hidden = !caption;
                };

                activePhotoSwipe.on('change', updateCaption);
                updateCaption();
            }
        });
    }

    function restorePageScroll() {
        document.documentElement.classList.remove('topic-image-viewer-open');
        document.dispatchEvent(new CustomEvent('topic-image-viewer:close'));

        if (!savedScrollPosition) return;

        const { x, y } = savedScrollPosition;
        savedScrollPosition = null;
        requestAnimationFrame(() => window.scrollTo({ left: x, top: y, behavior: 'auto' }));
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
                bgOpacity: 0.94,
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
                paddingFn: (viewportSize) => ({
                    top: viewportSize.x < 720 ? 64 : 76,
                    bottom: viewportSize.x < 720 ? 104 : 96,
                    left: viewportSize.x < 720 ? 8 : 32,
                    right: viewportSize.x < 720 ? 8 : 32
                })
            });

            lightbox.on('beforeOpen', () => {
                savedScrollPosition = {
                    x: window.scrollX,
                    y: window.scrollY
                };
                document.documentElement.classList.add('topic-image-viewer-open');
                document.dispatchEvent(new CustomEvent('topic-image-viewer:open'));
            });
            lightbox.on('uiRegister', registerCaption);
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

                link.setAttribute('aria-label', `Open ${image.alt || 'educational image'} in fullscreen viewer`);
                link.title = 'Open fullscreen image viewer';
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

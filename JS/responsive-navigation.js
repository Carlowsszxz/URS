// Legacy shells share one drawer controller. Current pages use shared-app-shell.
(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', () => {
        if (window.sharedAppShellNavigationReady) return;
        const sidebar = document.querySelector('.main-layout > .left-sidebar');
        const toggle = document.querySelector('.header #toggleSidebar, .header #menuToggle');
        if (!sidebar || !toggle) return;

        const viewport = window.matchMedia('(max-width: 1200px)');
        const header = document.querySelector('.header');
        const rightSidebar = document.querySelector('.main-layout > .right-sidebar');
        const rightToggle = document.querySelector('.sidebar-toggle-right');
        const backdrop = document.createElement('button');
        backdrop.type = 'button';
        backdrop.className = 'app-sidebar-backdrop';
        backdrop.setAttribute('aria-label', 'Close navigation');
        backdrop.hidden = true;
        document.body.appendChild(backdrop);
        sidebar.id ||= 'leftSidebar';
        toggle.setAttribute('aria-controls', sidebar.id);
        toggle.setAttribute('aria-label', 'Toggle navigation');
        toggle.setAttribute('aria-expanded', 'false');
        if (rightSidebar && rightToggle) {
            rightSidebar.id ||= 'rightSidebar';
            rightToggle.setAttribute('aria-controls', rightSidebar.id);
            rightToggle.setAttribute('aria-expanded', 'false');
        }

        const dropdowns = Array.from(sidebar.querySelectorAll('.nav-item-dropdown'));
        function setDropdown(dropdown, open) {
            const button = dropdown.querySelector(':scope > .nav-item');
            const menu = dropdown.querySelector('.dropdown-menu');
            if (!button || !menu) return;
            dropdown.classList.toggle('open', open);
            button.setAttribute('aria-expanded', String(open));
            menu.style.display = open ? 'flex' : 'none';
        }
        dropdowns.forEach(dropdown => {
            const button = dropdown.querySelector(':scope > .nav-item');
            if (button && button.tagName === 'DIV') {
                button.setAttribute('role', 'button');
                button.tabIndex = 0;
            }
        });

        function setOpen(open, returnFocus = false) {
            const expanded = open && viewport.matches;
            if (expanded) {
                rightSidebar?.classList.remove('mobile-open');
                rightToggle?.setAttribute('aria-expanded', 'false');
            }
            sidebar.classList.toggle('mobile-open', expanded);
            sidebar.inert = viewport.matches && !expanded;
            toggle.setAttribute('aria-expanded', String(expanded));
            const rightOpen = rightSidebar?.classList.contains('mobile-open');
            backdrop.hidden = !expanded && !rightOpen;
            document.body.classList.toggle('sidebar-drawer-open', expanded || rightOpen);
            if (returnFocus) toggle.focus();
        }

        function setRightOpen(open, returnFocus = false) {
            const expanded = Boolean(open) && viewport.matches && Boolean(rightSidebar);
            if (expanded) setOpen(false);
            rightSidebar?.classList.toggle('mobile-open', expanded);
            rightToggle?.setAttribute('aria-expanded', String(expanded));
            const leftOpen = toggle.getAttribute('aria-expanded') === 'true';
            backdrop.hidden = !expanded && !leftOpen;
            document.body.classList.toggle('sidebar-drawer-open', expanded || leftOpen);
            if (returnFocus) rightToggle?.focus();
        }

        function closeDrawers(returnFocus = false) {
            const leftOpen = toggle.getAttribute('aria-expanded') === 'true';
            const rightOpen = rightSidebar?.classList.contains('mobile-open');
            setOpen(false, returnFocus && leftOpen);
            setRightOpen(false, returnFocus && rightOpen);
        }

        // Capture prevents old inline and page controllers from double toggling.
        document.addEventListener('click', event => {
            if (toggle.contains(event.target)) {
                event.preventDefault();
                event.stopImmediatePropagation();
                setOpen(toggle.getAttribute('aria-expanded') !== 'true');
            } else if (sidebar.contains(event.target) && event.target.closest('.nav-item-dropdown > .nav-item')) {
                event.preventDefault();
                event.stopImmediatePropagation();
                const dropdown = event.target.closest('.nav-item-dropdown');
                const open = getComputedStyle(dropdown.querySelector('.dropdown-menu')).display === 'none';
                dropdowns.forEach(item => setDropdown(item, item === dropdown && open));
            } else if (event.target === backdrop) {
                closeDrawers(true);
            } else if (sidebar.contains(event.target) && event.target.closest('a[href]')) {
                setOpen(false);
            } else if (event.target.closest('.sidebar-toggle-right')) {
                event.preventDefault();
                event.stopImmediatePropagation();
                setRightOpen(!rightSidebar?.classList.contains('mobile-open'));
            }
        }, true);
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                closeDrawers(true);
            } else if ((event.key === 'Enter' || event.key === ' ') &&
                event.target.matches('.left-sidebar .nav-item[role="button"]')) {
                event.preventDefault();
                event.target.click();
            }
        });
        viewport.addEventListener('change', () => closeDrawers());
        // Legacy headers can wrap; keep the drawer below their actual height.
        if (header) new ResizeObserver(() => {
            document.body.style.setProperty('--app-header-height', `${header.getBoundingClientRect().height}px`);
        }).observe(header);
        closeDrawers();
    });
})();

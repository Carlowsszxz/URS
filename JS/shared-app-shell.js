(function () {
    'use strict';

    const pageName = (window.location.pathname.split('/').pop() || 'course.html').toLowerCase();
    const topicPages = ['first-mass.html', 'cavite-mutiny.html', 'retraction-of-rizal.html', 'cry-of-rebellion.html'];
    const hubPages = ['games.html', 'quizzes.html', 'interactive-tasks.html', 'worksheets.html', 'handouts.html'];

    const isCurrent = file => pageName === file.toLowerCase();
    const activeClass = file => isCurrent(file) ? ' active' : '';
    const activeAttribute = file => isCurrent(file) ? ' aria-current="page"' : '';
    const topicOpen = topicPages.includes(pageName);
    const hubOpen = hubPages.includes(pageName);

    const headerMarkup = `
        <div class="header-container">
            <button id="toggleSidebar" type="button" aria-label="Toggle navigation" aria-expanded="false" aria-controls="leftSidebar">
                <i data-lucide="menu" aria-hidden="true"></i>
            </button>
            <div class="header-logo">
                <img src="Images/favicon.png" alt="RPH Logo" class="header-logo-img">
                <h1 class="header-title"><a href="home.html" class="header-title-link">RPH Interactive Learning Hub</a></h1>
            </div>
            <div class="header-actions">
                <div class="header-search">
                    <input type="search" id="searchInput" class="search-input" placeholder="Search users..." aria-label="Search users">
                    <button class="search-btn" id="searchBtn" type="button" title="Search" aria-label="Search users">
                        <i data-lucide="search" aria-hidden="true"></i>
                    </button>
                </div>
                <div class="header-profile-menu">
                    <button class="header-profile-toggle" id="headerProfileToggle" type="button" aria-label="Open profile menu" aria-expanded="false" aria-controls="headerProfileDropdown" data-profile-state="loading">
                        <img src="Images/favicon.png" alt="Your profile" id="headerProfileAvatar">
                        <i data-lucide="chevron-down" aria-hidden="true"></i>
                    </button>
                    <div class="header-profile-dropdown" id="headerProfileDropdown" hidden>
                        <button type="button" id="headerEditProfileBtn">
                            <i data-lucide="user-round" aria-hidden="true"></i>
                            Edit profile
                        </button>
                        <button type="button" class="logout-btn" title="Sign out">
                            <i data-lucide="log-out" aria-hidden="true"></i>
                            Sign out
                        </button>
                    </div>
                </div>
            </div>
        </div>`;

    const sidebarMarkup = `
        <div class="user-profile" data-profile-state="loading">
            <img src="Images/favicon.png" alt="User avatar" class="profile-avatar" id="profileAvatar">
            <div class="profile-info">
                <h4 class="profile-name" id="profileName">Loading...</h4>
                <p class="profile-email" id="profileEmail">Loading...</p>
            </div>
            <button class="edit-profile-btn" id="editProfileBtn" type="button" title="Edit profile" aria-label="Edit profile">
                <i data-lucide="edit-2" aria-hidden="true"></i>
            </button>
        </div>
        <p class="sidebar-eyebrow">Your Learning Space</p>
        <nav class="sidebar-nav" aria-label="Primary navigation">
            <a href="course.html" class="nav-item${activeClass('course.html')}" data-section="feed"${activeAttribute('course.html')}>
                <i data-lucide="house" class="nav-icon-svg" aria-hidden="true"></i><span>Feed</span>
            </a>
            <div class="nav-item-dropdown${topicOpen ? ' open' : ''}">
                <button class="nav-item nav-dropdown-toggle${topicOpen ? ' active' : ''}" type="button" data-section="topic" aria-expanded="${topicOpen}">
                    <i data-lucide="file-text" class="nav-icon-svg" aria-hidden="true"></i><span>Topic</span>
                    <i data-lucide="chevron-down" class="dropdown-arrow" aria-hidden="true"></i>
                </button>
                <div class="dropdown-menu"${topicOpen ? ' style="display:flex"' : ''}>
                    <a href="first-mass.html" class="dropdown-item${activeClass('first-mass.html')}"${activeAttribute('first-mass.html')}>First Mass</a>
                    <a href="cavite-mutiny.html" class="dropdown-item${activeClass('cavite-mutiny.html')}"${activeAttribute('cavite-mutiny.html')}>Cavite Mutiny</a>
                    <a href="retraction-of-rizal.html" class="dropdown-item${activeClass('retraction-of-rizal.html')}"${activeAttribute('retraction-of-rizal.html')}>Retraction of Rizal</a>
                    <a href="cry-of-rebellion.html" class="dropdown-item${activeClass('cry-of-rebellion.html')}"${activeAttribute('cry-of-rebellion.html')}>Cry of Rebellion</a>
                </div>
            </div>
            <div class="nav-item-dropdown${hubOpen ? ' open' : ''}">
                <button class="nav-item nav-dropdown-toggle${hubOpen ? ' active' : ''}" type="button" data-section="activities" aria-expanded="${hubOpen}">
                    <i data-lucide="graduation-cap" class="nav-icon-svg" aria-hidden="true"></i><span>Learning Hub</span>
                    <i data-lucide="chevron-down" class="dropdown-arrow" aria-hidden="true"></i>
                </button>
                <div class="dropdown-menu"${hubOpen ? ' style="display:flex"' : ''}>
                    <a href="games.html" class="dropdown-item${activeClass('games.html')}"${activeAttribute('games.html')}><i data-lucide="gamepad-2" aria-hidden="true"></i>Games</a>
                    <a href="quizzes.html" class="dropdown-item${activeClass('quizzes.html')}"${activeAttribute('quizzes.html')}><i data-lucide="clipboard-list" aria-hidden="true"></i>Quizzes</a>
                    <a href="interactive-tasks.html" class="dropdown-item${activeClass('interactive-tasks.html')}"${activeAttribute('interactive-tasks.html')}><i data-lucide="clock" aria-hidden="true"></i>Interactive Tasks</a>
                    <a href="worksheets.html" class="dropdown-item${activeClass('worksheets.html')}"${activeAttribute('worksheets.html')}><i data-lucide="file-text" aria-hidden="true"></i>Worksheets</a>
                    <a href="Handouts.html" class="dropdown-item${activeClass('Handouts.html')}"${activeAttribute('Handouts.html')}><i data-lucide="notebook-tabs" aria-hidden="true"></i>Handouts</a>
                </div>
            </div>
            <a href="videos.html" class="nav-item${activeClass('videos.html')}" data-section="videos"${activeAttribute('videos.html')}>
                <i data-lucide="rectangle-horizontal" class="nav-icon-svg" aria-hidden="true"></i><span>Videos</span>
            </a>
            <a href="reference.html" class="nav-item${activeClass('reference.html')}" data-section="reference"${activeAttribute('reference.html')}>
                <i data-lucide="bookmark" class="nav-icon-svg" aria-hidden="true"></i><span>Reference</span>
            </a>
        </nav>
        <div class="sidebar-tagline" aria-label="Site tagline">
            <p>Understand the past.<br>Shape the future.</p>
            <span>Readings in Philippine History</span>
        </div>`;

    const header = document.querySelector('.header');
    const sidebar = document.querySelector('.left-sidebar');
    if (header) header.innerHTML = headerMarkup;
    if (sidebar) sidebar.innerHTML = sidebarMarkup;

    // The shared shell owns navigation markup, so it also owns its behavior.
    // This runs before page-specific controllers and prevents their legacy
    // dropdown handlers from toggling the same menu a second time.
    function setDropdownState(dropdown, isOpen) {
        const toggle = dropdown.querySelector('.nav-dropdown-toggle');
        const menu = dropdown.querySelector('.dropdown-menu');
        if (!toggle || !menu) return;

        dropdown.classList.toggle('open', isOpen);
        toggle.setAttribute('aria-expanded', String(isOpen));
        menu.style.display = isOpen ? 'flex' : 'none';
    }

    const navDropdowns = Array.from(document.querySelectorAll('.sidebar-nav .nav-item-dropdown'));
    navDropdowns.forEach(dropdown => {
        const toggle = dropdown.querySelector('.nav-dropdown-toggle');
        if (!toggle) return;

        toggle.addEventListener('click', event => {
            event.preventDefault();
            event.stopImmediatePropagation();

            const shouldOpen = toggle.getAttribute('aria-expanded') !== 'true';
            navDropdowns.forEach(item => setDropdownState(item, item === dropdown && shouldOpen));
        });
    });

    const mobileNavToggle = document.getElementById('toggleSidebar');
    if (mobileNavToggle && sidebar) {
        mobileNavToggle.addEventListener('click', event => {
            event.preventDefault();
            event.stopImmediatePropagation();

            const isOpen = sidebar.classList.toggle('mobile-open');
            mobileNavToggle.setAttribute('aria-expanded', String(isOpen));
        });
    }

    document.addEventListener('click', event => {
        if (!event.target.closest('.sidebar-nav .nav-item-dropdown')) {
            navDropdowns.forEach(dropdown => setDropdownState(dropdown, false));
        }

        if (sidebar && mobileNavToggle && window.innerWidth <= 720 &&
            event.target.closest('.sidebar-nav a')) {
            sidebar.classList.remove('mobile-open');
            mobileNavToggle.setAttribute('aria-expanded', 'false');
        }
    });

    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;

        navDropdowns.forEach(dropdown => setDropdownState(dropdown, false));
        if (sidebar && mobileNavToggle) {
            sidebar.classList.remove('mobile-open');
            mobileNavToggle.setAttribute('aria-expanded', 'false');
        }
    });

    window.sharedAppShellNavigationReady = true;

    const profileContainer = document.querySelector('.user-profile');
    const headerProfile = document.getElementById('headerProfileToggle');
    const profileName = document.getElementById('profileName');
    const profileBio = document.getElementById('profileEmail');
    const profileAvatar = document.getElementById('profileAvatar');
    const headerAvatar = document.getElementById('headerProfileAvatar');
    let authoritativeProfile = null;
    let isApplyingProfile = false;

    function applySharedProfile(profile) {
        if (!profile) return;
        authoritativeProfile = profile;
        isApplyingProfile = true;

        if (profileName) profileName.textContent = profile.name;
        if (profileBio) profileBio.textContent = profile.bio;
        if (profileAvatar) profileAvatar.src = profile.avatarUrl;
        if (headerAvatar) headerAvatar.src = profile.avatarUrl;

        const createPostName = document.getElementById('createPostName');
        const createPostAvatar = document.getElementById('createPostAvatar');
        if (createPostName) createPostName.textContent = profile.name;
        if (createPostAvatar) createPostAvatar.src = profile.avatarUrl;

        localStorage.setItem('profileName', profile.name);
        localStorage.setItem('profileBio', profile.bio);
        localStorage.setItem('profileAvatar', profile.avatarUrl);
        localStorage.setItem(`profileName_${profile.userId}`, profile.name);
        localStorage.setItem(`profileBio_${profile.userId}`, profile.bio);
        localStorage.setItem(`profileAvatar_${profile.userId}`, profile.avatarUrl);
        localStorage.setItem(`sharedProfile_${profile.userId}`, JSON.stringify(profile));

        if (profileContainer) profileContainer.dataset.profileState = 'ready';
        if (headerProfile) headerProfile.dataset.profileState = 'ready';
        isApplyingProfile = false;
    }

    async function loadSharedProfile() {
        try {
            const client = window.supabaseClient;
            if (!client) return;

            const { data: { session } } = await client.auth.getSession();
            const user = session?.user;
            if (!user) return;

            const cachedValue = localStorage.getItem(`sharedProfile_${user.id}`);
            if (cachedValue) {
                try {
                    const cachedProfile = JSON.parse(cachedValue);
                    if (cachedProfile.userId === user.id) applySharedProfile(cachedProfile);
                } catch (error) {
                    localStorage.removeItem(`sharedProfile_${user.id}`);
                }
            }

            const { data: profileData, error } = await client
                .from('user_profiles')
                .select('full_name, bio, avatar_url')
                .eq('id', user.id)
                .maybeSingle();

            if (error) throw error;

            const profile = {
                userId: user.id,
                name: profileData?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || 'User',
                bio: profileData?.bio || user.user_metadata?.bio || user.email || '',
                avatarUrl: profileData?.avatar_url || user.user_metadata?.avatar_url || 'Images/favicon.png'
            };
            applySharedProfile(profile);
        } catch (error) {
            // A verified user-specific cache, when present, remains visible if the refresh fails.
        }
    }

    const profileGuard = new MutationObserver(() => {
        if (!authoritativeProfile || isApplyingProfile) return;
        const hasChanged = profileName?.textContent !== authoritativeProfile.name ||
            profileBio?.textContent !== authoritativeProfile.bio ||
            profileAvatar?.src !== new URL(authoritativeProfile.avatarUrl, document.baseURI).href ||
            headerAvatar?.src !== new URL(authoritativeProfile.avatarUrl, document.baseURI).href;
        if (hasChanged) applySharedProfile(authoritativeProfile);
    });

    if (!isCurrent('course.html')) {
        if (profileContainer) {
            profileGuard.observe(profileContainer, {
                attributes: true,
                attributeFilter: ['src'],
                childList: true,
                characterData: true,
                subtree: true
            });
        }
        if (headerAvatar) profileGuard.observe(headerAvatar, { attributes: true, attributeFilter: ['src'] });
        window.setTimeout(() => profileGuard.disconnect(), 15000);
    }
    window.refreshSharedProfile = loadSharedProfile;
    loadSharedProfile();

    if (!isCurrent('course.html')) {
        ['headerEditProfileBtn', 'editProfileBtn'].forEach(id => {
            const button = document.getElementById(id);
            if (!button) return;
            button.addEventListener('click', event => {
                event.preventDefault();
                event.stopImmediatePropagation();
                window.location.href = 'course.html';
            });
        });
    }

    if (topicOpen) {
        const rightSidebar = document.querySelector('.right-sidebar');
        const sectionHeadings = Array.from(document.querySelectorAll('.educational-content .content-section > h4'))
            .slice(0, 6);

        if (rightSidebar && sectionHeadings.length) {
            const outline = document.createElement('section');
            outline.className = 'lesson-outline';
            outline.setAttribute('aria-labelledby', 'lessonOutlineTitle');

            const title = document.createElement('h3');
            title.id = 'lessonOutlineTitle';
            title.textContent = 'In this lesson';

            const nav = document.createElement('nav');
            nav.setAttribute('aria-label', 'Lesson sections');
            sectionHeadings.forEach((heading, index) => {
                if (!heading.id) heading.id = `lesson-section-${index + 1}`;
                const link = document.createElement('a');
                link.href = `#${heading.id}`;
                link.textContent = heading.textContent.replace(/^[^A-Za-z0-9]+/, '').trim();
                nav.appendChild(link);
            });

            outline.append(title, nav);
            rightSidebar.appendChild(outline);
        }
    }

    if (window.lucide) window.lucide.createIcons();
})();

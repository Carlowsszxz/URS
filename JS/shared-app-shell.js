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
                    <button class="header-profile-toggle" id="headerProfileToggle" type="button" aria-label="Open profile menu" aria-expanded="false" aria-controls="headerProfileDropdown">
                        <img src="https://i.pravatar.cc/40?img=20" alt="Your profile" id="headerProfileAvatar">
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
        <div class="user-profile">
            <img src="https://i.pravatar.cc/80?img=20" alt="User avatar" class="profile-avatar" id="profileAvatar">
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

    if (window.lucide) window.lucide.createIcons();
})();

(function () {
    'use strict';

    const pageName = (window.location.pathname.split('/').pop() || 'course.html').toLowerCase();
    const topicPages = ['first-mass.html', 'cavite-mutiny.html', 'retraction-of-rizal.html', 'cry-of-rebellion.html'];
    const hubPages = [
        'games.html', 'quizzes.html', 'interactive-tasks.html', 'worksheets.html', 'handouts.html',
        '4pics1word.html', 'guess-that-hero.html', 'timeline-quest.html', 'quiz-template.html',
        'graphic-organizers.html', 'reflections.html', 'structured-concept-map.html'
    ];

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
                <button type="button" class="logout-btn header-logout-btn" title="Sign out" aria-label="Sign out">
                    <svg class="app-navigation-icon" data-nav-icon="log-out" aria-hidden="true"><use href="Images/navigation-icons.svg#log-out"></use></svg>
                    <span class="logout-label">Sign out</span>
                </button>
            </div>
        </div>`;

    const sidebarMarkup = `
        <div class="user-profile" data-profile-state="loading">
            <img src="Images/favicon.png" alt="User avatar" class="profile-avatar" id="profileAvatar">
            <div class="profile-content">
                <div class="profile-info">
                    <h4 class="profile-name" id="profileName">Loading...</h4>
                    <p class="profile-email" id="profileEmail">Loading...</p>
                </div>
                <button class="edit-profile-btn" id="editProfileBtn" type="button" title="Edit profile" aria-label="Edit profile">
                    <i data-lucide="edit-2" aria-hidden="true"></i>
                    <span class="edit-profile-label">Edit profile</span>
                </button>
            </div>
        </div>
        <p class="sidebar-eyebrow">Your Learning Space</p>
        <nav class="sidebar-nav" aria-label="Primary navigation">
            <a href="course.html" class="nav-item${activeClass('course.html')}" data-section="feed"${activeAttribute('course.html')}>
                <svg class="nav-icon-svg app-navigation-icon" data-nav-icon="radio" aria-hidden="true"><use href="Images/navigation-icons.svg#radio"></use></svg><span>Feed</span>
            </a>
            <div class="nav-item-dropdown${topicOpen ? ' open' : ''}">
                <button class="nav-item nav-dropdown-toggle${topicOpen ? ' active' : ''}" type="button" data-section="topic" aria-expanded="${topicOpen}">
                    <svg class="nav-icon-svg app-navigation-icon" data-nav-icon="book-open" aria-hidden="true"><use href="Images/navigation-icons.svg#book-open"></use></svg><span>Topic</span>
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
                    <svg class="nav-icon-svg app-navigation-icon" data-nav-icon="calendar" aria-hidden="true"><use href="Images/navigation-icons.svg#calendar"></use></svg><span>Learning Hub</span>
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
                <i data-lucide="circle-play" class="nav-icon-svg" aria-hidden="true"></i><span>Videos</span>
            </a>
            <a href="reference.html" class="nav-item${activeClass('reference.html')}" data-section="reference"${activeAttribute('reference.html')}>
                <svg class="nav-icon-svg app-navigation-icon" data-nav-icon="book-open" aria-hidden="true"><use href="Images/navigation-icons.svg#book-open"></use></svg><span>Reference</span>
            </a>
        </nav>
        <div class="sidebar-tagline" aria-label="Site tagline">
            <p>Understand the past.<br>Shape the future.</p>
            <span>Readings in Philippine History</span>
        </div>`;

    const profileEditorMarkup = `
        <div class="modal profile-editor-modal" id="editProfileModal" role="dialog" aria-modal="true" aria-labelledby="editProfileTitle" aria-hidden="true">
            <div class="modal-content">
                <div class="modal-header">
                    <div class="profile-modal-heading">
                        <h2 id="editProfileTitle">Edit Profile</h2>
                        <p>Update the details shown in the learning hub.</p>
                    </div>
                    <button class="modal-close" id="closeEditModal" type="button" aria-label="Close profile editor">
                        <i data-lucide="x" aria-hidden="true"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div class="form-group profile-avatar-field">
                        <span class="profile-field-label">Profile picture</span>
                        <div class="profile-avatar-control">
                            <button class="avatar-preview-button" id="avatarPreviewButton" type="button" aria-label="Choose a new profile picture">
                                <img id="avatarPreview" src="Images/favicon.png" alt="Profile picture preview">
                                <span class="avatar-edit-indicator" aria-hidden="true"><i data-lucide="camera"></i></span>
                            </button>
                            <div class="profile-avatar-copy">
                                <strong>Choose a photo</strong>
                                <p>JPG, PNG, WEBP, or GIF. Maximum file size: 5 MB.</p>
                            </div>
                        </div>
                        <input type="file" id="editAvatar" accept="image/jpeg,image/png,image/webp,image/gif">
                    </div>
                    <div class="form-group">
                        <label for="editName">Full name</label>
                        <input type="text" id="editName" maxlength="100" autocomplete="name" placeholder="Enter your full name">
                    </div>
                    <div class="form-group">
                        <label for="editBio">Bio</label>
                        <textarea id="editBio" maxlength="240" placeholder="Tell us about yourself..." rows="4"></textarea>
                        <p class="profile-field-help">A short description shown beneath your name.</p>
                    </div>
                    <p class="profile-save-status" id="profileSaveStatus" role="status" aria-live="polite"></p>
                </div>
                <div class="modal-footer">
                    <button class="btn-cancel" id="cancelEditBtn" type="button">Cancel</button>
                    <button class="btn-save" id="saveProfileBtn" type="button">Save changes</button>
                </div>
            </div>
        </div>`;

    const header = document.querySelector('.header');
    const sidebar = document.querySelector('.left-sidebar');
    if (header) header.innerHTML = headerMarkup;
    if (sidebar) sidebar.innerHTML = sidebarMarkup;

    const profileEditorTemplate = document.createElement('template');
    profileEditorTemplate.innerHTML = profileEditorMarkup.trim();
    const sharedProfileEditor = profileEditorTemplate.content.firstElementChild;
    const existingProfileEditor = document.getElementById('editProfileModal');
    if (existingProfileEditor) {
        existingProfileEditor.replaceWith(sharedProfileEditor);
    } else {
        document.body.appendChild(sharedProfileEditor);
    }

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
    const mobileSidebarViewport = window.matchMedia('(max-width: 1200px)');
    let sidebarBackdrop = null;

    function isMobileSidebarViewport() {
        return mobileSidebarViewport.matches;
    }

    function setMobileSidebarState(isOpen) {
        if (!sidebar || !mobileNavToggle) return;

        const shouldOpen = Boolean(isOpen) && isMobileSidebarViewport();
        sidebar.classList.toggle('mobile-open', shouldOpen);
        mobileNavToggle.setAttribute('aria-expanded', String(shouldOpen));
        document.body.classList.toggle('sidebar-drawer-open', shouldOpen);

        if (sidebarBackdrop) {
            sidebarBackdrop.setAttribute('aria-hidden', String(!shouldOpen));
            sidebarBackdrop.tabIndex = shouldOpen ? 0 : -1;
        }
    }

    if (mobileNavToggle && sidebar) {
        sidebarBackdrop = document.createElement('button');
        sidebarBackdrop.type = 'button';
        sidebarBackdrop.className = 'app-sidebar-backdrop';
        sidebarBackdrop.setAttribute('aria-label', 'Close navigation');
        sidebarBackdrop.setAttribute('aria-hidden', 'true');
        sidebarBackdrop.tabIndex = -1;
        document.body.appendChild(sidebarBackdrop);

        mobileNavToggle.addEventListener('click', event => {
            event.preventDefault();
            event.stopImmediatePropagation();

            setMobileSidebarState(!sidebar.classList.contains('mobile-open'));
        });

        sidebarBackdrop.addEventListener('click', () => setMobileSidebarState(false));

        window.addEventListener('resize', () => {
            if (!isMobileSidebarViewport()) setMobileSidebarState(false);
        });
    }

    document.addEventListener('click', event => {
        if (!event.target.closest('.sidebar-nav .nav-item-dropdown')) {
            navDropdowns.forEach(dropdown => setDropdownState(dropdown, false));
        }

        if (sidebar && mobileNavToggle && isMobileSidebarViewport() &&
            event.target.closest('.sidebar-nav a')) {
            setMobileSidebarState(false);
        }
    });

    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;

        navDropdowns.forEach(dropdown => setDropdownState(dropdown, false));
        if (sidebar && mobileNavToggle) {
            setMobileSidebarState(false);
        }
    });

    window.sharedAppShellNavigationReady = true;

    const sharedLogoutButton = document.querySelector('.header-logout-btn');
    let sharedLogoutInProgress = false;

    function clearSharedUserCache(userId) {
        const sharedKeys = [
            'userEmail',
            'profileName',
            'profileBio',
            'profileAvatar',
            'profileAvatarUrl',
            'userName',
            'currentUserId'
        ];

        sharedKeys.forEach(key => localStorage.removeItem(key));

        if (userId) {
            ['profileName', 'profileBio', 'profileAvatar', 'sharedProfile']
                .forEach(prefix => localStorage.removeItem(`${prefix}_${userId}`));
        }
    }

    function redirectToSignIn() {
        if (!pageName.includes('index.html')) {
            window.location.replace('index.html');
        }
    }

    async function handleSharedLogout(event) {
        event?.preventDefault();
        event?.stopImmediatePropagation();
        if (sharedLogoutInProgress) return;

        sharedLogoutInProgress = true;
        if (sharedLogoutButton) {
            sharedLogoutButton.disabled = true;
            sharedLogoutButton.setAttribute('aria-busy', 'true');
            sharedLogoutButton.title = 'Signing out...';
            sharedLogoutButton.querySelector('.logout-label').textContent = 'Signing out...';
        }

        try {
            const client = window.supabaseClient;
            if (!client?.auth) throw new Error('Authentication service is unavailable.');

            const { data: sessionData, error: sessionError } = await client.auth.getSession();
            if (sessionError) throw sessionError;

            const userId = sessionData?.session?.user?.id || null;
            const { error: signOutError } = await client.auth.signOut({ scope: 'global' });
            if (signOutError) throw signOutError;

            clearSharedUserCache(userId);
            window.currentUser = null;
            redirectToSignIn();
        } catch (error) {
            console.error('Logout error:', error);
            sharedLogoutInProgress = false;
            if (sharedLogoutButton) {
                sharedLogoutButton.disabled = false;
                sharedLogoutButton.removeAttribute('aria-busy');
                sharedLogoutButton.title = 'Sign out failed. Try again.';
                sharedLogoutButton.querySelector('.logout-label').textContent = 'Sign out';
            }
        }
    }

    if (sharedLogoutButton) {
        sharedLogoutButton.addEventListener('click', handleSharedLogout);
        window.sharedLogoutReady = true;
    }

    async function enforceSharedAuthentication() {
        try {
            const client = window.supabaseClient;
            if (!client?.auth) throw new Error('Authentication service is unavailable.');

            const { data, error } = await client.auth.getSession();
            if (error) throw error;
            if (!data?.session?.user) redirectToSignIn();

            if (typeof client.auth.onAuthStateChange === 'function') {
                client.auth.onAuthStateChange(event => {
                    if (event === 'SIGNED_OUT') {
                        window.setTimeout(redirectToSignIn, 0);
                    }
                });
            }
        } catch (error) {
            console.error('Authentication check failed:', error);
            redirectToSignIn();
        }
    }

    enforceSharedAuthentication();

    const profileContainer = document.querySelector('.user-profile');
    const headerProfile = document.getElementById('headerProfileToggle');
    const profileName = document.getElementById('profileName');
    const profileBio = document.getElementById('profileEmail');
    const profileAvatar = document.getElementById('profileAvatar');
    const headerAvatar = document.getElementById('headerProfileAvatar');
    let authoritativeProfile = null;
    let isApplyingProfile = false;

    function syncProfileNameTooltip() {
        if (!profileName) return;

        const isTruncated = profileName.scrollHeight > profileName.clientHeight + 1 ||
            profileName.scrollWidth > profileName.clientWidth + 1;
        if (isTruncated) {
            profileName.title = profileName.textContent.trim();
        } else {
            profileName.removeAttribute('title');
        }
    }

    function applySharedProfile(profile) {
        if (!profile) return;
        authoritativeProfile = profile;
        isApplyingProfile = true;

        if (profileName) {
            profileName.textContent = profile.name;
            window.requestAnimationFrame(syncProfileNameTooltip);
        }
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
                bio: profileData?.bio ?? user.user_metadata?.bio ?? user.email ?? '',
                avatarUrl: profileData?.avatar_url || user.user_metadata?.avatar_url || 'Images/favicon.png'
            };
            applySharedProfile(profile);
        } catch (error) {
            // A verified user-specific cache, when present, remains visible if the refresh fails.
        }
    }

    const profileEditor = document.getElementById('editProfileModal');
    const editProfileButton = document.getElementById('editProfileBtn');
    const closeProfileButton = document.getElementById('closeEditModal');
    const cancelProfileButton = document.getElementById('cancelEditBtn');
    const saveProfileButton = document.getElementById('saveProfileBtn');
    const avatarInput = document.getElementById('editAvatar');
    const avatarPreview = document.getElementById('avatarPreview');
    const avatarPreviewButton = document.getElementById('avatarPreviewButton');
    const nameInput = document.getElementById('editName');
    const bioInput = document.getElementById('editBio');
    const profileSaveStatus = document.getElementById('profileSaveStatus');
    let selectedAvatarFile = null;
    let editorAvatarUrl = 'Images/favicon.png';

    function setProfileStatus(message = '', state = '') {
        if (!profileSaveStatus) return;
        profileSaveStatus.textContent = message;
        profileSaveStatus.dataset.state = state;
    }

    function showProfileEditor() {
        if (!profileEditor) return;
        profileEditor.classList.add('show');
        profileEditor.setAttribute('aria-hidden', 'false');
        document.body.classList.add('profile-editor-open');
    }

    function closeProfileEditor() {
        if (!profileEditor) return;
        profileEditor.classList.remove('show');
        profileEditor.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('profile-editor-open');
        setProfileStatus();
        if (editProfileButton) editProfileButton.focus({ preventScroll: true });
    }

    async function openProfileEditor() {
        try {
            const client = window.supabaseClient;
            if (!client) throw new Error('Profile service is still loading. Please try again.');

            const { data: { session }, error: sessionError } = await client.auth.getSession();
            if (sessionError) throw sessionError;
            if (!session?.user) throw new Error('Please sign in to edit your profile.');

            const user = session.user;
            const fallbackProfile = authoritativeProfile || {
                userId: user.id,
                name: user.user_metadata?.full_name || user.email?.split('@')[0] || '',
                bio: user.user_metadata?.bio || '',
                avatarUrl: user.user_metadata?.avatar_url || profileAvatar?.src || 'Images/favicon.png'
            };

            if (nameInput) nameInput.value = fallbackProfile.name || '';
            if (bioInput) bioInput.value = fallbackProfile.bio || '';
            editorAvatarUrl = fallbackProfile.avatarUrl || 'Images/favicon.png';
            if (avatarPreview) avatarPreview.src = editorAvatarUrl;
            if (avatarInput) avatarInput.value = '';
            selectedAvatarFile = null;
            setProfileStatus();
            showProfileEditor();
            window.requestAnimationFrame(() => nameInput?.focus());

            const { data: profileData, error: profileError } = await client
                .from('user_profiles')
                .select('full_name, bio, avatar_url')
                .eq('id', user.id)
                .maybeSingle();

            if (profileError) throw profileError;
            if (profileData) {
                if (nameInput) nameInput.value = profileData.full_name || fallbackProfile.name || '';
                if (bioInput) bioInput.value = profileData.bio || '';
                editorAvatarUrl = profileData.avatar_url || fallbackProfile.avatarUrl || 'Images/favicon.png';
                if (avatarPreview && !selectedAvatarFile) avatarPreview.src = editorAvatarUrl;
            }

        } catch (error) {
            if (profileEditor?.classList.contains('show')) {
                setProfileStatus(error.message || 'Unable to load your profile.', 'error');
            } else {
                window.alert(error.message || 'Unable to open the profile editor.');
            }
        }
    }

    function previewAvatar(file) {
        if (!file.type.startsWith('image/')) {
            selectedAvatarFile = null;
            setProfileStatus('Choose a valid image file.', 'error');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            selectedAvatarFile = null;
            setProfileStatus('Profile pictures must be 5 MB or smaller.', 'error');
            return;
        }

        selectedAvatarFile = file;
        const reader = new FileReader();
        reader.addEventListener('load', event => {
            if (avatarPreview && event.target?.result) avatarPreview.src = event.target.result;
        }, { once: true });
        reader.readAsDataURL(file);
        setProfileStatus('New picture selected. Save changes to apply it.', 'info');
    }

    async function saveProfile() {
        const newName = nameInput?.value.trim() || '';
        const newBio = bioInput?.value.trim() || '';
        if (!newName) {
            setProfileStatus('Enter your full name before saving.', 'error');
            nameInput?.focus();
            return;
        }

        const originalButtonText = saveProfileButton?.textContent || 'Save changes';
        try {
            if (saveProfileButton) {
                saveProfileButton.disabled = true;
                saveProfileButton.textContent = 'Saving...';
            }
            setProfileStatus('Saving your profile...', 'info');

            const client = window.supabaseClient;
            if (!client) throw new Error('Profile service is unavailable. Please try again.');
            const { data: { session }, error: sessionError } = await client.auth.getSession();
            if (sessionError) throw sessionError;
            if (!session?.user) throw new Error('Your session has expired. Please sign in again.');

            let avatarUrl = editorAvatarUrl || authoritativeProfile?.avatarUrl || 'Images/favicon.png';
            if (selectedAvatarFile) {
                const rawExtension = selectedAvatarFile.name.split('.').pop() || 'jpg';
                const extension = rawExtension.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
                const filePath = `avatars/${session.user.id}-${Date.now()}.${extension}`;
                const { error: uploadError } = await client.storage
                    .from('user-avatars')
                    .upload(filePath, selectedAvatarFile, { cacheControl: '3600', upsert: false });
                if (uploadError) throw uploadError;
                const { data: publicUrlData } = client.storage.from('user-avatars').getPublicUrl(filePath);
                avatarUrl = publicUrlData.publicUrl;
            }

            const updateData = {
                id: session.user.id,
                user_email: session.user.email,
                full_name: newName,
                bio: newBio
            };
            if (selectedAvatarFile) updateData.avatar_url = avatarUrl;
            const { error: updateError } = await client.from('user_profiles').upsert(updateData);
            if (updateError) throw updateError;

            const updatedProfile = {
                userId: session.user.id,
                name: newName,
                bio: newBio,
                avatarUrl
            };
            applySharedProfile(updatedProfile);
            window.dispatchEvent(new CustomEvent('rph:profile-updated', { detail: updatedProfile }));
            selectedAvatarFile = null;
            editorAvatarUrl = avatarUrl;
            setProfileStatus('Profile saved.', 'success');
            window.setTimeout(closeProfileEditor, 350);
        } catch (error) {
            setProfileStatus(error.message || 'Unable to save your profile.', 'error');
        } finally {
            if (saveProfileButton) {
                saveProfileButton.disabled = false;
                saveProfileButton.textContent = originalButtonText;
            }
        }
    }

    editProfileButton?.addEventListener('click', event => {
        event.preventDefault();
        openProfileEditor();
    });
    document.getElementById('headerEditProfileBtn')?.addEventListener('click', event => {
        event.preventDefault();
        openProfileEditor();
    });
    closeProfileButton?.addEventListener('click', closeProfileEditor);
    cancelProfileButton?.addEventListener('click', closeProfileEditor);
    saveProfileButton?.addEventListener('click', saveProfile);
    avatarPreviewButton?.addEventListener('click', () => avatarInput?.click());
    avatarInput?.addEventListener('change', event => {
        const file = event.target.files?.[0];
        if (file) previewAvatar(file);
    });
    profileEditor?.addEventListener('click', event => {
        if (event.target === profileEditor) closeProfileEditor();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && profileEditor?.classList.contains('show')) closeProfileEditor();
    });
    window.sharedProfileEditorReady = true;

    if (profileName) {
        if (typeof ResizeObserver === 'function') {
            new ResizeObserver(syncProfileNameTooltip).observe(profileName);
        } else {
            window.addEventListener('resize', syncProfileNameTooltip);
        }
    }

    const profileGuard = new MutationObserver(() => {
        if (!authoritativeProfile || isApplyingProfile) return;
        const hasChanged = profileName?.textContent !== authoritativeProfile.name ||
            profileBio?.textContent !== authoritativeProfile.bio ||
            profileAvatar?.src !== new URL(authoritativeProfile.avatarUrl, document.baseURI).href ||
            (headerAvatar && headerAvatar.src !== new URL(authoritativeProfile.avatarUrl, document.baseURI).href);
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

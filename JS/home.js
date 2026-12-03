// Keep the existing rotating facts, with explicit reading and keyboard controls.
document.addEventListener('DOMContentLoaded', () => {
    window.lucide?.createIcons();
    const facts = Array.from(document.querySelectorAll('.fact'));
    const region = document.querySelector('.facts-section');
    const carousel = document.getElementById('factsCarousel');
    const pauseButton = document.getElementById('pauseFacts');
    if (!facts.length || !region || !pauseButton) return;

    let index = 0;
    let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let timer;
    const showFact = next => {
        index = (next + facts.length) % facts.length;
        facts.forEach((fact, i) => {
            fact.classList.toggle('active', i === index);
            fact.setAttribute('aria-hidden', String(i !== index));
            fact.setAttribute('role', 'group');
            fact.setAttribute('aria-roledescription', 'slide');
            fact.setAttribute('aria-label', `${i + 1} of ${facts.length}`);
        });
        document.getElementById('factCounter').textContent = `${index + 1} of ${facts.length}`;
    };
    const updateRotation = () => {
        clearInterval(timer);
        pauseButton.setAttribute('aria-pressed', String(paused));
        pauseButton.setAttribute('aria-label', paused ? 'Resume facts' : 'Pause facts');
        const reading = paused || region.matches(':hover, :focus-within') || document.hidden;
        carousel.setAttribute('aria-live', reading ? 'polite' : 'off');
        if (!reading) timer = setInterval(() => showFact(index + 1), 4000);
    };
    const step = direction => { showFact(index + direction); updateRotation(); };
    document.getElementById('previousFact').addEventListener('click', () => step(-1));
    document.getElementById('nextFact').addEventListener('click', () => step(1));
    pauseButton.addEventListener('click', () => { paused = !paused; updateRotation(); });
    region.addEventListener('mouseenter', updateRotation);
    region.addEventListener('mouseleave', updateRotation);
    region.addEventListener('focusin', updateRotation);
    region.addEventListener('focusout', () => requestAnimationFrame(updateRotation));
    document.addEventListener('visibilitychange', updateRotation);
    showFact(0);
    updateRotation();
});

        // Check if user is logged in via Supabase session
        async function checkAuth() {
            try {
                // If userEmail not in localStorage, user is logged out
                if (!localStorage.getItem('userEmail')) {
                    console.log('No user email in localStorage, redirecting to login');
                    window.location.href = 'index.html';
                    return;
                }
                
                // Wait a bit to ensure Supabase is fully initialized
                await new Promise(resolve => setTimeout(resolve, 100));
                
                if (!window.supabaseClient) {
                    console.error('Supabase client not initialized');
                    window.location.href = 'index.html';
                    return;
                }
                
                const { data: { session } } = await window.supabaseClient.auth.getSession();
                
                if (!session) {
                    console.log('No active session, redirecting to login');
                    window.location.href = 'index.html';
                    return;
                }
                
                console.log('User authenticated:', session.user.email);
            } catch (error) {
                console.error('Auth check error:', error);
                // If error checking auth, redirect to login to be safe
                window.location.href = 'index.html';
            }
        }

        // Logout function - properly clear everything
        async function logout() {
            try {
                // Clear all local storage
                localStorage.clear();
                sessionStorage.clear();
                
                // Sign out from Supabase
                if (window.supabaseClient) {
                    const { error } = await window.supabaseClient.auth.signOut({ scope: 'global' });
                    if (error) {
                        console.error('Supabase signOut error:', error);
                    }
                }
            } catch (err) {
                console.error('Logout error:', err);
            } finally {
                // Force redirect to index after clearing everything
                window.location.href = 'index.html';
            }
        }

        // Check auth on page load
        checkAuth();

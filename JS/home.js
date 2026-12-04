// A small React island keeps the existing static site and session flow intact.
// React 18.3.1 and both typefaces are served locally; no build step is required.
(() => {
    const h = React.createElement;
    const facts = [
        { era: 'Before the colonizers', title: 'A thriving archipelago', description: 'Early communities traded gold, ceramics, and ideas with neighbors across Southeast and East Asia.' },
        { era: 'The power of the written word', title: 'A novel that stirred a nation', description: 'Published in 1887, Noli Me Tangere challenged colonial society and helped awaken a sense of Filipino identity.' },
        { era: 'A nation declares its freedom', title: 'A day to remember', description: 'On June 12, 1898, Philippine independence was proclaimed in Kawit, Cavite. The date lives on as Independence Day.' },
        { era: 'Our living heritage', title: 'Stories beyond the page', description: 'Languages, traditions, and everyday acts of community keep our history alive. Your own story is part of it, too.' }
    ];
    function Icon({ name }) {
        return h('svg', { className: 'icon', 'aria-hidden': true }, h('use', { href: '#icon-' + name }));
    }
    function FactsCarousel() {
        const [index, setIndex] = React.useState(0);
        const [paused, setPaused] = React.useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
        const [reading, setReading] = React.useState(false);
        const [hidden, setHidden] = React.useState(document.hidden);
        const [announcement, setAnnouncement] = React.useState('');
        const pointerInside = React.useRef(false);
        const focusInside = React.useRef(false);
        const isReading = () => setReading(pointerInside.current || focusInside.current);
        React.useEffect(() => {
            const media = matchMedia('(prefers-reduced-motion: reduce)');
            const onPreference = event => { if (event.matches) setPaused(true); };
            const onVisibility = () => setHidden(document.hidden);
            media.addEventListener('change', onPreference);
            document.addEventListener('visibilitychange', onVisibility);
            return () => {
                media.removeEventListener('change', onPreference);
                document.removeEventListener('visibilitychange', onVisibility);
            };
        }, []);
        React.useEffect(() => {
            if (paused || reading || hidden) return;
            const timer = setInterval(() => setIndex(value => (value + 1) % facts.length), 6000);
            return () => clearInterval(timer);
        }, [paused, reading, hidden, index]);
        function selectFact(value) {
            const next = (value + facts.length) % facts.length;
            setIndex(next);
            setAnnouncement(`Fact ${next + 1} of ${facts.length}: ${facts[next].title}. ${facts[next].description}`);
        }
        function control(id, label, icon, action, pressed) {
            return h('button', { id, type: 'button', className: 'home-icon-button', 'aria-label': label, 'aria-controls': 'factsCarousel', 'aria-pressed': pressed, onClick: action }, h(Icon, { name: icon }));
        }
        return h('div', {
            className: 'facts-layout',
            onMouseEnter: () => { pointerInside.current = true; isReading(); },
            onMouseLeave: () => { pointerInside.current = false; isReading(); },
            onFocus: () => { focusInside.current = true; isReading(); },
            onBlur: event => { if (!event.currentTarget.contains(event.relatedTarget)) { focusInside.current = false; isReading(); } }
        },
            h('span', { className: 'home-icon', 'aria-hidden': true }, h(Icon, { name: 'sparkles' })),
            h('div', { className: 'facts-body' },
                h('div', { id: 'factsCarousel', className: 'facts-carousel', 'aria-live': 'off' },
                    facts.map((fact, i) => h('div', {
                        key: fact.title, className: 'fact' + (i === index ? ' active' : ''),
                        role: 'group', 'aria-roledescription': 'slide', 'aria-label': `${i + 1} of ${facts.length}`, 'aria-hidden': i !== index
                    }, h('p', { className: 'home-eyebrow' }, fact.era), h('h2', null, fact.title), h('p', { className: 'fact-description' }, fact.description)))
                ),
                h('div', { className: 'facts-controls' },
                    h('div', { className: 'fact-progress', role: 'group', 'aria-label': 'Choose a historical fact' }, facts.map((fact, i) =>
                        h('button', { key: fact.title, type: 'button', className: 'fact-dot', 'aria-label': `Show fact ${i + 1}: ${fact.title}`, 'aria-current': i === index ? 'true' : 'false', 'aria-controls': 'factsCarousel', onClick: () => selectFact(i) })
                    )),
                    h('span', { id: 'factCounter', className: 'sr-only' }, `${index + 1} of ${facts.length}`),
                    h('div', { className: 'fact-buttons' },
                        control('previousFact', 'Previous fact', 'chevron-left', () => selectFact(index - 1)),
                        control('pauseFacts', paused ? 'Resume facts' : 'Pause facts', paused ? 'play' : 'pause', () => setPaused(value => !value), paused),
                        control('nextFact', 'Next fact', 'chevron-right', () => selectFact(index + 1))
                    )
                ),
                h('p', { className: 'sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': true }, announcement)
            )
        );
    }
    ReactDOM.createRoot(document.getElementById('factsRoot')).render(h(FactsCarousel));
})();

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

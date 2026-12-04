// A small React island keeps the existing static site and session flow intact.
// All nine original facts rotate continuously; CSS handles the crossfade.
(() => {
    const h = React.createElement;
    const facts = [
        {
            "title": "A man of many talents",
            "description": "Jose Rizal was a true polymath, speaking 22 languages fluently and earning degrees in medicine, philosophy, and letters across Europe"
        },
        {
            "title": "The Cavite Mutiny",
            "description": "The Cavite Mutiny of 1872 sparked by just 200 soldiers shook Spanish colonial rule and led to executions that ignited the revolution"
        },
        {
            "title": "The declaration of independence",
            "description": "Emilio Aguinaldo declared Philippine independence on June 12, 1898, establishing Asia's first democratic republic"
        },
        {
            "title": "The Katipunan",
            "description": "Andres Bonifacio, a humble typesetter, founded the secret Katipunan society that became a revolutionary force"
        },
        {
            "title": "The Philippine Revolution",
            "description": "The Philippine Revolution (1896-1898) lasted only 2 years but fundamentally transformed Asian history forever"
        },
        {
            "title": "Apolinario Mabini",
            "description": "Apolinario Mabini, paralyzed yet unbreakable, served as Prime Minister and architect of independence while confined to a wheelchair"
        },
        {
            "title": "The Boy General",
            "description": "Gregorio del Pilar, the 'Boy General,' heroically died at just 26 years old defending the Republic at Tirad Pass"
        },
        {
            "title": "Noli Me T\u00e1ngere",
            "description": "Jose Rizal's groundbreaking novel Noli Me T\u00e1ngere was so revolutionary that Spanish authorities banned it immediately upon publication"
        },
        {
            "title": "Mi \u00daltimo Adi\u00f3s",
            "description": "Rizal's final masterpiece Mi \u00daltimo Adi\u00f3s, written the night before his execution, remains one of literature's most powerful farewell poems"
        }
    ];
    function FactsCarousel() {
        const [index, setIndex] = React.useState(0);
        React.useEffect(() => {
            const timer = setInterval(() => setIndex(value => (value + 1) % facts.length), 6000);
            return () => clearInterval(timer);
        }, []);
        return h('div', { className: 'facts-layout' },
            h('span', { className: 'home-icon', 'aria-hidden': true },
                h('svg', { className: 'icon' }, h('use', { href: '#icon-sparkles' }))
            ),
            h('div', { id: 'factsCarousel', className: 'facts-carousel', 'aria-live': 'off' },
                facts.map((fact, i) => h('div', {
                    key: fact.title, className: 'fact' + (i === index ? ' active' : ''),
                    'aria-hidden': i !== index
                }, h('p', { className: 'home-eyebrow' }, 'Did you know?'),
                h('h2', null, fact.title), h('p', { className: 'fact-description' }, fact.description)))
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

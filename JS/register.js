        const studentIdInput = document.getElementById('studentId');
        const fullNameInput = document.getElementById('fullName');
        const emailInput = document.getElementById('email');
        const passwordInput = document.getElementById('password');
        const confirmPasswordInput = document.getElementById('confirmPassword');
        const registerForm = document.getElementById('registerForm');
        const registerBtn = document.getElementById('registerBtn');
        const errorMessage = document.getElementById('errorMessage');
        const successMessage = document.getElementById('successMessage');

        // Password requirement checkers
        const lengthReq = document.getElementById('lengthReq');
        const uppercaseReq = document.getElementById('uppercaseReq');
        const lowercaseReq = document.getElementById('lowercaseReq');
        const numberReq = document.getElementById('numberReq');

        function setupPasswordToggle(input, toggle, label) {
            if (!input || !toggle) return;
            toggle.addEventListener('click', () => {
                const willShow = input.type === 'password';
                input.type = willShow ? 'text' : 'password';
                toggle.setAttribute('aria-label', `${willShow ? 'Hide' : 'Show'} ${label}`);

                const svg = toggle.querySelector('svg');
                if (svg) {
                    svg.innerHTML = willShow
                        ? '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>'
                        : '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>';
                }
            });
        }

        setupPasswordToggle(passwordInput, document.getElementById('registerPasswordToggle'), 'password');
        setupPasswordToggle(confirmPasswordInput, document.getElementById('registerConfirmPasswordToggle'), 'password confirmation');

        function updatePasswordRequirements() {
            const password = passwordInput.value;

            // Check length (8+ characters)
            if (password.length >= 8) {
                lengthReq.classList.remove('unmet');
                lengthReq.classList.add('met');
            } else {
                lengthReq.classList.add('unmet');
                lengthReq.classList.remove('met');
            }

            // Check uppercase
            if (/[A-Z]/.test(password)) {
                uppercaseReq.classList.remove('unmet');
                uppercaseReq.classList.add('met');
            } else {
                uppercaseReq.classList.add('unmet');
                uppercaseReq.classList.remove('met');
            }

            // Check lowercase
            if (/[a-z]/.test(password)) {
                lowercaseReq.classList.remove('unmet');
                lowercaseReq.classList.add('met');
            } else {
                lowercaseReq.classList.add('unmet');
                lowercaseReq.classList.remove('met');
            }

            // Check number
            if (/[0-9]/.test(password)) {
                numberReq.classList.remove('unmet');
                numberReq.classList.add('met');
            } else {
                numberReq.classList.add('unmet');
                numberReq.classList.remove('met');
            }
        }

        passwordInput.addEventListener('input', updatePasswordRequirements);

        [studentIdInput, fullNameInput, emailInput, passwordInput, confirmPasswordInput].forEach(input => {
            input.addEventListener('input', () => {
                input.setAttribute('aria-invalid', 'false');
                errorMessage.classList.remove('show');
            });
        });

        function showError(message, input = null) {
            errorMessage.textContent = message;
            errorMessage.classList.add('show');
            successMessage.classList.remove('show');
            if (input) {
                input.setAttribute('aria-invalid', 'true');
                input.focus();
            }
        }

        function showSuccess(message) {
            successMessage.textContent = message;
            successMessage.classList.add('show');
            errorMessage.classList.remove('show');
        }

        function hideMessages() {
            errorMessage.classList.remove('show');
            successMessage.classList.remove('show');
        }

        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideMessages();
            [studentIdInput, fullNameInput, emailInput, passwordInput, confirmPasswordInput]
                .forEach(input => input.setAttribute('aria-invalid', 'false'));

            const studentId = studentIdInput.value.trim();
            const fullName = fullNameInput.value.trim();
            const email = emailInput.value.trim();
            const password = passwordInput.value;
            const confirmPassword = confirmPasswordInput.value;

            // Validation
            if (!studentId) {
                showError('Please enter your student ID', studentIdInput);
                return;
            }

            if (!fullName) {
                showError('Please enter your full name', fullNameInput);
                return;
            }

            if (!email) {
                showError('Please enter an email address', emailInput);
                return;
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                showError('Please enter a valid email address', emailInput);
                return;
            }

            if (password.length < 8) {
                showError('Password must be at least 8 characters long', passwordInput);
                return;
            }

            if (!/[A-Z]/.test(password)) {
                showError('Password must contain at least one uppercase letter', passwordInput);
                return;
            }

            if (!/[a-z]/.test(password)) {
                showError('Password must contain at least one lowercase letter', passwordInput);
                return;
            }

            if (!/[0-9]/.test(password)) {
                showError('Password must contain at least one number', passwordInput);
                return;
            }

            if (password !== confirmPassword) {
                showError('Passwords do not match', confirmPasswordInput);
                return;
            }

            // Disable button and show loading state
            registerBtn.disabled = true;
            registerBtn.textContent = 'Creating account...';
            registerBtn.classList.add('loading');

            try {
                // Sign up with Supabase
                const { data, error } = await window.supabaseClient.auth.signUp({
                    email: email,
                    password: password,
                    options: {
                        emailRedirectTo: new URL('index.html', window.location.href).href,
                        data: {
                            full_name: fullName,
                            student_id: studentId
                        }
                    }
                });

                if (error) {
                    showError(error.message || 'Failed to create account');
                    registerBtn.disabled = false;
                    registerBtn.textContent = 'Create Account';
                    registerBtn.classList.remove('loading');
                    return;
                }

                showSuccess('Account created! Please check your email for confirmation instructions.');
                registerBtn.textContent = 'Account Created!';
                registerBtn.classList.remove('loading');

                // Redirect to login after 3 seconds
                setTimeout(() => {
                    window.location.href = 'index.html';
                }, 3000);

            } catch (error) {
                console.error('Registration error:', error);
                showError(error.message || 'An unexpected error occurred');
                registerBtn.disabled = false;
                registerBtn.textContent = 'Create Account';
                registerBtn.classList.remove('loading');
            }
        });

        // Check if user is already logged in
        async function checkAuth() {
            const session = await window.supabaseClient.auth.getSession();
            if (session.data.session) {
                // User already logged in, redirect to home
                window.location.href = 'home.html';
            }
        }

        checkAuth();

        // Initialize Lucide icons
        if (typeof lucide !== 'undefined') {
            lucide.createIcons();
        }

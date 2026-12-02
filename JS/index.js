// Supabase must initialize/refresh its session, including confirmation callbacks.
// The cached email is display data, not proof that a session is valid.
async function redirectAuthenticatedUser() {
    if (!window.supabaseClient) return;
    try {
        const { data: { user }, error } = await window.supabaseClient.auth.getUser();
        if (!error && user) {
            localStorage.setItem('userEmail', user.email);
            window.location.href = 'home.html';
        }
    } catch (error) {
        // Keep login available if the provider cannot be reached.
    }
}

redirectAuthenticatedUser();

// ==================== FORGOT PASSWORD ====================
const forgotPasswordLink = document.querySelector('.forgot-password');
const forgotPasswordModal = document.getElementById('forgotPasswordModal');
const closeForgotPasswordModal = document.getElementById('closeForgotPasswordModal');
const forgotPasswordForm = document.getElementById('forgotPasswordForm');
const resetSuccessMessage = document.getElementById('resetSuccessMessage');
const forgotEmailHelper = document.getElementById('forgotEmailHelper');

// Open forgot password modal
if (forgotPasswordLink) {
    forgotPasswordLink.addEventListener('click', (e) => {
        e.preventDefault();
        forgotPasswordModal.classList.remove('hidden');
        forgotPasswordModal.setAttribute('aria-hidden', 'false');
        forgotPasswordForm.classList.remove('hidden');
        resetSuccessMessage.classList.add('hidden');
        window.requestAnimationFrame(() => document.getElementById('forgotEmail')?.focus());
    });
}

// Close forgot password modal
if (closeForgotPasswordModal) {
    closeForgotPasswordModal.addEventListener('click', () => {
        forgotPasswordModal.classList.add('hidden');
        forgotPasswordModal.setAttribute('aria-hidden', 'true');
        forgotPasswordForm.reset();
        resetSuccessMessage.classList.add('hidden');
    });
}

// Close modal when clicking outside
if (forgotPasswordModal) {
    forgotPasswordModal.addEventListener('click', (e) => {
        if (e.target === forgotPasswordModal) {
            forgotPasswordModal.classList.add('hidden');
            forgotPasswordModal.setAttribute('aria-hidden', 'true');
            forgotPasswordForm.reset();
            resetSuccessMessage.classList.add('hidden');
        }
    });
}

// Handle forgot password form submission
if (forgotPasswordForm) {
    forgotPasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('forgotEmail').value.trim();
        const emailError = document.getElementById('forgotEmailError');
        const submitButton = forgotPasswordForm.querySelector('button[type="submit"]');
        if (submitButton.disabled) return;

        // Validate email
        if (!email) {
            emailError.textContent = 'Email is required';
            document.getElementById('forgotEmail').setAttribute('aria-invalid', 'true');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            emailError.textContent = 'Please enter a valid email address';
            document.getElementById('forgotEmail').setAttribute('aria-invalid', 'true');
            return;
        }

        emailError.textContent = '';
        document.getElementById('forgotEmail').setAttribute('aria-invalid', 'false');
        submitButton.disabled = true;
        submitButton.classList.add('loading');

        try {
            if (!window.supabaseClient) {
                throw new Error('Authentication is unavailable. Please reload the page and try again.');
            }
            // Send password reset email via Supabase
            const { error } = await window.supabaseClient.auth.resetPasswordForEmail(email, {
                redirectTo: new URL('reset-password.html', window.location.href).href
            });

            if (error) throw error;
            forgotPasswordForm.classList.add('hidden');
            resetSuccessMessage.classList.remove('hidden');
        } catch (error) {
            emailError.textContent = error.message || 'Unable to request a reset email. Please try again.';
        } finally {
            submitButton.disabled = false;
            submitButton.classList.remove('loading');
        }
    });
}

// Show helper message when email is entered
const forgotEmailInput = document.getElementById('forgotEmail');
if (forgotEmailInput && forgotEmailHelper) {
    forgotEmailInput.addEventListener('input', () => {
        forgotEmailInput.setAttribute('aria-invalid', 'false');
        document.getElementById('forgotEmailError').textContent = '';
        const email = forgotEmailInput.value.trim();
        if (email) {
            forgotEmailHelper.textContent = 'Check your email for password reset instructions after submitting.';
        } else {
            forgotEmailHelper.textContent = '';
        }
    });
}

// ==================== TERMS AND RULES ====================
const termsLink = document.getElementById('termsLink');
const termsModal = document.getElementById('termsModal');
const closeTermsModal = document.getElementById('closeTermsModal');

// Open terms modal
if (termsLink) {
    termsLink.addEventListener('click', (e) => {
        e.preventDefault();
        termsModal.classList.remove('hidden');
        termsModal.setAttribute('aria-hidden', 'false');
    });
}

// Close terms modal
if (closeTermsModal) {
    closeTermsModal.addEventListener('click', () => {
        termsModal.classList.add('hidden');
        termsModal.setAttribute('aria-hidden', 'true');
    });
}

// Close modal when clicking outside
if (termsModal) {
    termsModal.addEventListener('click', (e) => {
        if (e.target === termsModal) {
            termsModal.classList.add('hidden');
            termsModal.setAttribute('aria-hidden', 'true');
        }
    });
}

// Form validation for terms agreement
const loginForm = document.getElementById('loginForm');
const termsCheckbox = document.getElementById('termsAgreement');
const termsError = document.getElementById('termsError');

if (loginForm && termsCheckbox && termsError) {
    // Function to validate terms agreement
    function validateTermsAgreement() {
        if (!termsCheckbox.checked) {
            termsError.textContent = 'You must agree to the terms and rules to continue.';
            termsError.style.display = 'block';
            termsCheckbox.focus();
            return false;
        } else {
            termsError.style.display = 'none';
            return true;
        }
    }

    // Prevent form submission if terms not checked
    loginForm.addEventListener('submit', function(e) {
        if (!validateTermsAgreement()) {
            e.preventDefault();
            e.stopPropagation();
            return false;
        }
    });

    // Prevent Enter key submission in form fields when terms not checked
    const formInputs = loginForm.querySelectorAll('input');
    formInputs.forEach(input => {
        input.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && !termsCheckbox.checked) {
                e.preventDefault();
                validateTermsAgreement();
                // Add visual feedback
                termsCheckbox.style.boxShadow = '0 0 0 2px #d32f2f';
                setTimeout(() => {
                    termsCheckbox.style.boxShadow = '';
                }, 1000);
                return false;
            }
        });
    });

    // Real-time validation feedback
    termsCheckbox.addEventListener('change', function() {
        if (this.checked) {
            termsError.style.display = 'none';
        }
    });
}

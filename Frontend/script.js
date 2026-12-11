// Simple localStorage demo session for RentIT (HTML/CSS/JS)
const SESSION_KEY = 'rentit_demo_user';

function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(name, email) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ name, email }));
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

// 1. Homepage: show signed-in state & profile dropdown
function initHomePage() {
  const session = getSession();
  const profileBtn = document.getElementById('profile-menu-btn');
  const dropdown = document.getElementById('profile-dropdown');
  const profileName = document.getElementById('profile-name');
  const profileEmail = document.getElementById('profile-email');
  const signOutBtn = document.getElementById('sign-out-btn');
  const heroSignInBtn = document.getElementById('hero-signin-btn');
  const heroGuestNote = document.getElementById('hero-guest-note');
  const navLoginLink = document.getElementById('nav-login-link');

  if (!profileBtn) return;

  if (session) {
    profileBtn.classList.add('profile-menu-btn--signed-in');
    if (profileName) profileName.textContent = session.name;
    if (profileEmail) profileEmail.textContent = session.email;
    if (heroSignInBtn) heroSignInBtn.hidden = true;
    if (navLoginLink) navLoginLink.hidden = true;
    if (heroGuestNote) {
      heroGuestNote.textContent = `Signed in as ${session.name} (${session.email}).`;
    }
  }

  profileBtn.addEventListener('click', () => {
    if (!getSession()) {
      window.location.href = './login.html';
      return;
    }
    if (dropdown) {
      dropdown.hidden = !dropdown.hidden;
    }
  });

  if (signOutBtn) {
    signOutBtn.addEventListener('click', () => {
      clearSession();
      window.location.reload();
    });
  }
}

// 2. Sign In page: form validation, show/hide password, forgot password, Google preview
function initLoginPage() {
  const loginForm = document.getElementById('login-form');
  if (!loginForm) return;

  const emailInput = document.getElementById('login-email');
  const passwordInput = document.getElementById('login-password');
  const togglePasswordBtn = document.getElementById('toggle-password-btn');
  const loginError = document.getElementById('login-error');

  const forgotForm = document.getElementById('forgot-form');
  const forgotOpenBtn = document.getElementById('forgot-open-btn');
  const backToLoginBtn = document.getElementById('back-to-login-btn');
  const sendResetBtn = document.getElementById('send-reset-btn');
  const resetEmailInput = document.getElementById('reset-email');
  const resetStatus = document.getElementById('reset-status');

  const googleModal = document.getElementById('google-modal');
  const googleOpenBtn = document.getElementById('google-open-btn');
  const googleDemoBtn = document.getElementById('google-demo-btn');
  const googleCancelBtn = document.getElementById('google-cancel-btn');

  // Show / hide password
  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener('click', () => {
      const isHidden = passwordInput.type === 'password';
      passwordInput.type = isHidden ? 'text' : 'password';
      togglePasswordBtn.textContent = isHidden ? 'Hide' : 'Show';
    });
  }

  // Email + password submit
  loginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const email = emailInput ? emailInput.value.trim() : '';
    const password = passwordInput ? passwordInput.value.trim() : '';

    if (!email || !password) {
      if (loginError) {
        loginError.textContent = 'Enter your email address and password to continue.';
        loginError.hidden = false;
      }
      return;
    }

    const rawName = email.split('@')[0].replace(/[._-]/g, ' ');
    const displayName = rawName.replace(/\b\w/g, (c) => c.toUpperCase()) || 'User';
    saveSession(displayName, email);
    window.location.href = './index.html';
  });

  // Forgot password toggle
  if (forgotOpenBtn && forgotForm) {
    forgotOpenBtn.addEventListener('click', () => {
      loginForm.hidden = true;
      forgotForm.hidden = false;
      if (resetEmailInput && emailInput) {
        resetEmailInput.value = emailInput.value;
      }
    });
  }

  if (backToLoginBtn && forgotForm) {
    backToLoginBtn.addEventListener('click', () => {
      forgotForm.hidden = true;
      loginForm.hidden = false;
      if (resetStatus) resetStatus.hidden = true;
    });
  }

  if (sendResetBtn && resetStatus) {
    sendResetBtn.addEventListener('click', () => {
      const targetEmail = resetEmailInput ? resetEmailInput.value.trim() : '';
      resetStatus.textContent = `Password reset instructions sent to ${targetEmail || 'your email'}.`;
      resetStatus.hidden = false;
    });
  }

  // Google Sign-In Preview modal
  if (googleOpenBtn && googleModal) {
    googleOpenBtn.addEventListener('click', () => {
      googleModal.hidden = false;
    });
  }

  if (googleCancelBtn && googleModal) {
    googleCancelBtn.addEventListener('click', () => {
      googleModal.hidden = true;
    });
  }

  if (googleDemoBtn) {
    googleDemoBtn.addEventListener('click', () => {
      saveSession('Demo User', 'demo.user@rentit.in');
      window.location.href = './index.html';
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initHomePage();
  initLoginPage();
});

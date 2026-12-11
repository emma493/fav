// ========================================
// FavMoney - Index Page JS
// Page-specific logic for index.html
// ========================================

(function() {
  'use strict';

  function initIndex() {
    // Auto-redirect logged-in users to dashboard
    const authScript = document.querySelector('script[src*="firebase.js"]');
    if (window.fbAuth) {
      window.fbAuth.onAuthStateChanged((user) => {
        if (user) {
          const path = window.location.pathname;
          if (path === '/' || path === '' || path.endsWith('index.html')) {
            window.location.href = 'dashboard.html';
          }
        }
      });
    }

    // Smooth scroll for anchor links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
      anchor.addEventListener('click', function (e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
          target.scrollIntoView({ behavior: 'smooth' });
        }
      });
    });

    // Login form handling (login2Ajax is inline, but we can add validation)
    const loginForm = document.querySelector('#slogi22Mo2dal form');
    if (loginForm) {
      loginForm.addEventListener('submit', (e) => {
        const email = loginForm.querySelector('#rn7d508x1k');
        const password = loginForm.querySelector('#w2d9gjszyddkg2w');
        
        if (!email.value || !password.value) {
          e.preventDefault();
          if (window.FM && typeof window.FM.toast === 'function') {
            window.FM.toast('Please fill in all fields');
          }
        }
      });
    }

    // Registration form handling
    const registerForm = document.querySelector('#registrationModal form');
    if (registerForm) {
      registerForm.addEventListener('submit', (e) => {
        const email = registerForm.querySelector('#kpbw6u95t7j');
        const password = registerForm.querySelector('#xi4ucfsntsv6t');
        const confirm = registerForm.querySelector('#confirmPassword');
        const tos = registerForm.querySelector('#tos');
        
        if (!email.value || !password.value || !confirm.value) {
          e.preventDefault();
          if (window.FM && typeof window.FM.toast === 'function') {
            window.FM.toast('Please fill in all fields');
          }
          return;
        }
        
        if (password.value !== confirm.value) {
          e.preventDefault();
          if (window.FM && typeof window.FM.toast === 'function') {
            window.FM.toast('Passwords do not match');
          }
          return;
        }
        
        if (!tos.checked) {
          e.preventDefault();
          if (window.FM && typeof window.FM.toast === 'function') {
            window.FM.toast('Please agree to Terms of Service');
          }
        }
      });
    }

    // CTA button tracking
    const ctaButtons = document.querySelectorAll('.cx-btn');
    ctaButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        // Analytics could go here
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initIndex);
  } else {
    initIndex();
  }

})();

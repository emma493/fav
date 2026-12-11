// ========================================
// FavMoney - Levels Page JS
// Page-specific logic for levels.html
// ========================================

(function() {
  'use strict';

  function initLevels() {
    const xpBar = document.querySelector('.xp-bar');
    const levelItems = document.querySelectorAll('.level-item');
    const badges = document.querySelectorAll('.badge-card');

    // Load level data from FM if available
    if (window.FM) {
      // Animate XP bar
      if (xpBar) {
        setTimeout(() => {
          xpBar.style.width = '65%';
        }, 300);
      }

      // Unlock levels based on progress
      levelItems.forEach((item, index) => {
        const isLocked = item.classList.contains('locked');
        if (isLocked && index <= 2) {
          item.classList.remove('locked');
          item.classList.add('unlocked');
          const badge = item.querySelector('.level-badge');
          if (badge) badge.style.background = 'var(--cx-mint)';
        }
      });

      // Unlock badges
      badges.forEach((badge, index) => {
        if (badge.classList.contains('locked') && index <= 1) {
          badge.classList.remove('locked');
          badge.style.opacity = '1';
          badge.style.filter = 'none';
          const icon = badge.querySelector('.badge-icon');
          if (icon) icon.style.color = 'var(--cx-gold-2)';
        }
      });
    }

    // Level item click
    levelItems.forEach(item => {
      item.addEventListener('click', () => {
        const levelName = item.querySelector('h4').textContent;
        const isLocked = item.classList.contains('locked');
        
        if (isLocked) {
          if (window.FM && typeof window.FM.toast === 'function') {
            window.FM.toast(levelName + ' is locked. Keep earning to unlock!');
          }
        } else {
          if (window.FM && typeof window.FM.toast === 'function') {
            window.FM.toast('Viewing ' + levelName + ' rewards');
          }
        }
      });
    });

    // Badge click
    badges.forEach(badge => {
      badge.addEventListener('click', () => {
        const isLocked = badge.classList.contains('locked');
        if (isLocked) {
          if (window.FM && typeof window.FM.toast === 'function') {
            window.FM.toast('Badge locked. Complete more tasks to unlock!');
          }
        }
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLevels);
  } else {
    initLevels();
  }

})();

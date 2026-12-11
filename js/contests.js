// ========================================
// FavMoney - Contests Page JS
// Page-specific logic for contests.html
// ========================================

(function() {
  'use strict';

  function initContests() {
    const contestCards = document.querySelectorAll('.contest-card');
    const progressBars = document.querySelectorAll('.progress-fill');

    // Animate progress bars
    progressBars.forEach(bar => {
      setTimeout(() => {
        const width = bar.dataset.width || '65';
        bar.style.width = width + '%';
      }, 300);
    });

    // Contest card click
    contestCards.forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.tagName === 'BUTTON') return;
        
        const contestName = card.querySelector('h4').textContent;
        const isActive = card.classList.contains('active');
        
        if (window.FM && typeof window.FM.toast === 'function') {
          if (isActive) {
            window.FM.toast('Joining ' + contestName);
          } else {
            window.FM.toast(contestName + ' is not yet active');
          }
        }
      });
    });

    // Join contest buttons
    const joinBtns = document.querySelectorAll('.contest-card .btn');
    joinBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const card = btn.closest('.contest-card');
        const contestName = card.querySelector('h4').textContent;
        
        btn.textContent = 'Joined!';
        btn.disabled = true;
        btn.style.background = 'var(--cx-mint)';
        
        if (window.FM && typeof window.FM.toast === 'function') {
          window.FM.toast('Successfully joined ' + contestName);
        }
      });
    });

    // Upcoming contests data
    const upcomingContainer = document.querySelector('.upcoming');
    if (upcomingContainer && upcomingContainer.children.length <= 1) {
      const upcoming = [
        { name: 'Weekend Surge', date: 'Sat 6:00 PM', prize: '$500' },
        { name: 'Referral Rally', date: 'Sun 12:00 PM', prize: '$300' },
        { name: 'Speed Run', date: 'Mon 8:00 PM', prize: '$200' }
      ];
      
      upcoming.forEach(item => {
        const el = document.createElement('div');
        el.className = 'upcoming-item';
        el.innerHTML = `
          <div class="name">${item.name}</div>
          <div>${item.date} • ${item.prize}</div>
        `;
        upcomingContainer.appendChild(el);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initContests);
  } else {
    initContests();
  }

})();

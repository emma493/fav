// ========================================
// FavMoney - Daily Bonus Page JS
// Page-specific logic for daily.html
// ========================================

(function() {
  'use strict';

  function initDaily() {
    const checkinBtn = document.getElementById('checkin');
    const chestBtn = document.getElementById('chest');
    const daysEl = document.getElementById('days');
    const shieldEl = document.getElementById('shield');
    const nextEl = document.getElementById('next');
    const calEl = document.getElementById('cal');
    const monthEl = document.getElementById('month');
    const hitsEl = document.getElementById('hits');
    const resetEl = document.getElementById('reset');
    const tasksEl = document.getElementById('tasks');
    const shopEl = document.getElementById('shop');

    // Simulated streak data
    let streak = 5;
    let shieldCount = 2;
    let isCheckedIn = false;

    // Update streak display
    function updateStreak() {
      if (daysEl) daysEl.textContent = streak + ' day streak';
      if (shieldEl) shieldEl.textContent = shieldCount;
    }

    // Generate calendar
    function generateCalendar() {
      if (!calEl) return;
      const today = new Date();
      const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
      const startDay = new Date(today.getFullYear(), today.getMonth(), 1).getDay();
      
      let html = '';
      // Day names
      ['M','T','W','T','F','S','S'].forEach(day => {
        html += `<div class="cal-day" style="color:var(--cx-muted);font-size:0.7rem">${day}</div>`;
      });
      // Empty cells before month start
      for (let i = 0; i < startDay; i++) {
        html += `<div class="cal-day"></div>`;
      }
      // Days of month
      for (let d = 1; d <= daysInMonth; d++) {
        const isPast = d < today.getDate();
        const isToday = d === today.getDate();
        const isChecked = d <= streak;
        const cls = 'cal-day' + (isChecked ? ' checked' : '') + (isPast ? ' past' : '') + (isToday ? ' today' : '');
        html += `<div class="${cls}">${d}</div>`;
      }
      calEl.innerHTML = html;
    }

    // Check-in handler
    if (checkinBtn) {
      checkinBtn.addEventListener('click', async () => {
        if (isCheckedIn) return;
        
        checkinBtn.disabled = true;
        checkinBtn.textContent = 'Claiming...';
        
        try {
          // Call FM.checkIn() from favmoney.js if available
          if (window.FM && typeof window.FM.checkIn === 'function') {
            const result = await window.FM.checkIn();
            if (result) {
              streak++;
              isCheckedIn = true;
              checkinBtn.textContent = 'Already claimed';
              checkinBtn.classList.add('disabled');
              updateStreak();
              generateCalendar();
              
              // Unlock chest
              if (chestBtn) {
                chestBtn.disabled = false;
                chestBtn.textContent = 'Open Chest';
              }
            }
          } else {
            // Fallback simulation
            streak++;
            isCheckedIn = true;
            checkinBtn.textContent = 'Already claimed';
            checkinBtn.classList.add('disabled');
            updateStreak();
            generateCalendar();
            
            if (chestBtn) {
              chestBtn.disabled = false;
              chestBtn.textContent = 'Open Chest';
            }
          }
        } catch (e) {
          console.error('Check-in failed:', e);
          checkinBtn.disabled = false;
          checkinBtn.textContent = 'Claim today\'s bonus';
        }
      });
    }

    // Chest handler
    if (chestBtn) {
      chestBtn.addEventListener('click', () => {
        if (chestBtn.disabled) return;
        // Show reward toast
        if (window.FM && typeof window.FM.toast === 'function') {
          window.FM.toast('Chest opened! +$0.50 bonus');
        }
        chestBtn.disabled = true;
        chestBtn.textContent = 'Opened';
      });
    }

    // Tasks
    if (tasksEl) {
      tasksEl.innerHTML = `
        <div class="task-item">
          <div class="task-info">
            <h4>Daily Survey</h4>
            <small>Complete a 3-minute survey</small>
          </div>
          <span class="reward">+$0.50</span>
          <button class="btn btn-sm">Start</button>
        </div>
        <div class="task-item">
          <div class="task-info">
            <h4>Watch Video</h4>
            <small>Watch a promotional video</small>
          </div>
          <span class="reward">+$0.10</span>
          <button class="btn btn-sm">Watch</button>
        </div>
        <div class="task-item">
          <div class="task-info">
            <h4>Daily Login</h4>
            <small>You already claimed this</small>
          </div>
          <span class="reward">+$0.05</span>
          <button class="btn btn-sm" disabled>Claimed</button>
        </div>
      `;
    }

    // Reset timer
    if (resetEl) {
      function updateReset() {
        const now = new Date();
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        const diff = tomorrow - now;
        const h = Math.floor(diff / 3600000);
        const m = Math.floor((diff % 3600000) / 60000);
        resetEl.textContent = 'Resets in ' + h + 'h ' + m + 'm';
      }
      updateReset();
      setInterval(updateReset, 60000);
    }

    // Month header
    if (monthEl) {
      const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
      monthEl.textContent = months[new Date().getMonth()] + ' Check-ins';
    }

    if (hitsEl) {
      hitsEl.textContent = streak + ' days checked in';
    }

    // Shop placeholder
    if (shopEl) {
      shopEl.innerHTML = '<p style="color:var(--cx-muted);text-align:center;padding:20px;">Shop coming soon</p>';
    }

    // Initialize
    updateStreak();
    generateCalendar();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDaily);
  } else {
    initDaily();
  }

})();

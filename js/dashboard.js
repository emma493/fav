// ========================================
// FavMoney - Dashboard Page JS
// Page-specific logic for dashboard.html
// ========================================

(function() {
  'use strict';

  // Wait for favmoney.js to initialize
  function initDashboard() {
    // Update balance display
    if (window.FM && typeof window.FM.bal === 'function') {
      const balEl = document.querySelector('[data-bal]');
      const bigBalEl = document.querySelector('.big[data-bal]');
      
      function updateBalance() {
        const bal = window.FM.bal();
        if (balEl) balEl.textContent = bal.toFixed(2);
        if (bigBalEl) bigBalEl.textContent = bal.toFixed(2);
      }
      
      updateBalance();
      setInterval(updateBalance, 5000);
    }

    // Streak display
    const dstreak = document.getElementById('dstreak');
    const dtasks = document.getElementById('dtasks');
    const dbar = document.getElementById('dbar');
    const dgo = document.getElementById('dgo');

    if (dstreak && dtasks && dbar && dgo) {
      // Simulate loading streak data
      fetchStreakData().then(data => {
        dstreak.textContent = data.streak + ' day streak';
        dtasks.textContent = data.tasksCompleted + ' tasks completed today';
        dbar.style.width = data.progress + '%';
      });
    }

    // Level progress
    const dlv = document.getElementById('dlv');
    const dxp = document.getElementById('dxp');
    const dxbar = document.getElementById('dxbar');

    if (dlv && dxp && dxbar) {
      fetchLevelData().then(data => {
        dlv.textContent = 'Level ' + data.level;
        dxp.textContent = data.xp + ' XP';
        dxbar.style.width = data.progress + '%';
      });
    }

    // Games count
    const dgames = document.getElementById('dgames');
    if (dgames) {
      dgames.textContent = '12 games available';
    }

    // Chart placeholder
    const chart = document.getElementById('chart');
    if (chart) {
      chart.innerHTML = '<div style="text-align:center;color:var(--cx-muted);">Earning chart coming soon</div>';
    }

    // Activity list
    const txs = document.getElementById('txs');
    if (txs) {
      txs.innerHTML = `
        <div class="activity-item">
          <span class="task-info"><h4>Survey completed</h4><small>Paid surveys • 2 hours ago</small></span>
          <span class="amount">+$0.45</span>
        </div>
        <div class="activity-item">
          <span class="task-info"><h4>Faucet claim</h4><small>Free claim • 5 hours ago</small></span>
          <span class="amount">+$0.05</span>
        </div>
        <div class="activity-item">
          <span class="task-info"><h4>Offer completed</h4><small>App install • 1 day ago</small></span>
          <span class="amount">+$1.20</span>
        </div>
      `;
    }

    // Goal bar
    const goal = document.getElementById('goal');
    if (goal) {
      goal.style.width = '62%';
    }
  }

  // Fetch streak data (placeholder - connect to real API)
  async function fetchStreakData() {
    return {
      streak: 5,
      tasksCompleted: 3,
      progress: 71
    };
  }

  // Fetch level data (placeholder - connect to real API)
  async function fetchLevelData() {
    return {
      level: 7,
      xp: 1240,
      progress: 40
    };
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDashboard);
  } else {
    initDashboard();
  }

})();

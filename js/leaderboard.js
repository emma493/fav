// ========================================
// FavMoney - Leaderboard Page JS
// Page-specific logic for leaderboard.html
// ========================================

(function() {
  'use strict';

  function initLeaderboard() {
    const filterBtns = document.querySelectorAll('.lb-filter-btn');
    const lbTable = document.querySelector('.lb-table');
    const myRank = document.querySelector('.my-rank');

    // Filter buttons
    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        // Re-sort table based on filter
        const filter = btn.textContent.trim();
        sortLeaderboard(filter);
      });
    });

    // Load leaderboard data
    loadLeaderboard();

    // My position
    if (myRank && window.currentUser) {
      // Show current user's rank (placeholder)
      myRank.textContent = '#42';
    }
  }

  // Load leaderboard data (placeholder - connect to real API)
  async function loadLeaderboard() {
    const lbTable = document.querySelector('.lb-table');
    if (!lbTable) return;

    const users = [
      { rank: 1, name: 'CryptoKing', avatar: 'CK', earnings: '$2,450.00', badge: 'Elite' },
      { rank: 2, name: 'SatoshiJr', avatar: 'SJ', earnings: '$1,890.00', badge: 'Pro' },
      { rank: 3, name: 'BitcoinBabe', avatar: 'BB', earnings: '$1,560.00', badge: 'Veteran' },
      { rank: 4, name: 'EtherFan', avatar: 'EF', earnings: '$1,230.00', badge: '' },
      { rank: 5, name: 'SatStacker', avatar: 'SS', earnings: '$980.00', badge: '' },
      { rank: 6, name: 'CoinMaster', avatar: 'CM', earnings: '$750.00', badge: '' },
      { rank: 7, name: 'AltcoinAmy', avatar: 'AA', earnings: '$620.00', badge: '' },
      { rank: 8, name: 'DogeDad', avatar: 'DD', earnings: '$480.00', badge: '' },
      { rank: 9, name: 'LitecoinLeo', avatar: 'LL', earnings: '$410.00', badge: '' },
      { rank: 10, name: 'RippleRay', avatar: 'RR', earnings: '$320.00', badge: '' }
    ];

    lbTable.innerHTML = users.map(user => `
      <div class="lb-row ${user.rank <= 3 ? 'top-3' : ''}">
        <div class="rank">#${user.rank}</div>
        <div class="user-info">
          <div class="avatar">${user.avatar}</div>
          <div class="username">${user.name}</div>
        </div>
        <div class="earnings">${user.earnings}</div>
        ${user.badge ? `<div class="badge">${user.badge}</div>` : `<div class="badge"></div>`}
      </div>
    `).join('');
  }

  // Sort leaderboard
  function sortLeaderboard(filter) {
    const rows = document.querySelectorAll('.lb-row');
    const sorted = Array.from(rows).sort((a, b) => {
      const aEarnings = parseFloat(a.querySelector('.earnings').textContent.replace('$','').replace(',',''));
      const bEarnings = parseFloat(b.querySelector('.earnings').textContent.replace('$','').replace(',',''));
      
      if (filter.includes('All')) return aEarnings - bEarnings;
      if (filter.includes('Week')) return aEarnings - bEarnings; // Same for now
      if (filter.includes('Month')) return aEarnings - bEarnings;
      return 0;
    });

    const lbTable = document.querySelector('.lb-table');
    sorted.forEach((row, index) => {
      row.querySelector('.rank').textContent = '#' + (index + 1);
      row.classList.toggle('top-3', index < 3);
      lbTable.appendChild(row);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLeaderboard);
  } else {
    initLeaderboard();
  }

})();

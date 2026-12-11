// ========================================
// FavMoney - Games Page JS
// Page-specific logic for games.html
// ========================================

(function() {
  'use strict';

  function initGames() {
    const gameCards = document.querySelectorAll('.game-card');
    const categoryBtns = document.querySelectorAll('.category-btn');

    // Category filter
    categoryBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        categoryBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        const category = btn.textContent.trim().toLowerCase();
        gameCards.forEach(card => {
          const cardCategory = card.dataset.category || 'all';
          if (category === 'all' || cardCategory === category) {
            card.style.display = 'flex';
          } else {
            card.style.display = 'none';
          }
        });
      });
    });

    // Game card click
    gameCards.forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.tagName === 'BUTTON') return;
        
        const gameName = card.querySelector('h4').textContent;
        const gameReward = card.querySelector('.reward').textContent;
        
        if (window.FM && typeof window.FM.toast === 'function') {
          window.FM.toast(gameName + ' - ' + gameReward);
        }
        
        // Could navigate to game
        // window.location.href = 'game.html?id=' + gameName.toLowerCase().replace(' ', '-');
      });
    });

    // Leader data
    const leaderItems = document.querySelectorAll('.leader-item');
    if (leaderItems.length === 0) {
      const leaderContainer = document.querySelector('.game-leader');
      if (leaderContainer) {
        leaderContainer.innerHTML = `
          <h3>Top Players</h3>
          <div class="leader-item">
            <span class="name">Player1</span>
            <span class="score">2,450 pts</span>
          </div>
          <div class="leader-item">
            <span class="name">Gamer99</span>
            <span class="score">1,890 pts</span>
          </div>
          <div class="leader-item">
            <span class="name">ProGamer</span>
            <span class="score">1,560 pts</span>
          </div>
        `;
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGames);
  } else {
    initGames();
  }

})();

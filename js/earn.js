// ========================================
// FavMoney - Earn Page JS
// Page-specific logic for earn.html
// ========================================

(function() {
  'use strict';

  function initEarn() {
    const faucetBtn = document.getElementById('faucet-claim');
    const timerEl = document.getElementById('faucet-timer');

    // Faucet timer
    if (timerEl) {
      let secondsLeft = 300; // 5 minutes
      
      function updateTimer() {
        const m = Math.floor(secondsLeft / 60);
        const s = secondsLeft % 60;
        timerEl.textContent = m.toString().padStart(2,'0') + ':' + s.toString().padStart(2,'0');
        secondsLeft--;
        if (secondsLeft < 0) {
          secondsLeft = 300;
          if (faucetBtn) {
            faucetBtn.disabled = false;
            faucetBtn.textContent = 'Claim Free';
          }
        }
      }
      
      updateTimer();
      setInterval(updateTimer, 1000);
    }

    // Faucet claim handler
    if (faucetBtn) {
      faucetBtn.addEventListener('click', async () => {
        faucetBtn.disabled = true;
        faucetBtn.textContent = 'Claiming...';
        
        try {
          if (window.FM && typeof window.FM.claimFaucet === 'function') {
            const result = await window.FM.claimFaucet();
            if (result) {
              faucetBtn.textContent = 'Claimed!';
              setTimeout(() => {
                faucetBtn.textContent = 'Claim Free';
                faucetBtn.disabled = false;
              }, 2000);
            }
          } else {
            setTimeout(() => {
              faucetBtn.textContent = 'Claimed +$0.05';
              setTimeout(() => {
                faucetBtn.textContent = 'Claim Free';
                faucetBtn.disabled = false;
              }, 2000);
            }, 1000);
          }
        } catch (e) {
          console.error('Faucet claim failed:', e);
          faucetBtn.disabled = false;
          faucetBtn.textContent = 'Claim Free';
        }
      });
    }

    // Filter buttons
    const filterBtns = document.querySelectorAll('.filter-btn');
    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Offer card click handlers
    const offerCards = document.querySelectorAll('.offer-card');
    offerCards.forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn')) return;
        // Could navigate to offer detail
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEarn);
  } else {
    initEarn();
  }

})();

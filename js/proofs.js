// ========================================
// FavMoney - Proofs Page JS
// Page-specific logic for proofs.html
// ========================================

(function() {
  'use strict';

  function initProofs() {
    const filterBtns = document.querySelectorAll('.proof-filter-btn');
    const proofCards = document.querySelectorAll('.proof-card');

    // Filter buttons
    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        const filter = btn.textContent.trim();
        proofCards.forEach(card => {
          const method = card.querySelector('.method') ? card.querySelector('.method').textContent.toLowerCase() : '';
          if (filter === 'All') {
            card.style.display = 'block';
          } else if (method.includes(filter.toLowerCase())) {
            card.style.display = 'block';
          } else {
            card.style.display = 'none';
          }
        });
      });
    });

    // Proof card click - open image modal
    proofCards.forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.tagName === 'BUTTON') return;
        
        const username = card.querySelector('.username') ? card.querySelector('.username').textContent : 'User';
        const amount = card.querySelector('.amount') ? card.querySelector('.amount').textContent : '';
        
        if (window.FM && typeof window.FM.toast === 'function') {
          window.FM.toast(username + ' - ' + amount + ' payout proof');
        }
      });
    });

    // Add sample proof cards if empty
    const proofsGrid = document.querySelector('.proofs-grid');
    if (proofsGrid && proofsGrid.children.length === 0) {
      const sampleProofs = [
        { user: 'Alice', amount: '$450.00', method: 'PayPal', avatar: 'AL' },
        { user: 'Bob', amount: '$230.50', method: 'FaucetPay', avatar: 'BO' },
        { user: 'Carol', amount: '$180.00', method: 'Bitcoin', avatar: 'CA' },
        { user: 'Dave', amount: '$95.00', method: 'PayPal', avatar: 'DA' },
        { user: 'Eve', amount: '$310.00', method: 'USDT', avatar: 'EV' },
        { user: 'Frank', amount: '$150.00', method: 'FaucetPay', avatar: 'FR' }
      ];

      sampleProofs.forEach(proof => {
        const card = document.createElement('div');
        card.className = 'proof-card';
        card.innerHTML = `
          <div class="proof-image">
            <i class="fas fa-file-image" style="font-size:3rem;color:var(--cx-muted)"></i>
          </div>
          <div class="proof-content">
            <div class="proof-user">
              <div class="avatar">${proof.avatar}</div>
              <div class="username">${proof.user}</div>
            </div>
            <span class="amount">${proof.amount}</span>
            <span class="method">${proof.method}</span>
          </div>
        `;
        proofsGrid.appendChild(card);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initProofs);
  } else {
    initProofs();
  }

})();

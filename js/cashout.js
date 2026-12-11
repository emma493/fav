// ========================================
// FavMoney - Cashout Page JS
// Page-specific logic for cashout.html
// ========================================

(function() {
  'use strict';

  function initCashout() {
    const amountInput = document.getElementById('cashout-amount');
    const walletOptions = document.querySelectorAll('.wallet-option');
    const cashoutBtn = document.getElementById('cashout-btn');
    const balanceDisplay = document.querySelector('.available-balance');

    // Display available balance
    if (balanceDisplay && window.FM && typeof window.FM.bal === 'function') {
      balanceDisplay.textContent = window.FM.bal().toFixed(2);
    }

    // Wallet selection
    let selectedWallet = null;
    walletOptions.forEach(option => {
      option.addEventListener('click', () => {
        walletOptions.forEach(o => {
          o.style.borderColor = 'var(--cx-border)';
          o.style.background = 'rgba(255,255,255,0.02)';
        });
        option.style.borderColor = 'var(--cx-mint)';
        option.style.background = 'rgba(53,208,186,0.1)';
        const radio = option.querySelector('input');
        if (radio) radio.checked = true;
        selectedWallet = option.querySelector('.label').textContent;
        
        if (cashoutBtn && amountInput) {
          cashoutBtn.disabled = !(amountInput.value && selectedWallet);
        }
      });
    });

    // Amount input validation
    if (amountInput) {
      amountInput.addEventListener('input', () => {
        const val = parseFloat(amountInput.value);
        const available = balanceDisplay ? parseFloat(balanceDisplay.textContent) : 0;
        
        if (val > available) {
          amountInput.setCustomValidity('Insufficient balance');
        } else {
          amountInput.setCustomValidity('');
        }
        
        if (cashoutBtn) {
          cashoutBtn.disabled = !(val > 0 && selectedWallet);
        }
      });
    }

    // Cashout submit
    const form = document.querySelector('.withdrawal-form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const amount = parseFloat(amountInput.value);
        if (!amount || amount <= 0) return;
        if (!selectedWallet) return;
        
        cashoutBtn.disabled = true;
        cashoutBtn.textContent = 'Processing...';
        
        try {
          if (window.FM && typeof window.FM.cashout === 'function') {
            const result = await window.FM.cashout(amount, selectedWallet);
            if (result.success) {
              cashoutBtn.textContent = 'Sent!';
              cashoutBtn.style.background = 'var(--cx-mint)';
              
              // Update balance
              if (balanceDisplay && window.FM.bal) {
                balanceDisplay.textContent = (window.FM.bal() - amount).toFixed(2);
              }
              
              // Add to transaction history
              const txHistory = document.querySelector('.tx-history');
              if (txHistory) {
                const txItem = document.createElement('div');
                txItem.className = 'tx-item';
                txItem.innerHTML = `
                  <div class="info">
                    <h4>Cashout to ${selectedWallet}</h4>
                    <small>${new Date().toLocaleDateString()} • ${amountInput.value} USD</small>
                  </div>
                  <span class="amount">-$${amount.toFixed(2)}</span>
                  <span class="status">Processing</span>
                `;
                txHistory.insertBefore(txItem, txHistory.firstChild);
              }
            } else {
              cashoutBtn.textContent = 'Cash Out';
              cashoutBtn.disabled = false;
              if (window.FM && typeof window.FM.toast === 'function') {
                window.FM.toast(result.error || 'Cashout failed');
              }
            }
          } else {
            // Simulation
            setTimeout(() => {
              cashoutBtn.textContent = 'Sent!';
              cashoutBtn.style.background = 'var(--cx-mint)';
            }, 1500);
          }
        } catch (err) {
          console.error('Cashout error:', err);
          cashoutBtn.textContent = 'Cash Out';
          cashoutBtn.disabled = false;
        }
      });
    }

    // Transaction history - add sample data if empty
    const txHistory = document.querySelector('.tx-history');
    if (txHistory && txHistory.children.length <= 1) {
      // Only header exists, add sample transactions
      const sampleTxs = [
        { type: 'Survey', amount: '+$0.45', status: 'Completed', time: '2 hours ago' },
        { type: 'Faucet', amount: '+$0.05', status: 'Completed', time: '5 hours ago' },
        { type: 'Offer', amount: '+$1.20', status: 'Completed', time: '1 day ago' }
      ];
      
      sampleTxs.forEach(tx => {
        const txItem = document.createElement('div');
        txItem.className = 'tx-item';
        txItem.innerHTML = `
          <div class="info">
            <h4>${tx.type}</h4>
            <small>${tx.time}</small>
          </div>
          <span class="amount">${tx.amount}</span>
          <span class="status">${tx.status}</span>
        `;
        txHistory.appendChild(txItem);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCashout);
  } else {
    initCashout();
  }

})();

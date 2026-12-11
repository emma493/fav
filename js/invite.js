// ========================================
// FavMoney - Invite Page JS
// Page-specific logic for invite.html
// ========================================

(function() {
  'use strict';

  function initInvite() {
    const refInput = document.querySelector('.ref-link-input');
    const copyBtn = document.querySelector('.ref-link-actions button');
    const shareBtns = document.querySelectorAll('.share-btn');

    // Generate referral link
    function generateRefLink() {
      const baseUrl = window.location.origin + '/';
      const userId = (window.currentUser && window.currentUser.uid) ? window.currentUser.uid.slice(-8) : 'user123';
      return baseUrl + '?ref=' + userId;
    }

    if (refInput) {
      refInput.value = generateRefLink();
    }

    // Copy to clipboard
    if (copyBtn && refInput) {
      copyBtn.addEventListener('click', () => {
        refInput.select();
        refInput.setSelectionRange(0, 99999);
        
        try {
          navigator.clipboard.writeText(refInput.value).then(() => {
            const originalText = copyBtn.textContent;
            copyBtn.textContent = 'Copied!';
            copyBtn.style.background = 'var(--cx-mint)';
            copyBtn.style.color = '#0B0E13';
            
            setTimeout(() => {
              copyBtn.textContent = originalText;
              copyBtn.style.background = '';
              copyBtn.style.color = '';
            }, 2000);
          });
        } catch (e) {
          // Fallback for older browsers
          document.execCommand('copy');
          copyBtn.textContent = 'Copied!';
          setTimeout(() => { copyBtn.textContent = 'Copy Link'; }, 2000);
        }
      });
    }

    // Share buttons
    shareBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const platform = btn.textContent.trim();
        const refLink = generateRefLink();
        const message = 'Join me on FavMoney and earn Bitcoin! ' + refLink;
        
        let shareUrl = '';
        if (platform.includes('WhatsApp')) {
          shareUrl = 'https://wa.me/?text=' + encodeURIComponent(message);
        } else if (platform.includes('Facebook')) {
          shareUrl = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(refLink);
        } else if (platform.includes('Twitter') || platform.includes('X')) {
          shareUrl = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(message);
        } else if (platform.includes('Telegram')) {
          shareUrl = 'https://t.me/share/url?url=' + encodeURIComponent(refLink) + '&text=' + encodeURIComponent('Join me on FavMoney!');
        }
        
        if (shareUrl) {
          window.open(shareUrl, '_blank', 'width=600,height=400');
        }
      });
    });

    // Update commission stats if FM is available
    if (window.FM) {
      const statBoxes = document.querySelectorAll('.stat-box .value');
      if (statBoxes.length >= 3) {
        // These would come from real data
        statBoxes[0].textContent = '0'; // Total referrals
        statBoxes[1].textContent = '$0.00'; // Total commission
        statBoxes[2].textContent = '0'; // Pending
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initInvite);
  } else {
    initInvite();
  }

})();

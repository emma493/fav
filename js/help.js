// ========================================
// FavMoney - Help Page JS
// Page-specific logic for help.html
// ========================================

(function() {
  'use strict';

  function initHelp() {
    const searchInput = document.querySelector('.help-search input');
    const faqItems = document.querySelectorAll('.faq-item');
    const categoryCards = document.querySelectorAll('.category-card');

    // Search functionality
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase();
        
        faqItems.forEach(item => {
          const question = item.querySelector('.faq-question').textContent.toLowerCase();
          const answer = item.querySelector('.faq-answer').textContent.toLowerCase();
          
          if (question.includes(query) || answer.includes(query) || query === '') {
            item.style.display = 'block';
          } else {
            item.style.display = 'none';
          }
        });
        
        categoryCards.forEach(card => {
          const title = card.querySelector('h4').textContent.toLowerCase();
          const desc = card.querySelector('p').textContent.toLowerCase();
          
          if (title.includes(query) || desc.includes(query) || query === '') {
            card.style.display = 'block';
          } else {
            card.style.display = 'none';
          }
        });
      });
    }

    // FAQ accordion
    faqItems.forEach(item => {
      const question = item.querySelector('.faq-question');
      const answer = item.querySelector('.faq-answer');
      const toggle = question.querySelector('.toggle');
      
      question.addEventListener('click', () => {
        const isActive = item.classList.contains('active');
        
        // Close all other FAQs
        faqItems.forEach(other => {
          other.classList.remove('active');
          const otherAnswer = other.querySelector('.faq-answer');
          const otherToggle = other.querySelector('.faq-question .toggle');
          if (otherAnswer) otherAnswer.style.display = 'none';
          if (otherToggle) otherToggle.textContent = '+';
        });
        
        // Toggle current
        if (!isActive) {
          item.classList.add('active');
          answer.style.display = 'block';
          if (toggle) toggle.textContent = '−';
        } else {
          item.classList.remove('active');
          answer.style.display = 'none';
          if (toggle) toggle.textContent = '+';
        }
      });
      
      // Initialize toggle symbols
      if (toggle) toggle.textContent = '+';
      answer.style.display = 'none';
    });

    // Category cards
    categoryCards.forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.tagName === 'A') return;
        
        const title = card.querySelector('h4').textContent;
        
        if (window.FM && typeof window.FM.toast === 'function') {
          window.FM.toast('Opening ' + title + ' help section');
        }
        
        // Could scroll to relevant FAQ section
      });
    });

    // Contact buttons
    const contactBtns = document.querySelectorAll('.contact-btn');
    contactBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const platform = btn.textContent.trim();
        
        if (window.FM && typeof window.FM.toast === 'function') {
          window.FM.toast('Contacting support via ' + platform);
        }
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHelp);
  } else {
    initHelp();
  }

})();

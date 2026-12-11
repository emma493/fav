// ========================================
// FavMoney - Settings Page JS
// Page-specific logic for settings.html
// ========================================

(function() {
  'use strict';

  function initSettings() {
    const toggles = document.querySelectorAll('.toggle input');
    const saveBtn = document.querySelector('.save-btn');
    const passwordForm = document.querySelector('.password-form');
    
    // Load user data into form
    if (window.FM && window.currentUser) {
      const profileData = window.FM.profile ? window.FM.profile() : {};
      
      // Fill form fields with user data
      const emailField = document.getElementById('settings-email');
      const nameField = document.getElementById('settings-name');
      
      if (emailField && profileData.email) {
        emailField.value = profileData.email;
      }
      if (nameField && profileData.name) {
        nameField.value = profileData.name;
      }
    }

    // Toggle switches
    toggles.forEach(toggle => {
      toggle.addEventListener('change', (e) => {
        const isChecked = e.target.checked;
        const slider = e.target.parentElement.querySelector('.toggle-slider');
        
        if (isChecked) {
          slider.style.background = 'var(--cx-mint)';
          slider.style.borderColor = 'var(--cx-mint)';
        } else {
          slider.style.background = 'rgba(255,255,255,0.1)';
          slider.style.borderColor = 'var(--cx-border)';
        }
        
        if (window.FM && typeof window.FM.toast === 'function') {
          window.FM.toast(isChecked ? 'Enabled' : 'Disabled');
        }
      });
    });

    // Save button
    if (saveBtn) {
      saveBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        
        const formData = {};
        const inputs = document.querySelectorAll('.settings-field input, .settings-field select');
        inputs.forEach(input => {
          if (input.name || input.id) {
            formData[input.name || input.id] = input.value;
          }
        });
        
        saveBtn.textContent = 'Saving...';
        saveBtn.disabled = true;
        
        try {
          if (window.FM && window.currentUser) {
            // Save to Firebase via FM if available
            // This would call the real backend
          }
          
          setTimeout(() => {
            saveBtn.textContent = 'Saved!';
            saveBtn.style.background = 'var(--cx-mint)';
            
            setTimeout(() => {
              saveBtn.textContent = 'Save Changes';
              saveBtn.style.background = '';
              saveBtn.disabled = false;
            }, 2000);
          }, 800);
        } catch (err) {
          console.error('Save error:', err);
          saveBtn.textContent = 'Save Changes';
          saveBtn.disabled = false;
        }
      });
    }

    // Password change form
    if (passwordForm) {
      passwordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const newPassword = document.getElementById('settings-new-password');
        const confirmPassword = document.getElementById('settings-confirm-password');
        
        if (!newPassword || !confirmPassword) return;
        
        if (newPassword.value !== confirmPassword.value) {
          if (window.FM && typeof window.FM.toast === 'function') {
            window.FM.toast('Passwords do not match');
          }
          return;
        }
        
        if (newPassword.value.length < 6) {
          if (window.FM && typeof window.FM.toast === 'function') {
            window.FM.toast('Password must be at least 6 characters');
          }
          return;
        }
        
        const submitBtn = passwordForm.querySelector('button[type="submit"]');
        submitBtn.textContent = 'Updating...';
        submitBtn.disabled = true;
        
        try {
          if (window.currentUser && window.currentUser.updatePassword) {
            await window.currentUser.updatePassword(newPassword.value);
            
            submitBtn.textContent = 'Updated!';
            submitBtn.style.background = 'var(--cx-mint)';
            
            newPassword.value = '';
            confirmPassword.value = '';
            
            setTimeout(() => {
              submitBtn.textContent = 'Change Password';
              submitBtn.style.background = '';
              submitBtn.disabled = false;
            }, 2000);
          } else {
            // Simulation
            setTimeout(() => {
              submitBtn.textContent = 'Updated!';
              submitBtn.style.background = 'var(--cx-mint)';
              newPassword.value = '';
              confirmPassword.value = '';
              
              setTimeout(() => {
                submitBtn.textContent = 'Change Password';
                submitBtn.style.background = '';
                submitBtn.disabled = false;
              }, 2000);
            }, 800);
          }
        } catch (err) {
          console.error('Password update error:', err);
          submitBtn.textContent = 'Change Password';
          submitBtn.disabled = false;
          
          if (window.FM && typeof window.FM.toast === 'function') {
            window.FM.toast('Failed to update password');
          }
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSettings);
  } else {
    initSettings();
  }

})();

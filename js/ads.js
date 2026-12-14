/**
 * ads.js - Auto-refresh management for Exoclick and Juicy Ads
 * 
 * Refresh logic: only stops when internet is unavailable (not when tab is hidden)
 * - Counts visible time continuously (even if tab is hidden/backgrounded)
 * - Only skips refresh batch when navigator.onLine is false
 * - Refreshes all slots simultaneously every 60 seconds of accumulated time
 * - Maintains 30-second minimum gap between batches
 */

(() => {
  // Configuration
  const WATCH_SECONDS_PER_BATCH = 60;   // How long to count before a refresh batch
  const MIN_BATCH_GAP_MS = 30000;       // Minimum gap between refresh batches

  // State
  let watchAccum = 0;                    // Accumulated visible time in seconds
  let lastRefreshMs = 0;                 // Timestamp of last refresh batch

  // Helper: check if internet is available
  function isOnline() {
    return navigator.onLine === true;
  }

  // Accumulate time every second (does NOT pause when tab is hidden)
  // Per requirements: timer only stops when internet is unavailable
  function accumulateTime() {
    // Always count - do NOT pause on tab visibility change
    watchAccum += 1;
  }

  // Main interval: tick every second
  const TICK_INTERVAL = 1000;
  let intervalId = setInterval(() => {
    accumulateTime();

    // Check minimum gap between refresh batches
    const now = Date.now();
    const timeSinceLastRefresh = now - lastRefreshMs;
    if (timeSinceLastRefresh < MIN_BATCH_GAP_MS) {
      return; // Skip this cycle, wait for minimum gap
    }

    // Check internet connectivity - if offline, skip refresh but keep counting
    if (!isOnline()) {
      // Skip refresh when internet is unavailable
      // Timer will resume when internet returns (we keep counting)
      return;
    }

    // Check if we've accumulated enough time for a refresh batch
    if (watchAccum < WATCH_SECONDS_PER_BATCH) {
      return; // Not yet time for a refresh batch
    }

    // Perform refresh: re-inject all ad codes
    refreshAllAds();

    // Reset the accumulator and mark the refresh time
    watchAccum = 0;
    lastRefreshMs = now;
  }, TICK_INTERVAL);

  // Refresh all ad slots simultaneously
  function refreshAllAds() {
    // Find all ad slots in the .ads containers across the page
    const adContainers = document.querySelectorAll('.ads[data-ad-slot]');

    // For each container, re-initialize the ad codes
    adContainers.forEach(container => {
      const slots = container.querySelectorAll('span[data-ad-slot]');
      slots.forEach(slot => {
        // Re-initialize each ad slot
        reinitAdSlot(slot);
      });
    });

    // Re-initialize Juicy Ads
    reinitJuicyAdsSlots();
  }

  // Re-initialize an ad slot (both Exoclick and Juicy Ads)
  function reinitAdSlot(slotElement) {
    // For Exoclick: remove and re-add the script + ins elements
    const existingScript = slotElement.querySelector('script[src="https://a.magsrv.com/ad-provider.js"]');
    const existingIns = slotElement.querySelector('ins.eas6a97888e2');

    if (existingScript && existingIns) {
      // Remove existing elements
      existingScript.remove();
      existingIns.remove();

      // Re-add the ad code
      const newScript = document.createElement('script');
      newScript.async = true;
      newScript.type = 'application/javascript';
      newScript.src = 'https://a.magsrv.com/ad-provider.js';
      slotElement.appendChild(newScript);

      const newIns = document.createElement('ins');
      newIns.className = 'eas6a97888e2';
      newIns.setAttribute('data-zoneid', '6134074'); // Default zone, will be overridden by the page's existing ins
      slotElement.appendChild(newIns);
    }
  }

  // Re-initialize Juicy Ads slots
  function reinitJuicyAdsSlots() {
    // Find all Juicy Ad ins elements and re-trigger them
    const juicyIns = document.querySelectorAll('ins[id^="11296"]');
    juicyIns.forEach(ins => {
      // Re-trigger ad delivery by simulating a push to adsbyjuicy
      if (window.adsbyjuicy) {
        window.adsbyjuicy = window.adsbyjuicy || [];
        // Extract zone ID from the ins element's id (e.g., "1129614" -> 11296)
        const zoneId = parseInt(ins.id.replace('11296', ''), 10);
        window.adsbyjuicy.push({ adzone: zoneId });
      }
    });
  }

  // Cleanup on page unload
  window.addEventListener('beforeunload', () => {
    if (intervalId) {
      clearInterval(intervalId);
    }
  });
})();
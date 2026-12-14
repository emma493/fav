# Earn Page Integration - Changes Summary

## New File
- `earn.html` - Earn page with 4 cards (PTC Ads, Apps & Games, Surveys, Tasks & More), all "Coming soon", plus CTA linking to ptp.html

## Modified Files
- `css/pages.css` - Added Earn-specific styles at end
- `assets/icons.svg` - Added `#earn` symbol
- `partials/bottom-nav.html` - Added Earn nav item (6th item)
- `css/layout.css` - Changed `grid-template-columns: repeat(5, 1fr)` → `repeat(6, 1fr)`
- `partials/topbar.html` - Added Earn link after Dashboard
- `partials/drawer.html` - Added Earn link after Dashboard
- `sw.js` - Added `"earn.html"` to ASSETS array

## Navigation Order (Dashboard → Earn → PTP → Invite → Cashout → More)
- Phone bottom bar ✓
- PC top bar ✓
- Side drawer ✓

## Responsive Behavior
- Mobile (360px): 6 bottom nav items in one row
- Desktop (900px+): Bottom bar hidden, 4-card grid layout
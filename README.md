# NetwArc

Consent-first networking app: share exactly the details you choose by NFC tap or QR, and keep the people you meet warm over time.

## What's here

| Folder | What it is |
| --- | --- |
| `prototype/` | The clickable app prototype (version 0.19). Open `index.html` in a browser, ideally at phone width. `tour.mp4` is the in-app feature video. |
| `android/` | Android app shell (WebView) that wraps the prototype, with native NFC writing, camera, file picker and back button. See `android/README.md`. |
| `releases/` | Ready-to-install Android build (`NetwArc-prototype-0.19.apk`). |
| `website/` | Marketing site with the waitlist and survey (deployed on Netlify). |
| `video-tools/` | Scripts used to film and narrate the feature tour video. |

## Notes

- Sign-in codes, company approvals, Radar, AI summaries, payments and bookings are simulated in the prototype.
- `website/assets/js/config.js` holds the Google Apps Script endpoints for the waitlist and survey. Don't change them unless you mean to move the waitlist.
- The Android signing keystore is not in this repo. Keep it private; a new one is generated if missing, but then updates won't install over older builds.

## Use it full screen on a phone (no APK)

1. Turn on GitHub Pages: repo Settings → Pages → Source: Deploy from a branch → `main` / `(root)` → Save.
2. Open `https://vikbuilds.github.io/netwarc/` on your phone.
3. iPhone (Safari): Share → Add to Home Screen. Android (Chrome): ⋮ → Add to Home screen / Install app.
4. Open it from the home-screen icon: it runs full screen with no browser bars. Data stays in that browser only.

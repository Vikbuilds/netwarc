# NetwArc prototype: Android app

This folder builds **NetwArc-prototype.apk**, the clickable prototype packaged as a real Android app.

## What's inside

- **`assets/`**: the whole app UI (`index.html`), plus fonts, the QR libraries and the feature video. It works fully offline.
- **`src/app/netwarc/MainActivity.java`**: a small native shell (about 150 lines) that adds:
  - **Real NFC writing.** Share › Tap › "Write this link to an NFC card" writes your link to a blank NTAG213/215/216 card, sticker or tag.
  - The file picker, used for logo upload, QR from photo, `.vcf` contacts import and business-card photos.
  - External links (WhatsApp, Gmail, Outlook, LinkedIn, phone, maps) opening in their own apps.
  - The Android back button closing sheets and going back between screens.
- **`AndroidManifest.xml`**: min Android 6.0 (API 23), target API 34, with INTERNET and NFC permissions.

All data is **sample data saved on the phone**. Sign-ins, CRM sync, payments and Radar are simulated.

## Build it (Linux, about 1 minute, no Android Studio)

```bash
sudo apt-get install -y openjdk-17-jdk aapt apksigner zipalign android-sdk-platform-23 dalvik-exchange
./build.sh          # -> NetwArc-prototype.apk
```

`build.sh` creates a local signing key on first run (`netwarc.keystore`). Keep it: updates must be signed with the same key to install over the old version.

## Install on a phone

1. Copy the APK to the phone (WhatsApp to yourself, Google Drive or USB).
2. Tap it. Allow "Install unknown apps" for the app you opened it from.
3. If Play Protect warns about an unknown developer, tap **More details › Install anyway**. This happens because the APK isn't from the Play Store.

## Turning the prototype into the real product

The prototype settles the UX. The production app needs a real backend. Suggested stack:

| Layer | Suggestion | Why |
|---|---|---|
| App | **React Native (Expo)** or **Flutter** | One codebase for Android and iOS. Reuse this UI's layout, copy and flows screen by screen |
| NFC | `react-native-nfc-manager` / `nfc_manager` | Read and write tags, and phone-to-phone via HCE on Android |
| Backend | **Supabase** (Postgres + Auth + Storage) or Firebase | Accounts, profiles, personas, connections, moments, inbox |
| Share links | `netwarc.app/p/<handle>?k=<token>` on Vercel or Netlify | What a tap or QR opens on any phone, with no app needed. The token decides fields and expiry |
| Consent ledger | Append-only table: who, fields, purpose, retention, expiry, revoked_at | The core promise. Revoking kills the token |
| Radar | Coarse location (geohash) plus opt-in visibility, or BLE | Never store exact positions |
| AI "Why you met" | LLM summary over moments and notes, run on the server | Only the user's own data |
| CRM | HubSpot, Zoho and Salesforce APIs, Google Sheets API, webhooks | Send only consented fields |
| Payments | Razorpay (UPI, cards) for shop and plans | India first |

Build the first real release around **Share (tap/QR) → consent → connection with moment → Circle/Pulse**. Everything else in the prototype can follow.

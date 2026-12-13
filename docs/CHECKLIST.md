# Checklist

Last checked 13 December 2026. **Done** means it was built and exercised by a test or by hand on the build machine.

## Built

| Priority | Item | State | Checked by |
|---|---|---|---|
| P0 | Existing voice feature reused and extended | Done | unit and integration tests |
| P0 | One ledger for voice, scan and manual entry; all-or-nothing saves, no double saves | Done | integration tests |
| P0 | Weighted average cost, unknown cost never invented | Done | worked example from the brief |
| P0 | Purchases, sales, credit sales, customer payments | Done | integration tests, both apps |
| P0 | Barcode lookup, unknown product, scan then speak | Done, except reading a real barcode with a real camera | typed numbers, in tests and on a phone |
| P0 | Sarvam speech-to-text and intent | Written to the published contract, **never called for real: no key** | mock server tests |
| P0 | Sign-in, shops kept apart | Done | integration tests |
| P1 | Expenses, corrections, cancelling, history | Done | both apps |
| P1 | Android: Home, Inventory, Activity, Reports, Scan, Voice, Settings, first-time setup | Done | screen tests against a live server |
| P1 | Web: overview, inventory, purchases, sales, expenses, transactions, customers, reports, insights, settings | Done | by hand in a browser |
| P1 | Hindi, Marathi, Kannada, English, Hinglish | Done. Replies use everyday shop language and follow the language spoken; every question can be answered by voice. Wording needs a native speaker's review | tests, screenshots |
| P1 | Spoken replies | Device voice built; Bulbul **never called for real** | mock server tests |
| P1 | A change on one app shows on the other | Done, about 3 seconds | both directions |
| P1 | Entries without a connection wait on the phone | Done | Android screen test |
| P2 | Restock suggestions, insights, dead stock | Done | unit tests |
| P2 | CSV import and export | Server side done; the web buttons were not clicked through | integration tests |

Tests: server 108 unit + 31 integration, Android 18. All pass. Android lint: 0 errors.

## Not checked

- **Sarvam AI with a real key.** The model names and request formats come from its documentation. Try every language before a demo.
- **Reading a barcode with the camera.** On an OPPO K13 5G (Android 16) the app installs, signs in, hears real speech, reports and syncs. The camera opens and now analyses 1440x1080 frames (it was 640x480), but no real packet has been confirmed read yet. The light is also untried.
- **Docker.** The files exist but `docker compose up` was not run.
- **Translations.** Written by machine, in `frontend/src/i18n/strings.txt` and `backend/src/assistant/replies.js`.
- In the web app: CSV buttons, counting many products at once, editing a product, and a real microphone.

## Known limits

- Voice needs a connection. Without one, use the forms.
- One owner account per shop; no staff accounts.
- No password reset yet.
- Without Sarvam, the built-in rules understand common sentences, not free conversation.
- If an offline sale is refused later (for example, not enough stock), it stays on the phone with the reason; enter it again and delete the waiting one.
- The delivered APK is a debug build. The Play Store needs a signed release build and an HTTPS server.

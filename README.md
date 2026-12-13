# Dukaan Saathi

Run a kirana shop by speaking. Say what you bought, sold or spent, check the card, and save. Stock, cost and profit follow.

- **Android app** (`android/`): daily work at the counter. Speak, scan barcodes, type, see today's figures.
- **Web app** (`frontend/`): the same shop on a bigger screen. Reports, CSV, corrections, insights.
- **Server** (`backend/`): one API, one database, one ledger. Both apps read and write the same records, and each shows the other's changes within about three seconds.

Built on the VoiceLedger v5 project; what was kept and why is in [docs/01-ANALYSIS.md](docs/01-ANALYSIS.md).
See also the [demo script](docs/DEMO.md) and the [checklist and known gaps](docs/CHECKLIST.md).

## Start it

You need Node.js 20 or newer and MongoDB 6 or newer installed (the `mongod` program; it does not need to be running).

Terminal 1, database (private to this project, port 27027, files in `.data/`):
```powershell
cd backend; npm install; npm run db
```
Terminal 2, server (port 5000):
```powershell
cd backend; npm start
```
Terminal 3, web app, then open http://localhost:5173:
```powershell
cd frontend; npm install; npm run dev
```
If port 5000 is taken, start the server with `$env:PORT=5050; npm start` and the web app with `$env:VITE_API_PROXY='http://localhost:5050'; npm run dev`.

**A shop with sample data** (prints the sign-in and a new password once; or set `DEMO_PASSWORD` yourself):
```powershell
cd backend; npm run demo
```
**With Docker instead:** `docker compose up`, then http://localhost:3000. Not tested on the build machine, where Docker was not running.

## Android app

Install `app-debug.apk` on a phone with Android 8 or newer, then tell the app where the server is (sign-in screen, **Server address**):

- **Phone on a USB cable** (simplest for a demo): run `adb reverse tcp:5000 tcp:5000` and enter `http://localhost:5000`
- **Same Wi-Fi:** enter `http://<this computer's IP address>:5000` and allow Node.js through Windows Firewall
- **Emulator:** `http://10.0.2.2:5000` (already filled in)

To build it yourself you need JDK 17+ and the Android SDK (platform 35, build-tools 35), with `sdk.dir` set in `android/local.properties`:
```powershell
cd android; .\gradlew.bat assembleDebug
```
On Windows keep the project in a short folder such as `C:\dev\dukaan`; very long paths break the Android build.
The debug build may use plain `http://` for local testing. A release build accepts only `https://` and needs your own signing key.

## Connect Sarvam AI

Copy `.env.example` to `.env`, put your key in `SARVAM_API_KEY`, restart the server. The key stays on the server.

| Job | With a key | Without a key (shown on screen as such) |
|---|---|---|
| Hearing you | Saaras v4 | The phone's or browser's own speech recognition |
| Understanding | Sarvam-105B, strict JSON schema | Built-in rules, also used if Sarvam does not answer |
| Spoken replies | Bulbul v4 Flash | The device's own voice |

Settings → Connections shows which one is active. Each job sits behind an interface in `backend/src/providers/`.

## How the numbers work

- Gross profit = sales − cost of the goods sold. Estimated net profit = gross profit − expenses.
- Buying stock is not an expense. It becomes a cost when the goods are sold.
- Cost is the weighted average. 30 kg at ₹50 plus 20 kg for ₹1,000, then 5 kg sold for ₹350: 45 kg left, cost ₹250, gross profit ₹100.
- If the cost is unknown, that sale is left out of profit and the report says so. Nothing is guessed.
- The AI only says what it heard (action, product, amount). All arithmetic is done in code, and nothing is saved until you confirm.
- Saved entries are never edited. A correction cancels the old entry and links a new one; both stay in the history.

## Safety

Every record belongs to one shop, and the server checks that on each request. Passwords are hashed with scrypt; sign-in is rate limited.
Audio is sent to the speech service and not stored; audio and transcripts are not written to logs. Scanned codes are only looked up as text: links inside QR codes are never opened.
On Android the session token is encrypted with the phone's key store. An entry made without a connection is kept on the phone and sent once when the connection returns.

For real use, put the server behind HTTPS, set `CORS_ORIGIN` and `TRUST_PROXY=1`, and schedule `npm run backup`.

## Tests

```powershell
cd backend; npm test; npm run test:integration
```
Integration tests need `npm run db` running. Android tests run with `.\gradlew.bat testDebugUnitTest`; set `DUKAAN_TEST_API=http://localhost:5000`
first to include the five that drive the real screens against a running server (otherwise they are skipped).

## Moving data from VoiceLedger

Register the shop in the new app first, then in `backend`:
```powershell
$env:VOICELEDGER_URI='mongodb://localhost:27017/voiceledger'; $env:DUKAAN_LOGIN='<phone or email you registered>'; npm run migrate
```
The old database is only read, and running it twice does not copy twice. Old sales have no cost, so their profit shows as incomplete.

## Layout

```
backend/src/domain      pure calculations: units, costing, matching, reports, barcodes
backend/src/services    ledger.js is the only code that changes stock
backend/src/assistant   understand → find product → ask if unclear → confirm → save
backend/src/providers   Sarvam, Anthropic (optional), built-in rules
frontend/src            web app; i18n/strings.txt holds every translation, shared with Android
android/app/src/main    data (API, offline queue), voice, scan, ui
```

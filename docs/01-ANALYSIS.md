# Repository analysis and architecture (Milestone 1)

## 1. What VoiceLedger v5 was
| Area | Found |
|---|---|
| Android app | None |
| Web | React 18 + Vite + Tailwind (JSX), 7 pages |
| Backend | Node 20+, Express 4, ES modules, controllers / services / models |
| Database | MongoDB via Mongoose: `Transaction` (sale, expense, credit, payment_received) and `Customer` |
| Authentication | None. Every record was global |
| Voice recording | Browser `SpeechRecognition`. Audio never reached the backend; only text was sent |
| Speech-to-text | Browser vendor (Google or Microsoft cloud) |
| Text-to-speech | Browser `speechSynthesis`, only if a voice is installed |
| AI | Optional Anthropic call with a 252-line multilingual rule parser as fallback |
| Inventory, purchases, cost, profit, barcodes | None. Entries were a bare amount plus description |
| Tests | 47 unit tests passing, plus API end-to-end tests |

## 2. Reused
Express app shell, middleware (errors, rate limit, headers), the rule parser's digits / number words / keyword stems /
customer-name extraction, customer credit ledger, the `useSpeechRecognition` and `useSpeechSynthesis` hooks,
the draft-then-confirm voice flow, page translation layer, Tailwind tokens and UI kit.

## 3. Why the voice path had to be extended
Browser speech recognition does not exist inside a native Android app, cannot report which language was spoken,
and is controlled by the browser vendor. So audio is now recorded on the client and sent to the backend for Saaras.
The original browser path is kept as the fallback when no Sarvam key is set.

## 4. Architecture
```
Android (Kotlin, Compose) ─┐                         ┌─ domain/     pure maths: units, costing, matching, reports
                           ├─ HTTPS /api ─ Express ──┼─ services/   ledger engine (the only writer of stock)
Web (React, Vite) ─────────┘                         ├─ assistant/  intent → resolve → clarify → confirm
                                                     ├─ providers/  Sarvam, Anthropic, rules (swappable)
                                                     └─ MongoDB replica set (multi-document transactions)
```

## 5. Key decisions
1. **One writer for stock.** Voice, barcode and manual entry all call `services/ledger.js`. Nothing else changes stock.
2. **Stock is a projection.** Each write replays that product's movements, so corrections and back-dated entries give the
   same cost of goods sold as if they had been entered correctly the first time.
3. **Transactions are never edited.** A correction voids the original and adds a linked replacement; both stay visible.
4. **MongoDB must run as a replica set** (one node is enough), because multi-document atomicity needs it.
5. **AI proposes, code decides.** The model returns only intent and spoken values. Totals, cost and profit are computed in code,
   and nothing is saved until the owner confirms.
6. **Unknown cost stays unknown.** Profit is shown as incomplete rather than guessing a cost.
7. **Expenses stay in `Transaction`** (type `expense`) as in VoiceLedger, not in a second collection.

## 6. Verified Sarvam contracts (docs.sarvam.ai, read 13 Dec 2026)
| Use | Endpoint | Model |
|---|---|---|
| Speech-to-text | `POST /speech-to-text` (multipart, 30 s maximum) | `saaras:v4` |
| Intent | `POST /v2/chat/completions` with a JSON schema | `sarvam-105b` |
| Text-to-speech | `POST /text-to-speech` (2,500 characters, 11 languages) | `bulbul:v4-flash` |
| Translation | `POST /translate` | `mayura:v1` |

All use the `api-subscription-key` header. A bad key returns 403, not 401.

## 7. Credentials
`SARVAM_API_KEY` only. Without it the app runs on clearly labelled fallbacks: device speech, rule parser, device voice.

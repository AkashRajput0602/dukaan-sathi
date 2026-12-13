# Final round playbook (Sunday 13 December)

| Time | What | What to have ready |
|---|---|---|
| 10:30 AM, 12:30 PM | Mentor visits at your table | The deck open; the app running on the phone and laptop |
| Before 1:30 PM | Fill slide 4 with real interviews | 3 to 5 nearby shop owners, their exact words |
| 1:30 to 2:30 PM | Submit the Google Form | GitHub link, the .pptx, live link (optional: say "local demo") |
| 5:00 to 6:30 PM | Round 1: 4 minutes with a new mentor | About 2–3 min live demo, then questions |
| Top 15 | Round 2: 6 minutes on stage with the jury | Deck + live demo + questions. A recorded video does not count |

The jury scores four areas at 25% each: problem and market (slides 2–4), competitive edge (5–6), technical depth (7–11), risks (12–13).

## Ten minutes before each round

1. The server is running: open `http://localhost:5000/api/health` and check it shows `"db":"connected"`.
2. Run `D:\AndroidSdk\platform-tools\adb.exe reverse tcp:5000 tcp:5000` again. The forwarding is lost every time the cable comes out.
3. Phone and web are both signed in to the **demo shop** (login in `.data/demo-signin.txt`), with the web app open on Overview.
4. Phone volume is up, Do Not Disturb is on, and the phone is plugged in and charging.
5. Say one test sentence on the phone and cancel it. This checks the microphone and the voice replies.

## Round 1: 4 minutes (about 2.5 minutes of demo)

| Time | Say to the mentor | Do on the phone |
|---|---|---|
| 0:00 | "Kirana owners keep books on paper because apps need reading and typing. We let them speak instead." | Show Home |
| 0:15 | **Core task:** "I sold 5 kilo rice." | Tap Speak: "5 kilo chawal 350 rupaye mein becha" |
| 0:30 | "It reads the entry back and saves only after a yes." | Say "haan, likh do". Point at "45 kg left, ₹100 earned" |
| 0:50 | "The same books are on the web." | Point at the laptop: the sale appears within about 4 seconds |
| 1:05 | **Strongest feature:** "Ask in Hinglish, answered in plain Hindi, aloud." | "Aaj kitna munafa hua?" Let the reply play |
| 1:30 | "Mistakes are corrected by voice, and history is never erased." | "Pichli sale 5 nahi, 6 kilo thi" → "haan" |
| 1:55 | "It also speaks Marathi and Kannada." | Tap मराठी: "किती तांदूळ शिल्लक आहे?" |
| 2:20 | "Numbers come from our code, never from the AI, and it works even without the AI." | Point at "Understood by built-in rules" |
| 2:30 | Questions | |

If a sentence is misheard, tap Cancel and type the same sentence. Say so openly: "this is the read-back working".

## Round 2: 6 minutes, deck plus demo

| Time | Slides | Point to make |
|---|---|---|
| 0:00–0:45 | 2–4 | Who the user is, how often it hurts, 13 M shops, what owners told you |
| 0:45–1:30 | 5–6 | Credit apps prove phone use; nobody covers the whole day by voice; trust plus distribution |
| 1:30–3:30 | **Live demo** | The Round 1 demo, steps 0:15 to 1:55 |
| 3:30–4:15 | 10, 12 | What we built ourselves; risks and the fallback for each |
| 4:15–4:30 | 15 | One line, and what we need next |
| 4:30–6:00 | Questions | Answers below |

Skip slides 7–9, 11, 13 and 14 on stage. The live demo shows the same things; open those slides only if someone asks.

## Likely questions, short answers

| Question | Answer |
|---|---|
| What did you build yourselves? | The ledger engine, the conversation manager, understanding in 4 languages without AI, everyday replies, phone–web sync with an offline queue. About 7,100 lines and 163 tests. The APIs only turn speech into text, text into a form, and replies into voice |
| What if the voice or AI service fails? | It falls back to the phone's speech and our own rules automatically, and says so on screen. That's what you just saw. With no network, typing and the offline queue still work |
| Who exactly is the user? | The owner of a small kirana shop at the counter, who speaks Hindi, Marathi or Kannada mixed with English and may read little |
| Why voice and not a simple app? | The owner's hands and eyes are on customers, and many read little. A sentence takes 3 seconds; a form takes 30 |
| How is this different from Khatabook? | Khatabook is a credit ledger you type into. We cover sales, purchases, expenses, stock and real profit by voice, and answer aloud in the owner's language |
| What if it hears the amount wrong? | Nothing is saved until the owner hears it read back and says yes. Corrections are linked to the original entry, not erased |
| How do you make money? | Not proven yet. Ideas: a paid tier for reports, GST bills and reminders, and wholesaler partnerships. The pilot will test willingness to pay |
| What does the AI cost? | Not measured yet. Most entries can run on the free on-phone path; cloud AI only for harder sentences |
| Privacy? | The microphone is on only when tapped; audio is never stored or logged; each shop's data is checked on the server; API keys never leave the server |
| What don't you know? | Willingness to pay, accuracy in a noisy shop, cloud cost per shop, and whether daily use lasts beyond week one |

## If something goes wrong

The troubleshooting table in [DEMO.md](DEMO.md) still applies. The most common one: if the phone says "No connection to the server", run the `adb reverse` command again, then tap Try again.

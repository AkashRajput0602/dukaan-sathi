# Two-person demo script

**A** = the talker. Stands beside the laptop, faces the mentor, tells the story and takes most questions.
**B** = the driver. Holds the phone, speaks to the app, and answers technical questions.

Speak slowly. Leave the app's spoken reply to play out; the silence is part of the demo.
Lines in *italics* are actions, not words to say.

---

## Round 1: mentor, 4 minutes (2:30 demo, then questions)

**Before the slot starts:** the phone is on the Home screen, the laptop on the web Overview. Both are signed in to the demo shop. Run `adb reverse` again, and turn the phone's volume up.

| Time | Who | Say or do |
|---|---|---|
| 0:00 | **A** | "Hi, we're [A] and [B]. This is **Dukaan Saathi**: a kirana owner runs their shop's books just by speaking." |
| 0:08 | **A** | "Kirana owners serve customers all day, so the notebook falls behind. They don't know their real profit, and many can't read or type well enough for apps. So we made it voice-first, in their own language." |
| 0:25 | **A** | "Let me show you the core task: recording a sale." |
| 0:28 | **B** | *Taps Speak and says clearly:* "**5 kilo chawal 350 rupaye mein becha.**" |
| 0:35 | **B** | *While the card shows:* "It understood the item, the quantity and the price, and it reads it back. It never saves without my yes." |
| 0:45 | **B** | *Says:* "**Haan, likh do.**" *Lets the reply play.* |
| 0:52 | **A** | "Rice went down by 5 kilos, and it worked out ₹100 profit from the rice's average cost. The AI does no maths; our code does." |
| 1:02 | **A** | *Points at the laptop.* "The same shop on the web: the sale is already here. Phone and web share one ledger." |
| 1:12 | **A** | "Now our strongest feature: ask anything about the shop in Hinglish." |
| 1:16 | **B** | *Taps Speak:* "**Aaj kitna munafa hua?**" *Lets the Hindi answer play fully.* |
| 1:32 | **A** | "It answered in simple Hindi, the way a helper would say it: 'about ₹100 earned', not 'gross margin'. Our users may not be educated, so we wrote every reply in counter language." |
| 1:45 | **B** | "Mistakes are fixed by voice too." *Taps Speak:* "**Pichli sale 5 nahi, 6 kilo thi.**" *It shows before and after. Then:* "**Haan.**" |
| 2:00 | **B** | "Stock and profit update right away. The old entry isn't deleted. It's marked as replaced, so the history stays honest." |
| 2:08 | **B** | "And it speaks Marathi and Kannada." *Taps मराठी:* "**किती तांदूळ शिल्लक आहे?**" *Lets it reply.* |
| 2:20 | **A** | "One last thing: this screen says 'understood by built-in rules'. If the AI service fails, the app still works on its own. That's our fallback. Happy to take questions." |
| 2:30 | Both | Questions. A answers questions about users and the market; B answers how it is built. |

**If the app mishears:** B says "This is the read-back doing its job", taps Cancel, and types the same sentence. Carry on.

**If it's running long:** skip the Marathi line (2:08). If it's still long, skip the correction too (1:45).

---

## Round 2: jury on stage, 6 minutes (deck plus live demo)

A runs the slides; B stands with the phone, mirrored on screen if possible.

| Time | Who | Slide | Say or do |
|---|---|---|---|
| 0:00 | **A** | 1 | "India runs on voice, and so do its 13 million kirana shops. We're [A] and [B], and this is Dukaan Saathi." |
| 0:10 | **A** | 2 | "Our user is the owner at the counter. They speak Hindi, Marathi or Kannada, and may read little. They lose track on every sale, can't see real profit every night, run out of stock every week, and forget udhaar every month." |
| 0:30 | **A** | 3 | "About 13 million kiranas sell around 91% of India's grocery, a market of about $658 billion. Most still keep books on paper." |
| 0:42 | **A** | 4 | "We spoke to [N] shop owners. [One real quote.]" |
| 0:55 | **A** | 5 | "Credit apps like Khatabook prove owners will use phones. But they cover only credit, and you have to type. Nobody covers the whole day by voice." |
| 1:10 | **A** | 6 | "Owners switch because speaking takes seconds. It's hard to copy because the numbers are trustworthy, and because we'll reach shops through the wholesalers who visit them every week." |
| 1:25 | **A** | — | "Let's show it live." *Hands over to B.* |
| 1:28 | **B** | demo | The Round 1 demo, 0:28 to 2:08: the sale, the yes, web sync, profit question, correction, Marathi. About 1:50 |
| 3:20 | **B** | 10 | "What we built ourselves: the ledger engine, the conversation flow, understanding in four languages that works without AI, and two apps on one ledger. About 7,100 lines and 163 tests. The AI only fills a form; our code does every rupee." |
| 3:45 | **A** | 12 | "Risks. If the AI or voice service fails, it falls back to the phone and our rules. Mishearing is caught by the read-back. No audio is ever stored. What we don't know yet: willingness to pay and accuracy in a noisy shop. Our pilot of 10 shops will tell us." |
| 4:15 | **A** | 15 | "A shop's books, kept by talking. Next we need 10 pilot shops and a wholesaler partner. Thank you." |
| 4:25 | Both | — | Questions (about 1.5 minutes) |

---

## Who answers which question

| Question | Who | Short answer |
|---|---|---|
| What did you build yourselves? | **B** | "Everything except speech-to-text, the AI's form-filling and the voice. That means the ledger, the conversation flow, the 4-language rules, sync and the offline queue." |
| What if the voice or AI fails? | **B** | "It switches to the phone's speech and our rules by itself. That's what you just saw running. With no internet, typing still works and entries are queued." |
| Who is the user? | **A** | "A small kirana owner at the counter who speaks Hindi, Marathi or Kannada and may read little." |
| Why voice? | **A** | "Their hands and eyes are on customers. A sentence takes 3 seconds; a form takes 30." |
| How is this different from Khatabook? | **A** | "Khatabook is a typed credit book. We do sales, stock, expenses, credit and real profit, by voice, and reply aloud in their language." |
| What if it hears the amount wrong? | **B** | "Nothing is saved until the owner hears it back and says yes." |
| How will you make money? | **A** | "Not proven yet. Our ideas are a paid tier for reports, bills and reminders, and wholesaler partnerships. The pilot tests willingness to pay." |
| Privacy? | **B** | "The mic is on only when tapped, audio is never stored, each shop's data is checked on the server, and API keys stay on the server." |
| What don't you know? | **A** | "Willingness to pay, accuracy in a noisy shop, and AI cost per shop." |

If you don't know an answer, say "We haven't tested that yet; it's on our pilot list." An honest answer scores better than a guess.

# Demo script (about 3 minutes)

## Before you start
1. `npm run db` and `npm start` running; web app open in Chrome, signed in, on **Overview**.
2. `npm run demo` for a fresh shop. An already used demo shop is not rebuilt; set another `DEMO_LOGIN` to get a new one.
3. Phone signed in to the same shop, plugged in with `adb reverse tcp:5000 tcp:5000`. Allow microphone and camera beforehand.
4. Settings → Connections: check what is active. If Sarvam is not connected, say so during the demo.
5. A Maggi 70 g packet. If its barcode differs from the sample one (8901058000290), open the product, tap edit, and put your packet's number in **Barcode**.
6. Phone and web side by side.

Starting stock in the sample shop: rice 30 kg at ₹50, Maggi 12 packets.

## The seven steps

| # | Do or say | You should see |
|---|---|---|
| 1 | **Scan** the Maggi packet → **Speak about this product** → "Add 20 packets at 12 rupees each" → Save | Card: 20 packets, ₹240. Stock 12 → 32 |
| 2 | "20 kilo chawal kharida, 1000 rupaye diye" → "haan" | Rice 30 → 50 kg |
| 3 | "5 kilo chawal 350 rupaye mein becha" → "haan" | Rice 45 kg, profit on this sale ₹100 |
| 4 | "Aaj electricity bill 500 rupaye diya" → "haan" | Expense saved; stock does not change |
| 5 | "Kitna chawal bacha hai?" then "Aaj kitna munafa hua?" | 45 kg. Profit ₹100, expenses ₹500, after expenses −₹400 |
| 6 | "Pichli purchase 20 nahi, 25 kilo thi" → "haan" | Rice 50 kg. The old entry is marked as replaced |
| 7 | Point at the web page, untouched | Same figures. Then record a sale on the web and watch the phone change |

After step 6 today's profit moves to ₹122.73, because 25 kg for the same ₹1,000 makes rice cheaper on average. That is the weighted average at work, and worth pointing out.

Other languages (just speak them, tap the language at the top of the voice screen, or say "Marathi mein bolo"): "5 किलो चावल 350 रुपये में बेचा" · "5 किलो तांदूळ 350 रुपयांना विकला" · "5 ಕೆಜಿ ಅಕ್ಕಿ 350 ರೂಪಾಯಿಗೆ ಮಾರಿದೆ" · "Sold 5 kilo rice for 350 rupees"

## If something goes wrong

| Problem | What to do |
|---|---|
| Room too noisy, or it misheard | Tap **Cancel**, then type the same sentence in the box under the microphone. Everything after that is identical |
| Barcode will not scan | Turn on the light, or type the number under the camera |
| Sarvam is slow or down | The server switches to built-in rules by itself and says so. If speech fails too, type |
| No connection | Use **Record sale**. It shows under "Waiting to send" and goes through when the connection is back. Voice needs a connection |
| "This same entry was just saved" | Repeat within a minute. Say no, or yes if you really mean it |
| Phone cannot reach the server | Repeat the `adb reverse` command, check the address on the sign-in screen |
| Phone is unusable | The web app has the same assistant: click **Speak** |

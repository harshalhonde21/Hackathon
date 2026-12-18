# SpareNear: find the missing spare part, nearby, now

**Junction 2027 · Problem 2: The Missing Spare Part**

A production line in MIDC Hingna stops because of one bearing. The same bearing is sitting idle in a factory 1 km away, but nobody knows. SpareNear makes that stock visible, understands equivalent parts across brands, and turns "line down" into "part on the way" within an hour.

- **Search the way people talk.** Type `6205 2rs`, `25x52x15 sealed`, `M18 PNP sensor`, `A42 belt`, `6205 ka bearing chahiye`, or take a photo of the label.
- **Equivalents, not just exact matches.** SKF 6205-2RS1 = FAG 6205-2RSR = NTN 6205LLU = NSK 6205DDU. A near match, such as shielded instead of sealed, is flagged **Check fit** with the reason.
- **Results ranked for urgency.** Ranking uses distance, quantity, how recently stock was updated, verified suppliers and response rate. Each supplier has one-tap Call and WhatsApp.
- **Ask all shops at once.** It alerts every dealer and repair shop in range, plus factories holding the part. Offers arrive live with ETA and price, while a ticking counter shows what the downtime is costing.
- **Onboarding from paper or Excel.** Suppliers upload the messy sheet they already keep, or a photo of the stock register. AI turns it into clean, searchable stock, and the supplier reviews it before it goes live. Idle surplus can be marked so it finds a buyer.
- **Savings page.** Shows downtime hours and ₹ saved, time to source a part, time to first offer, idle surplus made visible, and a map of the network.
- **Starts small.** One cluster (Hingna, Butibori, MIHAN), 16 businesses, growing area by area through the **Join the network** page.

**Stack:** Next.js 16 · Express 5 · Prisma 7 · PostgreSQL · OpenAI (mini model) · Leaflet/OpenStreetMap.

- [SETUP.md](SETUP.md): how to run it.
- [SEED.md](SEED.md): what the demo data contains.
- [DEPLOY.md](DEPLOY.md): how to put it online on a server (for DevOps).

## 5-minute demo script

1. **Home → search `bearing 6205 2rs`.** The top-right "You are:" box says Vidarbha Precision Castings, MIDC Hingna.
   - SpareNear recognises the part: 25x52x15, rubber sealed.
   - It lists the same bearing from SKF, FAG, NTN and local brands, marked **Will fit (other brand is OK)**.
   - At the top is **extra stock at Orange City Auto Components, about 1 km away**.
   - The NSK 6205ZZ (metal cover) shows as **Similar, check before using**.
2. **Need it fast? → Ask now.** Choose "Machine stopped, need now" and, if you like, ₹40,000 lost per hour. Press **Send to all nearby shops**. The request page opens, showing the 11 shops asked and the money lost while waiting.
3. **Change "You are:"** (top-right) to **Hingna Power Transmission Stores**, a parts shop, and open **Sell parts**. For a two-window demo, a second window can use `/supplier?as=<businessId>`.
   - "People asking for parts" shows the new request and "You have this in stock".
   - Click **I have it** → 2 pcs, ₹360, 35 min.
4. **Switch back to Vidarbha Precision Castings → My requests:** the reply has arrived (the page updates every 3 s). Press **Choose this shop**, then Call or WhatsApp. The shop's stock goes down automatically.
   - Switch to the shop and press **I have sent the part**. Switch back: the tracker shows "Part is on the way".
   - Press **Yes, I got the part**. The clock and "money lost" stop, and the Savings page counts the real time until the part was in hand.
5. **Be a shop (for example Wadi Motor Rewinding Works) → Sell parts → Upload my stock list.**
   - Click **Download an example list** on that page and upload it (the file is `frontend/public/samples/messy-stock-sheet.csv`).
   - Show that "12 nos", "Rs 380/-" and "old stock - surplus" are read correctly, and that the TOTAL row is skipped.
   - Press **Save parts to my stock**.
   - Also try **an example photo of a stock book** from the same page (`frontend/public/samples/stock-register-photo.jpg`): 9 handwritten lines are read, the crossed-out line is skipped, and an unclear "630S" is flagged as "Is this 6305 2RS? Please check."
   - Switch back to the factory and search `UCP205`: the new stock appears. Search never shows your own stock, which is why you switch.
6. **Savings.** Show hours and ₹ saved, a median of about 1 hour to find a part versus a 36-hour baseline, the extra stock made visible, and the network map.
7. **Search in Hinglish**, for example `motor ke liye 25mm shaft wala sealed bearing`. Even without AI this gives the 25 mm bore options (6005 / 6205 / 6305). **With an OpenAI key**, try a vague description or a photo of a bearing box: the AI reads the label and finds equivalents.

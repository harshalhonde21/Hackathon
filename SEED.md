# SpareNear: demo seed data

```bash
cd backend
npm run db:seed
```

**The seed wipes all SpareNear tables first.** Run it right before a demo to get a clean, predictable state. The same data loads every time because random numbers come from a fixed seed (2027).

Files:
- `backend/prisma/seed-data.ts`: businesses, part catalogue, placed stock, past requests. Edit this file to change the data.
- `backend/prisma/seed.ts`: loads the data, using the same matching and broadcast logic as the live API.

## What gets created

| What | Count | Notes |
|---|---|---|
| Businesses | 16 | 8 factories, 5 dealers, 3 repair shops |
| Catalogue parts | 255 | Bearings, V-belts, proximity sensors, solenoid valves, oil seals, contactors |
| Stock lines | ~246 | About 5,200 pieces in total, about 200 marked as idle surplus |
| Past urgent requests | 17 | Spread over 14 days: 14 sourced, 1 cancelled, 2 still open |
| Supplier offers | ~39 | |

### Businesses

All business names, contact names and phone numbers are **fictional**. Phone numbers use the `+91 90000 00xxx` pattern; don't expect a real person to answer. The **areas and coordinates are real** places around Nagpur (approximate).

| Type | Business | Area |
|---|---|---|
| Factory | Vidarbha Precision Castings (**default "You are:"**) | MIDC Hingna |
| Factory | Orange City Auto Components | MIDC Hingna |
| Factory | Satpuda Steel Fabricators | MIDC Hingna |
| Factory | Butibori Polymers | Butibori MIDC |
| Factory | Wainganga Textiles | Butibori MIDC |
| Factory | Deccan Pharma Packaging | MIHAN SEZ |
| Factory | Nag River Food Processing | Kalmeshwar MIDC |
| Factory | Kanhan Agro Equipment | Wadi |
| Dealer | Gandhibagh Bearing House | Gandhibagh |
| Dealer | Itwari Industrial Traders | Itwari |
| Dealer | Hingna Power Transmission Stores | Hingna Road |
| Dealer | Central Avenue Pneumatics & Controls | Central Avenue |
| Dealer | Butibori Industrial Supplies | Butibori |
| Repair shop | Wadi Motor Rewinding Works | Wadi |
| Repair shop | MIHAN Machine Repair Centre | Khapri (MIHAN) |
| Repair shop | Kamptee Road Electricals & Repairs | Kamptee Road |

### Part catalogue

Part numbers follow real manufacturer designations, so the cross-brand equivalence can be shown. Prices are realistic estimates in ₹, not quotes.

- **Bearings**: 608, 6004/6005, 6201–6208, 6305/6306/6308. Each comes in sealed and shielded versions from SKF (`-2RS1`/`-2Z`), FAG (`-2RSR`/`-2ZR`), NTN (`LLU`/`ZZ`), NSK (`DDU`/`ZZ`), NBC and generic brands. Also SKF 6205-2RS1/C3, UCP205, 22210 spherical and NU205 cylindrical bearings.
- **V-belts**: A36–A55 and B50–B72 from Fenner, Gates and Dunlop.
- **Proximity sensors**: Autonics PR18/PR12, Pepperl+Fuchs NBB8-18GM50-E2 and NBB4-12GM50-E0, SICK IME18/IME12.
- **Solenoid valves**: Airtac 4V210-08 (24 VDC and 230 VAC), 4V310-10, plus generic 5/2 and 3/2 valves.
- **Oil seals**: 25x40x7 up to 50x72x8, from NOK, CFW and generic brands.
- **Contactors**: Schneider LC1D09/18/25, Siemens 3RT2016/2017/2026, L&T MNX 9/18.

### Stock placed on purpose (so the demo always works)

| Business | Part | Qty | Why |
|---|---|---|---|
| Orange City Auto Components (factory, about 1 km from the default factory) | NTN 6205LLU | 4, **idle surplus** | The "your neighbour has it" moment |
| Hingna Power Transmission Stores | FAG 6205-2RSR | 12 | Cross-brand equivalent |
| Gandhibagh Bearing House | SKF 6205-2RS1 (+ /C3) | 40 (+10) | Exact part, further away |
| Butibori Industrial Supplies | Generic 6205-2RS | 30 | Cheaper option |
| Satpuda Steel Fabricators | NSK 6205ZZ | 6, surplus | Shown as **Check fit** (shielded, not sealed) |
| MIHAN Machine Repair Centre | SKF 6205-2RS1 | 2, used | Used-part option |
| Central Avenue Pneumatics | SICK IME18-08BPSZC0S, Airtac 4V210-08 | 5, 14 | Sensor and valve searches |
| Deccan Pharma Packaging | Pepperl+Fuchs NBB8-18GM50-E2 | 3, surplus | Sensor cross-brand equivalent |
| Itwari Industrial Traders | Autonics PR18-8DP, NOK 35x52x7 | 20, 50 | |
| Kamptee Road Electricals | Schneider LC1D09M7 | 3, reconditioned | |
| Hingna Power Transmission / Wainganga Textiles | A42 belt (Fenner / Gates) | 25 / 6 surplus | |

The rest of the stock is generated per business: dealers carry their focus categories, repair shops carry used and reconditioned parts, and factories carry a few spares that are often marked surplus.

### Past urgent requests

Seventeen requests are created through the **real broadcast logic**, from factories, for bearings, belts, sensors, seals, valves and contactors. Offers arrive 4–45 minutes after each request. For each request where a shop was chosen, the part is marked as sent a few minutes later and received at about the time the shop promised.
- 14 are sourced.
- 1 is cancelled.
- 2 are **still open** (Airtac 4V310-10 for Butibori Polymers, oil seal 35x52x7 for Kanhan Agro). Dealer inboxes therefore have something to answer from the start.

This history feeds the impact dashboard. The dashboard says that its numbers include seeded demo history.

## Sample file for the import demo

`frontend/public/samples/messy-stock-sheet.csv` (downloadable in the app from **Sell parts → Upload my stock list**) is a deliberately messy stock sheet:
- quantities like "12 nos";
- prices like "Rs 380/-" and "1,450";
- shorthand such as "brg" and "vbelt";
- remarks like "old stock - surplus";
- a blank row and a TOTAL row.

Upload it on **Sell parts → Upload my stock list**.
- **With an OpenAI key**, the AI reads it.
- **Without a key**, the rule parser handles it too: 11 items are recognised and the TOTAL row is skipped.

To demo **photo import**, take a phone photo of a handwritten stock list, for example "6205 2RS SKF - 10 nos, A42 belt - 5". This needs the OpenAI key.

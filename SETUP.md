# SpareNear: setup guide

This gets the whole app running on one machine: Postgres, the Express API (`backend/`) and the Next.js web app (`frontend/`).

| Part | Tech | Port |
|---|---|---|
| Database | PostgreSQL on your machine | 5432 |
| API | Node + Express 5 + Prisma ORM 7.10.1 (latest stable) + OpenAI | 4000 |
| Web app | Next.js 16 (App Router) + Tailwind 4 + Leaflet + Recharts | 3000 |

> **Prisma version.** On npm, Prisma's `latest` tag currently points to `8.0.0-rc.45`, a release candidate. The project pins **7.10.1**, the latest stable release, for both `prisma` and `@prisma/client`. Keep the two versions identical if you ever upgrade.

---

## 1. Prerequisites

- **Node.js 20 or newer.** Tested with Node 22.17.
- **PostgreSQL 14 or newer**, running locally. This machine already has Postgres 19 on port 5432.
- **An OpenAI API key.** Optional: without one, the app runs on its rule-based part recognition, and photo search and photo import are switched off.

## 2. Create the database

Run these as the Postgres superuser. On Ubuntu that is usually `sudo -u postgres psql`.

```sql
CREATE USER sparenear WITH PASSWORD 'sparenear';
CREATE DATABASE sparenear OWNER sparenear;
-- Only needed if you will change the schema later (prisma migrate dev creates a shadow DB):
ALTER USER sparenear CREATEDB;
```

You can choose any user, password or database name. Just put the same values in `DATABASE_URL` in the next step.

## 3. Backend (API)

```bash
cd backend
npm install                 # also runs `prisma generate`
cp .env.example .env        # then edit .env (see below)
npx prisma migrate deploy   # creates the tables
npm run db:seed             # loads the demo cluster (see SEED.md)
npm run dev                 # http://localhost:4000
```

Edit `backend/.env`:

| Variable | Example | What it is |
|---|---|---|
| `DATABASE_URL` | `postgresql://sparenear:sparenear@localhost:5432/sparenear?schema=public` | Your local Postgres. |
| `OPENAI_API_KEY` | `sk-...` | Optional. Turns on AI search understanding, photo search and photo or spreadsheet import. |
| `OPENAI_MODEL` | `gpt-5.4-mini` | Low-cost "mini" model, used for every AI call. Any Responses-API model with structured outputs works. |
| `OPENAI_REASONING_EFFORT` | `low` | Optional. Keeps cost and latency down. The app retries without it if a model rejects it. |
| `PORT` | `4000` | API port. |
| `CORS_ORIGIN` | `http://localhost:3000` | The web app's URL. Separate several with commas. |

Check that it works:

```bash
curl http://localhost:4000/api/health
# {"ok":true,"ai":true,"model":"gpt-5.4-mini"}
```

## 4. Frontend (web app)

In a second terminal:

```bash
cd frontend
npm install
cp .env.local.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:4000
npm run dev                        # http://localhost:3000
```

Open http://localhost:3000. The top-right selector chooses which business you are (**"You are:"**). This is a demo with no login, so you can switch between a factory and a dealer.

## 5. Production build (for the demo machine)

```bash
# API
cd backend && npm run build && npm start          # runs dist/src/index.js

# Web app (bake the API URL in at build time)
cd frontend && NEXT_PUBLIC_API_URL=http://<api-host>:4000 npm run build && npm start
```

If the web app is opened from another device, for example a phone on the same Wi-Fi:
- set `NEXT_PUBLIC_API_URL` to the machine's LAN IP, for example `http://192.168.1.20:4000`, and rebuild;
- add that web origin to `CORS_ORIGIN`.

## 6. Useful commands (in `backend/`)

| Command | What it does |
|---|---|
| `npm run dev` | API with auto-reload (tsx watch) |
| `npm run db:seed` | Wipe and reload the demo data. Safe to re-run before a demo. |
| `npm run db:deploy` | Apply migrations (`prisma migrate deploy`) |
| `npm run db:migrate` | Create a new migration after editing `prisma/schema.prisma` (needs CREATEDB) |
| `npm run db:reset` | Drop everything, re-migrate and re-seed |
| `npx prisma studio` | Browse the data in a GUI |
| `npm run typecheck` | TypeScript check |

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| `DATABASE_URL is not set` | Copy `.env.example` to `.env` in `backend/`. |
| `P1000: Authentication failed` | The user or password in `DATABASE_URL` is wrong. Recheck step 2. |
| `permission denied for schema public` | Make the app user own the database: `ALTER DATABASE sparenear OWNER TO sparenear;` |
| The web app says "Can't reach the SpareNear server" | The API isn't running, or `NEXT_PUBLIC_API_URL` is wrong. Restart `npm run dev` after editing `.env.local`. |
| Browser console shows a CORS error | Add the web app's exact origin to `CORS_ORIGIN` and restart the API. |
| "AI off" badge, and the photo buttons are disabled | `OPENAI_API_KEY` is empty or invalid. The API logs `[ai] ... failed` with the reason. Search still works through the rules. |
| The map is grey | Map tiles come from OpenStreetMap, so the browser needs internet access. |

---

## 8. How it works (for judges and teammates)

```
frontend (Next.js)  ──REST──►  backend (Express)  ──Prisma 7 + pg adapter──►  PostgreSQL
                                     │
                                     └──► OpenAI (mini model, structured JSON output)
```

**Understanding a part.** The cheapest method that works is used first:
1. **Catalogue lookup.** The query contains a part number already in the database, such as `IME18-08BPSZC0S`.
2. **Rules.** Regex parsers for bearings, V-belts, proximity sensors, solenoid valves, oil seals and contactors. They cover seal suffixes per brand, dimension tables (for example 25x52x15 is a 6205), coil voltages and Schneider/Siemens/L&T ratings.
3. **AI.** For free text, Hindi, Marathi or Hinglish, vague descriptions and photos. The model fills a strict schema only.

**Equivalent parts.** Every part gets two keys, built by the same deterministic code (`backend/src/lib/parts.ts`):
- `equivKey`: drop-in equivalents across brands. SKF `6205-2RS1` = FAG `6205-2RSR` = NTN `6205LLU` = NSK `6205DDU` all map to `BRG-6205-SEALED`.
- `familyKey`: same size, different variant, for example sealed versus shielded. These are shown as **Check fit**, with a note explaining the difference.

Because the AI never invents keys, AI answers and rule answers always agree on what counts as the same part.

**Ranking.** Results are scored on:
- match level: exact > equivalent > check fit > text;
- distance;
- whether the supplier has enough quantity;
- how recently the stock was updated;
- whether the business is verified;
- the supplier's response rate.

**Urgent request.** An urgent request goes to every dealer and repair shop in range, plus any factory that lists a matching part. Suppliers reply with quantity, price and ETA. The requester accepts one offer, and the supplier's stock is reduced. The request page shows the downtime cost rising in real time.

**Impact numbers.** Each request's sourcing time plus delivery ETA is compared with a stated 36-hour baseline, which is the time to get an urgent part from distributors outside Nagpur. The baseline is shown on the dashboard.

### API reference (`/api`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/health`, `/meta` | Status, and whether AI is on |
| GET | `/search?q=&businessId=&radiusKm=&qty=&condition=` | Understand the query and rank stock nearby |
| POST | `/search/photo` (multipart `image`) | Identify a part from a photo, then search |
| GET/POST | `/businesses`, `/businesses/:id`, `/businesses/:id/inbox` | Network members, and a supplier's urgent-request inbox |
| GET/POST/PATCH/DELETE | `/inventory` | A business's stock: add by typing, edit, remove |
| POST | `/import/preview` (multipart `file`) | Excel/CSV/register photo → clean rows to review |
| POST | `/import/commit` | Publish the reviewed rows |
| POST | `/requests/:id/dispatch`, `/requests/:id/received` | Chosen shop marks the part as sent; factory confirms it arrived |
| POST/GET | `/requests`, `/requests/:id` | Raise or read urgent requests |
| POST | `/requests/:id/responses`, `/accept`, `/cancel` | Supplier offers, accepting an offer, cancelling |
| GET | `/stats` | Dashboard numbers |

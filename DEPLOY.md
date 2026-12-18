# Deploying SpareNear

This guide puts SpareNear online on one Linux server, with one domain and HTTPS. Every build and start command here was tested on a clean copy of the repo: install, production build, start, and the frontend talking to the API.

The app was built for Junction 2027 (Problem 2: The Missing Spare Part). The submission deadline is **19 Dec 2026, 5 PM IST**, so prefer the simple path below over anything clever.

---

## 1. What you are deploying

```
                    https://sparenear.example.com
                               │
                          ┌────┴────┐
                          │  Nginx  │  HTTPS (Let's Encrypt), uploads up to 12 MB
                          └────┬────┘
              /api/*  ─────────┼───────── everything else
                 │                              │
      ┌──────────▼──────────┐        ┌──────────▼──────────┐
      │ backend (Express 5) │        │ frontend (Next.js 16)│
      │ node, port 4000     │        │ next start, port 3000│
      └──────────┬──────────┘        └──────────────────────┘
                 │                     The browser calls the API at the same
      ┌──────────▼──────────┐          domain, under /api.
      │ PostgreSQL 16+      │
      │ database: sparenear │          The backend also calls the OpenAI API
      └─────────────────────┘          (part recognition, stock list import).
```

| Part | Folder | Stack | Runs as |
|---|---|---|---|
| API | `backend/` | Node + Express 5 + TypeScript, Prisma ORM 7.10.1 (driver adapter `@prisma/adapter-pg`) | `node dist/src/index.js`, port 4000 |
| Web app | `frontend/` | Next.js 16 (App Router), Tailwind 4, Leaflet maps | `next start`, port 3000 |
| Database | n/a | PostgreSQL 16 or newer | system service, port 5432 (local only) |
| AI | n/a | OpenAI API, model `gpt-5.4-mini` | outbound HTTPS from the backend |

Every API route starts with `/api`, so one domain serves both apps: Nginx sends `/api/*` to port 4000 and everything else to port 3000. That means one HTTPS certificate and no cross-domain (CORS) problems.

---

## 2. What you need

- **A server.** Ubuntu 22.04 or 24.04, with **at least 2 GB RAM** (the Next.js build needs it; add swap on smaller machines), 1–2 vCPU and 10 GB of disk.
- **A domain or subdomain** with a DNS **A record** pointing to the server, for example `sparenear.example.com`. HTTPS is needed so that "Use my location" works on phones.
- **Open ports:** 22 (SSH), 80 and 443. Ports 3000, 4000 and 5432 stay closed to the internet.
- **The OpenAI API key, from the project owner, over a private channel.** It is *not* in the repo. The app also works without a key, using only the built-in rules, but then photo search and stock-book photos don't work.
- **The repo itself, from the project owner:**
  - Through a private Git repo, or a zip that leaves out every `.env` file (the root `.gitignore` already does this).
  - `backend/.env` holds the owner's OpenAI key and local database password. **Never copy it to the server.** Create a new one there (step 5).

---

## 3. Install the server software (one time)

```bash
# System update and basics
sudo apt update && sudo apt -y upgrade
sudo apt -y install curl git nginx ufw

# Node.js 22 LTS (Prisma 7 needs Node 20.19+ / 22.12+; Next.js 16 needs 20.9+)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt -y install nodejs
node -v   # expect v22.x

# PostgreSQL 16+
sudo apt -y install postgresql
sudo systemctl enable --now postgresql

# PM2 keeps the two Node apps running and restarts them after a reboot
sudo npm install -g pm2

# Firewall
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable

# Only if the server has less than 2 GB RAM: add 2 GB swap so the build doesn't run out of memory
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

---

## 4. Create the database

Use a dedicated database user on the server. Choose a strong password and use it in step 5.

```bash
sudo -u postgres psql <<'SQL'
CREATE USER sparenear WITH PASSWORD 'CHANGE_ME_STRONG_PASSWORD';
CREATE DATABASE sparenear OWNER sparenear;
SQL
```

Postgres only listens on localhost by default. Keep it that way.

---

## 5. Get the code and configure it

```bash
sudo mkdir -p /opt/sparenear && sudo chown $USER:$USER /opt/sparenear
cd /opt/sparenear
git clone <PRIVATE_REPO_URL> .        # or unzip the archive here
```

### `backend/.env` (create it; never commit it)

```bash
cp backend/.env.example backend/.env
nano backend/.env
```

```dotenv
DATABASE_URL="postgresql://sparenear:CHANGE_ME_STRONG_PASSWORD@localhost:5432/sparenear?schema=public"
OPENAI_API_KEY="sk-...from the project owner..."
OPENAI_MODEL="gpt-5.4-mini"
PORT=4000
CORS_ORIGIN="https://sparenear.example.com"
```

Then restrict it: `chmod 600 backend/.env`

| Variable | Required | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string. If the password has special characters such as `@` or `#`, URL-encode them. |
| `OPENAI_API_KEY` | no | Turns on AI part recognition, photo search and stock list import. If empty, the app uses the built-in rules only. |
| `OPENAI_MODEL` | no | Default `gpt-5.4-mini`. |
| `PORT` | no | API port, default 4000. |
| `CORS_ORIGIN` | yes in production | The public URL of the site. Comma-separated if there are several. Must match exactly: `https`, no trailing slash. |

### `frontend/.env.local`

```bash
echo 'NEXT_PUBLIC_API_URL=https://sparenear.example.com' > frontend/.env.local
```

| Variable | Meaning |
|---|---|
| `NEXT_PUBLIC_API_URL` | Where the browser sends API calls. With the single-domain setup this is the site URL itself; the app adds `/api/...`. **It is baked in at build time**, so if you change it you must run `npm run build` again. |

---

## 6. Install, build, set up the database

Run these **before** setting `NODE_ENV=production` in your shell. `npm ci` must install dev dependencies, because the TypeScript compiler and `tsx` (used by the seed) are dev dependencies.

```bash
cd /opt/sparenear/backend
npm ci                      # also runs "prisma generate" automatically
npm run build               # TypeScript -> dist/
npm run db:deploy           # applies the 2 migrations in prisma/migrations (safe, never drops data)
npm run db:seed             # loads the demo data. ONE TIME ONLY: see warning below

cd /opt/sparenear/frontend
npm ci
npm run build               # takes 1-2 minutes
```

> **Warning:** `npm run db:seed` **deletes all data** in the `sparenear` database and reloads the demo data. That data is 16 fictional businesses in real Nagpur areas, 255 parts, 246 stock lines and 17 past requests (see `SEED.md`). Run it once, at the first deploy, or on purpose to reset the demo. Never run it after real users have signed up.

---

## 7. Start the apps with PM2

```bash
cd /opt/sparenear/backend
pm2 start dist/src/index.js --name sparenear-api

cd /opt/sparenear/frontend
pm2 start npm --name sparenear-web -- start -- -p 3000

pm2 save
pm2 startup systemd         # prints one sudo command: copy and run it, so the apps start after a reboot
```

Check them locally on the server:

```bash
curl -s http://localhost:4000/api/health
# {"ok":true,"ai":true,"model":"gpt-5.4-mini"}    ("ai":false means no OpenAI key was found)
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/
# 200
```

The backend reads `backend/.env` from its working folder, so always start it from `/opt/sparenear/backend`.

---

## 8. Nginx and HTTPS

Create `/etc/nginx/sites-available/sparenear`:

```nginx
server {
    listen 80;
    server_name sparenear.example.com;

    # Stock list and part photos are uploaded here (the API accepts up to 10 MB).
    client_max_body_size 12m;

    # API: AI calls can take up to about 60 s, so allow 90 s.
    location /api/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 90s;
        proxy_send_timeout 90s;
    }

    # Web app
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/sparenear /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# Free HTTPS certificate (auto-renews)
sudo apt -y install certbot python3-certbot-nginx
sudo certbot --nginx -d sparenear.example.com --redirect -m <your-email> --agree-tos -n
```

---

## 9. Check that it works (5 minutes)

Open `https://sparenear.example.com` on a laptop **and on a phone**:

1. Home page loads with the orange pin logo and real numbers (16 shops and factories).
2. Search `bearing 6205 2rs`: about 10 places, a map with pins, and the label "Will fit (other brand is OK)".
3. Search `sensor m18 pnp`: understood as "Inductive proximity sensor M18 PNP". This proves the OpenAI key works.
4. **Sell parts → Upload my stock list**: upload the example photo of a stock book. 9 rows should appear after about 10 s. This proves uploads go through Nginx and AI photo reading works.
5. **Need it fast? → Ask now → Send to all nearby shops**: the request page opens and the clock is running.
6. On the phone, the bottom menu shows Find a part, My requests, Sell parts and Savings. "Add to Home Screen" adds the SpareNear icon.

Command-line check:

```bash
curl -s https://sparenear.example.com/api/health
curl -s "https://sparenear.example.com/api/search?q=6205%202rs" | head -c 200
```

---

## 10. Updating to a new version

```bash
cd /opt/sparenear
git pull

cd backend
npm ci && npm run build
npm run db:deploy                 # applies new migrations, if any
pm2 restart sparenear-api

cd ../frontend
npm ci && npm run build
pm2 restart sparenear-web
```

Do **not** run `db:seed` on updates (it wipes data).

---

## 11. Day-to-day operations

| Task | Command |
|---|---|
| Status | `pm2 ls` |
| Logs | `pm2 logs sparenear-api` / `pm2 logs sparenear-web` |
| Restart | `pm2 restart sparenear-api sparenear-web` |
| Database backup | `pg_dump -U sparenear -h localhost sparenear > sparenear-$(date +%F).sql` |
| Restore | `psql -U sparenear -h localhost sparenear < sparenear-YYYY-MM-DD.sql` |
| Reset the demo data | `cd /opt/sparenear/backend && npm run db:seed` (wipes data) |
| Nginx errors | `sudo tail -f /var/log/nginx/error.log` |

**OpenAI cost.** One search or one stock list costs a fraction of a rupee. Repeated searches are cached in memory. The project owner has set a spend limit in the OpenAI dashboard, and if it runs out the app still works on the built-in rules (with no photo features). The backend logs `[ai]` lines when calls fail.

---

## 12. Troubleshooting

| What you see | Cause and fix |
|---|---|
| Page loads but says "We can't connect right now" | The browser cannot reach the API. Check that `NEXT_PUBLIC_API_URL` equals the site URL, and **rebuild the frontend** after changing it. Check `curl https://<domain>/api/health`. |
| Browser console shows a CORS error | `CORS_ORIGIN` in `backend/.env` does not exactly match the site URL (`https`, no trailing slash). Fix it, then `pm2 restart sparenear-api`. |
| `/api/health` says `"ai":false` | `OPENAI_API_KEY` is empty or not read. The backend reads `.env` from its working folder, so start it from `backend/`. Restart after editing `.env`. |
| Uploading a stock photo fails with **413** | Nginx `client_max_body_size` is missing. See step 8. |
| Uploads fail with **504** after about 60 s | Nginx `proxy_read_timeout` is too low. See step 8. |
| `npm run db:deploy` says "Connection url is empty" | `backend/.env` is missing or has no `DATABASE_URL`. |
| `P1000` authentication failed | Wrong database user or password in `DATABASE_URL` (URL-encode special characters). |
| `next build` is killed or very slow | Not enough RAM. Add swap (step 3). |
| "Use my location" does nothing on a phone | The site is not on HTTPS. Run certbot (step 8). |
| Map tiles don't load | The server or client cannot reach `tile.openstreetmap.org` (a firewall or network issue). |

---

## 13. Other ways to host (if there's no server)

The same build works on managed services. Keep the same variables:
- **Database:** any hosted Postgres 16+ (Neon, Supabase, RDS). Put its connection string in `DATABASE_URL`, then run `npm run db:deploy` and `npm run db:seed` once, from any machine.
- **Backend:** Render, Railway or Fly.io.
  - Root: `backend`. Build: `npm ci && npm run build`. Start: `node dist/src/index.js`.
  - Set all `backend/.env` variables in the dashboard. Set `CORS_ORIGIN` to the frontend URL.
  - The host must allow request timeouts of at least 90 s.
- **Frontend:** Vercel.
  - Root: `frontend`.
  - Set `NEXT_PUBLIC_API_URL` to the backend URL (for example `https://sparenear-api.onrender.com`).
- Free tiers sleep when idle, so the first request after a pause can take 30–60 s. Open the site once before the judges do.

---

## 14. Handover checklist

The project owner gives the DevOps person:
- [ ] The repo: a private Git repo, or a zip **without** any `.env` file
- [ ] The OpenAI API key, sent privately (password manager or a direct message, never in the repo or a public chat)
- [ ] The domain name to use

The DevOps person gives back:
- [ ] The live URL, after the step 9 checks pass on a phone
- [ ] Confirmation that the demo data was seeded once

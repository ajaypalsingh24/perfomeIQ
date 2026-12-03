# Client ka Vakil

A deliverable QA gate for agencies. Upload a QC sheet or audit and the gate:

1. opens every live URL in the sheet and reads the title, meta description, headings, word count, links and images,
2. runs a library of checks on every row (fixed rules plus AI checks),
3. blocks the sheet until wrong flags are removed and risky recommendations are fixed,
4. saves the run, so each client has a pass/fail history,
5. raises a **process failure** when the same check fails in three or more runs for one client.

When a client catches an error the gate missed, you add it as a new check and it runs on every future deliverable.

## Run it on your computer (localhost)

You need [Node.js](https://nodejs.org) 18 or newer. Nothing else to install.

```bash
npm run start:demo     # first time: starts with fictional demo data so the dashboard is not empty
# or
npm start              # starts with an empty workspace
```

Open **http://localhost:3000**, choose **Create account**, and sign in.

- Accounts and data are stored in `data/db.json` on this computer. Delete that file to start again.
- `start:demo` only adds demo data when `data/db.json` does not exist yet.

### Turn on the AI checks

Without a key the gate still reads live pages and runs the rule checks; AI checks show as "Not decided".

```bash
cp .env.example .env
# open .env and set ANTHROPIC_API_KEY=...   (from console.anthropic.com)
npm start
```

The model defaults to `claude-sonnet-5-5`. Set `ANTHROPIC_MODEL` in `.env` to change it.

### Try it

1. Go to **Run the gate**.
2. Upload a sheet (CSV or Excel) or paste rows from Google Sheets. Needed columns: **URL** and **Flag**. Optional: **Recommendation**, **Page evidence**, **Sessions**. `web/sample-sheet.csv` shows the format.
3. If the sheet has paths like `/blog/post` instead of full URLs, fill in **Site URL**.
4. Optional: upload a Search Console pages export to fill sessions from clicks.
5. Press **Run the gate**.

### Let teammates on the same Wi-Fi open it

Set `HOST=0.0.0.0` in `.env`, restart, and share `http://<your-computer-ip>:3000`. Set `ALLOWED_EMAIL_DOMAIN=yourcompany.com` to limit who can sign up.

### Tests

```bash
npm test
```

Runs the gate logic offline with a stand-in network and a stand-in AI reply.

## What is in the box

```
web/                     the app (plain HTML, CSS and JavaScript; no build step)
  config.js              which backend to use: "local" or "supabase"
  api.js                 data layer with the two backends
  app.js                 screens and logic
server/local.mjs         local server: sign-up/sign-in, data, live page reading, AI calls
supabase/
  schema.sql             tables and row-level security for the hosted version
  seed_demo.sql          optional fictional demo data
  functions/_shared/     gate logic shared by the local server and the edge functions
  functions/run-gate/    edge function: read pages, run checks
  functions/make-check/  edge function: turn a client objection into a check
test/gate.test.mjs       offline test
```

## Deploy it (two options)

### Option A: host the local server as it is (fastest)

The local server is a normal Node app. Any host that runs Node and gives you a persistent disk works (Render, Railway, Fly.io, a VPS).

- Start command: `npm start`
- Environment: `HOST=0.0.0.0`, `PORT` (if the host sets one), `ANTHROPIC_API_KEY`, `ALLOWED_EMAIL_DOMAIN`
- Mount a persistent disk at `data/`. Without one, accounts and history are lost on every redeploy.
- Put it behind HTTPS (most hosts do this for you). Passwords are sent to the server on sign-in, so do not run it on plain HTTP outside your own network.

Good for a hackathon demo and a small team. Data is one JSON file, so it is not built for many people writing at once.

### Option B: Supabase + static hosting (proper database and auth)

> This path has not been run against a live Supabase project yet. The gate logic it uses is the same code the local server runs and the tests cover; the SQL, auth and function wiring should be checked on first deploy.

1. **Create a Supabase project.** In the SQL editor, run `supabase/schema.sql`. Optionally run `supabase/seed_demo.sql` for demo data.
2. **Auth settings.** Authentication > URL configuration: add your site URL. Decide whether email confirmation is on. To limit sign-up to your domain, use the commented block at the end of `schema.sql`.
3. **Deploy the functions** with the Supabase CLI:
   ```bash
   supabase link --project-ref <your-project-ref>
   supabase secrets set ANTHROPIC_API_KEY=<key>
   supabase functions deploy run-gate
   supabase functions deploy make-check
   ```
4. **Point the web app at Supabase.** In `web/config.js` set `BACKEND: "supabase"` and fill in `SUPABASE_URL` and `SUPABASE_ANON_KEY` (Project settings > API). The anon key is meant to be public. Never put the service-role key or the Claude key in the web folder.
5. **Host the `web/` folder** on any static host (Netlify, Vercel, Cloudflare Pages). There is no build step; publish directory is `web`.

## Push this code to GitHub

```bash
git init
git add .
git commit -m "Client ka Vakil: deliverable QA gate"
git branch -M main
git remote add origin https://github.com/ajaypalsingh24/perfomeIQ.git
git push -u origin main
```

`.gitignore` already keeps `.env` and `data/` out of the repository. Check `git status` before the first commit to confirm neither is listed.

## Security notes

- Passwords are hashed with scrypt and a per-user salt (local server) or handled by Supabase Auth (hosted).
- The page reader refuses private and local addresses, including after redirects. It does not defend against DNS rebinding; if you host this publicly, put an egress allowlist or proxy in front of it.
- Text read from web pages is passed to the AI as data, with an instruction not to follow anything written in it. Treat AI verdicts as a reviewer's opinion: a person still resolves each open row.
- Client data in a sheet is sent to the Claude API when AI checks run. Check your client agreements before using real sheets.
- Hosted version: every signed-in user can read and write everything (one workspace). There are no per-client permissions yet.

## Known limits and next steps

- Pages that build their content with JavaScript return little HTML. The gate marks these "may render with JavaScript" and the AI answers "unsure" instead of guessing. A headless browser would fix this.
- Search Console and GA4 are not connected by API. Sessions come from the sheet or from an uploaded Search Console export.
- 40 rows per run, read 6 at a time.
- Decks and PDFs are not read yet; only sheets.
- No password reset screen in the local version.

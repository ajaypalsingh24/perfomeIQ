# PerformIQ

PerformIQ checks a deliverable before it reaches the client: it reads the file, runs the checklist
for whatever kind of file it is, and says what to fix.

## Setting a project up

A client used to come into being sideways, the first time somebody typed a name on the Check a file
page, with nothing attached to it. The decisions that belong at the start — what the brand is, what
the tool may reach for it, whose Google account reads its Search Console — then had to be found on
another page later, which mostly meant never.

"Set up a new project" on the Clients page asks them once: name, website, market, brand terms, then
the data sources for that client and, if nobody has connected Google yet, the button to do it. While
a project is being set up that is the whole page, so there is never one set of switches for the draft
and another for the client below it. The switches made before the project exists are saved with it.

## Handing it to the next person

Three sign-offs were already there — the person who made the file, a second person who checks the
SEO work and the data, and the owner who approves it for the client — and a file is not ready to
send until all three have signed. What was missing was the handover between them: somebody finished
their part and then told the next person on Teams, or forgot to.

The next two people are now named on the client, and once a sign-off is done the mail that moves the
file along is written for the one who follows: which file, for whom, the score, and what is still
open. It opens in the sender's own mail client rather than being sent by the tool, so it comes from a
colleague, lands in the thread the team already uses, and takes a line of context before it goes. The
button appears only when it is actually somebody's turn, and says plainly when nobody is named yet.

## The standard, not only the format

Until now the tool checked the shape of a deliverable: fields present, pages reachable, figures
honest. It could not say whether the work was what the client was promised, because nothing told it
what that was. Three boxes on the client do.

**Owed every month** is the promise, one line each — "Content strategy 10", "Backlinks — 20". The
client page counts the month off against it and the dashboard opens with who is short. Behind is not
the same as short: five of twenty is on track in the first week and behind in the last, so being
behind is only said once enough of the month has gone.

**Every deliverable must contain** is read literally. Each line is looked for in the file, so a
missing Quick Answer or FAQ section is a Major problem rather than something a reader has to notice.

**The standard for this client** goes to the AI with every file of theirs, alongside the work, so it
checks the deliverable against what good looks like here rather than against nothing. It is usually
already written, as a strategy doc nobody opens while writing, so a Google Doc or Slides link can be
read straight into the box. The words are copied in, not linked: later edits to the document do not
follow, which is the point — the standard a file was checked against stays what it was.

Beside them, **words never to use** and **competitors** are found by reading: a banned word is Major,
a rival named is Verify, and a competitor analysis is left alone because naming them is its job.

## The client, in one place

Three tools shared a login and nothing else: one knew the files, one the months, one the invoices,
and none of them knew the client. The Clients page now opens with the brand itself — website,
market, what they sell, brand terms, competitors — and the account beside it: who manages it, the
finance contact, the payment terms, the currency. Above both, four numbers that say where this client
stands today across all three.

Brand terms earn their place twice. The AI reads them on every check for this client, and the Search
Console check uses them to split branded searches from the rest — the one thing it could not verify
before, because a split it guessed would have been its own mistake rather than the team's. Write the
terms down and both halves are checked against Google as well as the whole; leave them blank and the
tool goes on saying nothing about either.

## Checking a report's figures against Search Console

A performance or KPI report states what the client earned last period. Nobody re-reads those numbers
once they are typed, and a wrong date range or a stale pull looks exactly like a good month. With the
Search Console switch on for a client, the tool reads the real figures for the same days, on that
client's own property, and compares every clicks, impressions, CTR and average-position figure it
found. A figure more than a few per cent out is named with both numbers side by side.

It runs only when it can read an unmistakable period out of the sheet: a whole named month
(`September 2026`, `Sep-26`), or two dates with a separator no date contains (`1 Sep 2026 - 30 Sep
2026`, `2026-12-01 to 2026-12-07`, `1 - 30 Sep 2026`). A guessed period would be worse than no check
at all, so anything else is left alone and nothing is said. Periods across the columns and a single
period for a whole tab both work.

Three limits are deliberate. The last three days are never judged, because Search Console's own
figures for them still move. Only the overall figure is compared, not branded or non-branded, because
the tool does not know the team's brand regex and a mismatch there would be the tool's fault. And a
row that is a filtered pull the tool cannot see — one country, one folder — will read as a mismatch,
so the fix text says to label such a row in the sheet.

What needs no outside data at all: branded plus non-branded has to add up to the stated total. When
it does not, one of the three pulls came from different days or a different filter, and the tool says
so without spending a call.

## Where the switches live

The same switches appear in two places, and they are one setting, not two: on the Clients page, and
on the Check a file page just above the run button. The second is where the decision is actually
made — the person has the file in front of them and knows whether this run needs Ahrefs or Search
Console at all — so the choice belongs there, not on another page they have to remember to visit.

Each row carries its own state, so a row never looks live when it is not: On, Off, Connect Google
first, or Not built yet. A source that cannot work yet is shown switched off and cannot be clicked,
with the reason on the row. A switch set for a client who has no record yet is kept and saved with
that client when the run finishes.

## Data sources, one switch per client

Everything past opening the client's own live pages costs money per call, and a call on the wrong
client is money gone and nothing learnt. So each client carries its own set of switches, on the
Clients page: live pages, DataForSEO, Ahrefs, Search Console, Google Analytics. Every paid one is off
until someone turns it on.

A source is used only when it is on for that client **and** the file actually holds something it can
check. Nothing runs by itself, and turning a source off means the tool never calls it for that client.

The switches live in a `sources` column on the clients table. A workspace made before this existed
needs one line, once, in Supabase:

```sql
alter table public.clients add column if not exists sources jsonb;
```

The tool says so itself if the column is missing.

## Client names

A client typed two ways ("go stop" and "goSTOPS") would split its history. The client field corrects letter case by itself, suggests the existing client when a name is nearly the same, and the Clients page can merge one client into another.

### What it does not do yet

It reads Google Sheets, Docs and Slides, Excel, Word (.docx), PowerPoint (.pptx) and PDF files, web pages and pasted text. It does not read scanned PDFs that are only pictures, does not recalculate formulas, and is not connected to Search Console or GA4 by API, so it cannot confirm that a reported number is the real one. Those parts of the QC checklist are ticked by people.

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

Without a key the gate still reads live pages, settles the flags it can from page facts, and runs the rule checks. The AI checks show as "Verification required".

```bash
cp .env.example .env
# open .env and set ANTHROPIC_API_KEY=...   (from console.anthropic.com)
npm start
```

The model defaults to `claude-sonnet-5-5`. Set `ANTHROPIC_MODEL` in `.env` to change it.

### Try it

1. Go to **Check a deliverable** and enter the client name.
2. Paste a Google Sheets, Google Docs or web page link and press **Open it**. Google files must be shared as "Anyone with the link can view", and so must the documents a sheet links to. Or upload an Excel, Word, PowerPoint, CSV or text file, or paste rows or text. A Drive link to an uploaded Excel, Word or PowerPoint file works too. The tool shows what it understood the file to be; press **Run the QC**.

For a QC sheet of flags (columns **URL** and **Flag**; optional **Recommendation**, **Page evidence**, **Sessions**; `public/sample-sheet.csv` shows the format), the steps continue:

3. If the sheet has paths like `/blog/post` instead of full URLs, the tool asks which website they are on.
4. Optional: add a Search Console pages export to fill sessions from clicks.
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
public/                  the app (plain HTML, CSS and JavaScript; no build step)
  api.js                 data layer with the two backends (local server, Supabase)
  app.js                 screens and logic
server/local.mjs         local server: sign-up/sign-in, data, live page reading, AI calls
api/                     Vercel functions: config, run-gate, qc, make-check, fetch-sheet
lib/vercel.js            helpers for the Vercel functions
supabase/
  schema.sql             tables and row-level security for the hosted version
  seed_demo.sql          optional fictional demo data
  functions/_shared/     gate logic shared by the local server, Vercel and Supabase functions
  functions/run-gate/    Supabase edge function (only needed without Vercel)
  functions/make-check/  Supabase edge function (only needed without Vercel)
  functions/fetch-sheet/ Supabase edge function (only needed without Vercel)
  functions/qc/          Supabase edge function (only needed without Vercel)
test/gate.test.mjs       offline test
```

The web app asks `/api/config` which backend to use, so the same code runs on localhost and on Vercel with no file edits.

## Deploy on Vercel (with Supabase as the database)

Vercel runs the web app and the functions. It has no disk to keep data on, so accounts and history live in a Supabase project.

> The functions are covered by the offline tests. The full path (Supabase sign-up, tables, a live Vercel deploy) has not been run end to end yet; check it on first deploy.

**1. Database and login (Supabase)**

1. Create a project at supabase.com.
2. Open the SQL editor and run `supabase/schema.sql`. Optionally run `supabase/seed_demo.sql` for fictional demo data.
3. Authentication settings: decide whether new users must confirm their email. For a demo, turning confirmation off lets people sign in straight after sign-up.
4. Project settings > API: copy the **Project URL** and the **anon public** key.

**2. Web app and functions (Vercel)**

1. At vercel.com choose Add New > Project and import this GitHub repository. Framework preset: **Other**. Leave build and output settings empty.
2. Add environment variables:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | the Project URL from Supabase |
   | `SUPABASE_ANON_KEY` | the anon public key from Supabase |
   | `ANTHROPIC_API_KEY` | your Claude API key (optional; without it AI checks are skipped) |
   | `ANTHROPIC_MODEL` | optional; defaults to `claude-sonnet-5-5` |

3. Deploy. Vercel gives you an `https://...vercel.app` address.

**3. Connect the two**

In Supabase, Authentication > URL configuration, set the Site URL to your Vercel address so confirmation emails link back to the app.

**4. Check it**

- `https://<your-app>.vercel.app/api/config` should return JSON with `"BACKEND":"supabase"`. An error there names the missing variable.
- Create an account, load the sample rows on **Run the gate**, and run it.

Never add the Supabase **service-role** key anywhere in this project. It is not needed.

To limit sign-up to your company, use the commented block at the end of `schema.sql`.

## Other ways to host

**The local server as it is** (Render, Railway, Fly.io, a VPS): start command `npm start`, set `ANTHROPIC_API_KEY` and `ALLOWED_EMAIL_DOMAIN`, and mount a persistent disk at `data/`. Without a disk, accounts and history are lost on every restart. On Render and Railway the server listens publicly on its own; elsewhere set `HOST=0.0.0.0`. Use HTTPS.

**Static host plus Supabase edge functions** (no Vercel): deploy `supabase/functions/run-gate` and `make-check` with the Supabase CLI, set the `ANTHROPIC_API_KEY` secret there, fill in `public/config.js` with `BACKEND: "supabase"` and the two Supabase values, and host the `public/` folder.

## Push this code to GitHub

```bash
git init
git add .
git commit -m "PerformIQ: deliverable QA gate"
git branch -M main
git remote add origin https://github.com/ajaypalsingh24/perfomeIQ.git
git push -u origin main
```

`.gitignore` already keeps `.env` and `data/` out of the repository. Check `git status` before the first commit to confirm neither is listed.

## Client notes (one-time database update for older workspaces)

Client notes need a `profile` column on the `clients` table. `schema.sql` now creates it. If your Supabase project was set up before this, run this once in the SQL editor:

```sql
alter table public.clients add column if not exists profile text;
```

## Password reset (hosted version)

"Forgot your password?" sends a Supabase reset email. For the link in that email to come back to the app, set Authentication > URL configuration > Site URL to your app's address.

## Security notes

- Passwords are hashed with scrypt and a per-user salt (local server) or handled by Supabase Auth (hosted).
- The page reader refuses private and local addresses, including after redirects. It does not defend against DNS rebinding; if you host this publicly, put an egress allowlist or proxy in front of it.
- A Google link is only readable when the file is shared by link, which means anyone holding the link can open it. For confidential client sheets, upload the file instead.
- Text read from web pages is passed to the AI as data, with an instruction not to follow anything written in it. Treat AI verdicts as a reviewer's opinion: a person still resolves each open row.
- Client data in a sheet is sent to the Claude API when AI checks run. Check your client agreements before using real sheets.
- Hosted versions: every signed-in user can read and write everything (one workspace). There are no per-client permissions yet.

## Looking at the pages: design and branding

For a PDF, and for a Google Doc or Slides link (through Google's own PDF copy of it), the QC also looks
at the pages the way the client will see them. Up to eight pages (the first, the last and evenly
between) are drawn in the browser and sent to the AI as pictures, which reports what reading the text
cannot catch: a missing or wrong logo, text cut off or overlapping, a chart without labels, placeholders,
mixed fonts. These come under check X12, marked AI, and only for a page that was shown. It runs only
when the AI checks are on. Word and PowerPoint files are not drawn: export them to PDF to have the
design checked.

## Alerts in the team channel

Paste a Slack, Microsoft Teams or Google Chat incoming-webhook address into **Team channel for alerts**
on the client's page, and press **Send a test message**. From then on the tool posts there when a file is
blocked by a critical problem, when a sign-off is done and it is the next person's turn (by name, if the
client has one), and when the third sign-off approves the file. The message is sent by the server, and
only to those services' own webhook addresses. The address is never sent to the AI.

## A link for the client

Once a report has no critical, major or to-verify point open, **Share with client** makes a read-only
page the client can open without signing in: the file, the score, what was checked, how many problems
were fixed before it went out, and the three sign-offs. The findings themselves are not on it.

Nothing is stored for this. The summary travels inside the link and is signed by the server
(HMAC-SHA-256), so the page shows only a summary this tool made, unchanged; an edited link is refused.
A link works for 90 days. The signing secret is `SHARE_SECRET` when set, otherwise it is derived from
`ANTHROPIC_API_KEY`; changing either one ends every link made before. On Vercel the page lives at
`/s/<token>`. The Supabase-functions-only setup does not serve this page.

## Known limits and next steps

- Pages that build their content with JavaScript return little HTML. Such a page is first read from the data it is built from (Next.js and similar sites send the article inside the page as JSON), which needs nothing set up. Where that is not enough and a browser is available, it is opened in a real browser and read after it is built: set `CHROME_PATH` on your own computer, or `RENDER_PAGES=on` on Vercel (see `lib/render.js`). The browser goes only to public addresses, loads no pictures, video or fonts, and renders two pages at a time. Without either, such pages are marked "may render with JavaScript" and the AI answers "unsure" instead of guessing.
- Search Console and GA4 are not connected by API. Sessions come from the sheet or from an uploaded Search Console export.
- 40 rows per run, read 6 at a time. Rows that link to documents: 20 per run, one document at a time. Long documents: the first 14 parts.
- PDF files are read in the browser with pdf.js (first 80 pages). Scanned PDFs have no text to read: open them in Google Docs, which reads the text from the images, and use that link.
- Layouts it understands without being told: one item spread over several rows (title on the first row, more keywords under it), "Link" text with the address behind it, links to another tab of the same workbook, and a link that jumps to one heading of a long Google Doc that holds many blogs (only that blog is read).
- A file stored in Drive (not a Google Doc or Sheet) can be loaded as the main sheet, but cannot be opened when a row links to it.
- Rows are reviewed one batch at a time, so the AI can miss a mismatch between two rows far apart. Totals are the exception: every row labelled Total, Subtotal or Grand total is summed again by code from the rows it covers (check X11), in every tab, however long the sheet is.
- No password reset screen in the local version.


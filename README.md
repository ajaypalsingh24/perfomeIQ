# Ops37

Two things the agency runs on, behind one login.

**PerformIQ** checks a deliverable before it reaches the client.
**Billing** catches the money that never follows the work out of the door.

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

## Billing

Three things slip, every month, and none of them is hard to see once it is written beside the client:
finance is never told a client went live, a month is delivered and no invoice is raised, an invoice is
raised and never sent. The page shows one row per client per month and names each of those the day it
goes past its own waiting time — seven days from onboarding, three from the month closing, five to
raise, two to send.

"Delivered" fills itself: when files for that client passed QC inside the month, the tool already
knows the work went out, and says so rather than asking. Everything else is marked by the person who
did it, and keeps their name and the date. Nothing is inferred and nothing is guessed: a month still
running is never judged, and a run that did not clear QC is not a delivery.

The billing table arrives with the schema; a workspace made before it needs `supabase/schema.sql` run
again, and the page carries the SQL under "Set up billing".

# PerformIQ

A deliverable QA gate for agencies. It works in two ways, and picks the right one by itself.

**Any deliverable, in your own layout.** Paste the link to a blog list, a content strategy, a meta tags sheet, an audit, a report or a single Google Doc. No template or fixed column names. The tool:

1. reads the file and works out what it is and what each column or part holds,
2. opens what each row links to: the written content, the brief it must follow, the live page,
3. checks every row or part for brand and client details, facts and numbers, SEO correctness, whether the brief was followed, risky or generic recommendations, missing parts and language,
4. adds checks decided by code, not opinion: every link opens, target keywords are used, no placeholder text, word count matches the brief, title and description lengths,
5. lists remarks per row or part, each with a severity, where it is, what is wrong and what to do, ready to copy or download as CSV.

**A whole workbook.** Upload an Excel file with several tabs (or press "Check every tab of this sheet" on a Google Sheet). The tool sorts the tabs into trackers, content strategies and idea lists, and gives one list of findings, worst first, each with its tab and row: meta title and description lengths, a published link that goes to a different blog, a full link pasted into a URL, messy or inconsistent URLs, duplicates, spelling mistakes repeated across strategies, and the brand name written more than one way. Each published page is opened and compared with the sheet (title, meta description, noindex, canonical, H1, pages that do not open), so a check marked TRUE in the sheet is tested against the site. The AI then reads every tracker row for a wrong place, topic or brand detail, and every strategy tab for problems in its outline.

**The reviewer's read.** When a run finishes, the AI reads the file once more as the client and writes three lines at the top of the report: where the work stands, the one habit behind most of the findings, and the one process change that would prevent them. The client's likely questions are listed under it. A workbook also gets a QC score (the share of blogs and tabs with no critical or major finding) and a decision.

**After the QC.** On any report: "What will the client ask?" has an AI read the file as a sceptical client and list the questions it would send back, each with the answer to have ready and the change that removes the question. "Download corrected Excel" writes the fixes into a copy of the workbook (spelling, brand name, and AI-corrected tracker cells) and adds tabs listing every change, what is still to fix by hand, and the client questions; formulas and links are kept, colours and bold are not. A Word, Google Doc or pasted document gets "Download corrected Word file". The report itself downloads as Excel, CSV or PDF (through the print dialog).

**A QC sheet of flags.** When the sheet has a URL column and a Flag column, the gate checks whether each flag your team raised is true:

1. fetches the sheet from Google Sheets or Drive (or takes an upload or pasted rows),
2. opens every live URL in it and reads the title, meta description, headings, word count, links and images,
3. settles common flags from facts on the live page, with no AI: missing meta description, H1, title or canonical, word count, image alt text, a FAQ heading, noindex, an outdated year in the title, a URL said to be 404,
4. runs the rest of the check library on every row: fixed rules (traffic at risk, duplicate rows, redirects, missing evidence) plus AI checks that review as the client's toughest stakeholder,
5. produces a QC report: a score out of 100, issues by severity (Critical, Major, Minor), a decision, and for every row the problem, what the client will ask and what to do,
6. blocks the deliverable until wrong flags are removed and open rows are resolved,
7. takes three sign-offs (L1 self QC, L2 technical and data QC, L3 final business QC) and tracks the agency's 103-item QC checklist, ticking the items it can verify by itself,
8. saves the run, so each client has a pass/fail history and repeat problems are raised as process failures.

When a client catches an error the gate missed, you add it as a new check and it runs on every future deliverable. Each client can have notes that the AI checks read on every run.

## The report, the same for every kind of file

- **The decision.** Blocked (a critical problem is open), Needs revision (a major problem is open, or a point needs a person to check), Ready for sign-off, or Approved (three people signed). The Dashboard and the Clients page show the same words.
- **The score and the counts.** A score out of 100, tiles for critical, major, to verify and minor, and how much of the file is clean. A tile filters the list.
- **Checks that failed most**, and **check by check**: when the same file (same client, same name) is checked again, the report shows how many problems each check found.
- **Fix these first**: the five most serious problems. Each problem can be marked resolved by itself.
- **Sign-off**: Self QC, Technical and data QC, Final business QC. The second has to be a different person from the first. Names and dates are saved with the report.
- **PDF report**: one click. It is built in the browser with pdfmake (`public/vendor/pdfmake.min.js` and `vfs_fonts.js`, MIT licence), loaded only when the button is pressed. Its font draws Latin, Greek and Cyrillic text and the rupee sign. A report with other scripts opens the print window instead.

Counts for the Dashboard are stored inside the run's `fails` column under keys that start with `_` (`_f` found, `_c` critical, `_m` major, `_n` minor, `_v` to verify, `_s` sign-offs), so no database change is needed.

## Checks that ask whether the work will rank

Beside the checklists, every file is put through five checks that look past whether the sheet is filled in.

- **A keyword is given to one page only.** The tool keeps every keyword-to-page pairing it has seen for a
  client. When a new strategy, keyword sheet or meta-tag sheet hands a keyword to a page, and an earlier
  file for that client already gave it to a different page, it says so, names the file and the date. Two
  of a client's own pages written for one search take turns ranking and nobody notices for months.
- **Every page named in the file opens.** Each address on the client's own site is fetched: a 404, or a
  redirect to a different address, is a problem before anyone writes for it.
- **The page can be indexed.** A page set to noindex cannot rank, so work planned for it is wasted.
- **The page's canonical points at itself.** A canonical naming another page has the same effect.
- **Schema is valid and complete.** Every JSON-LD block in the file is parsed. Invalid JSON, a missing
  @type or @context, or a type missing the properties Google asks for, are all reported with the row.

Written content and content strategies also carry AEO checks (does the opening answer the question in
40 to 60 words, are three headings real questions, is there a fact an answer engine can quote, are the
brand's own facts in plain sentences). When the text is about money or health, three more are added:
every claim names its source, nothing promises what the client cannot keep, and the reader is told who
wrote it and when.

## A checklist for each kind of deliverable

The tool keeps a named checklist for every kind of file the team sends a client, built from the
agency's own documents: a technical audit, keyword research, meta tags, a content strategy, written
content, a KPI report, a root cause analysis, a competitor analysis, a weekly or monthly KPI tracker,
a task or delivery tracker, a content tracker, and an off-page, Reddit or PR sheet. Every checklist
is on the Checklist page, so anyone can read what the tool is going to look for before they run it.

The tool reads the file and picks the checklist that fits. A workbook is different: a Master SEP
holds a task tracker, a KPI grid, a content tracker and an off-page sheet in one file, so **each tab
is matched to its own checklist**, by the tab's name first and its rows second. Tabs that are
background rather than a deliverable, such as Brand Info or NAP Details, get the usual checks only.

The picker above the Run button overrides all of it: pick a kind there and every tab is judged by
that one checklist.


## A workbook that is not a blog tracker

A technical audit, a keyword sheet, a crawl export: these have no blog tracker and no content strategies. The tool says so ("A workbook of 25 tabs, with no blog tracker in it"), and every tab is sent to the AI whole, one unit per tab, with a brief guessed from the tabs themselves (technical audit, keyword research, performance report, schema, link building or meta tags). A tab that looks like a tracker but holds no blog rows is treated as an ordinary tab. Before this, such a workbook got the fixed rules only — spelling, brand name, URLs and duplicates — and the report said "The AI review did not run".

## The corrected file

After a check, **Download corrected Excel** gives back the team's own file, not a rebuilt copy.
The file is opened as a zip, only the cells that change are rewritten, and every other byte is put
back as it came — so screenshots, colours, charts, merged cells, formulas and the tabs nobody
touched all survive. A rebuild through a spreadsheet library drops all of that, which is why the
tool no longer does one.

What gets corrected:

- spelling and the brand name, written one way, in every tab
- tracker rows the AI flagged: the meta title, meta description or URL cell is rewritten
- on any other kind of tab, the AI is shown that tab's own cells with their grid references and the
  QC remarks, and it says which cell to change and what to change it to

Two tabs are added at the end: **QC changes**, one row per cell with before, after and why, and
**Still to fix by hand**, every problem the AI could not fix on its own, with the step to take. If
the client sent questions, those come as a third tab. Nothing is invented: a problem that needs a
fact, a number or a link the tool does not have is left for a person.

## Search Console, read as the person

The team does not own most of the client properties they work on; an owner granted them access. Only
an owner can add a service account to a property, so a service account would reach almost none of
them. What does reach them is the person's own Google account.

So each person connects once, on the Clients page, and the tool reads Search Console as them: only
the properties that account can already open, and nothing else. A refresh token opens someone's Google
account, so unlike every other table here `google_tokens` is private to its owner — a teammate cannot
read it. Disconnecting removes it.

Setting it up needs, once, in Google Cloud: the Search Console API enabled, an OAuth consent screen
(Internal, for a Workspace organization), and a Web application client whose redirect URI is
`https://<your deployment>/api/google-callback`. Its client ID and secret go in the Vercel project as
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Nothing works until they are set, and the tool says so.

The table arrives with the schema; a workspace made before it needs `supabase/schema.sql` run again.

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

It reads Google Sheets, Docs and Slides, Excel, Word (.docx) and PowerPoint (.pptx) files, web pages and pasted text. It does not read PDF files, does not look at logos, fonts or layout, does not recalculate formulas, and is not connected to Search Console or GA4 by API, so it cannot confirm that a reported number is the real one. Those parts of the QC checklist are ticked by people.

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

## Known limits and next steps

- Pages that build their content with JavaScript return little HTML. The gate marks these "may render with JavaScript" and the AI answers "unsure" instead of guessing. A headless browser would fix this.
- Search Console and GA4 are not connected by API. Sessions come from the sheet or from an uploaded Search Console export.
- 40 rows per run, read 6 at a time. Rows that link to documents: 20 per run, one document at a time. Long documents: the first 14 parts.
- PDF files are not read yet. Open them in Google Docs and use that link.
- Layouts it understands without being told: one item spread over several rows (title on the first row, more keywords under it), "Link" text with the address behind it, links to another tab of the same workbook, and a link that jumps to one heading of a long Google Doc that holds many blogs (only that blog is read).
- A file stored in Drive (not a Google Doc or Sheet) can be loaded as the main sheet, but cannot be opened when a row links to it.
- Rows are reviewed one batch at a time, so a mismatch between two rows far apart (a total that does not add up across the sheet) can be missed.
- No password reset screen in the local version.


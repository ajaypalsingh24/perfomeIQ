#!/usr/bin/env python3
"""Builds the GARUD website (public/*.html, sitemap.xml, robots.txt) from one header, one footer and
the page bodies below. Run it after editing: python3 scripts/build-site.py. The app itself is public/app.html."""
import json, os, datetime

ROOT = os.path.join(os.path.dirname(__file__), "..", "public")
BASE = "https://perfomeiq.vercel.app"
TODAY = datetime.date.today().isoformat()
NAV = [("product", "Product"), ("how-it-works", "How it works"), ("security", "Security"), ("about", "About")]
DEMO, SIGNIN = "/app?demo", "/app"

def head(slug, title, desc):
    url = BASE + ("/" if slug == "index" else "/" + slug)
    ld = {"@context": "https://schema.org", "@type": "SoftwareApplication", "name": "GARUD", "applicationCategory": "BusinessApplication",
          "operatingSystem": "Web", "url": BASE + "/", "description": "Quality control, sign-off and billing for SEO agency deliverables."}
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="GARUD"><meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}"><meta property="og:url" content="{url}"><meta property="og:image" content="{BASE}/brand/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f5f6f8">
<link rel="icon" href="/brand/mark.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400..700&family=Geist+Mono:wght@400..600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/site.css">
<script>
/* Sign-in, password-reset and Google links that land on the home page belong to the app. */
(function(){{var h=location.hash;if(/access_token=|type=recovery|error_description=|^#google\\?/.test(h))location.replace("/app"+location.search+h);}})();
</script>
<script type="application/ld+json">{json.dumps(ld)}</script>
</head>
<body class="{'home' if slug == 'index' else ''}">
<a class="skip" href="#main">Skip to the content</a>
<header class="top"><div class="wrap">
  <a class="brand" href="/" aria-label="GARUD home"><img src="/brand/mark.svg" alt="" width="30" height="30"><span class="wm">GARUD</span></a>
  <nav id="nav" aria-label="Main">{"".join(f'<a href="/{s}"{" aria-current=\"page\"" if s == slug else ""}>{n}</a>' for s, n in NAV)}</nav>
  <div class="act"><a class="btn" href="{SIGNIN}" data-signin>Sign in</a><a class="btn primary" href="{DEMO}">Try the live demo</a></div>
  <button class="menu" type="button" aria-expanded="false" aria-controls="nav">Menu</button>
</div></header>
<main id="main">
"""

FOOT = f"""</main>
<footer><div class="wrap">
  <div><a class="brand" href="/"><img src="/brand/mark.svg" alt="" width="30" height="30"><span class="wm">GARUD</span></a>
    <p class="muted" style="max-width:34ch;margin:12px 0 0">Quality control, sign-off and billing for SEO agency deliverables.</p></div>
  <div><h4>Product</h4><ul><li><a href="/product#qc">File checks</a></li><li><a href="/product#reports">Reports and GSC audit</a></li><li><a href="/product#intel">Upsell and Risk Intelligence</a></li><li><a href="/product#board">Deliverables board</a></li><li><a href="/product#billing">Billing</a></li><li><a href="/product#pulse">SEO pulse</a></li><li><a href="/product#health">Client health</a></li></ul></div>
  <div><h4>Learn</h4><ul><li><a href="/how-it-works">How it works</a></li><li><a href="/security">Security</a></li><li><a href="/about">About</a></li></ul></div>
  <div><h4>Get started</h4><ul><li><a href="{DEMO}">Live demo</a></li><li><a href="{SIGNIN}">Sign in</a></li></ul></div>
  <div class="legal"><span>&copy; {datetime.date.today().year} GARUD</span><span>The demo uses fictional clients and numbers.</span></div>
</div></footer>
<script src="/site.js" defer></script>
</body>
</html>
"""

def ring(score, color):
    c = 2 * 3.14159 * 18
    return f'<svg class="ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="5"/><circle cx="22" cy="22" r="18" fill="none" stroke="{color}" stroke-width="5" stroke-linecap="round" class="arc" style="--a:{score/100*c:.1f}" stroke-dasharray="{score/100*c:.1f} {c:.1f}" transform="rotate(-90 22 22)"/><text x="22" y="27" text-anchor="middle" font-size="13" font-weight="700" fill="#fff" font-family="Geist,sans-serif">{score}</text></svg>'

CTA = f"""<section class="ink closing"><div class="wrap">
  <h2>See a month of agency work, checked end to end.</h2>
  <p class="lead" style="margin:16px auto 0">The demo opens a sample month with four fictional clients. It runs in your browser: no sign-up, nothing to install.</p>
  <div class="cta"><a class="btn big" href="{DEMO}" style="background:var(--mark);border-color:var(--mark)">Try the live demo</a><a class="btn big" href="/how-it-works" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.3)">How it works</a></div>
</div></section>"""

HOME = f"""
<section class="hero2"><div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="gridlines" aria-hidden="true"></div><div class="spot" aria-hidden="true"></div><div class="ripple" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="wrap h2in">
    <a class="eyebrow dark" href="/product#intel"><b>New</b> Upsell and Risk Intelligence, backlinks QC and an AI helper on every screen <span aria-hidden="true">&rsaquo;</span></a>
    <h1 aria-label="See everything. Miss nothing."><span class="w" style="--i:0" aria-hidden="true">See</span> <span class="w" style="--i:1" aria-hidden="true">everything.</span> <span class="w grad" style="--i:2" aria-hidden="true">Miss</span> <span class="w grad" style="--i:3" aria-hidden="true">nothing.</span></h1>
    <p class="lead">GARUD is agency intelligence and operations for SEO teams. Nothing leaves your agency unchecked, unsigned or unbilled: it checks every SEO deliverable against the live site, the brief and the brand. It routes the file through three sign-offs and turns signed-off work into invoices, with every client's health on one screen.</p>
    <div class="cta"><a class="btn glow big" href="{DEMO}">Try the live demo</a><a class="btn ghost big" href="/how-it-works">See how it works</a></div>
    <p class="note">A sample month with fictional clients. Runs in your browser, no sign-up.</p>
  </div>
  <div class="wrap stage" aria-label="The GARUD Command Centre screen with a QC finding, a billing line and a traffic alert">
    <div class="window"><div class="scan" aria-hidden="true"></div><div class="wbar"><i></i><i></i><i></i><span>perfomeiq.vercel.app/app#today</span></div>
      <div class="wbody"><aside class="wnav"><b class="wlogo"><img src="/brand/mark.svg" alt="" width="18" height="18">GARUD</b><span class="on">Command Centre</span><span>Clients</span><span>Deliverables</span><span>GARUD Shield</span><span>Billing</span><span>SEO pulse</span></aside>
        <div class="wmain"><div class="whead">Good morning, Meera. <mark>8 things need a person today.</mark></div>
          <div class="wtiles"><div class="dark"><small>Clients at risk</small><b data-count="2">2</b></div><div><small>Files overdue</small><b data-count="2">2</b></div><div><small>Ready to bill</small><b data-count="110000" data-fmt="inr">&#8377;1,10,000</b></div><div><small>Traffic alerts</small><b data-count="1">1</b></div></div>
          <div class="wq"><div style="--i:0"><em class="r">Now</em><b>ABC Technologies</b><span>Blogs 2 of 6 is 4 days overdue</span></div><div style="--i:1"><em class="r">Now</em><b>Global Tech</b><span>Clicks fell 28% week on week</span></div><div style="--i:2"><em class="r">Now</em><b>XYZ Solutions</b><span>Guest post 1 blocked by a critical problem</span></div><div style="--i:3"><em class="y">Today</em><b>ABC Technologies</b><span>Reddit (&#8377;30,000) is ready to bill</span></div></div>
          <div class="wh"><div>{ring(48, "#ff6b5e")}<span>ABC Technologies<br><small>Critical</small></span></div><div>{ring(57, "#ff6b5e")}<span>Global Tech<br><small>High Risk</small></span></div><div>{ring(75, "#ffb020")}<span>XYZ Solutions<br><small>Attention</small></span></div><div>{ring(95, "#2fd07a")}<span>Northwind Retail<br><small>Healthy</small></span></div></div></div></div></div>
    <div class="float f1"><span class="t crit">Critical</span><b>The total is 10 out.</b><span>Rows add up to 1,483 clicks, not 1,493.</span></div>
    <div class="float f2"><span class="t good">Ready to bill</span><b>&#8377;30,000, Reddit</b><span>All 5 posts signed off. Finance has the evidence.</span></div>
    <div class="float f3"><span class="t warn">SEO pulse</span><b>Clicks &minus;28% on the week</b><span>4 pages carry 86% of the drop.</span></div>
  </div>
  <div class="marquee" aria-hidden="true"><div>{"".join(f"<span>{x}</span>" for x in ["Totals add up","Every page opens","Canonical points at itself","Figures match Search Console","No banned words","No competitor named by accident","Schema is valid","Design and branding look right","A keyword is given to one page only","The page can be indexed","Nothing is missing from the brief"]*2)}</div></div>
</section>

<section class="tight stats"><div class="wrap"><div class="statrow">
  <div><b data-count="13">13</b><span>kinds of SEO deliverable, each with its own tests</span></div><div><b data-count="3">3</b><span>sign-offs before a file reaches the client</span></div>
  <div><b data-count="12">12</b><span>provable signals behind every client's health</span></div><div><b data-count="0">0</b><span>invoices, proposals or emails sent without a person</span></div></div></div></section>

<section class="tight" style="padding-top:24px"><div class="wrap">
  <h2>Three ways an agency month goes wrong.</h2>
  <p class="sub">Each one is a gap between tools: the file, the plan and the invoice live in different places, and nobody owns the joins.</p>
  <div class="three">
    <div class="card"><h3>A wrong file reaches the client</h3><p>A total that does not add up, a page that redirects, a competitor named by mistake. The client finds it first.</p>
      <div class="catch"><b>GARUD</b> reads the file the way a tough client would, checks the live pages and blocks it until it is fixed.</div></div>
    <div class="card"><h3>Work is done but never billed</h3><p>The Reddit posts went live on the 12th. The invoice is still not raised on the 28th, because finance was never told.</p>
      <div class="catch"><b>GARUD</b> marks the billing line ready the moment its last file is signed off, and puts it in front of finance until it is raised.</div></div>
    <div class="card"><h3>A traffic drop is heard about from the client</h3><p>Clicks fell 28% in a week. The monthly report would have shown it three weeks too late.</p>
      <div class="catch"><b>GARUD</b> compares the last week with the one before and with last year, and names the pages behind the drop.</div></div>
  </div>
</div></section>

<section class="tight vidhome"><div class="wrap">
  <h2>See it in 30 seconds.</h2>
  <p class="sub">A file checked, a month planned, work billed, search explained and the day ranked, all in one place.</p>
  <figure class="howvid"><video class="autoplay" controls muted loop playsinline preload="none" poster="/media/teaser.jpg" width="1280" height="720" aria-label="GARUD teaser video, 30 seconds, with captions on screen">
    <source src="/media/teaser.mp4" type="video/mp4"></video>
  <figcaption>Captions on screen, no sound. <a href="/how-it-works">Watch the full 81-second walkthrough</a>.</figcaption></figure>
</div></section>

<section class="ink"><div class="wrap">
  <h2>One chain, from the signed scope to the paid invoice.</h2>
  <p class="sub">Every screen reads from the same chain, so a number on one screen is never different on another.</p>
  <ol class="chain">
    <li><h3>Scope</h3><p>The signed SOW is a version. A change is shown line by line and applies only when someone approves it.</p></li>
    <li><h3>Plan</h3><p>Each month's files, owners, deadlines, billing lines and KPI targets come from the approved scope.</p></li>
    <li><h3>Check</h3><p>Each file is checked against the live site, the brief and the brand rules before anyone signs it.</p></li>
    <li><h3>Sign off</h3><p>The maker, a second reviewer and the project owner sign it. Then it goes out with a quality link.</p></li>
    <li><h3>Bill</h3><p>Signed-off work makes its billing line ready. Finance approves the drafted invoice and raises it.</p></li>
  </ol>
  <span class="loop">At month end: contracted vs delivered vs billed, and next month's plan built from the scope in one click.</span>
</div></section>

<section><div class="wrap">
  <h2>Everything an account needs, in one place.</h2>
  <div class="bento">
    <div class="card w4"><h3>File checks that know the deliverable</h3><p>Technical audits, keyword research, meta tags, content strategies, KPI reports, trackers and more: twelve kinds, each with its own tests, plus checks on any file.</p>
      <div class="ui chips"><span class="chip">Totals add up</span><span class="chip">Every page opens</span><span class="chip">Canonical points at itself</span><span class="chip">Figures match Search Console</span><span class="chip">No banned words</span><span class="chip">No competitor named</span><span class="chip">Schema is valid</span><span class="chip">Design and branding look right</span></div></div>
    <div class="card w2"><h3>Client health</h3><p>100, minus fixed points for what can be proven.</p>
      <div class="ui formula">100 <span class="m">&minus;24</span> 2 files overdue<br><span class="m">&minus;10</span> invoice ready 3 days<br><span class="m">&minus;10</span> 2 KPIs below target<br><span class="m">&minus;8</span> a complaint in a client email<br>= <b>48</b>, Critical</div></div>
    <div class="card w3"><h3>Deliverables board</h3><p>Every file this month, from not submitted to sent. A checked file finds its own card.</p>
      <div class="ui cols"><div><b>Not submitted</b><i class="r">Blogs 2 of 6</i><i>Backlinks (25)</i></div><div><b>In QC</b><i>On-page report</i></div><div><b>Sign-off</b><i>Blogs 3 of 4</i></div><div><b>Sent</b><i>Technical audit</i><i>Reddit posts</i></div></div></div>
    <div class="card w3"><h3>Billing that follows the work</h3><p>Monthly retainers and pay-on-delivery lines, each with its evidence.</p>
      <div class="ui rowsui"><div><span>Global Tech, SEO retainer</span><span class="t warn" style="font-size:12px;border-radius:99px;padding:1px 9px">Ready 15 days</span></div><div><span>ABC Technologies, Reddit</span><span class="t iris" style="font-size:12px;border-radius:99px;padding:1px 9px">Draft with finance</span></div><div><span>XYZ Solutions, Retainer</span><span class="t good" style="font-size:12px;border-radius:99px;padding:1px 9px">Raised</span></div></div></div>
    <div class="card w2"><h3>SEO pulse</h3><p>Weekly clicks against last week and last year.</p>
      <div class="ui"><svg class="spark" viewBox="0 0 220 70" aria-hidden="true"><polyline fill="none" stroke="#c7cad3" stroke-width="2" points="0,30 30,26 60,28 90,22 120,24 150,20"/><polyline fill="none" stroke="#c2261d" stroke-width="2.5" points="150,20 185,44 220,52"/><circle cx="220" cy="52" r="4" fill="#c2261d"/></svg><span class="small"><b>&minus;28%</b> on the week, 4 pages carry 86% of it</span></div></div>
    <div class="card w2"><h3>GARUD Command Centre</h3><p>One queue of what needs a person, worst first, each with its owner and source.</p>
      <div class="ui mq" aria-hidden="true"><div><em class="r">Now</em>ABC: 2 files overdue</div><div><em class="r">Now</em>Global Tech: clicks &minus;28%</div><div><em class="y">Today</em>Reddit &#8377;30,000 ready to bill</div></div></div>
    <div class="card w2"><h3>GARUD Intelligence</h3><p>Which clients are at risk? What can we bill now? Answers from your own data, with where they came from.</p>
      <div class="ui aichat" aria-hidden="true"><span class="q"><span>Which clients are at risk?</span></span><span class="a">ABC Technologies, 48 Critical. Global Tech, 57 High Risk.<small>From: health scores</small></span></div></div>
    <div class="card w6"><h3>Reports that argue their case</h3><p>A performance report against targets, and a full Search Console audit with the evidence, the reason and the fix for every finding. PDF with charts, or Excel.</p>
      <div class="ui bars" aria-hidden="true">{"".join(f'<i style="--h:{h}%"></i>' for h in [42,48,45,55,58,52,63,66,61,72,70,64,78,82,76,88])}</div></div>
    <div class="card w3"><h3>Upsell Intelligence</h3><p>Finds what each client could buy next from the scope, the GSC audit, MoM demand and client emails, with the evidence, the value from your rate card and a pipeline from review to won.</p>
      <div class="ui pipe" aria-hidden="true"><div class="lanes"><span>Identified</span><span>Review</span><span>Proposal</span><span>Won</span></div><b class="opp">Backlinks <b class="opp">Backlinks &#8377;40,000/mo</b>#8377;40k/mo</b></div></div>
    <div class="card w3"><h3>Risk Intelligence</h3><p>One health score per client, from Healthy to Critical, with the reason and evidence for every point, and recovery plans with owners and deadlines.</p>
      <div class="ui bandmini" aria-hidden="true"><div class="bandbar"><i></i><i></i><i></i><i></i><b class="mk"></b></div><div class="bl"><span>Healthy</span><span>Attention</span><span>High Risk</span><span>Critical</span></div></div></div>
  </div>
</div></section>

<section class="tight"><div class="wrap">
  <h2>Where it sits next to the tools you already pay for.</h2>
  <p class="sub">Reporting tools show clients their numbers. Project tools track time and margin. Proofing tools route approvals. None of them checks that the deliverable is right, or ties it to the invoice.</p>
  <table class="compare"><thead><tr><th></th><th>Client reporting tools</th><th>Agency project tools</th><th>Review and proofing tools</th><th class="us">GARUD</th></tr></thead><tbody>
    <tr><th>Checks the deliverable itself</th><td class="n">No</td><td class="n">No</td><td class="n">Partly: logos, links</td><td class="y us">Yes: data, live pages, brief, brand, design</td></tr>
    <tr><th>Knows what the client is owed</th><td class="n">No</td><td class="y">Yes</td><td class="n">No</td><td class="y us">Yes, from the approved scope</td></tr>
    <tr><th>Sign-off before sending</th><td class="n">No</td><td class="n">Partly</td><td class="y">Yes</td><td class="y us">Yes, three steps</td></tr>
    <tr><th>Signed-off work unlocks the invoice</th><td class="n">No</td><td class="n">Partly</td><td class="n">No</td><td class="y us">Yes</td></tr>
    <tr><th>Weekly traffic drop with its pages</th><td class="y">Yes</td><td class="n">No</td><td class="n">No</td><td class="y us">Yes</td></tr>
  </tbody></table>
  <p class="small muted" style="margin-top:12px">Keep your rank tracker and Search Console. GARUD reads their numbers; it does not rebuild them.</p>
</div></section>


<section class="tight"><div class="wrap">
  <h2>Why not just paste it into ChatGPT or Claude?</h2>
  <p class="sub">You can, for one file, if you write a good prompt each time. A chat assistant is a strong reviewer. What it is not is the system around the review.</p>
  <div class="versus">
    <div class="card chat"><span class="tag">A chat assistant</span><h3>Reads what you paste, this once</h3><ul>
      <li><b>Starts from zero each time.</b> It does not know this client's scope, brand terms, banned words or what they rejected last month, unless someone pastes it in again.</li>
      <li><b>Answers change with the prompt.</b> Two people asking about the same file can get two different reviews.</li>
      <li><b>Arithmetic is a guess.</b> A model can miss that a total is 10 out, or read the wrong date range in a KPI sheet.</li>
      <li><b>Nothing happens after the answer.</b> No sign-off, no record of who checked what, no invoice, no reminder.</li></ul>
      <p class="foot muted">Good for a second opinion on one document.</p></div>
    <div class="card us"><span class="tag">GARUD</span><h3>Knows the client, and the month</h3><ul>
      <li><b>The same checks, every file.</b> Twelve deliverable types, each with its own tests, plus the client's own rules, run the same way for everyone.</li>
      <li><b>Code where code is right.</b> Totals, live pages, redirects, canonicals, schema and Search Console figures are checked by code, not by a model's reading.</li>
      <li><b>AI where judgement is needed</b>, with the client's standard and history in front of it, and its points marked as AI.</li>
      <li><b>The work moves.</b> Three sign-offs, a client quality link, the billing line it unlocks, the health score, and the team's history of repeat problems.</li></ul>
      <p class="foot">GARUD uses Claude for the judgement calls. The difference is everything around them.</p></div>
  </div>
</div></section>
<section class="tight"><div class="wrap">
  <h2>Questions agencies ask first.</h2>
  <div class="faq">
    <details><summary>Can't ChatGPT or Claude do this already?</summary><p>They can review one file well when you paste it in with a good prompt. They do not remember each client's scope and rules, they do not run the same checks the same way for everyone, they guess at arithmetic, and nothing happens after the answer. GARUD runs fixed checks by code, uses Claude only for the judgement calls with the client's standard in front of it, and carries the file through sign-off, the client link and billing.</p></details>
    <details><summary>Does it replace Ahrefs, Semrush or Search Console?</summary><p>No. It reads Search Console to check the figures in a report and to watch weekly traffic. Rank tracking and backlink data stay in the tools you already use.</p></details>
    <details><summary>Will the AI send anything to a client or raise an invoice?</summary><p>Never. The AI reviews files and drafts. Sending, scope changes and every money step need a person, and the person's name is recorded.</p></details>
    <details><summary>Which files can it check?</summary><p>Google Sheets, Docs and Slides links, Excel and CSV files, Word files and PDFs. It recognises twelve kinds of SEO deliverable and runs the tests that fit each one.</p></details>
    <details><summary>How long does it take to set up a client?</summary><p>A few minutes: the website, the brand terms, what is owed each month and the billing lines. The month plan, billing and health follow from that.</p></details>
    <details><summary>Where is our data kept?</summary><p>In your own Supabase database, readable only by people signed in to your workspace. The <a href="/security">security page</a> has the detail.</p></details>
  </div>
</div></section>
{CTA}
"""

PRODUCT = f"""
<section class="pagehead"><div class="wrap">
  <h1>Every screen, report and insight shares one set of facts.</h1>
  <p class="lead">Each screen answers one question, and every number on it links back to where it came from: the scope, a QC run, a billing line or Search Console.</p>
</div></section>
<div class="wrap">
  <div class="feature" id="qc"><div class="text"><h2>GARUD Shield: check a file</h2><p class="sub">Paste a link or drop a file. GARUD works out what kind of deliverable it is and runs the tests for that kind, plus the client's own rules.</p>
    <ul><li><b>Numbers checked by code.</b> Totals add up, figures match Search Console for the same days, and no metric moves further than it can.</li>
      <li><b>Live pages opened.</b> Every page in the file returns 200, is indexable, has a self-referencing canonical and valid schema.</li>
      <li><b>The client's standard.</b> Brand terms, banned words, competitors, must-have sections and the brief.</li>
      <li><b>A tough reviewer.</b> The AI reads it as the client would and lists the questions they will ask.</li></ul></div>
    <div class="panel"><div class="rowsui"><div><span><span class="t crit" style="font-size:12px;border-radius:99px;padding:1px 9px">Critical</span> Total row says 1,493, rows add to 1,483</span></div><div><span><span class="t warn" style="font-size:12px;border-radius:99px;padding:1px 9px">Major</span> /services/managed-it redirects to /it-services</span></div><div><span><span class="t warn" style="font-size:12px;border-radius:99px;padding:1px 9px">Major</span> Clicks for 1&ndash;30 Nov differ from Search Console by 212</span></div><div><span><span class="t iris" style="font-size:12px;border-radius:99px;padding:1px 9px">Verify</span> The client will ask why /pricing lost 22% of clicks</span></div></div></div></div>

  <div class="feature" id="board"><div class="text"><h2>Deliverables board</h2><p class="sub">The month plan, built from the approved scope: one card per file, with its owner, deadline and billing line.</p>
    <ul><li><b>Moves by itself.</b> A checked file finds its card by name; its QC result and sign-offs move it along.</li><li><b>Nothing is born late.</b> A plan built mid-month spreads its deadlines from three days out.</li><li><b>Late work surfaces itself.</b> Due soon two days before the deadline; overdue goes to the top of the Command Centre, marked urgent after three days.</li></ul></div>
    <div class="panel"><div class="cols"><div><b>Not submitted</b><i class="r">Blogs 2 of 6 &middot; overdue</i><i>Blogs 6 of 6</i></div><div><b>In QC</b><i>Blogs 5 of 6</i><i>On-page report</i></div><div><b>Sign-off</b><i>Blogs 3 of 4 &middot; 1 of 3</i></div><div><b>Sent</b><i>Reddit posts 1&ndash;3</i><i>Technical audit</i></div></div></div></div>

  <div class="feature" id="billing"><div class="text"><h2>Billing</h2><p class="sub">Each service is a billing line: a monthly retainer, or a fee that is due once its files are signed off.</p>
    <ul><li><b>Ready means provably ready.</b> The line carries its evidence: the scope version and each file's QC run and sign-offs.</li><li><b>Money needs a person.</b> The tool drafts; finance approves and raises, and their names are kept.</li><li><b>Month end in one table.</b> Contracted vs delivered vs billed, for every client.</li></ul></div>
    <div class="panel"><div class="rowsui"><div><span>Expected this month</span><b>&#8377;3,50,000</b></div><div><span>Raised</span><b>&#8377;1,75,000</b></div><div><span>Ready, not raised</span><b style="color:var(--warn)">&#8377;1,10,000</b></div><div><span>Not due yet</span><b>&#8377;65,000</b></div></div><p class="small muted" style="margin:10px 0 0">Sample month from the demo.</p></div></div>

  <div class="feature" id="pulse"><div class="text"><h2>SEO pulse</h2><p class="sub">The last 7 full days from Search Console against the 7 before and the same week last year, with KPI targets for each client.</p>
    <ul><li><b>Not fooled by the season.</b> A drop is raised only when clicks fall more than 20% on the week and more than 10% on last year.</li><li><b>Pages, not just a percentage.</b> It names the pages that carry the drop and their share of it.</li><li><b>Honest about cause.</b> It says what changed, not why, until someone has checked.</li></ul></div>
    <div class="panel"><b>Global Tech: clicks down 28% on the week</b><p class="small muted" style="margin:6px 0 0">3,400 &rarr; 2,450. Also &minus;26% on the same week last year. 4 pages carry 86% of the drop.</p><svg class="spark" viewBox="0 0 220 70" aria-hidden="true" style="margin-top:12px"><polyline fill="none" stroke="#c7cad3" stroke-width="2" points="0,30 30,26 60,28 90,22 120,24 150,20"/><polyline fill="none" stroke="#c2261d" stroke-width="2.5" points="150,20 185,44 220,52"/></svg></div></div>

  <div class="feature" id="health"><div class="text"><h2>Client health and the Command Centre</h2><p class="sub">Health is 100 minus fixed points for six things the tool can prove. The Command Centre lists every action those rules raise, worst first.</p>
    <ul><li><b>Explainable.</b> Every point names its source, so a score can be argued with.</li><li><b>One queue per role.</b> Leadership, account managers, SEO leads and finance see their own slice of the same list.</li><li><b>Ask in plain words.</b> &ldquo;What can we bill now?&rdquo; is answered from the data, with its source.</li></ul></div>
    <div class="panel"><div class="formula">100 <span class="m">&minus;15</span> clicks down 28% on the week<br><span class="m">&minus;10</span> retainer ready 15 days, not raised<br><span class="m">&minus;10</span> 2 KPIs below target<br>= <b>57</b>, High Risk</div></div></div>

  <div class="feature" id="reports"><div class="text"><h2>Performance report and GSC audit</h2><p class="sub">Two reports from Search Console, each as a PDF with charts and as an Excel workbook, ready to send.</p>
    <ul><li><b>Performance report.</b> Targets against what happened for overall, branded and non-branded search; the month on month in your own seven-tab format; what moved and what to do next.</li>
      <li><b>GSC audit.</b> Sixteen months of data and Google's URL Inspection of the top pages: CTR gaps, striking distance, cannibalisation, content decay, questions, sitemaps, indexing and canonicals.</li>
      <li><b>Every finding argued.</b> The evidence, why it matters, what to do, the clicks it is worth and the effort, then an action plan for this week, this month and this quarter.</li></ul></div>
    <div class="panel"><div class="rowsui"><div><span><span class="t crit" style="font-size:12px;border-radius:99px;padding:1px 9px">Critical</span> 1 top page is not indexed</span></div><div><span><span class="t warn" style="font-size:12px;border-radius:99px;padding:1px 9px">High</span> 30 queries in striking distance</span></div><div><span><span class="t iris" style="font-size:12px;border-radius:99px;padding:1px 9px">Opportunity</span> 30 page-one queries win too few clicks</span></div><div><span>Search health</span><b>75 / 100</b></div></div></div></div>

  <div class="feature" id="intel"><div class="text"><h2>Upsell and Risk Intelligence</h2><p class="sub">Which clients could buy more, which might leave, and the evidence for both. People decide; GARUD keeps the record.</p>
    <ul><li><b>Upsell Intelligence.</b> Spots content, technical SEO, link building, Reddit and other services a client does not have yet, from striking-distance queries, decaying pages, indexing problems, new demand, competitor notes and what the client asked for in an email. Each comes with the reason, the evidence, a monthly value from your rate card, a priority and the next step.</li>
      <li><b>A pipeline, not a list.</b> Identified, AM review, proposal, negotiation, won or lost with a reason. A won deal becomes a draft scope that still needs approval; GARUD never sends a proposal or changes a scope by itself.</li>
      <li><b>Risk Intelligence.</b> One project health score per client: Healthy, Attention, High Risk or Critical, from missed and late files, blocked work, billing and payments, KPI misses, traffic drops, repeat problems and complaints in client emails. Every point shows its evidence, the owner and the fix.</li>
      <li><b>Recovery plans.</b> Drafted from the reasons, one action each with an owner and a deadline. Overdue actions reach the Command Centre; risk alerts stay inside the team.</li></ul></div>
    <div class="panel"><div class="rowsui"><div><span><span class="t crit" style="font-size:12px;border-radius:99px;padding:1px 9px">Critical</span> ABC Technologies, 48</span><b>no plan yet</b></div><div><span><span class="t warn" style="font-size:12px;border-radius:99px;padding:1px 9px">High Risk</span> Global Tech, 57</span><b>plan 2 of 3</b></div><div><span><span class="t iris" style="font-size:12px;border-radius:99px;padding:1px 9px">Upsell</span> Northwind: Backlinks</span><b>&#8377;40,000 / mo</b></div><div><span><span class="t iris" style="font-size:12px;border-radius:99px;padding:1px 9px">Upsell</span> ABC: Technical audit, asked by email</span><b>&#8377;35,000 / mo</b></div></div></div></div>

  <div class="feature" id="share"><div class="text"><h2>Client link and team alerts</h2><p class="sub">What leaves the agency is proof, not just a file.</p>
    <ul><li><b>A quality link for the client.</b> A read-only page with the checks the file passed and who signed it, signed so it cannot be edited, valid for 90 days.</li><li><b>Alerts where the team talks.</b> Slack, Microsoft Teams or Google Chat: a blocked file, the next person's turn to sign, an invoice ready, a traffic drop.</li></ul></div>
    <div class="panel"><div class="rowsui"><div><span>Self QC, Priya Nair</span><span class="t good" style="font-size:12px;border-radius:99px;padding:1px 9px">Signed</span></div><div><span>Technical and data QC, Rohan Mehta</span><span class="t good" style="font-size:12px;border-radius:99px;padding:1px 9px">Signed</span></div><div><span>Final business QC, Meera Nair</span><span class="t good" style="font-size:12px;border-radius:99px;padding:1px 9px">Signed</span></div></div></div></div>
</div>
{CTA}
"""

RULES = [("A scope version is approved", "Builds each month's plan: every file with an owner and a deadline, every billing line, every KPI target", "Account manager"),
  ("A new scope version is drafted", "Shows the change line by line, in files and fee; applies nothing until approved", "Account manager"),
  ("A file is checked", "Finds its line in the plan and moves it to In QC, Needs fix or In sign-off", "Maker"),
  ("A file is 2 days from its deadline", "Shows it in the Command Centre as due soon", "Maker"),
  ("A deadline passes with no file", "Marks it overdue and takes 12 points off client health", "Maker, project lead"),
  ("A file gets its third sign-off", "Marks it signed off; when every file of a billing line is signed off, the line is ready", "Finance, account manager"),
  ("A billing line is ready", "Puts it on Billing with its evidence; finance drafts, approves and raises the invoice", "Finance; the AM after 3 days, the finance head after 7"),
  ("Search Console shows a drop", "Clicks down over 20% on the week and over 10% on last year, or a top-10 page down over 30%: raises an alert with the pages behind it", "SEO lead, account manager"),
  ("The month ends", "Shows contracted vs delivered vs billed; next month's plan is built from the scope in one click", "Account manager, leadership")]
POINTS = [("Each file overdue", "12", "Month plan"), ("Each file blocked by a critical problem", "15", "QC run"), ("A billing line ready for more than 2 days, not raised", "10", "Billing line"),
  ("Each KPI below its monthly target (overall, branded or non-branded)", "5", "Search Console"), ("An open traffic-drop alert", "15", "Search Console"), ("A repeat problem: the same check failed 3 or more times", "5", "QC history"),
  ("Each file blocked for more than 3 days (on top of the block)", "5", "QC run"), ("Each file delivered after its deadline, up to 3", "3", "Month plan"),
  ("An invoice unpaid past the client's payment terms", "8", "Billing"), ("Clicks or non-branded clicks down 10% or more month on month", "8", "Search Console MoM"),
  ("Each complaint in a client email or call note in the last 60 days, up to 2", "8", "Client notes"), ("The client talks about leaving, pausing or another agency", "20", "Client notes")]

HOW = f"""
<section class="pagehead"><div class="wrap">
  <h1>How GARUD connects the month.</h1>
  <p class="lead">Nine rules do all the connecting. Each one starts from something the tool already sees, so nobody has to remember to update anything.</p>
</div></section>
<section class="tight vidsec"><div class="wrap">
  <figure class="howvid"><video controls muted playsinline preload="none" poster="/media/how-it-works.jpg" width="1280" height="720" aria-label="GARUD walkthrough video, 81 seconds, with captions on screen">
    <source src="/media/how-it-works.mp4" type="video/mp4"></video>
  <figcaption>Watch the whole month in 81 seconds: scope, plan, file check, billing, targets, insights, the GSC audit and the Command Centre. Captions on screen, no sound.</figcaption></figure>
</div></section>
<section class="ink tight"><div class="wrap">
  <ol class="chain" style="margin-top:0">
    <li><h3>Scope</h3><p>Versions, with the change shown and an approval.</p></li><li><h3>Plan</h3><p>Files, owners, deadlines, billing lines, targets.</p></li>
    <li><h3>Check</h3><p>Live pages, data, brief, brand and design.</p></li><li><h3>Sign off</h3><p>Maker, reviewer, project owner.</p></li><li><h3>Bill</h3><p>Ready, drafted, approved, raised, paid.</p></li></ol>
</div></section>
<section class="tight"><div class="wrap">
  <h2>The rules</h2>
  <table class="ptable"><thead><tr><th>When this happens</th><th>GARUD does this</th><th>Who hears about it</th></tr></thead><tbody>
  {"".join(f"<tr><td><b>{a}</b></td><td>{b}</td><td class='muted'>{c}</td></tr>" for a, b, c in RULES)}</tbody></table>
  <p class="small muted" style="margin-top:12px">Three limits never bend: money, scope and anything sent to a client need a person; every alert shows its source; when the AI is unsure, the point goes to a person as &ldquo;Verify&rdquo;.</p>
</div></section>
<section class="tight"><div class="wrap">
  <h2>How client health is scored</h2>
  <p class="sub">Every client gets one project health score. It starts at 100 and loses fixed points for things the tool can prove. 85 and up is Healthy, 70 to 84 Attention, 50 to 69 High Risk, below 50 Critical. It never goes below 0, and every point links to the record it came from.</p>
  <table class="ptable"><thead><tr><th>Signal</th><th>Points</th><th>Where it comes from</th></tr></thead><tbody>
  {"".join(f"<tr><td>{a}</td><td class='pts'>&minus;{b}</td><td class='muted'>{c}</td></tr>" for a, b, c in POINTS)}</tbody></table>
  <div class="split"><div class="card"><h3>ABC Technologies: 48, Critical</h3><p>Two files overdue (&minus;24), a Reddit invoice ready and not raised (&minus;10), two KPIs below target (&minus;10), and an email saying the client is not happy that blogs are late again (&minus;8).</p></div>
    <div class="card"><h3>Global Tech: 57, High Risk</h3><p>Clicks down 28% on the week (&minus;15), a retainer invoice ready for 15 days (&minus;10), two KPIs below target (&minus;10), non-branded clicks down month on month (&minus;8). A recovery plan is in progress.</p></div></div>
  <p class="small muted" style="margin-top:12px">Both examples are from the demo's fictional sample month.</p>
</div></section>
{CTA}
"""

SECURITY = f"""
<section class="pagehead"><div class="wrap">
  <h1>Your clients' work stays yours.</h1>
  <p class="lead">GARUD is built so that the team can see everything it needs and nobody else can see anything.</p>
</div></section>
<div class="wrap"><div class="split" style="margin-top:0">
  <div class="card"><h3>Sign-in for everything</h3><p>Every table in the database has row-level security: only people signed in to your workspace can read or write it. Visitors who are not signed in can reach nothing.</p></div>
  <div class="card"><h3>Read-only Google access</h3><p>Search Console is read with the read-only scope, through each person's own Google account. The tool sees only the properties that person can already open.</p></div>
  <div class="card"><h3>Secrets stay on the server</h3><p>The AI key, the Google client secret and the database service key live in the server's environment. None of them is ever sent to a browser.</p></div>
  <div class="card"><h3>Client links that cannot be edited</h3><p>A quality link is signed: changing a single character breaks it. It shows only a file that is ready or approved, and it expires after 90 days.</p></div>
  <div class="card"><h3>A person on every decision</h3><p>The AI reviews and drafts. Sending to a client, changing scope and every step with money need a named person, and the name is kept with the record.</p></div>
  <div class="card"><h3>QC history that stays</h3><p>QC runs and their sign-offs have no delete policy in the database, so the record of who checked what stays intact.</p></div>
</div></div>
<section class="tight"><div class="wrap prose"><h2>Pages the checker opens</h2><p>To check a deliverable, GARUD opens the public pages named in it. It refuses local and private network addresses, including when a public page redirects into one.</p></div></section>
{CTA}
"""

ABOUT = f"""
<section class="pagehead"><div class="wrap">
  <h1>Built inside an SEO agency, for the gaps between tools.</h1>
  <p class="lead">GARUD started as a QA gate: one place where a deliverable was checked before it went to a client. It grew to cover what happens around the file.</p>
</div></section>
<section class="tight" style="padding-top:0"><div class="wrap prose">
  <h2>Why the name GARUD</h2>
  <p><b>GARUD</b> (<span lang="hi">गरुड़</span>) is the sharp-eyed eagle of Indian legend. The name says what the product is for: see everything that happens in an agency month, and miss nothing before the client does.</p>
  <ul>
    <li><b>GARUD Shield</b> is the QC engine that checks every deliverable before it is sent.</li>
    <li><b>GARUD Command Centre</b> is the dashboard that ranks what needs a person today.</li>
    <li><b>GARUD Intelligence</b> is the assistant that answers questions from your own data.</li>
  </ul>
  <h2>Why it exists</h2>
  <p>An agency month runs on three kinds of tools. Reporting tools show the client their numbers. Project tools track hours and budgets. Proofing tools route approvals. Each one trusts that the file is right, and none of them knows what the client was promised or whether the work was ever billed.</p>
  <p>So the same three things kept happening: a wrong file reached a client, finished work was not invoiced for weeks, and a traffic drop was heard about from the client first. GARUD puts the file, the plan and the invoice on one chain, so each of those is caught by a rule instead of by luck.</p>
  <h2>How it is built</h2>
  <p>A web app with no build step, server functions on Vercel, and a Supabase database with row-level security. Checks that can be done by code are done by code; the AI is used where judgement is needed, and its answers are marked as such.</p>
  <h2>Who built it</h2>
  <p>GARUD is built by Ajaypal Singh Rathore.</p>
</div></section>
{CTA}
"""

PAGES = [("index", "GARUD: See everything. Miss nothing. Agency intelligence and operations for SEO teams", "GARUD checks every SEO deliverable against the live site, the brief and the brand, routes it through three sign-offs and turns signed-off work into invoices.", HOME),
  ("product", "Product: file checks, deliverables, billing, SEO pulse and reports | GARUD", "Every screen, report and insight shares one set of facts: file checks, upsell and risk intelligence, a deliverables board, billing, the SEO pulse, client health, the Command Centre, a performance report and a GSC audit.", PRODUCT),
  ("how-it-works", "How it works: the rules and the health score | GARUD", "Nine rules connect an agency month from the signed scope to the paid invoice. See each rule and how client health is scored.", HOW),
  ("security", "Security | GARUD", "Row-level security, read-only Google access, signed client links and a named person on every decision.", SECURITY),
  ("about", "About | GARUD", "Why GARUD exists: one chain for the file, the plan and the invoice in an SEO agency.", ABOUT)]

for slug, title, desc, body in PAGES:
    open(os.path.join(ROOT, slug + ".html"), "w").write(head(slug, title, desc) + body + FOOT)
open(os.path.join(ROOT, "sitemap.xml"), "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + "".join(f"  <url><loc>{BASE}{'/' if s == 'index' else '/' + s}</loc><lastmod>{TODAY}</lastmod></url>\n" for s, *_ in PAGES) + "</urlset>\n")
open(os.path.join(ROOT, "robots.txt"), "w").write(f"User-agent: *\nDisallow: /app\nDisallow: /api/\nDisallow: /s/\nSitemap: {BASE}/sitemap.xml\n")
print("built", ", ".join(s for s, *_ in PAGES))

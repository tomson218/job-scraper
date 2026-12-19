# Job offers – scraper + panel

Collects job offers from 13 Polish job boards into one local database and shows them in a browser panel.
Everything runs on your own computer (database: `data/offers.db`); nothing is sent anywhere.

> The panel, the code, the scripts and this README are in English (the scraped offers stay in their original language).

## Quick start (Docker)

The app runs in Docker containers.

1. Install **[Docker Desktop](https://www.docker.com/products/docker-desktop/)** and start it.
2. Unpack the folder anywhere, open a terminal in it and run:
   ```
   docker compose up -d --build
   ```
   The first build takes a few minutes (it installs a headless Chromium for the job boards that need a browser).
3. Open the panel at **http://127.0.0.1:8080**. The first time, click **Create one** on the login page and register
   with your e-mail and a password (at least 8 characters). Then click **Fetch new offers**.

Stop the app with `docker compose down`. Your data stays in the `data/` folder. More in [Docker](#docker).

Windows scripts are in the `scripts` folder (each one works from the project folder, wherever it is started from):

| File | What it does |
|---|---|
| `scripts/refresh.bat` | fetches offers without the panel (for Windows Task Scheduler) and checks whether saved offers are still online; log in `data/refresh.log`. It uses a local Python environment (`setup-env.bat`), not Docker |
| `scripts/check-starred.bat` | checks whether your **starred** (favourite) offers are still online and lists the ones that are gone; gone offers leave the starred / interesting lists. Runs in the Docker backend container (the app must be running) |
| `scripts/check-interesting.bat` | the same for offers with the **Interesting** status |
| `scripts/diagnostics.bat` | tests every job board with one search phrase and saves a report to `data/diagnostics.txt`. Runs in the Docker backend container |
| `scripts/in-docker.bat` | shared by the three scripts above: runs a backend command in the running backend container |
| `scripts/setup-env.bat` | first-run setup for `refresh.bat` (Python venv, packages, Chromium) |

> **Upgrading from an older version?** All your data now lives in **one folder, `data/`**: the database was renamed
> from `data/oferty.db` to `data/offers.db`, and `config.json` moved from the project root to `data/config.json`.
> Both happen automatically on the first start (statuses, notes, favourites and settings are kept). If the old database
> is locked by another program, the app keeps using the old name and tells you so in the console.

## Screenshots

All screenshots show made-up demo offers and companies, in the dark theme (the panel follows your system's light /
dark setting).

**A quick tour** – the list with the CV match, a job title group, sorting by the best match, what your CV lacks,
starring, applied offers with their history, interviews, statistics and the market:

![A tour of the panel](screenshots/tour.png)

Regenerate the screenshots and the tour after changing the panel (it builds the frontend, fills a temporary folder with
demo data – never your `data/` – and photographs the panel in a headless Chromium):
`.venv\Scripts\python.exe scripts\readme_media\run.py` (`--help` for single screenshots and a WebM video).

**Create an account / log in** – the only pages open without logging in:

![Creating an account](screenshots/01-register.png)
![Logging in](screenshots/02-login.png)

**The list** – status badges, CV match with the skills it lacks, required English, salary compared with the typical
pay, and a *You rejected this before* badge on a reposted ad:

![The offer list](screenshots/03-offers.png)

**Filters** – working time (full-time / part-time / temporary), English level (A1–A2 / B1–B2 / C1–C2), drive time:

![Working time, English and drive time filters](screenshots/04-filters.png)

**One card per offer** – the same offer on pracuj.pl and justjoin.it is one card with a *+ justjoin.it* badge:

![One card for an offer listed on two boards](screenshots/05-one-card-per-offer.png)

**Check this tab** – checks whether the offers of the current tab are still online (here: only the remote ones):

![Checking the Remote tab](screenshots/06-check-tab.png)

**Starred**, **Interesting** and **Remote** tabs – your favourites, the offers you marked interesting, and remote
offers from Poland:

![The Starred tab](screenshots/07-starred.png)
![The Interesting tab](screenshots/08-interesting.png)
![The Remote tab](screenshots/09-remote.png)

**Selecting many offers** – open them in tabs, move them, star them or add a note to all:

![Bulk actions](screenshots/10-bulk-actions.png)

**Skills filter** – *at least 3 of 8* chosen skills; each offer shows which of them it asks for:

![The skills filter](screenshots/21-skills-filter.png)

**What's missing, on any offer** – hover the CV match badge (your best CV profile when no CV filter is chosen):

![The skills an offer asks for that your CV lacks](screenshots/22-missing-skills.png)

**My sections** – your own named lists: the section bar, an open section and adding the selected offers to a section:

![Named offer sections](screenshots/23-sections.png)

**Job titles of a CV profile** – picked from a searchable dropdown or typed:

![Picking job titles in a CV profile](screenshots/24-cv-job-titles.png)

**Applied offers** – the CV you sent, days without a reply and the follow-up buttons:

![Applied offers](screenshots/11-applied.png)

**History** of an application (the **History** button on an offer):

![History of an application](screenshots/12-history.png)

**Interview calendar** – set the date, and the offer shows a reminder that downloads an `.ics` file:

![Setting the interview date](screenshots/13-interview.png)
![Interview reminders](screenshots/14-interview-reminder.png)

**Statistics** – your pace against new offers (today's goal capped by the new offers, the backlog, per day / week /
month), then replies, interviews and rejections by job board and CV profile:

![Application statistics](screenshots/15-statistics.png)

**Market** – for one role (job title group): the skills to learn first, the skills offers ask for, the ones your CV
lacks, and the typical pay:

![The Market view](screenshots/16-market.png)

**Settings → Automatic rules** – each rule moves matching new offers to a section; the first matching rule wins:

![Automatic rules in Settings](screenshots/17-settings-rules.png)

**On a phone** – the views, the background tasks, the language and the account hide behind a hamburger button
(choosing a view or pressing Esc closes it). The filters fold behind a **Filters** button that shows how many are on.
Nothing runs off the screen: rows of chips (job boards, phrases, skills, job titles…) wrap, and a long row shows two
lines with a **+N more** button; the rows with the region, level, CV match and sorting always show everything. The
tabs are one line you swipe, with arrow buttons on the side that has more, and the open tab is always in view:

<img src="screenshots/18-mobile.png" alt="The offer list on a phone" width="260"> <img src="screenshots/19-mobile-menu.png" alt="The hamburger menu open on a phone" width="260"> <img src="screenshots/20-mobile-filters.png" alt="The filter panel open on a phone: wrapped rows with +N more" width="260">

## Job boards and how they are fetched

| Job board | Method | Notes |
|---|---|---|
| justjoin.it | the JSON the site itself uses | fast, with salary ranges and technologies |
| nofluffjobs | search API | always with salary ranges; falls back to a browser when blocked |
| pracuj.pl | page data (`__NEXT_DATA__`) | has bot protection; falls back to a browser when blocked |
| theprotocol.it | page data / links | falls back to a browser when blocked |
| OLX praca | public OLX API | OLX search is "loose", so only offers with the phrase in the title are kept |
| LinkedIn | public list for logged-out visitors | **never logs in** to your account; LinkedIn rate-limits quickly (HTTP 429) – then it is skipped until the next run |
| Remotive | official API | remote jobs only; the terms allow a few requests a day, so it fetches at most every 6 h and filters locally |
| solid.jobs | browser + links from the list | phrases are filtered locally |
| inhire.io | browser + links from the list | phrases are filtered locally |
| CBOP (oferty.praca.gov.pl) | the portal's public JSON API | the labour offices' database – strong for local and non-IT jobs; the phrase is matched against the job title |
| praca.pl | search result page (HTML) | a large general board, strong outside IT; working time and contract from the tags; only offers with the phrase in the title are kept |
| infopraca.pl | search result page (HTML) | a general board with many labour-office and agency offers; only offers with the phrase in the title are kept |
| aplikuj.pl | the keyword page listed in the site's sitemap | its search is closed to robots, so each phrase reads the newest ~50 offers of its keyword page (`/praca/<phrase>`); only offers with the phrase in the title are kept |
| Jooble | official REST API | a search engine that gathers offers from many boards; needs a free personal API key (get one at jooble.org/api/about) in the `JOOBLE_API_KEY` environment variable or in `sources.jooble.api_key` of `data/config.json` – without a key the board is skipped; the free plan allows about 100 requests a day; only offers with the phrase in the title are kept |
| GoWork.pl | search result page (HTML) | a general board known for company reviews; behind Cloudflare, so when a plain request is refused it opens the page in the browser (set `"headless": false` if it shows a verification screen); only offers with the phrase in the title are kept |

If a job board changes its layout or URLs, its adapter falls back to collecting links to offers.
For solid.jobs and inhire.io you can change the list URLs and the link pattern in **Settings** without touching the code.

## The panel

**Login.** The panel and its API need an account: `/login` and `/register` are the only pages open to guests, and a
guest opening any other address is sent to `/login` and brought back there afterwards. Accounts live in the
`users` table of `data/offers.db` (passwords only as salted hashes). **Log out** is in the header; **Settings → Account**
shows who is logged in and has **Log in with another account** (logs out, opens `/login`, then returns to Settings).

**Language.** The panel speaks English (default) or Polish. Switch with **EN / PL** in the header or with **Panel
language** in **Settings → Account**; the choice is saved to your account and also remembered by the browser, so the
login page opens in it too. Texts that come with the data – job titles, company names, the reasons in the ⚠
requirements badge – stay as they are.

**Every account has its own data.** The scraped offers and the scraping settings (job boards, search phrases, pages,
delays, extra cities, the online check) are shared – one fetch serves everybody. Everything else is per account:

- what you did with an offer – status, star, note, CV sent, interview date, follow-up, which rule changed it, the
  commute (it depends on your home) – table `offer_state`; an account that never touched an offer sees it as "new";
- the application history, the rule log ("Undo rules"), "mark as reviewed";
- your settings – CV profiles (roles, skills), rules, blacklists, job groups, requirements, notifications, home,
  regions, saved views – table `user_settings` (a new account starts from `config.default.json`);
- CV files – `data/users/<account id>/cv/<profile id>/`.

After a fetch the commute, the automatic rules and the e-mail run once for every account, each with its own settings;
the online check looks for the excluding phrases of all accounts.

**Admins and users.** Because the offers are shared, only an **admin** changes them: fetches new offers, runs the
"still online" check (and stops a running job), sets the employer link, and corrects an offer with the pencil button
**Edit offer** (title, company, location, level, salary – monthly pay and regions are computed again, and the next
fetch keeps the correction). A plain **user** never sees those buttons (the API answers `403`) and changes only their
own status, star, note and the rest of the list above. The first account of an install is the admin – an existing
database makes its oldest account the admin when it upgrades – and every later one is a user. Settings → Account
shows your role; an admin gives or takes it with `PATCH /api/admin/users/<id>` (`{"role": "admin"}`, see `/api/docs`).
There is always at least one admin.

Logging in sets two JWTs as **HttpOnly, SameSite=Strict cookies** (JavaScript cannot read them):

- **access token** – 15 minutes, sent with every `/api/` request;
- **refresh token** – 30 days, sent only to `/api/auth/`. When the access token runs out the panel quietly gets a new
  one from `/api/auth/refresh`. Every refresh token works once (a new one comes with each refresh); sending a used one
  again ends every session of the account. Logging out revokes it.

Requests that change something also carry the readable `csrf_access_token` cookie in the `X-CSRF-TOKEN` header
(double-submit CSRF protection). The tokens are signed with the `JOBS_SECRET_KEY` environment variable or, without it,
a key generated once into `data/secret_key` (deleting that file logs everybody out). Serving the panel over HTTPS? Set
`JOBS_COOKIE_SECURE=1` so the cookies are sent only over HTTPS.

The panel has six views (React Router): **Offers** (`/offers/<section>`), **My CVs** (`/cv`), **Requirements**
(`/requirements`), **Market** (`/market`), **Statistics** (`/statistics`)
and **Settings** (`/settings`).

- **Everything is in the address** – the section, filters and page are part of the URL
  (e.g. `/offers/applied?q=python&sources=pracuj&page=2`), so refreshing the page, the browser's *Back* button and
  bookmarks keep exactly what you were looking at. The **Offers** menu item returns to the last list you viewed.
- **Pages** – offers are split into numbered pages (1, 2, 3 …) with **50 / 100 / 150 / 300** offers per page
  (default 150); the page and its size are in the URL too.
- **Sections (tabs)** – *New* (new since you last clicked *Mark all as seen*), *To review* (everything except
  rejected and hidden), *Remote* (remote work possible from Poland – offers located only abroad are left out; the **Hide applied** checkbox,
  on by default, also leaves out offers you already applied to / have an interview for),
  *Starred*, *Interesting*, *Applied*, *Interview*, *Rejected*, *Hidden* and *All*.
- **Job title groups** (*Job titles* chips above the list, e.g. *Magazyn*, *Data / BI*) – click to see only that group,
  **Reject the whole group** moves all its offers (after the current filters) to rejected. Groups are edited in Settings.
- **Status badges** have their own colours: *Interesting* blue, *Applied* green, *Interview* violet, *Rejected* red,
  *Hidden* grey, and starred offers get a gold **★ Starred** badge.
- **Saved views** – **Save view** above the list names the current section and filters; click the name to open it
  again. A view with the same name is replaced. Views are stored in `data/config.json`.
- **Block company** – on an offer: after a confirmation the company goes to the blacklist and its untouched offers move
  to Hidden (**Undo rules** restores them; remove the name in Settings to unblock). The match is by words in the name.
- **What's missing** – every offer has a CV match badge: hover it to see the skills you have and the ones you are
  **missing**. Without a CV filter it shows your best-matching CV profile. With a CV match selected, each offer also
  lists the skills that CV lacks, with a link to **Market**.
- **Skills filter** – pick skills (the chips are the skills of your CV profiles; type any other one), then choose
  **at least N of** them, e.g. *at least 3 of 8*: only offers asking for at least that many of the chosen skills stay.
  An offer's skills come from the board's tags, the title and the offer page. Each matching offer shows which of the
  chosen skills it asks for.
- **My sections** – your own named lists of offers, e.g. *To ask about* or *Remote shortlist*. Select offers and pick
  **Add to section…** in the action bar (or **+ New section…** to name a new one). The *My sections* bar above the list
  opens a section (all its offers, whatever their status), renames or deletes it; **Remove from section** takes the
  selected offers out. Offers show their sections as badges. A section only lists offers: adding, removing or deleting
  a section never changes their status, star or note.
- **Per offer**: ☆ favourite, 👍 interesting, **✓ applied**, ✕ reject, hide, ✎ note (e.g. when you sent your CV, a contact).
- **Apply on the employer's site** – when the offer page links to the employer's own application form (found while
  checking whether the offer is online), the offer gets an **Apply at employer** button. Otherwise there is a
  *search at employer* search link and *add link* to paste the employer's URL yourself (a pasted link is never overwritten).
- **Follow-up** – applied offers with no reply for 14 days (Settings → Follow-up) get a **⏰ N days without a reply** badge
  and a counter on the *Applied* tab; buttons *Sent a reminder* (restarts the counter, dates the note),
  *They replied*,
  *Interview* (moves to *Interview*) and *They declined* (moves to rejected with "declined" in the note).
- **History** – the **History** button on an offer lists what happened and when: statuses, which CV you applied with,
  reminders and replies (**They replied** on an applied offer records an answer without a decision). It includes
  changes made by bulk actions and automatic rules. Offers changed before this was added only show their last status.
- **Pace** (top of **Statistics**) – per day, week or month: new offers (not rejected / hidden), remote ones among
  them, offers you marked interesting, starred and applied to. **Today** shows applied / target: the target is your
  **daily goal** (default 10, saved per account) capped by today's new offers – on a day with only 6 new offers the
  target is 6. It also counts the backlog: interesting offers and starred ones you have not applied to yet. Stars
  given before this was added have no date (only the ones set by rules got theirs from the rules log).
- **Statistics** – how many applications got a reply, an interview or a rejection, and how many are still waiting,
  in total, by job board and by CV profile. A *reply* is any answer: **They replied**, an interview or a rejection.
  Restoring an applied offer takes the application out of the numbers.
- **Interview calendar** – on an applied offer, the calendar button saves the interview date and moves the offer to
  *Interview*. A badge shows how soon it is (today and tomorrow stand out); click it to download an `.ics` file for
  your calendar (one hour, reminders a day and an hour before). If you change the date, download the file again.
- **Reposted ads** – a badge marks an offer whose title, company and place match an earlier one under another link:
  *You applied to this before*, *You rejected this before*, *You hid this before*, or *Reposted ad* when the earlier
  one was gone (expired, or not listed for 14 days). Click it to open the earlier ad. Offers without a company name
  are not compared.
- **Salary insights** – under the salary, an offer says how it compares with the typical pay of its job title group in
  its region (*above* or *below* when it differs by more than 10%, otherwise *typical pay*; hover for the numbers).
  The **Market** view lists the typical pay. It is the median of the middle of the monthly PLN ranges, needs at least
  5 offers (a region with fewer is compared with all Poland), and mixes all levels and contract types.
- **Driving distance from home** (default *Jędrzejów*, Settings → *Commute*) – every offer gets a 🚗 badge with
  the road distance and driving time to its nearest workplace (district or street when the offer gives one, e.g.
  *Grzegórzki, Kraków*), a **Commute: up to N km** filter, **Nearest** sorting and a *commute up to N km* rule condition.
  Places are geocoded with Nominatim and routes computed with OSRM (both OpenStreetMap, public services – offer
  locations and the home coordinates are sent there); results are cached in the database, so each place is asked once.
  Computed automatically after every fetch or with **Compute commute now** in Settings.
- **Keyboard shortcuts** in the list: `j` / `k` next / previous, `s` favourite, `i` interesting, `r` reject, `h` hide,
  `a` applied, `o` open, `x` select.
- **Saved offer text** – when you mark an offer *applied* (or move it to *interview*), the panel reads the offer page
  right away and keeps its text, so you can read it before the interview even after the offer disappears from the job
  board (**Offer text** button on the offer). Offers applied earlier get their text on the next "still online" check.
  The phrase filter also searches the saved texts. (CBOP pages are built in the browser, so their text is not saved.)
- **Apply with the best-matching CV** – every offer has an **Apply** button showing which of your CVs fits it best
  (and its score). It lists all your CVs from the best to the worst match, each with the offer's skills it **has**
  and the ones it is **missing** (shown whatever the CV filter is set to); you can download the CV file and click
  *apply with this CV* – the offer opens in a new tab, gets the *applied* status and remembers which CV you sent
  (badge "CV sent: …", also in the Excel export).
- **A CV tailored to the offer** – in the **Apply** list, the pen button next to a CV opens **Tailor CV**: the offer's
  skills you have (they go first), and the skills it asks for that your profile lacks, each with a checkbox – tick
  only what you really know; nothing unticked ever gets into the CV. Optionally the ticked skills are also added to the
  profile, so the match scores count them from then on. **Download CV (.docx)** gives a Word file you can still edit:
  the offer's position as the headline (without "(k/m)"), a summary naming the skills this offer wants, your
  experience, the rest of your skills, education, languages and the consent clause. It is a template, no AI: the text
  comes only from your profile and your details (see My CVs).
- **Selecting many offers** – checkbox per offer (Shift+click selects a range, Esc clears the selection), or
  **Select all matching the filters**, which selects every matching offer
  on all pages. The selection stays when you switch pages and is cleared when filters change. The action bar then lets you **move them to another section**
  (new / interesting / applied / rejected / hidden), star or unstar them, check whether they are still online,
  **Open** them all in new browser tabs (the selected offers of the current page). Browsers open only one tab per click until you allow pop-ups for the
  panel (icon at the right of the address bar – a one-time setting); until then the rest can be opened with the
  **Open next** button in the message that appears or **Add note** – add a line to their notes (one click for
  *Reviewed*). Existing notes are never overwritten: the text goes at the end, and offers that already contain it
  are skipped. Moving more than 20 offers to *rejected* or *hidden* asks for confirmation.
- **Check this tab** – above the list: checks whether the offers of the current tab and filters (all pages, up to
  2000) are still online, e.g. only the remote offers on the *Remote* tab.
- **Working time** – full-time / part-time / temporary, read from the title, tags and salary text when an offer is
  fetched and from the offer page during the "still online" check (an offer can state several). Shown as a badge,
  filtered with the **Working time** chips (*no info* = not stated). Most boards do not put it in the listing, so it
  fills in as offers are checked.
- **Required English** – every offer gets a badge *EN A1/A2*, *EN B1/B2*, *EN C1/C2* or *EN no info*, read
  from the offer page during the "still online" check (the lowest level the offer accepts, e.g. "B2/C1" → B1/B2).
  Before the first check the badge says *no info* (its tooltip tells the two cases apart).
- **One card per offer** – the same offer (same title and company) on several job boards is one card with a
  "+ board" badge linking the other boards. The card is the first board that listed it; a copy you already acted on
  (status or star) stays as its own card, and when the first copy expires the next one takes over. A copy found more
  than 14 days after the first one is a repost and keeps its own card with the *reposted* badge. Copies of one ad on a single board (e.g. one entry per
  city on justjoin) are collapsed into one offer with a "+N variants" badge.
- **Filters**: job board, phrase, level (junior/mid/senior – from the title or board data), remote, with salary,
  period, contract type (UoP / B2B / mandate / specific-task / internship) with **hide B2B-only**, voivodeship
  (computed from the city / county / region, also English names from LinkedIn) with a **my regions** shortcut,
  **English** level chips (A1–A2 / B1–B2 / C1–C2 / not stated; pick two for a range such as B1–C2), **Drive time:
  up to N min** next to the distance filter, and
  **+ remote from Poland** (off by default – a voivodeship shows only its own offers), maximum level, required experience
  (*up to N years* / *not stated*), remote, hybrid, **No abroad-only** (hide offers located only abroad),
  **Note: reviewed / not reviewed** (offers whose note does / does not contain *Reviewed* – or the older Polish
  *Przejrzane* – in any case).
  Offers in favourites whose required experience is unknown get a **? experience** badge.
  Hourly / daily / yearly salaries are converted to monthly (168 h / 21 days) – hover to see the original.
  Missing city? Add it to `data/config.json`: `"extra_cities": {"Nagłowice": "swietokrzyskie"}`.
- **Still online?** – the **Check if still online** button (and automatically after every fetch) requests each offer's URL;
  404/410, a redirect to a list page or an "offer expired" text → **⚠ probably expired** badge (hidden by default).
  A gone offer also leaves your **Starred** and **Interesting** lists: the star is removed, *Interesting* becomes
  *Rejected*, and a dated line is added to the note (applied offers keep their status). Technologies and required years of experience are saved from the offer page
  along the way, to improve CV matching.
- **CV matching** – score 0–100% for the selected CV profile, or for your best profile when none is selected (hover
  for what you have and what is missing), a "match ≥ X%" filter and "best CV match" sorting.
- **Excel** – downloads the currently filtered list as `.xlsx` with clickable links (contract, voivodeship, match,
  best CV, CV sent).
- **CSV** – the same list and columns as `.csv` (UTF-8, comma-separated) for Google Sheets, scripts or other tools.
  Text that a spreadsheet would read as a formula (starting with `=`, `+`, `-`, `@`) gets a leading `'`, so nothing
  copied from a job board can run as a formula.

## Settings and CVs

**Settings** (`/settings` – your own settings per account; the search phrases, job boards and online check are shared and saved to `data/config.json`):

- **Phrases** – one per line. Variants separated with `|`: the first goes to the job boards' search, all are used for
  matching. E.g. `C#|.NET`, `Node.js|NodeJS|Node`.
- **Skip titles containing** – e.g. `senior`, `lead`, `principal`.
- **Pages per phrase** – how many result pages to fetch (default 2). More = slower.
- **Show the browser window** – turn on if pracuj.pl or another board shows a verification screen. A visible browser is blocked less often.
- **Automatic rules** – sort new offers for you, e.g. *B2B-only → rejected*, *remote / świętokrzyskie / małopolskie and
  at most 2 years of experience → favourites*, *my regions → interesting*. The first matching rule wins. Conditions:
  location (remote from Poland / voivodeships / my regions – any of them), max years of experience (when an offer does
  not state it, it matches unless it is senior), contract type, level, words in the title / company, job title group,
  minimum salary. **Preview** shows what the rules would do before saving (and can first check the pages of offers with
  unknown experience). Rules run automatically after every fetch (after the "still online" check) and with the
  **Apply rules** button above the list; **Undo rules** undoes the last run. Rules only touch offers you have not
  touched yourself (status *new*, not starred, not changed by a rule before).
- **Blacklists** – job titles (e.g. `magazynier`), companies and phrases in the offer text (e.g. `prawo jazdy kat. C`,
  checked when the offer page is read) → hidden. They run before the rules.
- **Job title groups** – one per line, `Name: pattern | pattern`; a pattern matches the beginning of a word in the
  title, ignoring case and Polish characters (`magazyn` matches "Magazynier").
- **E-mail notifications** – after every fetch (also from `refresh.bat` and the Docker
  scheduler) one email lists the NEW offers that a rule starred / marked interesting and, optionally, those with a CV
  match of at least N%. Works with any SMTP server (for Gmail: `smtp.gmail.com`, STARTTLS, port 587 and an
  [app password](https://support.google.com/accounts/answer/185833)). **Send a test e-mail** checks the saved
  settings. The SMTP password is stored in `data/config.json` (like the rest of your data) and is never shown in the panel.
- Also: my regions, follow-up days, "still online" checks, job boards, recent fetches.

**My CVs** (`/cv`) – a separate view that saves only the CV profiles and CV details (it never overwrites the other settings):

- up to **20 CV profiles** (job titles, skills, years, level). **Job titles** are picked from a searchable dropdown
  (your search phrases and the titles used in your profiles) – type to filter it, or press Enter to add a new title. Extra spaces are removed, a title repeated in another case is
  kept once, and a profile keeps at most 40 titles of up to 80 characters each. Upload a **CV file (PDF, DOCX or TXT, up to 10 MB)**
  to each profile – the skills found in it are added to the profile automatically – or use **Add a CV from a file**
  to create a new profile from a file in one step. You can also paste CV text to extract skills.
- Files are stored locally in `data/users/<account id>/cv/<profile id>/`; removing a profile deletes its file when you save.
- **Details for generated CVs** – name, e-mail, phone, city, links, your own summary, experience, education,
  languages, the consent clause and the language of the headings (English or Polish), used by **Tailor CV**.
  Experience and education are plain text: one job per block, blocks separated by an empty line, the first line is
  the heading (position – company – dates), lines starting with `-` become bullet points. Name, e-mail and experience
  are required before a CV can be made.

A full refresh (12 phrases × 13 boards) takes a few to several minutes – the scraper pauses between requests so it does
not overload the job boards or get blocked.

**Requirements** (`/requirements`) – what you expect from a job, saved only from this view:

- **Hard requirements** – minimum salary for UoP (gross) and B2B (net), accepted contracts, accepted work modes
  (remote / hybrid / office), maximum commute (km and minutes by car) and technologies you avoid. Offers that clearly
  break one get a **⚠ badge** in the list (hover for the details). They are never rejected automatically, and missing
  data (no salary, unknown contract) is never counted as a mismatch.
- **Preferences** – desired salary, technologies you want, important benefits, availability, languages and free-text
  notes for an AI agent.
- **For AI agents** – every account gets its requirements as Markdown at `/api/requirements.md`; saving them also
  writes **`data/requirements.md`** for the owner of the computer.
  An AI agent such as Claude Code can read it when helping you judge offers, write cover letters or prepare for
  interviews.

**Market** (`/market`) – the skill gap report: the skills your active offers (not rejected / hidden) ask for most
often, how many offers ask for each, and which ones are missing from your CV (compared with one CV profile or all of
them). Filter by **role** (a job title group from Settings), period and phrase, or tick **Only missing from CV** to
see only the gaps. **Learn first** lists the 10 most demanded skills of those offers that your CV lacks. Offer skills come from the
board's tags, the title and the offer page (read during the "still online" check), so the report improves over time.

## Automatic fetching (Windows Task Scheduler)

1. Start → type **Task Scheduler** → *Create Basic Task…*
2. Name: `Job offers`, trigger: **Daily**, e.g. 8:00 (you can add a second one at 16:00 later).
3. Action: **Start a program** → choose `scripts\refresh.bat` (it finds the application folder by itself).
4. Done. New offers appear in the **New** tab next time you open the panel.

With Docker you can use the `scheduler` container instead (see [Docker](#docker)).

## Automatic backups

Before each fetch (the panel, `refresh.bat`, the Docker scheduler) the app copies `offers.db` and `config.json` to a
dated folder in `data/backups/`. The **5 newest** copies are kept; older ones are deleted. CV files are not included.
These copies are on the same disk as the originals, so they do not protect against losing the disk.

To restore: stop the app, delete `data/offers.db-wal` and `data/offers.db-shm` if they exist, then copy `offers.db`
(and `config.json`) from the chosen folder into `data/`. Do it before the next fetches replace the older copies.

## Docker

The app runs in containers (requires Docker Desktop):

```
docker compose up -d --build        # first build takes a few minutes (headless Chromium for Playwright)
```

Ports on your computer – all bound to `127.0.0.1` only:

| Port | What | Change with |
|---|---|---|
| **8080** | the panel – **http://127.0.0.1:8080** | `PANEL_PORT` |
| 5055 | the API directly – e.g. Swagger UI at http://127.0.0.1:5055/api/docs | `API_PORT` |

E.g. `PANEL_PORT=9000 API_PORT=5056 docker compose up -d` when a port is taken. The `scheduler` has no port – it only
runs the fetch, and neither has `redis`: see below.

**Only the backend reaches Redis.** Redis has no port on your computer and lives on its own internal Docker network,
`cache`, shared only with `backend` and `scheduler` (the same backend code). The `frontend` is only on the `web` network
with the backend, so neither the panel's nginx, other programs on your computer nor your local network can talk to Redis
(it has no password, so it must not be reachable). To look inside: `docker compose exec redis redis-cli`.

| Container | What it does |
|---|---|
| `frontend` | nginx: the built React panel + proxying `/api` to the backend (`frontend/Dockerfile`, `frontend/nginx.conf.template`) |
| `backend` | Flask (gunicorn, 1 process) + scraper with headless Chromium (`backend/Dockerfile`); API on port 5055 |
| `scheduler` | optional: fetches offers every `SCRAPE_INTERVAL_HOURS` hours (default 8): `docker compose --profile scheduler up -d` |
| `redis` | cache of search results and expired offers (see below); `redis:7-alpine`, kept in the `redis-data` volume; no port – reachable only from the backend |

- **Your data stays on your disk.** The database is SQLite – a single file, so there is no separate database
  container. `docker-compose.yml` mounts your **`./data` folder** into the containers as `/data` (`offers.db`,
  `config.json`, `cv/`), and nothing is lost when containers are rebuilt or removed. Back up = copy the `data/` folder (see also [Automatic backups](#automatic-backups)).
- Do not run `scripts\refresh.bat` while the `scheduler` container fetches into the same `data/` folder.
- `scripts\check-starred.bat`, `check-interesting.bat` and `diagnostics.bat` run inside the `backend` container
  (`docker compose exec backend python -m …`), so the app must be running.
- In Docker the database uses SQLite's `DELETE` journal mode (`JOBS_SQLITE_JOURNAL=delete`), which is safer on a folder
  mounted from Windows than the default `WAL`.
- On Linux the `data/` folder must be writable by the container user (uid 10001), e.g. `mkdir -p data && chmod 777 data`.
- Small images: the frontend image contains only the built files on `nginx:alpine-slim` (no Node.js), and the backend
  installs only Chromium's **headless shell** (`playwright install --only-shell`) instead of full Chromium.
- In the container the browser always runs headless (`JOBS_FORCE_HEADLESS=1`) – the "show the browser window" option has no effect there.
- The panel is only exposed on `127.0.0.1`. It has a login, but no HTTPS or rate limiting, so still do not expose it to your
  network. Set `JOBS_SECRET_KEY` for the backend to keep sessions valid when `data/secret_key` is not kept.
- Logs: `docker compose logs -f backend`; stop: `docker compose down` (your `data/` folder is untouched).

### Redis cache

The backend uses Redis when `REDIS_URL` is set. Docker Compose sets it; a backend started without Docker
(`python backend/app.py`, `refresh.bat`) does not, so everything works as before, only without the cache. `GET /api/health` says which: `"cache": "redis"` or `"off"`.

- **Search results per job board and phrase** are kept for `CACHE_SEARCH_MINUTES` (default 120). A fetch repeated
  within that time takes those phrases from the cache – the log says `(from the cache)` – instead of asking the job
  board again, which is faster and keeps the scraper from being blocked.
- **Expired offers.** Every offer the online check finds expired is remembered for `CACHE_EXPIRED_DAYS` (default 30),
  and an empty Redis is filled once from the database. Offers that a job board still lists after they expired are
  skipped when fetching (the log says how many). An offer found online again is forgotten.
- **Offer lists.** The answers of `GET /api/offers`, `/api/offers/uids` and `/api/meta` are kept for
  `JOBS_CACHE_OFFERS_SECONDS` (default 300) per account and request, so switching tabs, paging back or a second open
  tab skips the database query and the CV scoring (the answer has `X-Cache: HIT`). Any change makes the saved lists
  out of date at once: your own change refreshes only your lists; a fetch, an online check, an admin's edit or a
  finished background job refreshes everybody's.
- It is only a cache: every key expires, and losing it costs one slower fetch, never data. Your offers stay in SQLite.
- Without Docker: run any Redis and start the panel with e.g. `REDIS_URL=redis://127.0.0.1:6379/0`
  (`JOBS_CACHE_SEARCH_MINUTES`, `JOBS_CACHE_EXPIRED_DAYS` and `JOBS_CACHE_OFFERS_SECONDS` set the times).

## API

The panel talks to a local HTTP API (`/api/...`). It is documented with **OpenAPI 3** in
[`backend/api/openapi.yaml`](backend/api/openapi.yaml) and browsable as **Swagger UI at
http://127.0.0.1:5055/api/docs** (served locally, no CDN). A test (`tests/test_docs_and_storage.py`) fails when an
endpoint is added or removed without updating the specification.

| Module (`backend/api/`) | Endpoints |
|---|---|
| `health.py` | `GET /api/health` |
| `auth.py` | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me` – accounts, JWTs in HttpOnly cookies (Flask-JWT-Extended); every other endpoint except `/api/health` and the docs answers `401` without a valid access token |
| `admin.py` | `GET /api/admin/users`, `PATCH /api/admin/users/<id>` (role), `PATCH /api/admin/offers/<uid>` (correct an offer) – admins only, anyone else gets `403` |
| `meta.py` | `GET /api/meta` – filter dictionaries, CV profiles, statistics, recent fetches |
| `offers.py` | `GET /api/offers` (page: `limit`/`offset` + filters, e.g. `skills=Python,SQL,Docker&min_skills=2`, `section=<id>`), `GET /api/offers/uids`, `PATCH /api/offers/<uid>`, `GET /api/offers/<uid>/text`, `GET /api/offers/<uid>/history`, `GET /api/offers/<uid>/interview.ics`, `POST /api/offers/bulk`, `POST /api/seen` |
| `sections.py` | `GET` / `POST /api/sections`, `PATCH` / `DELETE /api/sections/<id>`, `POST /api/sections/<id>/offers`, `POST /api/sections/<id>/offers/remove` – your named sections of offers |
| `jobs.py` | `POST /api/scrape`, `POST /api/scrape/stop`, `GET /api/scrape/status`, `POST /api/alive` |
| `settings.py` | `GET` / `PUT /api/config` |
| `requirements.py` | `GET /api/requirements.md` – my job requirements as Markdown (for AI agents) |
| `notify.py` | `POST /api/notify/test` – test email with the saved notification settings |
| `applications.py` | `GET /api/applications/stats` – replies, interviews and rejections by job board and CV |
| `market.py` | `GET /api/market/skills` – skill gap report, `GET /api/market/salaries` – typical pay |
| `cv.py` | `GET /api/cv/roles` (job titles to tick in the CV profiles), `POST /api/cv/extract`, `POST` / `GET` / `DELETE /api/cv/<profile_id>/file`, `GET` / `POST /api/cv/tailor/<uid>` (a CV tailored to the offer: preview / Word file) |
| `export.py` | `GET /api/export.xlsx`, `GET /api/export.csv` |
| `docs.py` | `GET /api/openapi.yaml`, `GET /api/docs` |
| `frontend.py` | everything else → the built React app (`frontend/dist`) |

Errors are JSON: `{"error": "<message>"}` with status 400 / 404 / 405.

## Troubleshooting

- Run **`scripts\diagnostics.bat`** – it shows which job boards work, which do not, and why.
- "no connection" → internet / firewall / VPN.
- "HTTP 403/429" or "verification screen" → the job board blocks bots; turn on *show the browser window* and try later.
- "EMPTY" with a working connection → the job board changed its site; share `data/diagnostics.txt` with whoever maintains the adapters.
- Something is broken after an update: rebuild the containers with `docker compose up -d --build`.
- The panel does not show up: check `docker compose ps` (all containers should be *healthy*) and
  `docker compose logs -f backend`.
- `refresh.bat` fails: delete the `.venv` folder and run it again (it reinstalls the Python packages).

## Architecture

Everything runs on your computer; the only traffic out is fetching the job boards, the optional commute lookup
(OpenStreetMap) and the optional e-mail notifications.

```mermaid
flowchart LR
    user(["Browser<br/>127.0.0.1:8080"])

    subgraph docker["docker compose"]
        direction LR
        subgraph fe["frontend container"]
            nginx["nginx<br/>React panel (Vite build)<br/>proxies /api"]
        end
        subgraph be["backend container – Flask + gunicorn"]
            direction TB
            api["api/<br/>one Blueprint per entity<br/>JWT login · openapi.yaml"]
            logic["scraper/<br/>offers · rules · cv · insights<br/>jobs (fetch, still online, commute)"]
            sources["scraper/sources/<br/>one adapter per job board"]
            storage["scraper/storage/<br/>SQL · filters · connection pool"]
            api --> logic
            logic --> sources
            logic --> storage
            api --> storage
        end
        scheduler["scheduler container<br/>(optional profile)<br/>fetch every X hours"]
        redis[("Redis<br/>cache only")]
    end

    subgraph disk["data/ on your disk"]
        db[("offers.db<br/>SQLite")]
        files["config.json<br/>cv/ files · backups/"]
    end

    subgraph net["Internet"]
        boards["13 job boards<br/>JSON / HTML / Playwright Chromium"]
        osm["OpenStreetMap<br/>Nominatim + OSRM"]
        smtp["SMTP server<br/>(your e-mail)"]
    end

    user -->|HTTP| nginx
    nginx -->|/api| api
    storage --> db
    logic --> files
    logic --> redis
    sources -->|HTTPS| boards
    logic -->|commute| osm
    logic -->|notifications| smtp
    scheduler -->|python -m scraper.jobs.run| logic
```

- **A click in the panel**: React (TanStack Query) calls `/api/...` → nginx passes it to Flask → the Blueprint in
  `api/` reads the request and calls the logic in `scraper/` → SQL lives in `scraper/storage/` → JSON goes back and
  TanStack Query caches it.
- **Fetching offers** ("Fetch new offers", the scheduler or `refresh.bat`): a background job asks every enabled job
  board adapter for each search phrase, saves new offers (one card per offer listed on several boards), checks
  whether saved offers are still online, applies the automatic rules and, if set up, e-mails you. Redis only caches search results, expired links and the offer
  lists the panel reads – losing it costs one slower fetch, never data.
- **"Still online" check**: opens the saved offer pages, marks the expired ones and reads the page text (skills,
  required English and experience) for the CV match and the Market view.
- Without Docker the same backend serves the built panel itself (`python backend/app.py`), with SQLite in `data/`.

## For developers

```
backend/                  Python (Flask) – API + scraper
  app.py                  entry point: create_app() + `python backend/app.py` (gunicorn: app:app)
  api/                    HTTP API – one Flask Blueprint per entity (see "API" above) + common.py (filters, CV match)
    openapi.yaml          API documentation (OpenAPI 3), Swagger UI at /api/docs
  scraper/              logic, one package per area:
    storage/              SQLite (db.py + schema, migrations, filters, history, sections), backups, the optional Redis cache
    settings/             data/config.json (config.py) and each account's own settings (settings_store.py)
    accounts/             panel accounts, the JWT signing key, refresh tokens
    parsing/              the Offer model, level / contract / English / employment heuristics, salaries, regions, skills
    web/                  HTTP session (net.py), Playwright (browser.py, only when needed), generic fallbacks
    jobs/                 background jobs: runner.py, alive.py (still online?), travel.py, notify.py; entry points
                          run.py, check_offers.py, diagnose.py (`python -m scraper.jobs.run`)
    cv/                   CV files, details, the CV tailored to an offer (cv_tailor.py + cv_docx.py), match score (fit.py),
                          job titles of the profiles (roles.py)
    rules/                automatic rules and blacklists
    insights/             market (skill gaps), pace, typical pay, application outcomes
    offers/               reposts, interview .ics files, job requirements, saved views, the skills filter
    demo/                 made-up offers and a demo account for the README screenshots (`python -m scraper.demo.seed`,
                          only into an empty data folder)
    sources/              job board adapters (one file = one board, common Source class)
    common/               small helpers shared by the packages
  tests/                  pytest (offline, never touches data/)
  requirements.txt        runtime dependencies; requirements-dev.txt adds pytest, pytest-cov, pyyaml + radon
  .coveragerc             what backend coverage measures (api/, scraper/, app.py) and its 80% minimum
  config.default.json     default settings
frontend/                 React + TypeScript + Vite + React Router + TanStack Query + axios + shadcn/ui (Tailwind CSS v4)
  src/app/                routes.tsx (views), AppLayout (header + job progress + <Outlet/>), Header, AppProviders, NotFoundPage
  src/features/           split by entity – each feature has its own types, API, components and pages:
    offers/               pages/OffersPage (/offers/:tab), components/ (list, pagination, offer card, apply-with-CV,
                          filters, tabs, note, bulk bar), filters/ (url.ts – filters ⇄ URL, useFilters, model), lib/
    cv/                   pages/CvPage (/cv), components/ (CvEditor, CvFile, RolePicker), model/ (limits, roles)
    sections/             your named offer sections: components/ (SectionBar, the section dialogs, badges)
    settings/             pages/SettingsPage (/settings), model/draft.ts, components/FormParts
    meta/                 dictionaries and statistics (/api/meta)
    jobs/                 fetching and "still online" checks, hooks/useJobFinished, components/JobProgress
  every feature:
    types/<concept>.ts    one file per concept + types/index.ts; derived fields use the source type –
                          Offer["uid"], Pick<Offer, ...>, Paging["size"] – instead of repeating string / number
    api/keys.ts           TanStack Query keys
    api/queries/useX.ts   ONE request per file: the axios call (fetchX), queryOptions and the useX hook
    api/mutations/useX.ts ONE request per file: the axios call and the useX mutation hook
    api/**/useX.test.tsx  the hook's test next to it (renderHook + QueryClient + MSW): cache, invalidation,
                          optimistic updates with rollback, polling, errors
    index.ts              the feature's public API
  imports:                always via the "@/..." alias (= src/), never "./x" or "../x" – enforced by src/test/imports.test.ts
  typing:                 useState / useRef / useMemo with an explicit type, callback parameters typed (e.g. job: JobStatus)
  src/shared/             code used by more than one feature:
    components/ui/        shadcn/ui components (npx shadcn@latest add <name> puts them here – check that the
                          generated files import cn from "@/shared/lib/utils")
    components/           Confirm (AlertDialog instead of window.confirm), CheckField, Page (PageHeader, PageState),
                          ChipRow (wrapping row, "+N more" on a phone), ScrollStrip (the swiped tabs with arrows)
    hooks/                useNarrowScreen, useRowClamp
    config/env.ts         the only place that reads frontend/.env (API_BASE_URL)
    lib/http/             the axios instance `http`, created from API_BASE_URL; errors -> ApiError
    lib/                  format.ts (dates, lists), utils.ts (cn)
  src/test/               MSW mock backend (server.ts), fixtures, render helpers (renderRoute, renderQueryHook)
  .env                    VITE_API_BASE_URL (API address, default /api) and API_PROXY_TARGET (proxy target for `npm run dev`)
scripts/                  Windows .bat files (refresh, check-starred, check-interesting, diagnostics, in-docker, setup-env)
  readme_media/           the README screenshots and the animated tour (run.py) – demo data, headless Chromium
.github/workflows/        ci.yml (tests + Docker build + smoke test), release.yml (publish images on a v* tag)
data/                     YOUR data: offers.db, config.json, cv/ – also mounted into Docker
```

The markup uses semantic HTML5 elements (`header`, `nav`, `main`, `search`, `section`, `article`, `aside`, `menu`,
`fieldset`/`legend`, `output`, `time`, `data`, `dl`) rather than generic `div`s; only the generated shadcn/ui primitives use `div`.

### Running locally (two terminals)

```
# 1) backend – http://127.0.0.1:5055
pip install -r backend/requirements-dev.txt && python -m playwright install chromium
python backend/app.py --no-browser

# 2) frontend with hot reload – http://localhost:5173 (requests to VITE_API_BASE_URL are proxied to API_PROXY_TARGET)
cd frontend && npm install && npm run dev
```

`npm run build` builds `frontend/dist`, which Flask serves – rebuild after frontend changes.

### Tests

```
cd backend  && pytest                      # API, docs ↔ code, parsers, database, CV files – offline, isolated temp data
                                           # (also: no function more complex than 6 – tests/test_complexity.py)
cd frontend && npm test                    # Vitest + Testing Library + MSW: API hooks (TanStack Query), views with the router
cd backend  && pytest --cov                # the same + coverage report; fails below 80%
cd frontend && npm run test:coverage       # coverage report in frontend/coverage/; fails below 80%
cd frontend && npm run build               # also type-checks everything, including the tests
```

Frontend tests never inspect raw HTTP requests. `src/test/server.ts` is a **fake backend** (MSW) that behaves like the
real API – it filters, pages and remembers changes – and tests check what TanStack Query exposes: `data` / `error` /
`variables`, the query cache (`getQueryData`, `getQueryCache()`), invalidation, `dataUpdateCount` while polling, and that
mounted queries refresh themselves after a mutation. View tests check the screen, the URL and the cache.

Backend tests never touch your real `data/` (`tests/conftest.py` redirects it to a temporary folder),
and resource leaks (unclosed files / database connections) fail the test run. Job board adapters, the Playwright
browser wrapper and the command-line scripts (`scraper.jobs.run`, `scraper.jobs.diagnose`) are tested with fake HTTP,
a fake browser and a fake Playwright – no internet and no Chromium needed.

**Coverage minimum: 80%** for the whole backend and the whole frontend. The backend minimum is in
`backend/.coveragerc` (`fail_under`), the frontend minimum in `frontend/vite.config.ts` (`coverage.thresholds`:
statements, branches, functions and lines). Below it the test run fails – locally and in CI.

Current coverage (December 2026 – rerun the commands above for fresh numbers):

| Part | Tests | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|---:|
| **Backend** (pytest) | 472 | **91.2%** | – | – | – |
| **Frontend** (Vitest) | 382 | **89.9%** | **84.8%** | **82.9%** | **91.5%** |
| Minimum | | 80% | 80% | 80% | 80% |

<details>
<summary>Coverage by area</summary>

| Backend area | Statements |
|---|---:|
| `api/` – HTTP endpoints | 97.3% |
| `scraper/accounts/` | 98.3% |
| `scraper/cv/` | 96.0% |
| `scraper/insights/` | 100% |
| `scraper/jobs/` – fetching, online check, commute, CLI | 86.0% |
| `scraper/offers/` | 100% |
| `scraper/parsing/` | 93.7% |
| `scraper/rules/` | 95.9% |
| `scraper/settings/` | 94.5% |
| `scraper/sources/` – job board adapters | 82.3% |
| `scraper/storage/` | 95.9% |
| `scraper/web/` – HTTP, browser, generic pages | 72.6% |

| Frontend area | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| `app/` – layout, routing | 85.2% | 63.9% | 82.6% | 90.2% |
| `features/applications` | 100% | 81.3% | 100% | 100% |
| `features/auth` | 98.4% | 95.6% | 96.0% | 100% |
| `features/cv` | 83.1% | 75.4% | 75.9% | 86.4% |
| `features/jobs` | 98.1% | 87.0% | 97.4% | 97.6% |
| `features/market` | 97.7% | 91.7% | 97.6% | 97.3% |
| `features/meta` | 100% | 100% | 100% | 100% |
| `features/offers` | 90.1% | 85.8% | 83.7% | 92.4% |
| `features/requirements` | 87.5% | 91.7% | 80.0% | 85.0% |
| `features/rules` | 75.4% | 79.4% | 58.0% | 77.9% |
| `features/settings` | 79.6% | 85.7% | 70.7% | 77.4% |
| `shared/` | 97.7% | 88.7% | 98.8% | 99.4% |

</details>

### CI/CD (GitHub Actions)

- **`ci.yml`** – on every push to `main` and on pull requests: backend tests with coverage on Python 3.13, frontend
  Prettier check + ESLint + tests with coverage + type check + build (either coverage below 80% fails the build), then building both Docker images and a smoke test (`docker compose up`: the panel, a router view,
  the API (logged in) and /api/docs must respond, the backend must reach Redis, and the database must be created in the
  mounted `data/` folder).
- **`release.yml`** – on a version tag (`git tag v1.0.0 && git push origin v1.0.0`): runs the full CI and then publishes
  the images to GitHub Container Registry as `ghcr.io/<owner>/<repo>-backend` and `-frontend`.

## Fair use

You collect publicly visible offers for your own use. Some job boards forbid automated collection in their terms –
that is why the scraper is slow, never logs in, does not bypass protections, and the data should not be republished.
Remotive requires linking back to their site when using their offers – the panel always links to the original.

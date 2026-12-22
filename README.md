# Job offers – scraper + panel

Collects job offers from **15 Polish job boards** into one local database and helps you go through them in a browser
panel: filter, match them against your CVs, apply, follow up and see where you stand.

![A tour of the panel](screenshots/tour.png)

**Contents:** [About](#about) · [Job boards](#job-boards) · [Features](#features) ·
[Architecture](#architecture) · [Screenshots](#screenshots) · [Quick start](#quick-start-docker) ·
[Running and maintenance](#running-and-maintenance) · [Settings reference](#settings-reference) · [API](#api) ·
[Troubleshooting](#troubleshooting) · [For developers](#for-developers) · [Fair use](#fair-use)

## About

Looking for a job means checking a dozen boards every day, seeing the same ad three times and forgetting where you
already applied. This project does the collecting for you and keeps one list:

- **One list from many boards** – a fetch asks every job board for your search phrases; the same offer listed on
  several boards becomes one card.
- **Your own judgement, helped** – CV match, missing skills, salary against the typical pay, commute, required
  English and experience, all on the card; automatic rules and blacklists sort new offers for you.
- **The whole application process** – statuses, notes, CV sent, follow-up reminders, interviews, history, statistics.
- **Expired offers are spotted** – an online check finds ads that were taken down and labels them **EXPIRED**.
- **Private by design** – everything runs on your computer (`data/offers.db`, SQLite). Nothing is sent anywhere
  except the requests to the job boards and, if you turn them on, the commute lookup (OpenStreetMap) and e-mail
  notifications.
- **Several accounts, one fetch** – the offers are shared, each account keeps its own statuses, CVs and settings; an
  **admin** runs the fetches and checks.

The panel, the code and this README are in English; the panel also speaks Polish (**EN / PL** in the header). The
scraped offers stay in their original language.

## Job boards

| Job board | How it is read | Notes |
|---|---|---|
| justjoin.it | the JSON the site itself uses | fast, with salary ranges and technologies |
| nofluffjobs | search API | always with salary ranges; falls back to a browser when blocked |
| pracuj.pl | page data (`__NEXT_DATA__`) | has bot protection; falls back to a browser when blocked |
| theprotocol.it | page data / links | falls back to a browser when blocked |
| OLX praca | public OLX API | OLX search is "loose", so only offers with the phrase in the title are kept |
| LinkedIn | public list for logged-out visitors | **never logs in**; LinkedIn rate-limits quickly (HTTP 429) – then it is skipped until the next run |
| Remotive | official API | remote jobs only; the terms allow a few requests a day, so it fetches at most every 6 h and filters locally |
| solid.jobs | browser + links from the list | phrases are filtered locally; list URLs and link pattern editable in Settings |
| inhire.io | browser + links from the list | phrases are filtered locally; list URLs and link pattern editable in Settings |
| CBOP (oferty.praca.gov.pl) | the portal's public JSON API | the labour offices' database – strong for local and non-IT jobs |
| praca.pl | search result page (HTML) | a large general board, strong outside IT; working time and contract from the tags |
| infopraca.pl | search result page (HTML) | many labour-office and agency offers |
| aplikuj.pl | the keyword page from the site's sitemap | its search is closed to robots, so each phrase reads the newest ~50 offers of `/praca/<phrase>` |
| Jooble | official REST API | gathers offers from many boards; needs a free API key (jooble.org/api/about) in `JOOBLE_API_KEY` or `sources.jooble.api_key` – without it the board is skipped |
| GoWork.pl | search result page (HTML) | behind Cloudflare: when a plain request is refused it opens the page in the browser |

On the general boards (OLX, praca.pl, infopraca.pl, aplikuj.pl, Jooble, GoWork.pl, CBOP) only offers with the phrase
in the job title are kept. If a board changes its layout or URLs, its adapter falls back to collecting links to
offers. A full fetch (12 phrases × 15 boards) takes a few minutes – the scraper pauses between requests so it does not
overload the boards or get blocked.

## Features

The offers and the scraping settings (boards, phrases, pages, the online check) are **shared** – one fetch serves
everybody. Everything else belongs to **each account**: statuses, stars, notes, CV profiles and files, rules,
blacklists, requirements, sections, saved views, notifications and the commute from your home.

### For every account

**Finding offers**

- **Tabs** – *New* (since you last clicked *Mark all as seen*), *To review* (everything not rejected, hidden or
  expired), *Remote* (remote work possible **from Poland** – abroad-only offers and expired ones are left out; **Hide
  applied** is on by default), *Starred*, *Interesting*, *Applied*, *Interview*, *Rejected*, *Hidden*, **Expired**
  and *All*.
- **Search and filters**, each row under its own title: job boards, phrases, **contract** (UoP / B2B / mandate /
  specific-task / internship, *hide B2B-only*), **working time** (full-time / part-time / temporary), **work mode**
  (remote / hybrid / *no abroad-only*), **location** (voivodeships with a *my regions* shortcut, *+ remote from
  Poland*, commute distance and drive time), **level** (junior / mid / senior, required years), **skills** (*at least
  N of* the chosen ones), **English** (A1–A2 / B1–B2 / C1–C2 / not stated) and more: with salary, *hide expired*,
  reviewed notes, CV match, period and sorting. The filters fold behind a **Filters** button (with the number of
  active filters) on every screen, so the list starts near the top; the panel stays open once you open it.
- **Everything is in the address** – tab, filters and page are in the URL, so refresh, *Back* and bookmarks keep the
  view. **Saved views** name a set of filters; **My sections** are your own named lists of offers.
- **Job categories** – every offer gets a role, like the categories of the big job boards: a main category with a
  subcategory, e.g. *Backend › Python*, *Data & BI › Data Engineer*, *Warehouse & Logistics › Forklift operator*.
  There are 21 categories (IT and the common non-IT ones) with about 80 subcategories, recognised from the title
  (and the technologies in the tags); anything else is *Other*. The **Categories** dropdown above the list has every
  category as a header checkbox with its subcategories below (tick a whole category or single subcategories, search
  by name, see the number of offers); the chosen ones show as removable chips, and *Reject all in these categories*
  clears them out. The category on each card is a link to the related offers.
- **Pages** of 50 / 100 / 150 / 300 offers, **keyboard shortcuts** (`j` / `k`, `s` star, `i` interesting, `r` reject,
  `h` hide, `a` applied, `o` open, `x` select).

**Judging an offer** – the card shows:

- the **CV match** of your best (or chosen) CV profile; hover it for the skills you **have** and the ones you are
  **missing**, with a link to **Market**;
- the salary converted to PLN per month, compared with the **typical pay** of its role in its region;
- one line of plain facts about the job: contract (UoP stands out), working time, level, work mode, **commute** (road
  distance and drive time from your home, OpenStreetMap), years of experience and required **English**;
- badges only for what needs your attention: status, source board (*+ board* when the same offer is listed elsewhere –
  one card per offer), *? experience*, *You applied / rejected this before* on a reposted ad, a **⚠ requirements**
  badge when it breaks one of your hard requirements, and the **EXPIRED** label;
- the **technologies** the offer asks for, on their own row;
- when it was **published**, found, checked online and – for an expired offer – when it **ended**.

**Acting on offers**

- **Per offer**: **Apply**, then ☆ star, 👍 interesting, ✕ reject and hide on the card; **More actions** (⋯) holds the
  rest: *Mark applied* (without the Apply flow), note, interview date, history, saved text and **Block company**
  (blacklist + hide its offers). An offer that has ended shows no Apply.
- **Undo** – the notice after rejecting, hiding or moving an offer has an **Undo** button that puts back its earlier
  status and star; moving selected offers says where they went and can be undone the same way.
- **Rejected, interesting and starred exclude each other** – rejecting an offer (by hand, in bulk or by a rule)
  takes its star away; starring a rejected offer brings it back to *new*.
- **Apply with the best CV** – the **Apply** button lists your CVs from the best match, lets you download one, opens
  the offer and marks it *applied* with that CV. **Tailor CV** makes a Word file for the offer from your profile –
  only the skills you tick, no AI.
- **Selecting many offers** (Shift+click, *Select all matching the filters*): move, star, check online, open in tabs,
  add a note, add to a section.
- **Follow-up** – applied offers with no reply for 14 days get a reminder badge; *Sent a reminder*, *They replied*,
  *Interview*, *They declined*.
- **Interview calendar** with an `.ics` file, **History** of every offer, the **saved offer text** of applied offers
  (readable after the ad is gone), **Excel** and **CSV** export of the filtered list.

**Expired offers** – the online check (run by an admin and after every fetch) requests each offer's page; 404 / 410, a
redirect to a list page or an "offer expired" text means the offer is gone. A gone offer that was *new* or
*interesting* for you becomes **expired**: it gets the **⚠ EXPIRED** label, moves to the *Expired* tab, leaves *To
review* and *Remote*, loses its star and gets a dated note line. Offers you applied to or have an interview for keep
their status; rejected and hidden ones stay where they are. If the offer comes back online it returns to its earlier
status.

**Automatic rules and blacklists** – rules sort new offers (*→ starred / interesting / rejected / hidden*); the first
matching rule wins. Conditions: location (remote from Poland, voivodeships, my regions, commute – any one is enough),
**remote from abroad only**, **English level**, **working time**, maximum years of experience, contract, level, **job
categories** (the same dropdown as above the list), words in the title or company, minimum salary. Each rule is folded into a one-line summary of its
conditions. A built-in rule, *Remote from abroad only → rejected*, keeps out remote offers that can be done only from
abroad. **Preview** shows the effect before saving, **Apply rules** runs them now, **Undo rules** reverts the last run.
Rules never touch offers you changed yourself or expired ones. Blacklists (titles, companies, phrases in the offer
text) hide offers before the rules run.

**Insights** – **Statistics**: your pace against new offers (a daily goal), replies, interviews and rejections by job
board and CV profile. **Market**: the skills offers for a role (one or more job categories) ask for, the ones your CV lacks
(*Learn first*) and the typical pay per job category and region.

**CVs and requirements** – **My CVs**: up to 20 CV profiles (job titles, skills, years, level), each with a CV file
(PDF, DOCX or TXT – its skills are read automatically) and the details used for tailored CVs. **Requirements**: hard
requirements (salary, contracts, work modes, commute, avoided technologies – broken ones get the ⚠ badge, never an
automatic rejection) and preferences, also served as Markdown for AI agents at `/api/requirements.md`.

**Account** – log in with e-mail and password; **EN / PL** language saved to the account; e-mail notifications about
new offers worth a look (any SMTP server).

**Google (Gmail and Calendar)** – connect your own Google account to get your **top N CV matches** by Gmail after every
fetch, put **interviews in Google Calendar** (moved and removed with the date), and find **interview invitations in
Gmail**: e-mails from companies you applied to become suggestions with the date read from the invite or the text –
you accept (or correct) them, nothing goes into the calendar without your click.

### For admins

Because the offers are shared, only an **admin** changes them. An admin has an **admin** badge next to the e-mail in
the header and can also:

- **Fetch new offers** from every enabled job board (and stop a running fetch);
- **Check if still online** – the online check of all saved offers; **Check this tab** – of the offers in the current
  tab and filters; **Check expired offers** – of every offer not checked recently;
- **Edit offer** (title, company, location, level, salary – the next fetch keeps the correction) and set the link to
  the employer's own application page;
- give or take the admin role: `PATCH /api/admin/users/<id>` with `{"role": "admin"}` (see `/api/docs`).

The first account of an install is the admin; every later one is a user. A user never sees the admin buttons and the
API answers `403`. There is always at least one admin.

## Architecture

![Who does what – user and admin](docs/diagrams/use-cases.png)

**Deployment.** `docker compose` runs four containers on your computer. The browser talks only to the `frontend`
(nginx with the built React panel), which passes `/api` to the `backend` (Flask). Redis is a cache on its own internal
network, reachable only from the backend and the scheduler. The data lives in the `data/` folder on your disk.

![Deployment – docker compose](docs/diagrams/deployment.png)

**Components.** The frontend is split by feature; the API has one Flask Blueprint per entity; the scraper logic is in
packages per area, with all SQL in `scraper/storage/`.

![Components – frontend, API, scraper, storage](docs/diagrams/components.png)

**Job board adapters.** Every board is a `Source` subclass with one `search(term)` method; the runner calls each
enabled source for each phrase, with a shared context (HTTP session, a Playwright browser started only when needed and
the Redis cache).

![Classes – job board adapters and the fetch run](docs/diagrams/classes-sources.png)

**Database.** `offers` is shared by every account; `offer_state` keeps one account's status, star and note of an
offer (no row = *new*). CV files are BLOBs in `cv_files`, so a database backup includes them.

![Database – shared offers, per-account state](docs/diagrams/database.png)

**Offer status.** *Expired* is not stored: it is computed when the list is read, from the shared online state and your
own status, so it never overwrites what you did.

![Offer status](docs/diagrams/offer-status.png)

**Sequences** – a fetch, the online check that makes offers expired, and reading the offer list (JWT and the Redis
read cache):

![Fetching new offers](docs/diagrams/sequence-fetch.png)
![The online check](docs/diagrams/sequence-online-check.png)
![Reading the offer list](docs/diagrams/sequence-request.png)

The diagrams are PlantUML files in [`docs/diagrams/`](docs/diagrams); `scripts\render-diagrams.bat` renders them
to PNG locally (Java + `plantuml.jar`, no Graphviz, nothing sent online).

## Screenshots

All screenshots show made-up demo offers and companies, in the dark theme (the panel follows your system's light /
dark setting). They are regenerated with `.venv\Scripts\python.exe scripts\readme_media\run.py` (see
[For developers](#for-developers)).

### The offer list

**Header for an admin** – role badge, fetch and online check, the tabs with *Expired*, the list actions:

![The header of the panel for an admin](screenshots/27-header-admin.png)

**Job categories** – a dropdown with every category and its subcategories as checkboxes (with offer counts); the
chosen ones show as chips, and each card names its category, e.g. *Backend › Python*:

![The job categories dropdown](screenshots/28-categories.png)

**The list** – each card: title, its job category, company, a line of job facts, badges for status and warnings, the
technologies, CV match with the missing skills, salary against the typical pay, dates, and one row of actions at the
bottom with **Apply** as the main button:

![The offer list](screenshots/03-offers.png)

**One card up close** – the facts line, the badges that need attention, the technologies, the CV match and **Apply**
next to the four quick toggles and **More actions**:

![One offer card up close](screenshots/31-offer-card.png)

**Filters** (opened with the **Filters** button) – every row under its own title: contract, working time, work mode, location, level, skills, English:

![The filter panel](screenshots/04-filters.png)

**Expired offers** – the *Expired* tab, with the **EXPIRED** label and when the offer ended:

![The Expired tab](screenshots/25-expired.png)

**One card per offer** – the same offer on two boards is one card with a *+ board* badge:

![One card for an offer listed on two boards](screenshots/05-one-card-per-offer.png)

**Skills filter** and **what's missing** on any offer:

![The skills filter](screenshots/21-skills-filter.png)
![The skills an offer asks for that your CV lacks](screenshots/22-missing-skills.png)

**Starred**, **Interesting** and **Remote** tabs:

![The Starred tab](screenshots/07-starred.png)
![The Interesting tab](screenshots/08-interesting.png)
![The Remote tab](screenshots/09-remote.png)

**Check this tab** (admin) – checks whether the offers of the current tab are still online:

![Checking the Remote tab](screenshots/06-check-tab.png)

**Selecting many offers** and **My sections**:

![Bulk actions](screenshots/10-bulk-actions.png)
![Named offer sections](screenshots/23-sections.png)

### Applying

**Applied offers** – the CV you sent, days without a reply and the follow-up buttons; the **History** of an
application; the **interview** date and reminders:

![Applied offers](screenshots/11-applied.png)
![History of an application](screenshots/12-history.png)
![Setting the interview date](screenshots/13-interview.png)
![Interview reminders](screenshots/14-interview-reminder.png)

### Insights

**Statistics** – your pace, replies, interviews and rejections by job board and CV profile:

![Application statistics](screenshots/15-statistics.png)

**Market** – the skills to learn first for a role, and the typical pay:

![The Market view](screenshots/16-market.png)

### Settings and CVs

**Automatic rules** – one row per rule, folded into a summary of its conditions:

![Automatic rules in Settings](screenshots/17-settings-rules.png)

**One rule unfolded** – location, remote from abroad only, English, working time, experience, contract, level, text
and salary:

![The conditions of one rule](screenshots/26-rule-conditions.png)

**Job titles of a CV profile** – picked from a searchable dropdown or typed:

![Picking job titles in a CV profile](screenshots/24-cv-job-titles.png)

### Logging in and on a phone

![Creating an account](screenshots/01-register.png)
![Logging in](screenshots/02-login.png)

On a phone the views, the admin buttons and the language hide behind a hamburger button; the list actions (rules,
checks, *Mark all as seen*, export) fold behind **List actions**; saved views, job categories and **My sections** fold
behind one button with the number of chosen categories and sections; the filters fold behind a **Filters** button with
the number of active filters; long chip rows show two lines with **+N more**, and the tabs are one line you swipe:

<img src="screenshots/18-mobile.png" alt="The offer list on a phone" width="260"> <img src="screenshots/19-mobile-menu.png" alt="The hamburger menu open on a phone" width="260"> <img src="screenshots/20-mobile-filters.png" alt="The filter panel open on a phone" width="260">

<img src="screenshots/29-mobile-list-actions.png" alt="The list actions open on a phone" width="260"> <img src="screenshots/30-mobile-views-sections.png" alt="Saved views, job categories and sections open on a phone" width="260">

## Quick start (Docker)

1. Install **[Docker Desktop](https://www.docker.com/products/docker-desktop/)** and start it.
2. Open a terminal in the project folder and run:
   ```
   docker compose up -d --build
   ```
   The first build takes a few minutes (it installs a headless Chromium for the job boards that need a browser).
3. Open **http://127.0.0.1:8080**, click **Create one** and register with your e-mail and a password (at least 8
   characters). The first account is the admin. Then click **Fetch new offers**.

Stop the app with `docker compose down`; your data stays in `data/`.

> **Upgrading from an older version?** All data lives in **one folder, `data/`** (`offers.db`, `config.json`). Old
> names (`data/oferty.db`, `config.json` in the project root) and CV files kept in folders are moved automatically on
> the first start – statuses, notes, favourites and settings are kept.

## Running and maintenance

### Docker

Ports on your computer – all bound to `127.0.0.1` only:

| Port | What | Change with |
|---|---|---|
| **8080** | the panel – **http://127.0.0.1:8080** | `PANEL_PORT` |
| 5055 | the API directly – e.g. Swagger UI at http://127.0.0.1:5055/api/docs | `API_PORT` |

| Container | What it does |
|---|---|
| `frontend` | nginx: the built React panel + proxying `/api` to the backend |
| `backend` | Flask (gunicorn, 1 process) + scraper with headless Chromium; API on port 5055 |
| `scheduler` | optional: fetches offers every `SCRAPE_INTERVAL_HOURS` hours (default 8): `docker compose --profile scheduler up -d` |
| `redis` | cache only (search results, expired links, offer lists); no port – reachable only from `backend` and `scheduler` on the internal `cache` network |

- **Your data stays on your disk.** SQLite is a single file, so there is no database container; `./data` is mounted as
  `/data`. Back up = copy the `data/` folder.
- **Only the backend reaches Redis.** It has no port and no password, and the `frontend` is only on the `web` network,
  so neither nginx, other programs nor your local network can talk to it. Look inside with
  `docker compose exec redis redis-cli`.
- The database uses SQLite's `DELETE` journal mode in Docker (`JOBS_SQLITE_JOURNAL=delete`), safer on a folder mounted
  from Windows. On Linux `data/` must be writable by uid 10001.
- The browser always runs headless in the container (`JOBS_FORCE_HEADLESS=1`).
- The panel has a login but no HTTPS or rate limiting: keep it on `127.0.0.1`. Set `JOBS_SECRET_KEY` to keep sessions
  valid when `data/secret_key` is not kept; set `JOBS_COOKIE_SECURE=1` when serving over HTTPS.
- Logs: `docker compose logs -f backend`. Do not run `python -m scraper.jobs.run` locally while the `scheduler` fetches
  into the same `data/` folder.

### Redis cache

The backend uses Redis when `REDIS_URL` is set (Docker Compose sets it); without it everything works, only without
the cache. `GET /api/health` says `"cache": "redis"` or `"off"`.

- **Search results** per job board and phrase are kept `CACHE_SEARCH_MINUTES` (default 120): a repeated fetch takes
  them from the cache instead of asking the board again.
- **Expired offers** are remembered `CACHE_EXPIRED_DAYS` (default 30), so ads a board still lists after they expired
  are skipped when fetching.
- **Offer lists** (`GET /api/offers`, `/api/offers/uids`, `/api/meta`) are kept `JOBS_CACHE_OFFERS_SECONDS` (default
  300) per account and request (`X-Cache: HIT`); any change makes them out of date at once.
- **Job categories** – one Redis set of offer ids per category and subcategory (`jobs:category:…`), built from the
  database on first use and rebuilt after a fetch or an admin's correction. A `categories=` filter takes the ids from these sets
  instead of scanning titles, so related jobs are found at once; without Redis the same filter runs in SQLite.
- It is only a cache: losing it costs one slower fetch, never data.

### Command-line tools

Run them in the backend container of the running app (the same data as the panel):

| Command | What it does |
|---|---|
| `docker compose exec backend python -m scraper.jobs.check_offers starred` | checks whether your **starred** offers are still online and lists the gone ones (they become expired and leave the list); `interesting` does the same for the **Interesting** status |
| `docker compose exec backend python -m scraper.jobs.diagnose [phrase]` | tests every job board with one phrase and saves a report to `data/diagnostics.txt` |
| `docker compose exec backend python -m scraper.jobs.run` | fetches offers without the panel and checks whether saved offers are still online |
| `scripts\render-diagrams.bat` | renders the UML diagrams in `docs/diagrams/` to PNG (needs Java and `PLANTUML_JAR`) |

**Automatic fetching:** use the `scheduler` container (`docker compose --profile scheduler up -d`) – it fetches every
`SCRAPE_INTERVAL_HOURS` hours (default 8).

### Backups

Before each fetch the app copies `offers.db` and `config.json` to a dated folder in `data/backups/` and keeps the **5
newest**. CV files are inside the database, so they are included. The copies are on the same disk as the originals.
To restore: stop the app, delete `data/offers.db-wal` and `data/offers.db-shm` if they exist, and copy `offers.db` (and
`config.json`) from the chosen folder into `data/`.

## Settings reference

**Settings** (`/settings`) – your own settings; the phrases, job boards and online check are shared and saved to
`data/config.json`:

- **Search** – **roles to search for**, picked from the job categories and subcategories: each is searched by its
  English **and** Polish job title (*Data Analyst* and *Analityk danych*), and every title of the role – also feminine
  forms like *Analityczka danych* – matches offers and puts them in that category; **skills to search for** from the
  skill dictionary (*React* also matches *React.js* and *ReactJS*); **own phrases** (one per line; variants with `|`,
  e.g. `C#|.NET` – the first goes to the board searches, all are used for matching), titles to skip (`senior`, `lead`), pages per phrase (default 2), *show the browser window*
  (helps when a board shows a verification screen).
- **My regions** – the *my regions* shortcut in the filters and rules.
- **Automatic rules** and **Blacklists** – see [Features](#for-every-account).
- **Commute** – your home (default *Jędrzejów*); computed after every fetch or with **Compute commute now**. Place
  names are sent to the public OpenStreetMap services (Nominatim, OSRM) and cached.
- **E-mail notifications** – after every fetch, one e-mail with the new offers a rule starred / marked interesting
  and, optionally, those with a CV match of at least N%. Any SMTP server (Gmail: `smtp.gmail.com`, STARTTLS, 587, an
  [app password](https://support.google.com/accounts/answer/185833)); **Send a test e-mail** checks it.
- **Google (Gmail and Calendar)** – off until you connect it. One-time setup in
  [Google Cloud Console](https://console.cloud.google.com/): create a project, enable the **Gmail API** and the
  **Google Calendar API**, set up the **OAuth consent screen** (External, add your Gmail address as a test user) and
  create an **OAuth client ID** (*Web application*) with the redirect URI shown in Settings
  (`http://127.0.0.1:5055/api/google/callback` locally). Download its JSON as **`data/google_client_secret.json`**, then
  click **Connect Google**. While the consent screen is in *Testing*, Google ends the sign-in after 7 days – switch it
  to *In production* (an unverified app just for you) to stay connected. Then turn on:
  - **top offers e-mail** – after every fetch, the N open offers that match your CVs best, from and to your Gmail
    (only when the list changed; **Send now** always sends);
  - **Google Calendar** – saving an interview date creates or moves its event (reminders a day and an hour before),
    clearing it removes the event;
  - **interview invitations** – after every fetch (or **Read Gmail now**) recent e-mails with interview words are read
    (read-only); those naming a company you applied to are listed under **Interview suggestions**.

  The tokens stay in the local database, nothing read from Gmail leaves your computer, **Disconnect** revokes the access
  and forgets what was read.
- **Follow-up** days, **offer liveness** (check after every fetch, check again after N hours), **job boards** on / off
  (and the list URLs of solid.jobs and inhire.io), **recent fetches**, **Account** (role, language, log in with
  another account).
- A city the panel does not know: `"extra_cities": {"Nagłowice": "swietokrzyskie"}` in `data/config.json`.

**Logging in.** `/login` and `/register` are the only pages open to guests. Logging in sets two JWTs as **HttpOnly,
SameSite=Strict cookies**: an access token (15 minutes) and a refresh token (30 days, sent only to `/api/auth/`, valid
once – reusing one ends every session of the account). Requests that change something carry the `csrf_access_token`
cookie in the `X-CSRF-TOKEN` header. Tokens are signed with `JOBS_SECRET_KEY` or a key generated once into
`data/secret_key`.

## API

The panel talks to a local HTTP API (`/api/...`), documented with **OpenAPI 3** in
[`backend/api/openapi.yaml`](backend/api/openapi.yaml) and browsable as **Swagger UI at
http://127.0.0.1:5055/api/docs** (served locally). A test fails when an endpoint is added or removed without updating
the specification.

| Module (`backend/api/`) | Endpoints |
|---|---|
| `health.py` | `GET /api/health` |
| `auth.py` | `POST /api/auth/register`, `/login`, `/refresh`, `/logout`, `GET /api/auth/me` – every other endpoint except `/api/health` and the docs answers `401` without a valid access token |
| `admin.py` | `GET /api/admin/users`, `PATCH /api/admin/users/<id>` (role), `PATCH /api/admin/offers/<uid>` (correct an offer) – admins only |
| `meta.py` | `GET /api/meta` – filter dictionaries, job categories with offer counts, CV profiles, statistics, recent fetches |
| `offers.py` | `GET /api/offers` (`status=<tab>`, e.g. `expired`, `categories=backend,data.analyst`, `limit` / `offset` + filters), `GET /api/offers/uids`, `PATCH /api/offers/<uid>`, `GET /api/offers/<uid>/text`, `/history`, `/interview.ics`, `POST /api/offers/bulk`, `POST /api/seen` |
| `sections.py` | `GET` / `POST /api/sections`, `PATCH` / `DELETE /api/sections/<id>`, `POST /api/sections/<id>/offers`, `/offers/remove` |
| `jobs.py` | `POST /api/scrape`, `POST /api/scrape/stop`, `GET /api/scrape/status`, `POST /api/alive` (the online check; admins only) |
| `settings.py` | `GET` / `PUT /api/config` |
| `requirements.py` | `GET /api/requirements.md` |
| `notify.py` | `POST /api/notify/test` |
| `google.py` | `GET /api/google/status`, `POST /api/google/connect`, `GET /api/google/callback` (public: Google's redirect), `DELETE /api/google/connection`, `POST /api/google/top-offers` |
| `google_interviews.py` | `GET /api/google/interviews`, `POST /api/google/interviews/scan`, `POST /api/google/interviews/<id>/accept`, `/dismiss` |
| `applications.py` | `GET /api/applications/stats` |
| `market.py` | `GET /api/market/skills`, `GET /api/market/salaries` |
| `cv.py` | `GET /api/cv/roles`, `POST /api/cv/extract`, `POST` / `GET` / `DELETE /api/cv/<profile_id>/file` (stored as a BLOB), `GET` / `POST /api/cv/tailor/<uid>` |
| `export.py` | `GET /api/export.xlsx`, `GET /api/export.csv` |
| `docs.py` | `GET /api/openapi.yaml`, `GET /api/docs` |
| `frontend.py` | everything else → the built React app (`frontend/dist`) |

Errors are JSON: `{"error": "<message>"}`.

## Troubleshooting

- Run **`docker compose exec backend python -m scraper.jobs.diagnose`** – it shows which job boards work, which do
  not, and why.
- "no connection" → internet / firewall / VPN.
- "HTTP 403/429" or "verification screen" → the board blocks bots; turn on *show the browser window* and try later.
- "EMPTY" with a working connection → the board changed its site; share `data/diagnostics.txt` with whoever maintains
  the adapters.
- Something is broken after an update: `docker compose up -d --build`.
- The panel does not show up: `docker compose ps` (all containers *healthy*?) and `docker compose logs -f backend`.
- `refresh.bat` fails: delete the `.venv` folder and run it again.

## For developers

```
backend/                  Python (Flask) – API + scraper
  app.py                  entry point: create_app() + `python backend/app.py` (gunicorn: app:app)
  api/                    HTTP API – one Flask Blueprint per entity + session.py (account), common.py (URL filters), offer_page.py (CV match, paging), openapi.yaml
  scraper/                logic, one package per area:
    storage/              SQLite (db.py + schema, migrations, filters, history, sections), backups, the Redis cache
    settings/             data/config.json and each account's own settings
    accounts/             panel accounts, the JWT signing key, refresh tokens
    parsing/              the Offer model, level / contract / English / employment heuristics, salaries, regions, skills
    web/                  HTTP session, Playwright (only when needed), generic fallbacks
    jobs/                 background jobs: runner, online check (alive.py), commute, notifications; CLI entry points
    cv/                   CV files (BLOBs), details, the tailored CV, match score, job titles of the profiles
    rules/                automatic rules and blacklists
    google/               Gmail and Google Calendar (OAuth, top offers e-mail, interview events, invitations in Gmail)
    insights/             market, pace, typical pay, application outcomes
    offers/               reposts, interview .ics, job requirements, saved views, the skills filter
    demo/                 made-up offers and a demo account for the README screenshots
    sources/              job board adapters (one file = one board, common Source class)
  tests/                  pytest (offline, never touches data/)
frontend/                 React + TypeScript + Vite + React Router + TanStack Query + shadcn/ui (Tailwind CSS v4)
  src/app/                routes, layout, header, providers
  src/features/           one folder per feature (offers, cv, rules, settings, sections, jobs, meta, auth, …):
                          types/, api/ (one request per file + its test), components/, pages/, index.ts
  src/shared/             UI components, translations (English + Polish), http client, helpers
  src/test/               MSW mock backend, fixtures, render helpers
docs/diagrams/            PlantUML sources and PNGs of the architecture diagrams
scripts/                  render-diagrams.bat; readme_media/ makes the screenshots and the tour
ai-docs/                  conventions for AI agents working in this repository
data/                     YOUR data: offers.db, config.json, backups – also mounted into Docker; never committed
```

Conventions (naming, tests, complexity, file length, translations) are in [`ai-docs/`](ai-docs). The markup uses semantic HTML5 elements
(`header`, `nav`, `main`, `search`, `section`, `article`, `aside`, `menu`, `fieldset`/`legend`, `output`, `time`,
`data`) rather than generic `div`s.

### Running locally (two terminals)

```
# 1) backend – http://127.0.0.1:5055
pip install -r backend/requirements-dev.txt && python -m playwright install chromium
python backend/app.py --no-browser

# 2) frontend with hot reload – http://localhost:5173
cd frontend && npm install && npm run dev
```

`npm run build` builds `frontend/dist`, which Flask serves – rebuild after frontend changes.

### Tests

```
cd backend  && pytest                      # API, docs ↔ code, parsers, database, CV files – offline, isolated temp data
                                           # (also: no function more complex than 6, no file longer than 250 lines)
cd frontend && npm test                    # Vitest + Testing Library + MSW: API hooks, views with the router
cd backend  && pytest --cov                # the same + coverage report; fails below 80%
cd frontend && npm run test:coverage       # coverage report in frontend/coverage/; fails below 80%
cd frontend && npm run typecheck && npm run lint
```

Frontend tests run against `src/test/server.ts`, a **fake backend** (MSW, its endpoints in `src/test/mock/`) that filters, pages and remembers changes
like the real API, and check what the user sees, the URL and the TanStack Query cache. Backend tests never touch your
real `data/` (`tests/conftest.py` redirects it to a temporary folder); job board adapters and Playwright are tested
with fakes – no internet and no Chromium needed. **Coverage minimum: 80%** for the backend and the frontend.

Current numbers (December 2026):

| Part | Tests | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|---:|
| **Backend** (pytest) | 623 | **93.0%** | – | – | – |
| **Frontend** (Vitest) | 484 | **90.8%** | **85.8%** | **84.9%** | **92.2%** |
| Minimum | | 80% | 80% | 80% | 80% |

**Screenshots and the tour** – `.venv\Scripts\python.exe scripts\readme_media\run.py` builds the frontend, fills a
temporary folder with demo data (never your `data/`) and photographs the panel in a headless Chromium
(`run.py 03 25` for single screenshots, `--tour`, `--video`). **Diagrams** – `scripts\render-diagrams.bat`.

### CI/CD (GitHub Actions)

- **`ci.yml`** – on every push to `main` and on pull requests: backend tests with coverage, frontend Prettier + ESLint
  + tests with coverage + type check + build, then both Docker images and a smoke test (`docker compose up`: the
  panel, the API, /api/docs, Redis from the backend, the database in the mounted `data/`).
- **`release.yml`** – on a version tag (`v*`): the full CI, then the images are published to GitHub Container
  Registry.

## Fair use

You collect publicly visible offers for your own use. Some job boards forbid automated collection in their terms –
that is why the scraper is slow, never logs in, does not bypass protections, and the data should not be republished.
Remotive requires linking back to their site when using their offers – the panel always links to the original.

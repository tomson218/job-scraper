# UML diagrams – job-scraper

UML diagrams of the job-scraper project, drawn from the code on `main` (December 2026).

- `src/*.mmd` – Mermaid sources (edit these). GitHub renders the same diagrams inline below.
- `png/*.png` – rendered previews.

Re-render the previews after editing a source:

```bash
npx -p @mermaid-js/mermaid-cli mmdc -i src/02-component.mmd -o png/02-component.png -b white -s 2
```

Mermaid has no native use case diagram, so the use case diagram is drawn as a flowchart (actors as stadiums, use cases as rounded shapes).

## Contents

01. [Use case diagram](#01-use-case) – Who uses the panel and what for; the scheduler and outside services as secondary actors.
02. [Component diagram – whole system](#02-component) – Frontend, backend packages (api/, scraper/*), the scheduler, storage and outside services.
03. [Class diagram – scraping core](#03-class-scraping) – Runner, Context, the Source base class with its 13 job board adapters, Offer, Http, Browser, OfferCache.
04. [Data model (ER diagram)](#04-er-data-model) – SQLite schema version 12 from backend/scraper/storage/db_schema.py.
05. [Sequence diagram – a scrape](#05-sequence-scrape) – POST /api/scrape, the background thread, the Redis cache, saving offers and the panel polling the status.
06. [Sequence diagram – login and token refresh](#06-sequence-auth) – JWT cookies, the login gate, refresh-token rotation (FIRST / RACE / REUSED / UNKNOWN) and the frontend retry.
07. [Activity diagram – one job board](#07-activity-run-source) – Source.fetch() and Runner._run_source(): cache, errors, filtering, dedup, upsert.
08. [Activity diagram – online check](#08-activity-alive-check) – How scraper/jobs/alive.py decides ok / dead / unknown.
09. [State diagram – offer](#09-state-offer) – Per-user status (offer_state.status) and the online state (offers.alive).
10. [Component diagram – frontend](#10-component-frontend) – Routes, pages, features and the shared http / i18n layers.

<a id="01-use-case"></a>

## 01. Use case diagram

Who uses the panel and what for; the scheduler and outside services as secondary actors.

Source: [src/01-use-case.mmd](src/01-use-case.mmd) · Preview: [png/01-use-case.png](png/01-use-case.png)

```mermaid
%% Use case diagram (Mermaid has no native use case type – actors are stadiums, use cases are ellipses)
flowchart LR
    user(["👤 Job seeker<br/>(panel account)"])
    sched(["⏱ Scheduler<br/>(Docker profile /<br/>Task Scheduler)"])

    subgraph panel["job-scraper panel"]
        direction TB
        UC1(["Register / log in"])
        UC2(["Browse and filter offers<br/>(tabs, filters, sort by CV fit)"])
        UC3(["Change offer status, star,<br/>note, interview date"])
        UC4(["Bulk actions and named sections"])
        UC8(["Manage CV profiles,<br/>upload and tailor CV"])
        UC9(["Define automatic rules and<br/>blacklists, preview, undo"])
        UC10(["Edit settings and job requirements"])
        UC11(["View market report and<br/>application stats"])
        UC12(["Export CSV / XLSX,<br/>interview .ics"])
        UC5(["Start / stop a scrape<br/>«include» online check, then per account:<br/>commute, rules, e-mail"])
        UC6(["Check whether offers<br/>are still online"])
        UC7(["Compute commute"])
        UC13(["Send e-mail with new<br/>offers worth seeing"])
    end

    boards(["🌐 Job boards"])
    osm(["🗺 OpenStreetMap<br/>Nominatim + OSRM"])
    smtp(["✉ SMTP server"])

    user --> UC1 & UC2 & UC3 & UC4 & UC8 & UC9 & UC10 & UC11 & UC12 & UC5 & UC6 & UC7
    sched --> UC5
    UC5 --> boards
    UC6 --> boards
    UC7 --> osm
    UC13 --> smtp
    UC5 -.->|«include»| UC13
```

<a id="02-component"></a>

## 02. Component diagram – whole system

Frontend, backend packages (api/, scraper/*), the scheduler, storage and outside services.

Source: [src/02-component.mmd](src/02-component.mmd) · Preview: [png/02-component.png](png/02-component.png)

```mermaid
%% Component diagram – runtime containers, backend packages and external systems
flowchart TB
    browser["«client»<br/>Web browser"]

    subgraph FE["«component» frontend (React + TypeScript, Vite build served by nginx)"]
        direction LR
        app["app/<br/>routes · AppLayout · providers"]
        feats["features/<br/>offers · sections · jobs · cv · rules ·<br/>market · applications · requirements ·<br/>settings · auth · meta"]
        shared["shared/<br/>http client (axios + CSRF + token refresh) ·<br/>i18n (en / pl) · UI components"]
        app --> feats --> shared
    end

    subgraph BE["«component» backend (Flask + gunicorn)"]
        direction TB
        subgraph API["api/ – one Blueprint per entity"]
            gate["auth.login_gate<br/>(JWT cookies)"]
            bps["health · auth · meta · offers · sections ·<br/>jobs · settings · requirements · notify ·<br/>market · applications · rules · cv · export · docs"]
            spa["frontend.py<br/>(serves dist/, SPA fallback)"]
            gate --> bps
        end
        subgraph SCR["scraper/ – domain logic"]
            jobs["jobs/<br/>Runner · alive · travel · notify · run (CLI)"]
            sources["sources/<br/>13 job board adapters"]
            offers["offers/ · rules/ · cv/ · insights/<br/>requirements · rules_match · fit · market"]
            parsing["parsing/<br/>Offer model · detect · salary · geo · skills"]
            web["web/<br/>Http (requests) · Browser (Playwright)"]
            accounts["accounts/<br/>users · refresh_tokens · secret_key"]
            settings["settings/<br/>config.json · settings_store"]
            storage["storage/<br/>db · schema · migrations · pool ·<br/>filters · sections · watch · cache · backup"]
        end
        bps --> jobs & offers & accounts & settings & storage
        jobs --> sources --> web
        sources --> parsing
        jobs --> offers
        offers --> storage
        jobs --> storage
        accounts --> storage
        settings --> storage
    end

    sched["«container» scheduler<br/>python -m scraper.jobs.run"]
    redis[("«cache» Redis<br/>search results · expired URLs")]
    sqlite[("«database» SQLite<br/>data/offers.db")]
    files[["«files» data/<br/>config.json · cv/ · backups/"]]
    ext_boards["«external» Job boards<br/>JSON APIs / HTML / Chromium"]
    ext_osm["«external» Nominatim + OSRM"]
    ext_smtp["«external» SMTP"]

    browser -->|HTTP /| FE
    shared -->|"REST /api (JSON, cookies)"| gate
    sched --> jobs
    storage --> sqlite
    storage --> redis
    settings --> files
    offers --> files
    web -->|HTTPS| ext_boards
    jobs -->|alive check HTTPS| ext_boards
    jobs -->|commute| ext_osm
    jobs -->|e-mail| ext_smtp
```

<a id="03-class-scraping"></a>

## 03. Class diagram – scraping core

Runner, Context, the Source base class with its 13 job board adapters, Offer, Http, Browser, OfferCache.

Source: [src/03-class-scraping.mmd](src/03-class-scraping.mmd) · Preview: [png/03-class-scraping.png](png/03-class-scraping.png)

```mermaid
%% Class diagram – scraping core (scraper/jobs, scraper/sources, scraper/web, scraper/storage/cache)
classDiagram
    direction TB

    class Runner {
        -_thread: Thread
        -_stop: Event
        +log_lines: deque~str~
        +state: dict
        +start(only) bool
        +start_alive(uids) bool
        +start_travel(user_id, uids) bool
        +stop()
        +running: bool
        +status() dict
        +run(only, check_alive) dict
        +run_alive(uids) dict
        +run_travel(user_id, uids) dict
        -_run_source(cls, ctx, cfg) dict
        -_after_fetch(user_id, started)
        -_alive(cfg, uids) dict
        -_travel(cfg, user_id, uids) dict
        -_rules(cfg, user_id) dict
        -_notify(cfg, user_id, since) dict
        -_backup()
    }
    note for Runner "Singleton RUNNER – one job at a time,<br/>the panel polls status() every second"

    class Context {
        +cfg: dict
        +log: Callable
        +should_stop: Callable
        +http: Http
        +cache: OfferCache
        -_browser: Browser
        +browser: Browser «lazy»
        +close()
    }

    class Source {
        <<abstract>>
        +key: str$
        +name: str$
        +local_filter: bool$
        +ctx: Context
        +cfg: dict
        +max_pages: int
        +keywords: list~str~
        +fetch() list~Offer~
        +search(term) list~Offer~*
        +tag(offers, entry) list~Offer~
        +log(msg)
        +search_term(entry)$ str
        +label(entry)$ str
    }

    class ListingSource {
        +local_filter = True
        +fetch() list~Offer~
    }

    class JustJoin
    class NoFluffJobs
    class Pracuj
    class TheProtocol
    class Olx
    class LinkedIn
    class Remotive {
        +fetch() list~Offer~
    }
    class Cbop
    class PracaPl
    class InfoPraca
    class Aplikuj
    class SolidJobs
    class InHire

    Source <|-- JustJoin
    Source <|-- NoFluffJobs
    Source <|-- Pracuj
    Source <|-- TheProtocol
    Source <|-- Olx
    Source <|-- LinkedIn
    Source <|-- Remotive
    Source <|-- Cbop
    Source <|-- PracaPl
    Source <|-- InfoPraca
    Source <|-- Aplikuj
    Source <|-- ListingSource
    ListingSource <|-- SolidJobs
    ListingSource <|-- InHire

    class Offer {
        <<dataclass>>
        +source: str
        +title: str
        +url: str
        +company: str
        +location: str
        +remote: bool
        +salary_min / salary_max: float
        +salary_currency / period / text: str
        +level: str
        +published_at: str
        +tags: list~str~
        +keywords: list~str~
        +contracts: list~str~
        +employment: list~str~
        +work_mode: str
        +company_url: str
        +uid: str «property»
        +dup_key: str «property»
        +finalize() Offer
        +monthly_range() tuple
        +to_row() dict
    }

    class Http {
        +get(url, params, headers, timeout) Response
        +post_json(url, body, ...) Response
        -_wait()
        -_check(r)$
    }
    class Browser {
        +headless: bool
        +render(url, scrolls, wait_ms, click_more) dict
        +close()
        -_dismiss_popups(page)$
    }
    class OfferCache {
        +is_on: bool
        +search(source, term, pages, run) tuple
        +cached_search(...) list~Offer~
        +save_search(...)
        +mark_expired(urls)
        +forget_expired(url)
        +expired_urls(urls) set~str~
        +warm_expired(load_urls) int
    }
    class FatalSourceError {
        +fatal = True
    }
    class Blocked
    Exception <|-- FatalSourceError
    Exception <|-- Blocked

    Runner ..> Context : creates per run
    Runner ..> Source : instantiates each enabled adapter
    Runner ..> Offer : filters, dedups, db.upsert()
    Context *-- Http
    Context o-- Browser
    Context o-- OfferCache
    Source --> Context
    Source ..> Offer : produces
    Source ..> FatalSourceError : raises
    Http ..> Blocked : raises
```

<a id="04-er-data-model"></a>

## 04. Data model (ER diagram)

SQLite schema version 12 from backend/scraper/storage/db_schema.py.

Source: [src/04-er-data-model.mmd](src/04-er-data-model.mmd) · Preview: [png/04-er-data-model.png](png/04-er-data-model.png)

```mermaid
%% Data model (SQLite schema v12, scraper/storage/db_schema.py) as an entity-relationship diagram
erDiagram
    users ||--o{ refresh_tokens : "has"
    users ||--|| user_settings : "has"
    users ||--o{ offer_state : "marks"
    users ||--o{ offer_sections : "owns"
    offers ||--o{ offer_state : "per user"
    offers ||--o{ offer_events : "timeline"
    offers ||--o{ offer_section_items : "listed in"
    offer_sections ||--o{ offer_section_items : "contains"
    offers ||--o{ rule_log : "changed by rules"
    offers |o--o{ offers : "dup_of (variant)"

    users {
        INTEGER id PK
        TEXT email
        TEXT password_hash
        TEXT created_at
    }
    refresh_tokens {
        TEXT jti PK
        INTEGER user_id FK
        TEXT expires_at
        TEXT revoked_at
        INTEGER rotated
    }
    user_settings {
        INTEGER user_id PK
        TEXT settings "JSON"
        TEXT updated_at
    }
    offers {
        TEXT uid PK "sha1(source|url)"
        TEXT source
        TEXT title
        TEXT company
        TEXT location
        TEXT url
        TEXT dup_key
        TEXT dup_of FK
        REAL salary_month_min
        REAL salary_month_max
        TEXT level
        TEXT work_mode
        TEXT contract
        TEXT employment
        TEXT voivodeship
        TEXT tags
        TEXT keywords
        TEXT alive "ok/dead/unknown"
        REAL req_years
        TEXT english
        TEXT page_skills
        TEXT page_text
        TEXT first_seen
        TEXT last_seen
    }
    offer_state {
        INTEGER user_id PK
        TEXT uid PK
        TEXT status "new/interesting/applied/interview/rejected/hidden"
        INTEGER starred
        TEXT note
        TEXT applied_cv
        TEXT rule_applied
        TEXT followup_at
        TEXT interview_at
        REAL travel_km
        REAL travel_min
    }
    offer_events {
        INTEGER id PK
        TEXT uid FK
        TEXT event
        TEXT cv
        TEXT at
    }
    offer_sections {
        INTEGER id PK
        INTEGER user_id FK
        TEXT name
        TEXT created_at
    }
    offer_section_items {
        INTEGER section_id PK
        TEXT uid PK
        TEXT added_at
    }
    rule_log {
        INTEGER batch
        TEXT uid FK
        TEXT rule
        TEXT prev_status
        TEXT new_status
        TEXT ts
    }
    runs {
        INTEGER id PK
        TEXT started
        TEXT finished
        TEXT stats "JSON per source"
    }
    geocache {
        TEXT query PK
        REAL lat
        REAL lon
    }
    routecache {
        TEXT key PK
        REAL km
        REAL minutes
    }
    meta {
        TEXT key PK
        TEXT value
    }
```

<a id="05-sequence-scrape"></a>

## 05. Sequence diagram – a scrape

POST /api/scrape, the background thread, the Redis cache, saving offers and the panel polling the status.

Source: [src/05-sequence-scrape.mmd](src/05-sequence-scrape.mmd) · Preview: [png/05-sequence-scrape.png](png/05-sequence-scrape.png)

```mermaid
%% Sequence diagram – starting a scrape from the panel (POST /api/scrape) and the background run
sequenceDiagram
    autonumber
    actor U as User
    participant FE as React panel<br/>(features/jobs)
    participant API as api/jobs.py
    participant R as Runner (RUNNER)
    participant T as worker Thread
    participant S as Source adapter
    participant C as OfferCache (Redis)
    participant W as Job board
    participant DB as storage/db (SQLite)

    U->>FE: click "Fetch offers"
    FE->>API: POST /api/scrape {only?}
    API->>R: start(only)
    alt a job is already running
        R-->>API: False
        API-->>FE: 200 {status, started: false}
    else idle
        R->>T: Thread(target=run).start()
        R-->>API: True
        API-->>FE: 200 {status, started: true}
    end

    par background run
        T->>DB: backup.create(), config.load(), db.init()
        T->>C: warm_expired(db.dead_urls)
        loop each enabled job board
            T->>S: cls(ctx).fetch()
            loop each keyword phrase
                S->>C: search(key, term, pages, run)
                alt cached
                    C-->>S: offers (from cache)
                else miss
                    S->>W: HTTP GET / POST or Browser.render()
                    W-->>S: JSON / HTML
                    S->>S: parse → Offer.finalize()
                    S->>C: save_search(...)
                end
            end
            S-->>T: list[Offer]
            T->>C: expired_urls(urls)
            T->>T: drop excluded / expired, match keywords, dedup by uid
            T->>DB: upsert(kept) → new count
        end
        T->>DB: save_run(started, stats)
        opt alive_check.after_scrape
            T->>T: _alive() → alive.run_check()
        end
        loop each account (users.all_ids)
            T->>T: _travel() · _rules() · _notify()
        end
    and panel polling
        loop every second while running
            FE->>API: GET /api/scrape/status
            API->>R: status()
            R-->>FE: state + last log lines
        end
    end
    FE->>U: progress bar done, offer list refreshed
```

<a id="06-sequence-auth"></a>

## 06. Sequence diagram – login and token refresh

JWT cookies, the login gate, refresh-token rotation (FIRST / RACE / REUSED / UNKNOWN) and the frontend retry.

Source: [src/06-sequence-auth.mmd](src/06-sequence-auth.mmd) · Preview: [png/06-sequence-auth.png](png/06-sequence-auth.png)

```mermaid
%% Sequence diagram – login, login gate and refresh-token rotation (api/auth.py, shared/lib/http/tokenRefresh.ts)
sequenceDiagram
    autonumber
    actor U as User
    participant FE as React panel<br/>(axios client)
    participant G as login_gate<br/>(before_request)
    participant A as api/auth.py
    participant US as accounts/users
    participant RT as accounts/refresh_tokens
    participant X as any /api endpoint

    U->>FE: e-mail + password
    FE->>A: POST /api/auth/login
    A->>US: authenticate(email, password)
    alt wrong credentials
        US-->>A: None
        A-->>FE: 401 "wrong e-mail or password"
    else ok
        US-->>A: account
        A->>RT: save(jti, user_id, expires_at)
        A-->>FE: 200 account + Set-Cookie access, refresh, csrf_*
    end

    FE->>G: GET /api/offers (access cookie)
    G->>G: verify_jwt_in_request()
    G->>X: allowed
    X-->>FE: 200 data

    Note over FE,G: later – the access token has expired
    FE->>G: PATCH /api/offers/uid (+ X-CSRF-TOKEN)
    G-->>FE: 401 session expired
    FE->>A: POST /api/auth/refresh (refresh cookie + csrf_refresh_token)<br/>parallel 401s share one refresh
    A->>RT: use(jti)
    alt FIRST – valid
        RT-->>A: FIRST (token revoked, rotated=1)
        A-->>FE: new access + new refresh cookies
    else RACE – rotated moments ago by a parallel call
        RT-->>A: RACE
        A-->>FE: new access cookie only
    else REUSED / UNKNOWN
        RT-->>A: REUSED (all sessions of the account revoked) / UNKNOWN
        A-->>FE: 401 + cookies removed
        FE->>U: notifySessionExpired() → /login
    end
    FE->>G: repeat PATCH once
    G->>X: allowed
    X-->>FE: 200
```

<a id="07-activity-run-source"></a>

## 07. Activity diagram – one job board

Source.fetch() and Runner._run_source(): cache, errors, filtering, dedup, upsert.

Source: [src/07-activity-run-source.mmd](src/07-activity-run-source.mmd) · Preview: [png/07-activity-run-source.png](png/07-activity-run-source.png)

```mermaid
%% Activity diagram – one job board inside Runner._run_source() and Source.fetch()
flowchart TD
    start((start)) --> inst["src = cls(ctx)"]
    inst --> kw{"next keyword phrase?<br/>and not stop requested"}
    kw -- no --> collected["all offers collected"]
    kw -- yes --> cache{"result in Redis<br/>cache?"}
    cache -- yes --> tag
    cache -- no --> fetch["search(term):<br/>HTTP / Playwright → parse → Offer.finalize()"]
    fetch --> ok{"error?"}
    ok -- no --> save["save to cache"] --> tag["tag offers with the phrase,<br/>errors_in_row = 0"] --> kw
    ok -- yes --> cnt["log short_error,<br/>errors_in_row += 1"]
    cnt --> fatal{"fatal error, or 3 errors<br/>in a row with nothing found?"}
    fatal -- no --> kw
    fatal -- yes --> raise["raise FatalSourceError"] --> err["stats: found 0, error msg"] --> stop((end))

    collected --> exp["drop URLs known to be expired (cache)"]
    exp --> each{"next offer?"}
    each -- no --> up["db.upsert(kept)<br/>new offers / variants (dup_of)"] --> st["stats: found, new, secs"] --> stop
    each -- yes --> valid{"has title and URL,<br/>not excluded phrase?"}
    valid -- no --> each
    valid -- yes --> strict{"strict_title_match and<br/>no keyword in title/tags?"}
    strict -- yes --> each
    strict -- no --> dup{"uid already kept?"}
    dup -- yes --> merge["merge keywords into kept offer"] --> each
    dup -- no --> keep["keep offer"] --> each
```

<a id="08-activity-alive-check"></a>

## 08. Activity diagram – online check

How scraper/jobs/alive.py decides ok / dead / unknown.

Source: [src/08-activity-alive-check.mmd](src/08-activity-alive-check.mmd) · Preview: [png/08-activity-alive-check.png](png/08-activity-alive-check.png)

```mermaid
%% Activity diagram – "is the offer still online?" check (scraper/jobs/alive.py)
flowchart TD
    s((start)) --> load["load offers to check<br/>(all or selected uids)"]
    load --> group["group by job board host"]
    group --> fork{{"fork: one thread per host"}}
    fork --> next{"next offer on this host?<br/>and not stopped"}
    next -- no --> join{{"join threads"}}
    next -- yes --> get["GET url (follow redirects),<br/>pause between requests"]
    get --> code{"response"}
    code -- "404 / 410" --> dead["dead: removed from the job board"]
    code -- "redirect to list / home" --> dead2["dead: redirect to the list"]
    code -- "403 / 429 / challenge / no network" --> unk["unknown: try next time"]
    code -- "200" --> text{"page text contains an<br/>expired-offer phrase?"}
    text -- yes --> dead3["dead: offer expired"]
    text -- no --> okk["ok + extract required years,<br/>skills, English level, employer URL"]
    dead & dead2 & dead3 --> gone["mark expired in Redis,<br/>release from starred / interesting lists"]
    gone --> saveR["save_result()"]
    okk --> saveR
    unk --> saveR
    saveR --> next
    join --> e((end: counts ok / dead / unknown))
```

<a id="09-state-offer"></a>

## 09. State diagram – offer

Per-user status (offer_state.status) and the online state (offers.alive).

Source: [src/09-state-offer.mmd](src/09-state-offer.mmd) · Preview: [png/09-state-offer.png](png/09-state-offer.png)

```mermaid
%% State diagram – an offer's per-user status (offer_state.status) and its online state (offers.alive)
stateDiagram-v2
    direction LR
    state "Per-user status" as Status {
        [*] --> new : first seen by a scrape
        new --> interesting : user / rule
        new --> hidden : user / rule / blacklist
        new --> rejected : user / rule
        interesting --> applied : "Apply with CV"
        applied --> interview : interview date set
        applied --> rejected : employer said no
        interview --> rejected
        interesting --> hidden
        hidden --> new : undo rules / manual
        rejected --> new : manual
        note right of applied
            each change is written to offer_events
            (timeline); a follow-up reminder can be logged
        end note
    }
    state "Online state" as Alive {
        [*] --> not_checked
        not_checked --> ok : 200
        not_checked --> dead : 404 / redirect / expired text
        not_checked --> unknown : blocked / no network
        unknown --> ok
        unknown --> dead
        ok --> dead : later check
        dead --> [*] : leaves starred / interesting lists
    }
```

<a id="10-component-frontend"></a>

## 10. Component diagram – frontend

Routes, pages, features and the shared http / i18n layers.

Source: [src/10-component-frontend.mmd](src/10-component-frontend.mmd) · Preview: [png/10-component-frontend.png](png/10-component-frontend.png)

```mermaid
%% Component diagram – frontend routes, features and shared layers (frontend/src)
flowchart TB
    main["main.tsx<br/>createBrowserRouter(routes)"] --> prov["AppProviders<br/>QueryClient · SessionExpiryListener ·<br/>Tooltip · Confirm · Toaster"]
    prov --> routes

    subgraph routes["app/routes.tsx"]
        direction LR
        auth_l["AuthLayout (guests)<br/>/login · /register"]
        prot["ProtectedRoute → AppLayout<br/>Header · MainNav · LanguageToggle"]
    end

    prot --> p_off["/offers/:tab<br/>OffersPage"]
    prot --> p_cv["/cv<br/>CvPage"]
    prot --> p_req["/requirements<br/>RequirementsPage"]
    prot --> p_mkt["/market<br/>MarketPage"]
    prot --> p_st["/statistics<br/>StatisticsPage"]
    prot --> p_set["/settings<br/>SettingsPage"]
    auth_l --> p_auth["LoginPage · RegisterPage"]

    subgraph features["features/* (api · components · hooks · model · types)"]
        f_off["offers<br/>OfferList · OfferFilters · BulkBar ·<br/>filters/url · useOfferActions"]
        f_sec["sections<br/>SectionBar"]
        f_jobs["jobs<br/>JobProgress · useJobFinished"]
        f_rules["rules"]
        f_meta["meta"]
        f_cv["cv"]
        f_req["requirements"]
        f_mkt["market"]
        f_app["applications"]
        f_set["settings"]
        f_auth["auth"]
    end

    p_off --> f_off & f_sec & f_jobs & f_rules & f_meta
    p_cv --> f_cv
    p_req --> f_req
    p_mkt --> f_mkt
    p_st --> f_app
    p_set --> f_set
    p_auth --> f_auth

    subgraph shared["shared/"]
        http["lib/http<br/>createHttpClient (axios) ·<br/>withCsrfHeader · refreshOnUnauthorized ·<br/>sessionEvents"]
        i18n["i18n<br/>translate · en + pl dictionaries"]
        ui["components/ui · hooks · format"]
    end
    features --> http & i18n & ui
    http -->|"/api (JSON, JWT cookies)"| backend[("Flask backend")]
```

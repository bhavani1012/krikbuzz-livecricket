# Krikbuzz Live – System Architecture

## 1. System Overview & High-Level Architecture Diagram

**Krikbuzz Live** is a full-stack real-time cricket match centre built with a **React 18 + Vite** frontend and a **Python 3.11 + FastAPI** backend backed by **SQLite** (SQLAlchemy 2.0 ORM, WAL mode, foreign keys enabled). It streams automatic ball-by-ball updates via native **WebSockets** with lock-synchronized replay, persists match history and user activity in SQLite, and optionally integrates **Google Gemini** (`google-genai`) with safe deterministic fallbacks for Ask the Match, one-line commentary, and chat moderation.

```mermaid
flowchart LR
    User["User (Desktop / Android Browser)"] --> FE["React 18 + Vite Frontend\n(Bootstrap 5, React Router, Axios)"]

    subgraph LocalOnly["LOCAL ONLY / NOT YET DEPLOYED"]
        SW["Workbox Service Worker\n(Static assets only;\n/api & /ws = NetworkOnly)"]
    end

    FE -.-> SW
    FE --> LS["localStorage\n(JWT auth + bounded read-only\npublic match snapshot cache)"]

    FE -->|"REST JSON (Axios)\nAuthorization: Bearer JWT"| API["FastAPI Backend\n(Uvicorn ASGI)"]
    FE <-->|"Native WebSocket\n/ws?matchId=demo&since=seq"| WSM["ConnectionManager\n(per-match asyncio.Lock)"]

    API --> SVC["Services Layer\n(auth, match, scoring, prediction,\nleaderboard, chat, moderation, ai)"]
    API --> SIM["SimulatorWorker\n(Singleton background loop, 3.0s)"]

    SIM -->|"Commit BEFORE broadcast"| DB[("SQLite (krikbuzz.db)\nWAL mode + FK ON")]
    SVC <--> DB
    SIM -->|"Broadcast ball / prediction_scored"| WSM
    SIM -->|"Async background task"| AI["ai_service\n(commentary)"]
    SVC -->|"Ask / Moderation"| AI
    AI -.->|"Optional when GEMINI_API_KEY is set"| Gemini["Google Gemini API\n(gemini-2.5-flash)"]
    AI -->|"Persist commentary"| DB
    AI -->|"Broadcast commentary event"| WSM
```

---

## 2. Component & Service Interactions

### Frontend (`frontend/src/`)
- **Routing & Layouts**: `App.jsx` routes inside `MainLayout` (`/`, `/matches/:id`, `/history`, `/history/:historyId`, `/predictions`, `/leaderboard`, `/chat`, `/ask`, `/profile`, `/admin`) and `AuthLayout` (`/login`, `/signup`).
- **API Client (`services/api.js`)**: Axios instance configured with `VITE_API_BASE_URL` (defaults to `http://localhost:8000` on `localhost`/`127.0.0.1`, or same-origin paths on LAN/proxy hosts). Request interceptor attaches `Authorization: Bearer <token>` from `localStorage`. Response interceptor dispatches `krikbuzz:unauthorized` on `401` (excluding `/api/auth/login` and `/api/auth/signup`).
- **Domain Services (`services/`)**: `authService.js`, `matchService.js`, `predictionService.js`, `chatService.js`, and `aiService.js` isolate REST calls from UI components.
- **Auth State (`context/AuthContext.jsx`, `hooks/useAuth.js`)**: Persists JWT token and user profile in `localStorage`, validates session via `GET /api/auth/me` on mount, and clears session on logout or unauthorized event.
- **Realtime Hook (`hooks/useWebSocket.js`)**: Connects to `ws://localhost:8000/ws` on localhost (or `VITE_WS_BASE_URL` / same-origin WS proxy), tracks `lastSeqRef`, deduplicates by `seq`, handles `ping`/`pong` keepalive every 25 seconds, listens to browser `online`/`offline` events, reconnects with capped exponential backoff (`1s` to `15s`), and exposes `{ status, lastSeq }`.

### Backend (`backend/app/`)
- **Entrypoint (`main.py`)**: FastAPI `lifespan` initializes SQLite tables safely (`Base.metadata.create_all` — never drops data), ensures the permanent `demo` match exists, optionally seeds an admin account if `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set, and starts the single `demo` simulator loop when `AUTO_START_SIMULATOR=true`. Stops all background simulator and commentary tasks cleanly on shutdown.
- **Routers (`api/`)**: Thin route handlers for `auth.py`, `matches.py`, `predictions.py`, `leaderboard.py`, `chat.py`, `ask.py`, and `admin.py`, delegating business logic to `services/`.
- **Database (`database.py`)**: SQLAlchemy 2.0 engine configured with `check_same_thread=False`, `timeout=30`, and SQLite connect pragmas: `PRAGMA foreign_keys=ON`, `PRAGMA journal_mode=WAL`, and `PRAGMA busy_timeout=5000`.
- **External AI (`google-genai`)**: Invoked off the event loop via `asyncio.to_thread` with `asyncio.wait_for(..., timeout=GEMINI_TIMEOUT_SECONDS)` (default `8.0s`). If `GEMINI_API_KEY` is blank or Gemini fails, deterministic local fallbacks handle the request safely.

---

## 3. Database Data Model (6 Actual Tables)

There are **exactly 6 relational tables** in SQLite.

> **Important:** There is **no `leaderboard` table** in the database. Leaderboard rankings are computed dynamically via a SQL aggregation query (`SUM`, `COUNT`, `CASE`, `GROUP BY`) joining `users` and `predictions` in `backend/app/services/leaderboard_service.py`.

```mermaid
erDiagram
    users ||--o{ predictions : submits
    users ||--o{ chat_messages : posts
    matches ||--o{ innings : contains
    matches ||--o{ balls : records
    matches ||--o{ predictions : tracks
    matches ||--o{ chat_messages : hosts
    innings ||--o{ balls : contains

    users {
        int id PK
        string name
        string email UK
        string password_hash
        string role
        datetime created_at
    }
    matches {
        string id PK
        string title
        string team_a
        string team_b
        string format
        int overs_limit
        string status
        int current_innings
        string toss_winner
        string toss_decision
        string venue
        bool is_demo
        datetime created_at
        datetime updated_at
    }
    innings {
        int id PK
        string match_id FK
        int innings_number
        string batting_team
        string bowling_team
        int total_runs
        int wickets
        int legal_balls
        int extras
        int wides
        int no_balls
        int byes
        int leg_byes
        int target
        string status
        datetime created_at
        datetime updated_at
    }
    balls {
        int id PK
        string match_id FK
        int innings_id FK
        int innings_number
        int seq
        int over_number
        int ball_in_over
        string over_label
        string batsman
        string non_striker
        string bowler
        int runs_off_bat
        int extra_runs
        string extra_type
        int total_runs
        bool is_legal
        bool is_wicket
        string wicket_type
        string dismissed_player
        string event_type
        text commentary
        datetime created_at
    }
    predictions {
        int id PK
        int user_id FK
        string match_id FK
        int innings
        int over
        string bucket
        int actual_runs
        string actual_bucket
        int points_awarded
        string status
        datetime created_at
        datetime scored_at
    }
    chat_messages {
        int id PK
        string match_id FK
        int user_id FK
        string user_name
        text text
        string moderation_status
        string moderation_reason
        datetime created_at
    }
```

### Constraints, Indexes & Key Notes
- **`users`**: `id` PK (indexed), `email` `UNIQUE` (indexed, stored lowercase), `role` defaults to `"fan"`. `password_hash` stores bcrypt hashes only and is never exposed by API endpoints.
- **`matches`**: `id` string PK (`"demo"` for the permanent India vs Australia match), `overs_limit` default `20`, `current_innings` default `1`, `is_demo` boolean flag.
- **`innings`**: FK `match_id -> matches.id` (`ON DELETE CASCADE`, indexed); `UNIQUE(match_id, innings_number)` (`uq_innings_match_number`). Stores running totals (`total_runs`, `wickets`, `legal_balls`, `extras`, `wides`, `no_balls`, `byes`, `leg_byes`, `target`, `status`).
- **`balls`**: FKs `match_id -> matches.id` and `innings_id -> innings.id` (`ON DELETE CASCADE`, indexed); `UNIQUE(match_id, seq)` (`uq_balls_match_seq`); composite index `ix_balls_match_innings_over(match_id, innings_number, over_number)`. `extra_type` holds `wide`, `noball`, `bye`, `legbye`, or `NULL`.
- **`predictions`**: FKs `user_id -> users.id` and `match_id -> matches.id` (`ON DELETE CASCADE`, indexed); `UNIQUE(user_id, match_id, innings, over)` (`uq_prediction_user_match_innings_over`). `bucket` is `"0-5"`, `"6-10"`, or `"11+"`; `status` starts `"pending"` and becomes `"scored"`.
- **`chat_messages`**: FKs `match_id -> matches.id` and `user_id -> users.id` (`ON DELETE CASCADE`, indexed); stores `user_name`, `text`, `moderation_status` (default `"approved"`), and optional `moderation_reason`.
- **Dynamic Leaderboard (`leaderboard_service.py`)**: Aggregates `predictions` joined with `users` per `match_id`, ordering by `total_points DESC`, `exact_hits DESC`, `adjacent_hits DESC`, `name ASC`.
- **Read-Only Completed Match History (`match_service.py`)**: No separate history table is required. For looping `is_demo=True` matches, consecutive `(odd, even)` innings pairs are exposed as completed matches (`demo-m1`, `demo-m2`, …) only when both innings have `status == "completed"` and flipped teams (`inn1.batting_team == inn2.bowling_team` and vice versa). Non-demo matches require `match.status == "completed"` and **exactly two** valid completed innings.

---

## 4. REST API Architecture

CORS is configured via `CORSMiddleware` reading comma-separated `CORS_ORIGINS` (default `http://localhost:3000,http://localhost:5173`; local Vite preview ports `4173` and `4174` are added in local `backend/.env` when testing `npm run preview`).

| Method | Endpoint | Auth | Router / Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | `main.py` — Returns `{"status": "ok"}` |
| `POST` | `/api/auth/signup` | Public | `auth.py` — Normalizes email, validates password complexity, forces `role="fan"`, rejects extra fields (`422`), returns JWT + user (`201`) |
| `POST` | `/api/auth/login` | Public | `auth.py` — Case-insensitive email lookup, bcrypt verification, returns JWT + user (`200`) |
| `GET` | `/api/auth/me` | Bearer JWT | `auth.py` — Returns authenticated user (`id`, `name`, `email`, `role`) |
| `GET` | `/api/matches` | Public | `matches.py` — Ensures `demo` match exists, returns all matches with live scoreboards and innings summaries |
| `GET` | `/api/matches/history` | Public | `matches.py` — Lists genuinely completed matches newest-first (registered **above** `/{match_id}` for route precedence) |
| `GET` | `/api/matches/history/{history_id}` | Public | `matches.py` — Returns result, both innings' full batting/bowling scorecards, balls with commentary, and optional `data_warning` |
| `GET` | `/api/matches/{match_id}` | Public | `matches.py` — Single match detail and live scoreboard (`404` if missing) |
| `GET` | `/api/matches/{match_id}/balls?since=0` | Public | `matches.py` — Stored balls with `seq > since` in ascending `seq` order (`since >= 0`) |
| `POST` | `/api/matches/{match_id}/predictions` | Bearer JWT | `predictions.py` — Submits upcoming over bucket prediction; locks once over starts (including illegal extras) and prevents duplicates (`409`) |
| `GET` | `/api/matches/{match_id}/predictions/me` | Bearer JWT | `predictions.py` — Returns authenticated user's predictions ordered by `innings`, `over` |
| `GET` | `/api/matches/{match_id}/leaderboard` | Public | `leaderboard.py` — Dynamically computed rankings for `match_id` |
| `GET` | `/api/matches/{match_id}/chat?limit=50` | Public | `chat.py` — Approved chat messages (`1–200`, oldest-to-newest) |
| `POST` | `/api/matches/{match_id}/chat` | Bearer JWT | `chat.py` — Rate-limited (`429`), moderated (`422`), saved to SQLite, and broadcast over WebSocket (`201`) |
| `POST` | `/api/matches/{match_id}/ask` | Public | `ask.py` — Grounded Q&A answering strictly from SQLite match analytics (`{"answer": "..."}`) |
| `POST` | `/api/matches/{match_id}/simulate` | Admin JWT | `admin.py` — Simulator control (`start`, `stop`, `pause`, `resume`, `step`, `status`) |
| `GET` | `/api/admin/users` | Admin JWT | `admin.py` (`users_router`) — Registered users list (`total_users`, `users[]`) selecting only safe columns (`id`, `name`, `email`, `role`, `created_at`) newest-first |

---

## 5. WebSocket Real-Time Update Flow

- **Endpoint**: `WS /ws?matchId=demo&since=<last_seq>` (rejects unknown `matchId` before upgrade).
- **Race-Free Replay Synchronization (`websocket/manager.py`)**:
  1. Accepts the socket and acquires the per-match `asyncio.Lock`.
  2. Queries all persisted balls with `seq > since` in ascending order and sends each as a `ball` event (`seq` updated on `ClientConnection.last_seq`).
  3. Registers the socket in `_connections[match_id]` **before releasing the lock**, preventing lost or duplicated deliveries between replay and live broadcast.
  4. `broadcast_ball` skips any client whose `last_seq >= event.seq`.
  5. Disconnected/errored clients are pruned safely inside the lock.
- **Event Formats (`websocket/events.py`)**:
  - `ball` — `{"type": "ball", "seq": <int>, "match_id": "...", "ball": {...}, "scoreboard": {...}}` (`scoreboard` is included on live broadcasts and omitted on initial replay frames).
  - `commentary` — `{"type": "commentary", "match_id": "...", "seq": <int>, "commentary": "..."}` (sent asynchronously after DB persistence).
  - `chat` — `{"type": "chat", "match_id": "...", "message": {...}}` (sent after moderation and DB commit).
  - `prediction_scored` — `{"type": "prediction_scored", "match_id": "...", "innings": <int>, "over": <int>, "results": [...]}` (sent when an over or innings finishes and pending predictions are scored).
  - Keepalive — plain text `"ping"` receives `{"type": "pong"}`.

---

## 6. Match Simulator Workflow

1. **Weighted Delivery Generator (`simulator/ball_generator.py`)**: Generates realistic T20 deliveries using `OUTCOME_WEIGHTS`: `dot (28)`, `single (28)`, `double (11)`, `triple (2)`, `four (11)`, `six (6)`, `wicket (4)`, `wide (4)`, `noball (2)`, `bye (2)`, `legbye (2)`. Wicket types: `caught`, `bowled`, `lbw`, `caught behind`, `run out`. Uses built-in India and Australia squads.
2. **Transactional Stepper (`simulator/match_simulator.py` — `step_match`)**:
   - Reconstructs striker/non-striker rotation and next batter from persisted `Ball` rows so state survives server restarts.
   - Assigns strictly increasing `seq = max(seq) + 1`.
   - Counts only legal balls (`is_legal=True`; excludes wides and no-balls) toward `innings.legal_balls` and `over_label` (`0.1`–`0.6`, `1.1`, …).
   - Applies delivery totals atomically to the active `Innings` row.
   - Triggers `score_over_predictions` when a legal over finishes (`legal_balls % 6 == 0`) or when 10 wickets end the innings mid-over.
   - Advances to the next innings when `wickets >= 10`, `legal_balls >= overs_limit * 6`, or a chase `target` is reached. For `is_demo=True`, new innings alternate batting/bowling teams indefinitely so the live demo keeps streaming.
   - Commits the SQLite transaction **before** returning to the worker.
3. **Singleton Lifecycle Manager (`simulator/simulator_worker.py`)**:
   - Guarantees at most one running `asyncio.Task` per `match_id` per backend process (`_lifecycle_lock` and per-match `_step_lock`).
   - Runs every `SIMULATOR_INTERVAL_SECONDS` (default `3.0s`), respecting `start`, `pause`, `resume`, `stop`, and manual `step`.
   - After DB commit: broadcasts the `ball` event immediately, broadcasts `prediction_scored` if applicable, and spawns a non-blocking background task to generate, persist, and broadcast commentary.

---

## 7. AI Integration Workflow

All AI workflows live in `services/ai_service.py` and `services/moderation_service.py`, using `GEMINI_MODEL` (default `gemini-2.5-flash`) with timeout `GEMINI_TIMEOUT_SECONDS` (`8.0s`).

1. **Ask the Match (`POST /api/matches/{id}/ask`)**
   - Computes authoritative match analytics directly from SQLite (`scoring_service.get_match_analytics`: runs, wickets, fours/sixes, extras, top scorer/bowler, batting/bowling scorecards, innings breakdown, per-over runs, last 6 balls).
   - Passes the JSON context to Gemini with strict grounding instructions: answer only from provided JSON, never invent statistics, state when data is unavailable, refuse unrelated questions.
   - **Fallback**: When `GEMINI_API_KEY` is unset or errors out, `_build_grounded_fallback_answer` answers supported match queries strictly from SQLite analytics and refuses unrelated or missing queries.
2. **AI Ball Commentary (background task)**
   - Triggered after each ball is committed and broadcast — never blocks scoreboard updates.
   - Sends only the single delivery JSON to Gemini requesting one short broadcast sentence with no invented stats, truncating to 300 chars and saving to `balls.commentary`, then broadcasting a `commentary` WS event.
   - **Fallback**: `build_fallback_commentary` produces deterministic factual one-line commentary strictly from the delivery data.
3. **AI Chat Moderation (`POST /api/matches/{id}/chat`)**
   - **Defense-in-depth**: Always runs the deterministic local filter (`fallback_moderate`) **first** — checking normalized leetspeak, profanity/abuse regex patterns, obfuscated profanity (e.g., `f*ck`), and excessive character repetition spam.
   - If the local filter passes and `GEMINI_API_KEY` is configured, calls Gemini for contextual JSON classification (`{"allowed": bool, "reason": str | null}`).
   - Blocked messages return `HTTP 422` and are never persisted or broadcast. If Gemini fails, the deterministic filter result is kept so abusive content is never silently accepted.

---

## 8. Authentication, Authorization & Rate Limiting

- **Password Hashing (`core/security.py`)**: `bcrypt` with random salt and cost factor `12` (`hash_password` rejects >72 UTF-8 bytes; `verify_password` uses `bcrypt.checkpw`). Plaintext passwords are never stored.
- **Signup Validation (`schemas/auth.py`, `services/auth_service.py`, `Signup.jsx`)**:
  - `email` normalized via `.strip().lower()` on both `SignupRequest` and `LoginRequest`, checked case-insensitively with `func.lower(User.email)` plus an `IntegrityError` → `409 Conflict` guard.
  - `SignupRequest.password` requires min 6 chars (max 72), at least one letter (`[A-Za-z]`), one digit (`\d`), and one special character (`[^A-Za-z0-9\s]`). `LoginRequest.password` omits complexity rules so pre-existing accounts can always log in.
  - Public signup uses `ConfigDict(extra="forbid")` and hardcodes `role="fan"` — callers cannot escalate privileges.
- **JWT Tokens (`core/security.py`)**: Signed with `JWT_SECRET_KEY` and `JWT_ALGORITHM` (`HS256`, default expiry `1440` min). Claims: `sub` (user ID), `email`, `role`, `iat`, `exp`. Decoding requires `["sub", "exp", "role"]`.
- **Server-Side RBAC (`dependencies.py`, `core/permissions.py`)**:
  - `get_current_user` validates Bearer JWT and confirms the user still exists in SQLite (`401` otherwise).
  - `get_current_admin` calls `ensure_admin(current_user.role)` (`403` for non-admin users).
  - `GET /api/admin/users` explicitly selects only `(User.id, User.name, User.email, User.role, User.created_at)` and serializes through `AdminUserItem` — `password_hash` is never fetched or returned.
  - Initial admin creation is restricted to server-side config (`ADMIN_EMAIL`/`ADMIN_PASSWORD` in `.env`) or `backend/scripts/seed_admin.py`.
- **Chat Rate Limiting (`services/chat_service.py`)**: Async-locked in-memory `SlidingWindowRateLimiter` allowing `CHAT_MAX_MESSAGES` (`5`) messages per `CHAT_WINDOW_SECONDS` (`10`) seconds per `user_id`, returning `HTTP 429` with a `Retry-After` header.
- **Prediction Rules (`services/prediction_service.py`)**: One prediction per user/match/innings/over (`UNIQUE` constraint + `409` conflict check), locked as soon as any ball (including illegal extras like wides/no-balls) exists in or past that over, scored automatically on over completion (`10` exact / `3` adjacent / `0` opposite).

---

## 9. Interrupted Match Recovery & PWA Architecture

### Interrupted Match Recovery (Implemented & Committed)
1. **Page Refresh**: `MatchDetails.jsx` calls `GET /api/matches/{matchId}` to restore the authoritative `scoreboard`, `innings`, and `last_seq`, calls `GET /api/matches/{matchId}/balls?since=max(0, last_seq - 30)` to restore recent balls and persisted commentary, and opens `/ws?matchId={matchId}&since={last_seq}` so thousands of historical balls are never replayed unnecessarily.
2. **Network Disconnection & Resume (`useWebSocket.js`)**:
   - Browser `offline` closes the socket cleanly and pauses retries; `online` cancels backoff delay and reconnects immediately from `lastSeqRef.current`.
   - Reconnecting after a drop triggers optional `onReconnect(lastSeq)` (backwards-compatible; `FanChat.jsx` and `Predictions.jsx` require no changes).
   - Browser `visibilitychange` (`visible`) triggers a silent REST catch-up sync (`syncLatestState()`).
3. **Deduplication & Stale-Response Protection (`MatchDetails.jsx`)**:
   - `mergeBalls(existing, incoming)` deduplicates by numeric `seq`, preserves existing non-empty `commentary` when merging updates, sorts newest-first, and bounds rendered history to `60` balls.
   - `latestSeqRef` ensures slower/older REST responses or out-of-order frames never overwrite a newer WebSocket `scoreboard` or `last_seq`.
4. **Bounded Read-Only Offline Fallback (`localStorage`)**:
   - Caches only the latest public match snapshot under `krikbuzz_match_cache_{matchId}`: `{ match, scoreboard, balls (max 30), lastSeq, savedAt }`.
   - Never caches JWT tokens, passwords, or personal information, and never writes cached data back to the backend. Invalid or unavailable storage is handled safely with `try/catch`.

### PWA Architecture (**LOCAL ONLY / NOT YET DEPLOYED**)
> **Status:** Implemented locally and uncommitted in `frontend/`. It has **not** been pushed to GitHub or deployed to Vercel yet.

- **Tooling**: `vite-plugin-pwa` (`registerType: 'autoUpdate'`, `generateSW` mode) configured in `frontend/vite.config.js`, registered via `registerSW({ immediate: true })` in `frontend/src/main.jsx` (`devOptions.enabled: false` so SW runs in production builds/preview only).
- **Manifest**: `name: "Krikbuzz Live"`, `short_name: "Krikbuzz"`, `display: "standalone"`, `theme_color: "#0B1220"`, `background_color: "#0B1220"`, `start_url: "/"`, `scope: "/"`, `orientation: "portrait-primary"`.
- **Icons (`frontend/public/`)**: Original `logo.png` preserved unchanged; generated `pwa-192x192.png` (`any`), `pwa-512x512.png` (`any`), `pwa-maskable-512x512.png` (`maskable`), and `apple-touch-icon.png` (`180x180`, linked in `frontend/index.html`).
- **Strict Caching Safety (Workbox)**:
  - Precaches only static frontend build assets and icons (`11` entries / `571.78 KiB` in the latest local build).
  - `navigateFallbackDenylist` excludes `/^\/api(\/|$)/` and `/^\/ws(\/|$)/`.
  - Explicit `NetworkOnly` runtime caching rules apply to all same-origin and cross-origin `/api` and `/ws` requests — live scores, WebSockets, authentication, and mutations are never served from the service worker cache.

---

## 10. Design Decisions, Trade-offs & Deployment Status

### Key Design Decisions & Trade-offs
| Decision | Benefit | Trade-off / Limitation |
|---|---|---|
| **SQLite with WAL mode** | Zero external DB setup; persistent relational storage with FK integrity | Designed for a **single backend process** — running multiple Uvicorn processes concurrently against the same `krikbuzz.db` can cause duplicate legal deliveries. Ephemeral cloud disks reset data on redeploy unless backed by persistent storage. |
| **Commit-before-broadcast** | Reconnecting clients never miss a ball that was broadcast | Small synchronous disk commit latency before WS fan-out |
| **Dynamic leaderboard query** | Always consistent with `predictions`; zero denormalization drift | Scans match predictions on read; fine at small/medium scale, replaceable with materialized view or index tuning later |
| **Read-only history pairing** | Preserves all historical looping `demo` innings without schema migrations or rewriting records | Stored innings totals remain authoritative for results; minor past concurrency anomalies are surfaced transparently via `data_warning` instead of mutating history |
| **In-memory WS registry & rate limiter** | Simple, fast, zero extra infrastructure | Single-worker only; horizontal scaling across multiple backend instances requires Redis (pub/sub + shared rate-limit store) |
| **Optional Gemini with safe fallbacks** | App stays responsive and moderation never fails open even without a Gemini key or during outages | Fallback commentary and Q&A are template/rule-based rather than generative natural language |
| **Looping `demo` match simulator** | Self-contained live showcase without paid third-party cricket API dependencies | Match data is simulated, not from an external live feed; `MatchDetails.jsx` starts WS at `last_seq` to avoid replaying thousands of old balls |
| **Bounded read-only `localStorage` fallback** | Instant last-saved display if a user refreshes while completely offline | Shows a stale snapshot notice until connectivity returns and backend REST/WS supersede it |

### Deployment Status (Deployed vs. Local Only)
- **Deployed**:
  - Frontend: `https://krikbuzz-live-web-pi.vercel.app/` (Vercel)
  - Backend: `https://krikbuzz-livecricket.onrender.com` (Render)
  - Health Check: `https://krikbuzz-livecricket.onrender.com/api/health`
  - Repository: `https://github.com/bhavani1012/krikbuzz-livecricket`
  - Core features (auth, live scoreboard, simulator, predictions, leaderboard, chat/moderation/rate limiting, Ask the Match, admin simulator controls) are part of the deployed app.
- **Committed / Verify Live Redeployment**:
  - Signup validation, admin registered users history (`GET /api/admin/users`), completed match history (`GET /api/matches/history`), and interrupted match recovery are committed to the repo; confirm Render/Vercel have deployed the latest commit when evaluating live URLs.
- **LOCAL ONLY / NOT YET DEPLOYED**:
  - PWA installation support (`vite-plugin-pwa`, `manifest.webmanifest`, Workbox `sw.js`, and generated PNG icons) is currently local and uncommitted in `frontend/`.

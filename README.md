# Krikbuzz Live – Real-Time Cricket Match Centre

## Project Overview
Krikbuzz Live is a web-based cricket match centre that provides live-style match updates, ball-by-ball commentary, predictions, leaderboard, chat, and match-related questions.

The project includes a demo match between India and Australia. A match simulator automatically updates the score and ball details, persists every delivery to SQLite before broadcasting over WebSockets, and supports reconnection replay.

## Live Application & Repository
- **GitHub Repository**: https://github.com/bhavani1012/krikbuzz-livecricket
- **Frontend (Vercel)**: https://krikbuzz-live-web-pi.vercel.app/
- **Backend (Render)**: https://krikbuzz-livecricket.onrender.com
- **Backend Health Check**: https://krikbuzz-livecricket.onrender.com/api/health

## Tech Stack

### Frontend
- React 18
- Vite
- JavaScript (JSX)
- Bootstrap 5 & Custom CSS
- React Router DOM
- Axios
- Lucide React
- Native WebSockets
- `vite-plugin-pwa` (local only — not yet deployed)

### Backend
- Python 3.11
- FastAPI
- SQLAlchemy 2.0 ORM
- SQLite (WAL mode with foreign keys enabled)
- Pydantic v2 & `pydantic-settings`
- JWT Authentication (`PyJWT`)
- Password Hashing (`bcrypt`)
- Native WebSockets
- Google Gemini Python SDK (`google-genai`)
- Uvicorn (ASGI server)
- Pytest (automated testing)

## Features & Implementation Status

| Feature | Details | Status |
|---|---|---|
| User Registration & Login | JWT authentication with bcrypt password hashing; public signup always assigns `fan` role | Implemented & Deployed |
| Live-Style Cricket Scoreboard | Runs, wickets, legal-ball overs, run rate, extras breakdown, top batter/bowler, and recent deliveries | Implemented & Deployed |
| Automatic Ball-by-Ball Demo Updates | Permanent `demo` match (India vs Australia) generating a realistic delivery every 3 seconds, saved to SQLite before broadcast | Implemented & Deployed |
| Match Details & AI Commentary | Live ball-by-ball feed with asynchronous one-line commentary generated in the background and saved to SQLite (safe deterministic fallback if Gemini key is unset) | Implemented & Deployed (fallback active without `GEMINI_API_KEY`) |
| Match Predictions | Upcoming over run-bucket predictions (`0-5`, `6-10`, `11+`); exact = 10 pts, adjacent = 3 pts, opposite = 0 pts; duplicate prevention and locking when over starts | Implemented & Deployed |
| Leaderboard | Live rankings sorted by total prediction points, exact hits, and adjacent hits | Implemented & Deployed |
| Live Fan Chat, Moderation & Rate Limiting | Authenticated chat persisted in SQLite and broadcast via WebSocket; max 5 messages per 10 seconds per user (`HTTP 429` with `Retry-After`); AI + deterministic moderation blocking abusive content (`HTTP 422`) | Implemented & Deployed (fallback moderation active without `GEMINI_API_KEY`) |
| Ask the Match | Grounded Q&A retrieving real match statistics from SQLite before generating answers via Gemini (refuses unrelated/missing facts; deterministic grounded fallback if Gemini key is unset) | Implemented & Deployed (fallback active without `GEMINI_API_KEY`) |
| Admin Simulator Controls | Admin-only `POST /api/matches/{id}/simulate` supporting `start`, `stop`, `pause`, `resume`, `step`, and `status` with server-side role verification | Implemented & Deployed (requires seeded admin account) |
| **Signup Validation** *(Recent)* | Email normalization (`.strip().lower()`) and case-insensitive duplicate checking (`HTTP 409`); password complexity rules on signup (min 6 chars, letter, number, special character) enforced on both frontend and backend | Implemented & Pushed (re-verify on live deployment if not yet redeployed) |
| **Admin Registered Users History** *(Recent)* | Admin-only `GET /api/admin/users` displayed in the Admin Dashboard with total user count, name, email, role, and registration date; never queries or exposes `password_hash` | Implemented & Pushed (re-verify on live deployment if not yet redeployed) |
| **Completed Match History** *(Recent)* | Dedicated `/history` and `/history/:historyId` pages backed by `GET /api/matches/history` and `GET /api/matches/history/{history_id}`, showing results, both innings' full scorecards, ball-by-ball commentary, and transparent consistency warnings | Implemented & Pushed (re-verify on live deployment if not yet redeployed) |
| **Interrupted Match Recovery** *(Recent)* | Restores latest saved score, innings, balls, and commentary after refresh or network outage via REST catch-up sync, immediate WebSocket reconnect on `online`, `seq`-based deduplication, monotonic stale-response guards, and bounded read-only `localStorage` fallback (public match snapshot only — no tokens, passwords, or personal info) | Implemented & Pushed (re-verify on live deployment if not yet redeployed) |
| **PWA Install Support** *(Latest)* | Web app manifest (`Krikbuzz Live` / `Krikbuzz`), `192x192`, `512x512`, `maskable`, and `180x180` `apple-touch-icon` icons generated from `logo.png`, Workbox service worker caching static assets only with explicit `NetworkOnly` rules for `/api` and `/ws` | **LOCAL ONLY / NOT YET DEPLOYED** |

## Project Structure
- `frontend/` – React + Vite frontend application
- `backend/` – Python FastAPI backend application
- `backend/scripts/seed_admin.py` – Secure CLI script to create or promote an admin user
- `FRONTEND_API_DOCUMENTATION.md` – Complete REST & WebSocket API contract for frontend integration

## Local Setup

> **Important (SQLite)**: Run only **one** backend Uvicorn process against a given SQLite database file (`krikbuzz.db`) at a time to avoid concurrent simulator writes.

### Backend
1. Navigate to the backend directory:
   ```powershell
   cd backend
   ```
2. Create and activate a Python virtual environment:
   - **Windows (PowerShell)**:
     ```powershell
     python -m venv .venv
     .\.venv\Scripts\Activate.ps1
     ```
   - **macOS / Linux**:
     ```bash
     python3 -m venv .venv
     source .venv/bin/activate
     ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Copy `backend/.env.example` to `backend/.env` and configure values (see **Environment Variables** below).
5. *(Optional — required for Admin Dashboard / simulator controls)* Seed an admin account:
   ```powershell
   $env:ADMIN_NAME="Match Admin"
   $env:ADMIN_EMAIL="admin@example.com"
   $env:ADMIN_PASSWORD="StrongPassword@123"
   python scripts/seed_admin.py
   ```
6. Start the backend server:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
   Interactive API docs are available at `http://localhost:8000/docs`.

### Frontend
1. Navigate to the frontend directory:
   ```powershell
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. *(Optional)* Copy `frontend/.env.example` to `frontend/.env` to override the backend API/WebSocket URLs.
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Build for production:
   ```bash
   npm run build
   ```
6. Preview the production build locally (used to verify PWA manifest and service worker):
   ```bash
   npm run preview
   ```

## Environment Variables

Do **not** commit real `.env` files, API keys, secrets, passwords, or SQLite database files (`*.db`).

### Backend (`backend/.env.example`)
| Variable | Purpose |
|---|---|
| `DATABASE_URL` | SQLite database connection URL (default: `sqlite:///./krikbuzz.db`) |
| `GEMINI_API_KEY` | Google Gemini API key (optional; enables live Gemini AI features instead of deterministic fallbacks) |
| `GEMINI_MODEL` | Gemini model name (default: `gemini-2.5-flash`) |
| `JWT_SECRET_KEY` | Secret key used to sign JWT tokens (use a strong random string in production) |
| `JWT_ALGORITHM` | JWT signing algorithm (default: `HS256`) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT token lifetime in minutes (default: `1440`) |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins. Default example includes `http://localhost:3000,http://localhost:5173`. When testing the local Vite production preview (`npm run preview`), add `http://localhost:4173` and `http://localhost:4174` to `backend/.env` and restart the backend to avoid browser CORS errors. |
| `SIMULATOR_INTERVAL_SECONDS` | Interval between automatic demo ball deliveries (default: `3.0`) |
| `AUTO_START_SIMULATOR` | Automatically start the `demo` match simulator on server startup (`true`/`false`) |
| `ADMIN_NAME` | Display name used if seeding an admin account on startup |
| `ADMIN_EMAIL` | Optional email used to idempotently seed/promote an admin account on startup |
| `ADMIN_PASSWORD` | Optional password for the startup-seeded admin account |

### Frontend (`frontend/.env.example`)
| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Backend REST API base URL (e.g., `http://localhost:8000` locally or your deployed Render URL). Defaults to `http://localhost:8000` on `localhost`/`127.0.0.1`, or same-origin proxy paths on LAN devices. |
| `VITE_WS_BASE_URL` | Backend WebSocket URL (e.g., `ws://localhost:8000/ws` locally or `wss://<backend-host>/ws` in production). |

## Test Login / Access
No real demo credentials are published in this repository.

- **Fan Account (Self-Registration)**: Open `/signup` (or `POST /api/auth/signup`) and register with any valid email domain (avoid reserved TLDs like `.local`) and a password meeting the validation rules: minimum 6 characters, at least one letter, one number, and one special character (for example, format like `Abcd@12`).
- **Admin Account (Server-Side Only)**: Public signup cannot assign the `admin` role. Create an admin account locally using `backend/scripts/seed_admin.py` (with `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` environment variables) or by setting `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env` before starting the backend.
- Dedicated live demo credentials can be added here later if verified against the deployed environment.

## Testing

### Automated Backend Tests (Pytest)
Executed against an isolated temporary SQLite database (original `backend/krikbuzz.db` is never modified by tests):
- Command (from `backend/`): `python -m pytest tests -v`
- Total tests: **26**
- Passed: **26**
- Failed: **0**
- Duration: **9.80s**
- Coverage includes: health endpoint, signup/login, bcrypt hashing, case-insensitive email handling, password complexity validation, role protection (`fan` vs `admin`), admin registered users endpoint (safety & ordering), demo match availability, legal-ball over & run-rate calculations, sequence persistence, completed match history (results, route precedence, exclusions, consistency warnings), predictions (duplicate prevention, locking, 10/3/0 scoring), leaderboard ranking, chat rate limiting (5 msgs / 10s), abusive/obfuscated moderation + fallback, Ask the Match grounding, WebSocket live broadcasting, and disconnect/reconnect recovery with persisted commentary and zero duplicates.

### Automated Frontend Production Build (Vite + PWA)
- Command (from `frontend/`): `npm run build`
- Build result: **Success**
- Modules transformed: **1703**
- PWA build artifacts generated (local build):
  - `dist/manifest.webmanifest`
  - `dist/sw.js`
  - `dist/workbox-*.js`
  - Precached static entries: **11** (`571.78 KiB`) — `/api` and `/ws` are excluded from precaching and enforced as `NetworkOnly`.

### Manual Browser Verification
- Manual UI/browser verification (visual layout on desktop/Android Chrome, live offline/online DevTools toggle on `/matches/demo`, and PWA installation prompt check via `npm run preview` / HTTPS) should be performed separately from the automated suite above.

## AI Usage Log

### 1. AI Tools Used During Development
AI coding assistants were used during development for:
- Scaffolding and implementing backend/frontend boilerplate and API integration logic.
- Debugging issues (e.g., CORS mismatch on preview ports, WebSocket connection handling, moderation regex edge cases, duplicate precache entries).
- Writing and expanding automated Pytest test cases and checking database integrity read-only.
- Structuring technical documentation (`README.md` and `FRONTEND_API_DOCUMENTATION.md`).

All generated code and documentation were inspected against the repository and verified with executed automated tests and production builds.

### 2. AI Features Inside the Application
- **Ask the Match** (`POST /api/matches/{id}/ask`): Queries actual match statistics from SQLite first (runs, wickets, top scorer, top bowler, extras, recent deliveries) and passes that grounded JSON context to Google Gemini (`google-genai`, model configured via `GEMINI_MODEL`). When `GEMINI_API_KEY` is unavailable or fails, a safe deterministic grounded responder answers strictly from the computed SQLite stats and refuses unrelated/missing questions.
- **AI Ball Commentary** (background task): Generates one-line commentary strictly from the recorded delivery data after the ball is committed and broadcast, storing the commentary in SQLite without blocking live scoreboard updates. Falls back to factual deterministic commentary if `GEMINI_API_KEY` is unavailable or fails.
- **AI Chat Moderation** (`POST /api/matches/{id}/chat`): Screens chat messages with a deterministic safety filter (profanity, obfuscated words, spam) followed by Gemini classification when `GEMINI_API_KEY` is configured, returning `HTTP 422` for blocked messages. If Gemini is unavailable, the safe deterministic filter prevents abusive content from being silently accepted.
- **Match Data Note**: The demo match score and ball-by-ball updates are generated by the backend simulator, not an external live cricket data feed.

## Project Status
- **Deployed**: Core frontend (Vercel) and backend (Render) applications are deployed — see **Live Application & Repository** above.
- **Pushed / Pending Live Re-Verification**: Signup validation, admin registered users history, completed match history, and interrupted match recovery are implemented and committed; ensure the deployed backend/frontend services reflect the latest commit.
- **Local Only / Not Yet Deployed**: PWA support (`vite-plugin-pwa`, manifest, generated icons, and service worker) is currently local and uncommitted — it has not been pushed to GitHub or deployed to Vercel yet.
- **AI Configuration Note**: In-app Gemini features require a valid `GEMINI_API_KEY` environment variable; without it, safe deterministic fallback implementations remain active.

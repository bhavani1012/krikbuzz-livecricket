# Krikbuzz Live — Backend API

Production-quality FastAPI backend for **Krikbuzz Live**, a real-time cricket match centre featuring live ball-by-ball simulation, native WebSockets with race-free reconnection replay, over run-bucket predictions, leaderboards, rate-limited fan chat with AI moderation, and grounded Google Gemini AI features.

## Technology Stack

- **Python** 3.11+
- **FastAPI** — async REST & WebSocket API framework
- **SQLite + SQLAlchemy 2.0 ORM** — relational persistence with WAL mode & foreign keys
- **Pydantic v2 + pydantic-settings** — strict request/response validation & configuration
- **JWT (`PyJWT`) + `bcrypt`** — stateless authentication & secure password hashing
- **Native WebSockets** — multi-client broadcast + synchronized reconnect replay
- **Google Gemini SDK (`google-genai`)** — async commentary, grounded Ask-the-Match, and chat moderation
- **Uvicorn** — ASGI server
- **Pytest** — automated unit & integration tests

## Architecture Overview

```text
backend/
├── app/
│   ├── api/            # FastAPI routers (auth, matches, predictions, leaderboard, chat, ask, admin)
│   ├── core/           # Config, JWT/bcrypt security, role permissions
│   ├── models/         # SQLAlchemy ORM tables (User, Match, Innings, Ball, Prediction, ChatMessage)
│   ├── schemas/        # Pydantic request/response contracts
│   ├── services/       # Business logic (scoring, auth, match, predictions, leaderboard, chat, moderation, AI)
│   ├── websocket/      # ClientConnection, event builders, race-free ConnectionManager
│   ├── simulator/      # Realistic T20 ball generator, transactional stepper, singleton worker
│   ├── main.py         # App factory, lifespan lifecycle, /api/health, /ws endpoint
│   ├── database.py     # SQLite engine, WAL/FK pragmas, SessionLocal, get_db
│   └── dependencies.py # JWT Bearer auth & admin role dependencies
├── scripts/
│   └── seed_admin.py   # Secure CLI script to seed/promote an admin user
├── tests/              # Comprehensive Pytest suite
├── requirements.txt
├── .env.example
├── .env                # Local config (gitignored)
├── pytest.ini
└── README.md
```

## Setup & Installation

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### Environment Configuration

Copy `.env.example` to `.env` (already generated for local dev) and configure:

```env
DATABASE_URL=sqlite:///./krikbuzz.db
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
JWT_SECRET_KEY=replace_with_a_long_random_secret
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
CORS_ORIGINS=http://localhost:3000,http://localhost:5173
SIMULATOR_INTERVAL_SECONDS=3.0
AUTO_START_SIMULATOR=true
ADMIN_NAME=Admin
ADMIN_EMAIL=
ADMIN_PASSWORD=
```

Never commit `.env` or `*.db` files to version control.

### Seed an Admin Account

Option 1 — dedicated CLI script:

```powershell
$env:ADMIN_NAME="Match Admin"
$env:ADMIN_EMAIL="admin@krikbuzz.local"
$env:ADMIN_PASSWORD="StrongPassword@123"
python scripts/seed_admin.py
```

Option 2 — set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` before server startup; the lifespan bootstrap creates or promotes the admin idempotently.

Public `POST /api/auth/signup` **always** creates a `fan` account and rejects any supplied `role` field.

## Running the Backend

```powershell
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Interactive OpenAPI docs: `http://localhost:8000/docs`

On startup the backend automatically:
1. Initializes SQLite tables safely (never drops existing data).
2. Ensures the permanent demo match (`id="demo"`, **India vs Australia**) exists.
3. Starts a **single** background simulator loop generating a realistic delivery every `3.0` seconds (saved to SQLite before WebSocket broadcast).

## REST API Contract

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/health` | Public | Health check (`{"status": "ok"}`) |
| `POST` | `/api/auth/signup` | Public | Register a new `fan` user |
| `POST` | `/api/auth/login` | Public | Login and receive JWT token + user |
| `GET` | `/api/auth/me` | Bearer | Current authenticated user profile |
| `GET` | `/api/matches` | Public | List matches & live scoreboards (includes `demo`) |
| `GET` | `/api/matches/{id}` | Public | Single match detail & scoreboard |
| `GET` | `/api/matches/{id}/balls?since=0` | Public | Balls with `seq > since` in ascending order |
| `POST` | `/api/matches/{id}/predictions` | Bearer | Submit over run-bucket prediction (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/{id}/predictions/me` | Bearer | Authenticated user's predictions for a match |
| `GET` | `/api/matches/{id}/leaderboard` | Public | Users ranked by total prediction points |
| `GET` | `/api/matches/{id}/chat?limit=50` | Public | Recent approved chat messages |
| `POST` | `/api/matches/{id}/chat` | Bearer | Rate-limited (5/10s), AI-moderated live chat |
| `POST` | `/api/matches/{id}/ask` | Public | Ask the Match grounded strictly on SQLite stats |
| `POST` | `/api/matches/{id}/simulate` | Admin | Control simulator (`start`, `stop`, `pause`, `resume`, `step`, `status`) |

### Key Examples

**Signup / Login Response**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": 1,
    "name": "Test User",
    "email": "test@example.com",
    "role": "fan"
  }
}
```

**Prediction Request**
```json
{
  "innings": 1,
  "over": 2,
  "bucket": "6-10"
}
```
Scoring: Exact bucket = **10 pts**, Adjacent bucket = **3 pts**, Opposite = **0 pts**. Predictions lock as soon as the first ball (even a wide/no-ball) of that over is recorded.

**Chat Request**
```json
{ "text": "What a great shot!" }
```
Abusive messages return HTTP **422**. Rate limit exceeded (>5 messages / 10 seconds per user) returns HTTP **429** with `Retry-After`.

**Ask the Match Request & Response**
```json
{ "question": "Who is the top scorer?" }
```
```json
{ "answer": "The top scorer so far is Rohit Sharma with 18 runs off 10 balls..." }
```

## WebSocket Endpoint

Connect to:
```text
ws://localhost:8000/ws?matchId=demo&since=0
```

On connect, the backend acquires a per-match lock, replays every persisted ball with `seq > since` in ascending order, and atomically subscribes the socket so zero balls are missed or duplicated during reconnection.

### Event Formats

**Ball event** (always includes top-level `type` and `seq`):
```json
{
  "type": "ball",
  "seq": 12,
  "match_id": "demo",
  "ball": {
    "seq": 12,
    "over_label": "1.6",
    "batsman": "Virat Kohli",
    "bowler": "Pat Cummins",
    "event_type": "four",
    "runs_off_bat": 4,
    "extra_runs": 0,
    "extra_type": null,
    "total_runs": 4,
    "is_legal": true,
    "is_wicket": false,
    "commentary": null
  },
  "scoreboard": {
    "runs": 19,
    "wickets": 1,
    "overs": "2.0",
    "run_rate": 9.5
  }
}
```

**Commentary event** (async background update after Gemini finishes):
```json
{
  "type": "commentary",
  "match_id": "demo",
  "seq": 12,
  "commentary": "1.6 Pat Cummins to Virat Kohli, FOUR! Crisp boundary through the gap."
}
```

**Chat event**:
```json
{
  "type": "chat",
  "match_id": "demo",
  "message": {
    "id": 4,
    "match_id": "demo",
    "user_id": 1,
    "user_name": "Test User",
    "text": "What a great shot!",
    "created_at": "2026-12-23T05:15:00+00:00"
  }
}
```

**Prediction scored event**:
```json
{
  "type": "prediction_scored",
  "match_id": "demo",
  "innings": 1,
  "over": 1,
  "results": [
    {
      "prediction_id": 1,
      "user_id": 1,
      "innings": 1,
      "over": 1,
      "predicted_bucket": "6-10",
      "actual_runs": 8,
      "actual_bucket": "6-10",
      "points_awarded": 10
    }
  ]
}
```

## Running Tests

```powershell
cd backend
python -m pytest tests -v
```

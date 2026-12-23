# Krikbuzz Live — Frontend API Documentation

Complete integration reference for building the React frontend against the **Krikbuzz Live** FastAPI backend.

---

## 1. Base URLs & CORS

- **REST API Base URL**: `http://localhost:8000`
- **WebSocket Base URL**: `ws://localhost:8000/ws`
- **Interactive Swagger UI**: `http://localhost:8000/docs`
- **OpenAPI Schema**: `http://localhost:8000/openapi.json`

### Pre-Configured CORS Origins
Defined via `CORS_ORIGINS` in `backend/.env`:
- `http://localhost:3000` (Create React App / Next.js)
- `http://localhost:5173` (Vite React)
- `allow_credentials: true`, all methods & headers allowed.

> If your frontend runs on another port or domain, add it to `CORS_ORIGINS` (comma-separated) in `backend/.env` and restart the server.

---

## 2. Authentication & Headers

- **Standard JSON Header**:
  ```http
  Content-Type: application/json
  ```
- **Protected Endpoints Header**:
  ```http
  Authorization: Bearer <JWT_TOKEN>
  ```
- JWT tokens are issued on `POST /api/auth/signup` and `POST /api/auth/login` with default expiry `1440` minutes (`24h`).
- Roles: `"fan"` (assigned on all public signups) and `"admin"` (seeded server-side only).
- **Never** hardcode admin credentials or Gemini keys in frontend code.

---

## 3. REST API Endpoints

### 3.1 Health Check

- **Method & URL**: `GET /api/health`
- **Auth**: Public
- **Response (`200 OK`)**:
  ```json
  {
    "status": "ok"
  }
  ```

---

### 3.2 Authentication

#### Signup
- **Method & URL**: `POST /api/auth/signup`
- **Auth**: Public (`role` field is forbidden — rejected with `422` if sent)
- **Request Body**:
  ```json
  {
    "name": "Test User",
    "email": "test@example.com",
    "password": "Test@123"
  }
  ```
  Validation: `name` 2–120 chars, valid `email`, `password` 6–72 chars.
- **Response (`201 Created`)**:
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
- **Errors**: `409 Conflict` (email already registered), `422 Unprocessable Content` (validation / forbidden `role`).

#### Login
- **Method & URL**: `POST /api/auth/login`
- **Auth**: Public
- **Request Body**:
  ```json
  {
    "email": "test@example.com",
    "password": "Test@123"
  }
  ```
- **Response (`200 OK`)**:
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
- **Errors**: `401 Unauthorized` (invalid email or password).

#### Get Current User
- **Method & URL**: `GET /api/auth/me`
- **Auth**: Bearer JWT required
- **Response (`200 OK`)**:
  ```json
  {
    "id": 1,
    "name": "Test User",
    "email": "test@example.com",
    "role": "fan"
  }
  ```
- **Errors**: `401 Unauthorized` (missing, invalid, or expired token).

---

### 3.3 Matches & Ball-by-Ball

#### List Matches
- **Method & URL**: `GET /api/matches`
- **Auth**: Public
- **Notes**: Always includes the permanent demo match with `id: "demo"` (`India vs Australia`).
- **Response (`200 OK`)**:
  ```json
  {
    "matches": [
      {
        "id": "demo",
        "title": "India vs Australia",
        "team_a": "India",
        "team_b": "Australia",
        "format": "T20",
        "overs_limit": 20,
        "status": "live",
        "current_innings": 1,
        "toss_winner": "India",
        "toss_decision": "bat",
        "venue": "Melbourne Cricket Ground",
        "is_demo": true,
        "last_seq": 12,
        "scoreboard": {
          "batting_team": "India",
          "bowling_team": "Australia",
          "innings": 1,
          "runs": 19,
          "wickets": 1,
          "legal_balls": 11,
          "overs": "1.5",
          "run_rate": 10.36,
          "extras": 2,
          "wides": 1,
          "no_balls": 1,
          "byes": 0,
          "leg_byes": 0,
          "target": null,
          "last_seq": 12,
          "current_over": 2,
          "recent_balls": [
            {
              "seq": 12,
              "over_label": "1.5",
              "event_type": "four",
              "runs": 4,
              "extra_type": null,
              "is_wicket": false,
              "is_legal": true
            }
          ],
          "last_ball": {
            "seq": 12,
            "over_label": "1.5",
            "batsman": "Virat Kohli",
            "bowler": "Pat Cummins",
            "event_type": "four",
            "total_runs": 4,
            "is_wicket": false,
            "commentary": "1.5 Pat Cummins to Virat Kohli, FOUR! Crisp boundary through the gap."
          },
          "top_scorer": {
            "name": "Virat Kohli",
            "runs": 10,
            "balls": 5,
            "fours": 2,
            "sixes": 0,
            "strike_rate": 200.0,
            "out": false,
            "dismissal": null
          },
          "top_bowler": {
            "name": "Mitchell Starc",
            "legal_balls": 6,
            "overs": "1.0",
            "runs_conceded": 7,
            "wickets": 1,
            "wides": 0,
            "no_balls": 0,
            "economy": 7.0
          },
          "batting": [],
          "bowling": []
        },
        "innings": [
          {
            "innings_number": 1,
            "batting_team": "India",
            "bowling_team": "Australia",
            "total_runs": 19,
            "wickets": 1,
            "legal_balls": 11,
            "overs": "1.5",
            "run_rate": 10.36,
            "extras": 2,
            "wides": 1,
            "no_balls": 1,
            "byes": 0,
            "leg_byes": 0,
            "target": null,
            "status": "live"
          }
        ]
      }
    ]
  }
  ```

#### Get Match Details
- **Method & URL**: `GET /api/matches/{match_id}`
- **Auth**: Public
- **Response (`200 OK`)**: Single match object with the same schema as an item inside `matches` above.
- **Errors**: `404 Not Found` if `match_id` does not exist.

#### Get Ball-by-Ball History
- **Method & URL**: `GET /api/matches/{match_id}/balls?since=0`
- **Auth**: Public
- **Query Params**: `since` (integer `>= 0`, default `0`). Returns every stored ball with `seq > since` in ascending `seq` order.
- **Response (`200 OK`)**:
  ```json
  {
    "balls": [
      {
        "id": 1,
        "match_id": "demo",
        "innings_id": 1,
        "innings_number": 1,
        "seq": 1,
        "over_number": 1,
        "ball_in_over": 1,
        "over_label": "0.1",
        "batsman": "Rohit Sharma",
        "non_striker": "Yashasvi Jaiswal",
        "bowler": "Mitchell Starc",
        "runs_off_bat": 4,
        "extra_runs": 0,
        "extra_type": null,
        "total_runs": 4,
        "is_legal": true,
        "is_wicket": false,
        "wicket_type": null,
        "dismissed_player": null,
        "event_type": "four",
        "commentary": "0.1 Mitchell Starc to Rohit Sharma, FOUR! Crisp boundary through the gap.",
        "created_at": "2026-12-23T06:30:01+00:00"
      }
    ]
  }
  ```
- **Errors**: `404 Not Found` (unknown match), `422` (negative `since`).

---

### 3.4 Predictions & Leaderboard

#### Submit Prediction
- **Method & URL**: `POST /api/matches/{match_id}/predictions`
- **Auth**: Bearer JWT required
- **Request Body**:
  ```json
  {
    "innings": 1,
    "over": 3,
    "bucket": "6-10"
  }
  ```
  - `innings`: integer `>= 1` (use `match.current_innings` for the active innings)
  - `over`: integer `>= 1` (use an upcoming over `> match.scoreboard.current_over` or `current_over` before its first ball)
  - `bucket`: strictly one of `"0-5"`, `"6-10"`, `"11+"`
- **Scoring Rules** (applied automatically when the over finishes):
  - Exact bucket match: **10 points**
  - Adjacent bucket match: **3 points**
  - Opposite bucket (`0-5` vs `11+`): **0 points**
- **Response (`201 Created`)**:
  ```json
  {
    "id": 1,
    "user_id": 1,
    "match_id": "demo",
    "innings": 1,
    "over": 3,
    "bucket": "6-10",
    "actual_runs": null,
    "actual_bucket": null,
    "points_awarded": null,
    "status": "pending",
    "created_at": "2026-12-23T06:31:00+00:00",
    "scored_at": null
  }
  ```
- **Errors**: `401` (unauthenticated), `400` (over exceeds `overs_limit`), `404` (match not found), `409 Conflict` (duplicate prediction or over already started/locked), `422` (invalid bucket).

#### Get My Predictions
- **Method & URL**: `GET /api/matches/{match_id}/predictions/me`
- **Auth**: Bearer JWT required
- **Response (`200 OK`)**: Array of prediction objects (`PredictionResponse[]`) ordered by `innings`, `over`.

#### Get Match Leaderboard
- **Method & URL**: `GET /api/matches/{match_id}/leaderboard`
- **Auth**: Public
- **Response (`200 OK`)**:
  ```json
  {
    "match_id": "demo",
    "leaderboard": [
      {
        "rank": 1,
        "user_id": 2,
        "name": "Alice",
        "total_points": 13,
        "predictions_count": 2,
        "scored_count": 2,
        "exact_hits": 1,
        "adjacent_hits": 1
      }
    ]
  }
  ```

---

### 3.5 Live Match Chat

#### Get Chat History
- **Method & URL**: `GET /api/matches/{match_id}/chat?limit=50`
- **Auth**: Public
- **Query Params**: `limit` (`1–200`, default `50`). Returns oldest-to-newest approved messages.
- **Response (`200 OK`)**:
  ```json
  {
    "messages": [
      {
        "id": 1,
        "match_id": "demo",
        "user_id": 1,
        "user_name": "Test User",
        "text": "What a great shot!",
        "created_at": "2026-12-23T06:32:00+00:00"
      }
    ]
  }
  ```

#### Send Chat Message
- **Method & URL**: `POST /api/matches/{match_id}/chat`
- **Auth**: Bearer JWT required
- **Limits & Moderation**:
  - Max **5 messages per 10 seconds** per user → `429 Too Many Requests` with `Retry-After` header.
  - Moderated via deterministic filter + Gemini AI (when `GEMINI_API_KEY` is configured). Abusive/spam messages are blocked with `422 Unprocessable Content`.
  - Accepted messages are stored in SQLite and broadcast to all WebSocket clients.
- **Request Body**:
  ```json
  {
    "text": "What a great shot!"
  }
  ```
- **Response (`201 Created`)**:
  ```json
  {
    "id": 1,
    "match_id": "demo",
    "user_id": 1,
    "user_name": "Test User",
    "text": "What a great shot!",
    "created_at": "2026-12-23T06:32:00+00:00"
  }
  ```

---

### 3.6 Ask the Match (Grounded AI Q&A)

- **Method & URL**: `POST /api/matches/{match_id}/ask`
- **Auth**: Public
- **Request Body**:
  ```json
  {
    "question": "Who is the top scorer?"
  }
  ```
- **Response (`200 OK`)**:
  ```json
  {
    "answer": "The top scorer so far is Virat Kohli with 32 runs off 18 balls (4 fours, 1 six, strike rate 177.78)."
  }
  ```
- **Notes**: Answers strictly from SQLite statistics (uses Gemini when `GEMINI_API_KEY` is configured; deterministic grounded responder otherwise). Refuses unrelated questions or missing stats explicitly.
- **Errors**: `404` (match not found), `422` (empty or invalid question).

---

### 3.7 Admin Simulator Controls

- **Method & URL**: `POST /api/matches/{match_id}/simulate`
- **Auth**: Bearer JWT required + `role === "admin"`
- **Request Body** (optional; defaults to `{"action": "start"}`):
  ```json
  {
    "action": "step"
  }
  ```
  Allowed `action` values: `"start"`, `"stop"`, `"pause"`, `"resume"`, `"step"`, `"status"`.
- **Response (`200 OK`)**:
  ```json
  {
    "match_id": "demo",
    "action": "step",
    "running": false,
    "status": "paused",
    "last_seq": 13,
    "ball": { "...": "only populated for action='step', otherwise null" },
    "scoreboard": { "...": "only populated for action='step', otherwise null" }
  }
  ```
- **Errors**: `401` (unauthenticated), `403` (non-admin `"fan"` user), `404` (match not found), `422` (invalid action).

---

## 4. WebSocket API

### Connection URL
```text
ws://localhost:8000/ws?matchId=demo&since=0
```
- `matchId`: match ID (default `"demo"`). Unknown `matchId` is rejected before upgrade (HTTP `403` / WS `1008`).
- `since`: last received ball `seq` (`>= 0`). The server replays all missed balls with `seq > since` in ascending order, then streams live events atomically with zero gaps or duplicates.
- Optional keepalive: send plain text `"ping"`, server replies `{"type": "pong"}`.

### Incoming Event Formats

#### `ball` (Live or Replayed)
> Replayed balls sent immediately on connect contain `type`, `seq`, `match_id`, and `ball`. Live broadcast balls also include the updated `scoreboard`.
```json
{
  "type": "ball",
  "seq": 13,
  "match_id": "demo",
  "ball": {
    "id": 13,
    "match_id": "demo",
    "innings_id": 1,
    "innings_number": 1,
    "seq": 13,
    "over_number": 2,
    "ball_in_over": 6,
    "over_label": "1.6",
    "batsman": "Virat Kohli",
    "non_striker": "Shubman Gill",
    "bowler": "Pat Cummins",
    "runs_off_bat": 6,
    "extra_runs": 0,
    "extra_type": null,
    "total_runs": 6,
    "is_legal": true,
    "is_wicket": false,
    "wicket_type": null,
    "dismissed_player": null,
    "event_type": "six",
    "commentary": null,
    "created_at": "2026-12-23T06:32:03+00:00"
  },
  "scoreboard": {
    "runs": 25,
    "wickets": 1,
    "legal_balls": 12,
    "overs": "2.0",
    "run_rate": 12.5
  }
}
```

#### `commentary` (Async background update)
```json
{
  "type": "commentary",
  "match_id": "demo",
  "seq": 13,
  "commentary": "1.6 Pat Cummins to Virat Kohli, SIX! Launched over the ropes for 6 runs."
}
```

#### `chat`
```json
{
  "type": "chat",
  "match_id": "demo",
  "message": {
    "id": 1,
    "match_id": "demo",
    "user_id": 1,
    "user_name": "Test User",
    "text": "What a great shot!",
    "created_at": "2026-12-23T06:32:00+00:00"
  }
}
```

#### `prediction_scored`
```json
{
  "type": "prediction_scored",
  "match_id": "demo",
  "innings": 1,
  "over": 2,
  "results": [
    {
      "prediction_id": 1,
      "user_id": 1,
      "innings": 1,
      "over": 2,
      "predicted_bucket": "6-10",
      "actual_runs": 8,
      "actual_bucket": "6-10",
      "points_awarded": 10
    }
  ]
}
```

---

## 5. Error Response Formats

FastAPI returns consistent JSON errors:

- **HTTP Exceptions (`400`, `401`, `403`, `404`, `409`, `422` moderation, `429`)**:
  ```json
  {
    "detail": "Human-readable error message."
  }
  ```
- **Schema Validation Errors (`422`)**:
  ```json
  {
    "detail": [
      {
        "loc": ["body", "bucket"],
        "msg": "Input should be '0-5', '6-10' or '11+'",
        "type": "literal_error"
      }
    ]
  }
  ```
- **Rate Limit (`429 Too Many Requests`)**:
  Includes `Retry-After` response header (seconds to wait).

---

## 6. Recommended React Integration Flow

1. **Initial Hydration**:
   - `GET /api/matches` → find match with `id === "demo"`, store `scoreboard`, `current_innings`, and `last_seq`.
   - `GET /api/matches/demo/chat?limit=50` → populate chat feed.
   - `GET /api/matches/demo/leaderboard` → populate leaderboard.
   - If you want recent ball-by-ball cards on initial load without replaying 1,000+ historical balls over WebSocket, call `GET /api/matches/demo/balls?since=${Math.max(0, last_seq - 30)}`.
2. **WebSocket Subscription**:
   - Connect to `ws://localhost:8000/ws?matchId=demo&since=${lastSeq}` (using `lastSeq` from step 1 so you only stream new balls immediately!).
   - Keep a `lastSeqRef` updated whenever a `ball` event arrives with `event.seq > lastSeqRef.current`.
   - Deduplicate balls by `seq` when appending to state.
   - When `event.type === "ball"` includes `event.scoreboard`, replace your scoreboard state directly with it.
   - When `event.type === "commentary"`, patch `commentary` on the ball matching `event.seq`.
   - When `event.type === "chat"`, append `event.message` to chat.
   - When `event.type === "prediction_scored"`, re-fetch `GET /api/matches/demo/leaderboard` (and `/predictions/me` if logged in).
   - On socket close, reconnect with exponential backoff using `since=${lastSeqRef.current}`.
3. **Auth State**:
   - Store `token` and `user` after login/signup; attach `Authorization: Bearer ${token}` via an API helper (e.g., Axios interceptor or `fetch` wrapper).
   - On `401` from any authenticated call, clear stored auth state and prompt login.
   - Show admin simulator controls only when `user?.role === "admin"`.

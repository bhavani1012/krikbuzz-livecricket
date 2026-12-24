# Krikbuzz Live – Real-Time Cricket Match Centre

## Project Overview
Krikbuzz Live is a web-based cricket match centre that provides live-style match updates, ball-by-ball commentary, predictions, leaderboard, chat, and match-related questions.

The project includes a demo match between India and Australia. The match simulator updates the score and ball details automatically.

## Tech Stack

### Frontend
- React
- Vite
- JavaScript
- Bootstrap
- Axios
- React Router

### Backend
- Python
- FastAPI
- SQLAlchemy
- SQLite
- WebSockets

## Features
- User registration and login
- Live-style cricket scoreboard
- Automatic ball-by-ball demo updates
- Match details and commentary
- Match predictions
- Leaderboard
- Chat functionality
- Ask the Match feature

## Project Structure
- `frontend/` – React frontend application
- `backend/` – Python backend application
- `FRONTEND_API_DOCUMENTATION.md` – Frontend API documentation

## Live Application
Frontend: https://krikbuzz-live-web-pi.vercel.app/

Backend: https://krikbuzz-livecricket.onrender.com

Backend Health Check: https://krikbuzz-livecricket.onrender.com/api/health

## Local Setup

### Backend
1. Open the backend folder.
2. Create and activate a Python virtual environment.
3. Install dependencies:

```bash
pip install -r requirements.txt
```

4. Configure environment variables using `.env.example`.
5. Start the backend using the command specified in the backend configuration.

### Frontend
1. Open the frontend folder.
2. Install dependencies:

```bash
npm install
```

3. Configure the backend API URL.
4. Start the frontend:

```bash
npm run dev
```

## Environment Variables
Refer to `.env.example` for the required configuration. Do not commit secret keys or passwords.

## Testing
- Backend and frontend testing performed during development.
- Verify the latest test results before submission.

## AI Usage
AI tools were used for development assistance, debugging, and understanding implementation. The application uses a demo match simulator for cricket updates. AI-related functionality depends on the configured API key.

## Project Status
Frontend and backend are deployed. The demo cricket match can be accessed through the live application.

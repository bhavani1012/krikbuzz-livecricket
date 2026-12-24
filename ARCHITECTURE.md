
# Krikbuzz Live – Architecture

## 1. System Overview

Krikbuzz Live is a web-based cricket match centre with a React frontend and Python backend.

The frontend communicates with the backend using REST APIs. WebSockets support real-time-style match updates.

## 2. Architecture Diagram

```text
             User
              |
              v
       React Frontend
           (Vite)
              |
        REST API / Axios
              |
              v
       Python Backend
           (FastAPI)
          /       \
         v         v
      SQLite    WebSocket
      Database      |
                    v
             Match Updates
```

## 3. Technology Stack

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
- WebSockets

### Database
- SQLite

## 4. Data Model

The application uses database models to manage:
- Users – registration and login details.
- Matches – match information and team details.
- Balls – ball-by-ball match information.
- Predictions – user match predictions.
- Leaderboard – prediction scores and rankings.
- Chat – match-related chat messages.

## 5. Application Workflow

1. Users open the Krikbuzz Live frontend.
2. Users register or log in.
3. The frontend requests match information from the backend.
4. The backend retrieves and processes the required data.
5. The demo match simulator generates automatic ball updates.
6. WebSockets send match updates to connected clients.
7. Users can view the scoreboard, commentary, predictions, leaderboard, chat, and Ask the Match feature.

## 6. Design Decisions and Trade-offs

- React provides a component-based frontend.
- FastAPI provides backend API endpoints.
- SQLite keeps local development and setup simple.
- WebSockets support automatic match updates.
- The demo simulator avoids dependency on an external live cricket data provider.
- The application can be extended later with a production database and a real cricket data API.

## 7. Deployment

- Frontend: Vercel
- Backend: Render
- Database: SQLite

## 8. AI Usage

AI tools were used for development assistance, debugging, and understanding implementation.

The application includes an Ask the Match feature. AI-powered responses depend on the configured API key and backend configuration.

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware

from app import database
from app.api import admin, ask, auth, chat, leaderboard, matches, predictions
from app.core.config import settings
from app.services.auth_service import seed_admin_account
from app.services.match_service import ensure_demo_match, get_balls_since, serialize_ball
from app.simulator.simulator_worker import simulator_worker
from app.websocket.manager import ws_manager

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


def _bootstrap_database() -> None:
    database.init_db()
    db = database.SessionLocal()
    try:
        ensure_demo_match(db)
        if settings.ADMIN_EMAIL.strip() and settings.ADMIN_PASSWORD.strip():
            seed_admin_account(
                db,
                name=settings.ADMIN_NAME,
                email=settings.ADMIN_EMAIL,
                password=settings.ADMIN_PASSWORD,
            )
            logger.info("Seeded configured admin account (%s).", settings.ADMIN_EMAIL.strip().lower())
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    _bootstrap_database()
    if settings.AUTO_START_SIMULATOR:
        await simulator_worker.start(settings.DEMO_MATCH_ID)
    logger.info("Krikbuzz Live backend started.")
    try:
        yield
    finally:
        await simulator_worker.stop_all()
        logger.info("Krikbuzz Live backend shut down cleanly.")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Real-time cricket match centre backend with WebSockets, Predictions, Chat Moderation, and Gemini AI.",
    lifespan=lifespan,
)

PRODUCTION_ORIGINS = [
    "https://krikbuzz-livecricket.vercel.app",
]


def _build_allowed_origins() -> list[str]:
    origins: list[str] = []
    for raw_origin in [*settings.cors_origins_list, *PRODUCTION_ORIGINS]:
        cleaned = raw_origin.strip().rstrip("/")
        if cleaned and cleaned != "*" and cleaned not in origins:
            origins.append(cleaned)
    return origins


app.add_middleware(
    CORSMiddleware,
    allow_origins=_build_allowed_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Origin"],
    expose_headers=["Retry-After"],
)


@app.get("/", tags=["Health"])
def root_health() -> dict:
    return {
        "status": "ok",
        "message": "Krikbuzz Live backend is running",
    }


@app.get("/api/health", tags=["Health"])
def health_check() -> dict:
    return {"status": "ok"}


# Register REST routers
app.include_router(auth.router)
app.include_router(matches.router)
app.include_router(predictions.router)
app.include_router(leaderboard.router)
app.include_router(chat.router)
app.include_router(ask.router)
app.include_router(admin.router)
app.include_router(admin.users_router)


def _fetch_missed_balls(match_id: str, since: int) -> list[dict]:
    db = database.SessionLocal()
    try:
        balls = get_balls_since(db, match_id, since=since)
        return [serialize_ball(b) for b in balls]
    finally:
        db.close()


@app.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    matchId: str = Query(default="demo"),
    since: int = Query(default=0, ge=0),
) -> None:
    """
    Live match WebSocket endpoint.
    Supports reconnection replay via ?matchId=demo&since=<last_seq>.
    """
    db = database.SessionLocal()
    try:
        from app.models.match import Match

        match_exists = db.get(Match, matchId) is not None
    finally:
        db.close()

    if not match_exists:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Match not found")
        return

    conn = await ws_manager.connect_and_replay(
        websocket=websocket,
        match_id=matchId,
        since=since,
        fetch_missed_balls=_fetch_missed_balls,
    )
    try:
        while True:
            message = await websocket.receive_text()
            if message.strip().lower() == "ping":
                await conn.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.debug("WebSocket error on match=%s: %s", matchId, exc)
    finally:
        await ws_manager.disconnect(conn)

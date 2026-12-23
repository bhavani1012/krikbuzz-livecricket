"""
Temporary WebSocket listener script for Krikbuzz Live.

Connects to ws://localhost:8000/ws?matchId=demo&since=0 and prints live
ball, commentary, and chat events until stopped with Ctrl+C.
"""

import asyncio
import json

import websockets

WS_URL = "ws://localhost:8000/ws?matchId=demo&since=0"


def format_event(event: dict) -> str:
    event_type = event.get("type", "unknown")

    if event_type == "ball":
        seq = event.get("seq")
        ball = event.get("ball") or {}
        scoreboard = event.get("scoreboard")

        over_label = ball.get("over_label", "?")
        event_name = ball.get("event_type", "?")
        total_runs = ball.get("total_runs", 0)
        batsman = ball.get("batsman", "?")
        bowler = ball.get("bowler", "?")
        commentary = ball.get("commentary")

        line = (
            f"[BALL #{seq}] Over {over_label} | {bowler} to {batsman} | "
            f"{event_name.upper()} ({total_runs} run(s))"
        )
        if scoreboard:
            team = scoreboard.get("batting_team", "")
            runs = scoreboard.get("runs", 0)
            wickets = scoreboard.get("wickets", 0)
            overs = scoreboard.get("overs", "0.0")
            run_rate = scoreboard.get("run_rate", 0.0)
            line += f" | Score: {team} {runs}/{wickets} ({overs} ov, RR {run_rate})"
        else:
            line += " | (replayed ball)"

        if commentary:
            line += f"\n   Commentary: {commentary}"
        return line

    if event_type == "commentary":
        seq = event.get("seq")
        commentary = event.get("commentary", "")
        return f"[COMMENTARY #{seq}] {commentary}"

    if event_type == "chat":
        message = event.get("message") or {}
        user_name = message.get("user_name", "Anonymous")
        text = message.get("text", "")
        return f"[CHAT] {user_name}: {text}"

    return f"[{event_type.upper()}] {json.dumps(event)}"


async def listen() -> None:
    print(f"Connecting to {WS_URL} ...")
    async with websockets.connect(WS_URL) as ws:
        print("Connected! Listening for events (press Ctrl+C to stop).\n")
        async for raw_message in ws:
            try:
                event = json.loads(raw_message)
                print(format_event(event))
            except json.JSONDecodeError:
                print(f"[RAW] {raw_message}")


def main() -> None:
    try:
        asyncio.run(listen())
    except KeyboardInterrupt:
        print("\nStopped by user.")
    except (ConnectionRefusedError, OSError) as exc:
        print(f"Connection failed: {exc}")
        print("Make sure the backend server is running on http://localhost:8000.")
    except websockets.WebSocketException as exc:
        print(f"WebSocket error: {exc}")


if __name__ == "__main__":
    main()

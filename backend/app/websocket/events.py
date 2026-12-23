from typing import Any, Dict, List


def build_ball_event(ball_data: Dict[str, Any], scoreboard: Dict[str, Any] | None = None) -> Dict[str, Any]:
    """
    Build the standardized ball WebSocket payload.
    Always includes top-level 'type': 'ball' and integer 'seq'.
    """
    event: Dict[str, Any] = {
        "type": "ball",
        "seq": int(ball_data["seq"]),
        "match_id": ball_data["match_id"],
        "ball": ball_data,
    }
    if scoreboard is not None:
        event["scoreboard"] = scoreboard
    return event


def build_commentary_event(match_id: str, seq: int, commentary: str) -> Dict[str, Any]:
    return {
        "type": "commentary",
        "match_id": match_id,
        "seq": int(seq),
        "commentary": commentary,
    }


def build_chat_event(chat_data: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "type": "chat",
        "match_id": chat_data["match_id"],
        "message": chat_data,
    }


def build_predictions_scored_event(
    match_id: str,
    innings: int,
    over: int,
    results: List[Dict[str, Any]],
) -> Dict[str, Any]:
    return {
        "type": "prediction_scored",
        "match_id": match_id,
        "innings": innings,
        "over": over,
        "results": results,
    }

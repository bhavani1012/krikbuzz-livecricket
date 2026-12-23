import random
from dataclasses import dataclass
from typing import Dict, List, Optional

TEAM_SQUADS: Dict[str, Dict[str, List[str]]] = {
    "India": {
        "batters": [
            "Rohit Sharma",
            "Yashasvi Jaiswal",
            "Virat Kohli",
            "Shubman Gill",
            "KL Rahul",
            "Hardik Pandya",
            "Ravindra Jadeja",
            "Jasprit Bumrah",
            "Kuldeep Yadav",
            "Mohammed Siraj",
            "Arshdeep Singh",
        ],
        "bowlers": [
            "Jasprit Bumrah",
            "Mohammed Siraj",
            "Arshdeep Singh",
            "Hardik Pandya",
            "Kuldeep Yadav",
            "Ravindra Jadeja",
        ],
    },
    "Australia": {
        "batters": [
            "Travis Head",
            "Mitchell Marsh",
            "Steve Smith",
            "Marnus Labuschagne",
            "Glenn Maxwell",
            "Alex Carey",
            "Pat Cummins",
            "Mitchell Starc",
            "Josh Hazlewood",
            "Adam Zampa",
            "Nathan Lyon",
        ],
        "bowlers": [
            "Mitchell Starc",
            "Pat Cummins",
            "Josh Hazlewood",
            "Adam Zampa",
            "Glenn Maxwell",
            "Nathan Lyon",
        ],
    },
}

WICKET_TYPES = ["caught", "bowled", "lbw", "caught behind", "run out"]

# Weighted outcome distribution for realistic T20 scoring.
OUTCOME_WEIGHTS = [
    ("dot", 28),
    ("single", 28),
    ("double", 11),
    ("triple", 2),
    ("four", 11),
    ("six", 6),
    ("wicket", 4),
    ("wide", 4),
    ("noball", 2),
    ("bye", 2),
    ("legbye", 2),
]


@dataclass
class GeneratedDelivery:
    event_type: str
    runs_off_bat: int
    extra_runs: int
    extra_type: Optional[str]
    total_runs: int
    is_legal: bool
    is_wicket: bool
    wicket_type: Optional[str]


def get_team_batters(team_name: str) -> List[str]:
    squad = TEAM_SQUADS.get(team_name)
    if squad:
        return list(squad["batters"])
    return [f"{team_name} Batter {i}" for i in range(1, 12)]


def get_team_bowlers(team_name: str) -> List[str]:
    squad = TEAM_SQUADS.get(team_name)
    if squad:
        return list(squad["bowlers"])
    return [f"{team_name} Bowler {i}" for i in range(1, 7)]


def generate_delivery(rng: random.Random | None = None) -> GeneratedDelivery:
    """Generate a single realistic cricket delivery event."""
    chooser = rng or random
    outcomes = [item[0] for item in OUTCOME_WEIGHTS]
    weights = [item[1] for item in OUTCOME_WEIGHTS]
    event = chooser.choices(outcomes, weights=weights, k=1)[0]

    if event == "dot":
        return GeneratedDelivery("dot", 0, 0, None, 0, True, False, None)
    if event == "single":
        return GeneratedDelivery("single", 1, 0, None, 1, True, False, None)
    if event == "double":
        return GeneratedDelivery("double", 2, 0, None, 2, True, False, None)
    if event == "triple":
        return GeneratedDelivery("triple", 3, 0, None, 3, True, False, None)
    if event == "four":
        return GeneratedDelivery("four", 4, 0, None, 4, True, False, None)
    if event == "six":
        return GeneratedDelivery("six", 6, 0, None, 6, True, False, None)
    if event == "wicket":
        w_type = chooser.choice(WICKET_TYPES)
        return GeneratedDelivery("wicket", 0, 0, None, 0, True, True, w_type)
    if event == "wide":
        extra_runs = chooser.choices([1, 2], weights=[85, 15], k=1)[0]
        return GeneratedDelivery("wide", 0, extra_runs, "wide", extra_runs, False, False, None)
    if event == "noball":
        bat_runs = chooser.choices([0, 1, 2, 4, 6], weights=[35, 30, 10, 15, 10], k=1)[0]
        return GeneratedDelivery("noball", bat_runs, 1, "noball", bat_runs + 1, False, False, None)
    if event == "bye":
        extra_runs = chooser.choices([1, 2, 4], weights=[70, 20, 10], k=1)[0]
        return GeneratedDelivery("bye", 0, extra_runs, "bye", extra_runs, True, False, None)
    # legbye
    extra_runs = chooser.choices([1, 2], weights=[80, 20], k=1)[0]
    return GeneratedDelivery("legbye", 0, extra_runs, "legbye", extra_runs, True, False, None)

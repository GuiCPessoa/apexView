from datetime import date

from export_drivers import build_driver, slugify, title_decided

INFO = {"driverId": "piloto", "code": "PIL", "permanentNumber": "7", "givenName": "Nico", "familyName": "Hülkenberg",
        "dateOfBirth": "2000-06-15", "nationality": "German", "url": "https://en.wikipedia.org/wiki/X"}


def race(season, name, position_text, points, team, status="Finished", fastest=False):
    r = {"positionText": position_text, "position": position_text if position_text.isdigit() else "15",
         "points": str(points), "status": status, "Constructor": {"name": team}}
    if fastest:
        r["FastestLap"] = {"rank": "1"}
    return {"season": str(season), "raceName": name, "Results": [r]}


RESULTS = [
    race(2024, "GP A", "3", 15, "Williams"),
    race(2024, "GP B", "R", 0, "Williams", status="Engine"),
    race(2025, "GP C", "1", 25, "Ferrari", fastest=True),
    race(2025, "GP D", "W", 0, "Ferrari", status="Did not start"),
    race(2026, "GP E", "1", 25, "Ferrari"),
]
POLES = [{"season": "2025"}, {"season": "2026"}, {"season": "2026"}]
SPRINTS = [{"season": "2025", "SprintResults": [{"points": "8"}]}]
STANDINGS = {2024: [{"driverId": "piloto", "position": 9}], 2025: [{"driverId": "piloto", "position": 1}],
             2026: [{"driverId": "piloto", "position": 1}]}


def test_build_driver_counts_the_career():
    d = build_driver(INFO, RESULTS, POLES, SPRINTS, STANDINGS, {"teams": ["Ferrari"], "teamColor": "#e80020", "position": 1,
                     "points": 25}, 2026, title_decided=False, team_colors={}, today=date(2026, 11, 30))
    assert d["starts"] == 4  # a largada que não aconteceu não conta
    assert (d["wins"], d["podiums"], d["poles"], d["fastestLaps"], d["dnf"]) == (2, 3, 3, 1, 1)
    assert d["careerPoints"] == 15 + 25 + 8 + 25
    assert d["titles"] == [2025]  # 2026 ainda não decidido
    assert d["seasons"][1] == {"year": 2025, "teams": ["Ferrari"], "color": "#e80020", "races": 1, "wins": 1, "podiums": 1,
                               "poles": 1, "points": 33.0, "position": 1}
    assert [t["team"] for t in d["teams"]] == ["Williams", "Ferrari"] and d["teams"][1]["to"] == 2026
    assert d["debut"] == {"season": 2024, "name": "GP A", "team": "Williams"}
    assert d["firstWin"]["name"] == "GP C" and d["lastWin"]["name"] == "GP E"
    assert (d["bestFinish"], d["bestFinishCount"], d["bestChampionship"]) == (1, 2, 1)
    assert (d["country"], d["countryCode"], d["age"]) == ("Alemanha", "DE", 26)
    assert d["links"]["f1"] == "https://www.formula1.com/en/drivers/nico-hulkenberg"


def test_title_of_the_current_year_only_when_decided():
    d = build_driver(INFO, RESULTS, POLES, SPRINTS, STANDINGS, None, 2026, title_decided=True, team_colors={}, today=date(2026, 11, 30))
    assert d["titles"] == [2025, 2026]
    assert d["team"] == "Ferrari"  # sem classificação atual: a equipe da última corrida


def test_title_decided_and_slugify():
    calendar = {"rounds": [{"round": 22, "sprint": False}, {"round": 23, "sprint": True}]}
    standings = {"afterRound": 21, "drivers": [{"points": 400}, {"points": 340}]}
    assert title_decided(standings, calendar)  # 60 > 25 + 8 + 25
    standings["drivers"][1]["points"] = 360
    assert not title_decided(standings, calendar)
    assert slugify("Sergio Pérez") == "sergio-perez"

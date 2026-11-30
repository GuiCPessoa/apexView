"""Exporta a carreira dos pilotos do grid atual: títulos, largadas, vitórias, pódios, poles e cada temporada.

Fonte: Jolpica-F1, pelo cliente Ergast do FastF1 (cache e limite de pedidos do FastF1).
Saída: data/{ano}/drivers.json

O grid é quem correu a última corrida do ano. Para cada piloto, busca todas as corridas da
carreira (em páginas de 100), as classificações (as poles saem delas) e as sprints; a posição no
campeonato de cada ano vem da classificação final de cada temporada. São uns 150 pedidos: cabe no
limite de 200/h do FastF1, e o Jolpica, quando pede calma, é respeitado (espera e tenta de novo).

Uso: python export_drivers.py 2026
"""

from __future__ import annotations

import json
import re
import sys
import time
import unicodedata
from collections import defaultdict
from datetime import date
from pathlib import Path

from common import DATA_DIR, SCHEMA_VERSION, now_iso, setup_cache, write_json
from export_standings import PAGE_SIZE, fetch_all

# Equipes antigas (as atuais vêm do standings.json): cor da barra na carreira
TEAM_COLORS = {
    "Ferrari": "#e80020", "McLaren": "#ff8000", "Mercedes": "#27f4d2", "Red Bull": "#3671c6", "Williams": "#64c4ff",
    "Renault": "#ffd800", "Alpine F1 Team": "#0093cc", "Aston Martin": "#229971", "Racing Point": "#f596c8",
    "Force India": "#f596c8", "Toro Rosso": "#469bff", "AlphaTauri": "#2b4562", "RB F1 Team": "#6692ff",
    "Sauber": "#52e252", "Alfa Romeo": "#c92d4b", "Haas F1 Team": "#b6babd", "Lotus F1": "#ffb800", "Minardi": "#444444",
    "Jaguar": "#0b5d1e", "Toyota": "#cc0000", "Honda": "#dddddd", "BMW Sauber": "#5c8fd6", "Spyker": "#ff6600",
    "Super Aguri": "#cc0000", "Manor Marussia": "#cc0000", "Marussia": "#cc0000", "Virgin": "#cc0000", "HRT": "#999999",
    "Caterham": "#0b6b3a", "Lotus": "#ffb800", "Brawn": "#d9ff00", "Audi": "#ff2d00", "Cadillac F1 Team": "#9c9fa2",
}
# nacionalidade do Jolpica -> país em português e código ISO (a bandeira é desenhada no site)
COUNTRIES = {
    "Italian": ("Itália", "IT"), "Dutch": ("Países Baixos", "NL"), "British": ("Reino Unido", "GB"),
    "Monegasque": ("Mônaco", "MC"), "Australian": ("Austrália", "AU"), "French": ("França", "FR"),
    "New Zealander": ("Nova Zelândia", "NZ"), "Argentine": ("Argentina", "AR"), "Argentinian": ("Argentina", "AR"),
    "Brazilian": ("Brasil", "BR"), "German": ("Alemanha", "DE"), "Spanish": ("Espanha", "ES"), "Thai": ("Tailândia", "TH"),
    "Canadian": ("Canadá", "CA"), "Finnish": ("Finlândia", "FI"), "Mexican": ("México", "MX"), "Japanese": ("Japão", "JP"),
    "Danish": ("Dinamarca", "DK"), "Swedish": ("Suécia", "SE"), "Chinese": ("China", "CN"), "American": ("Estados Unidos", "US"),
}
# página do piloto no formula1.com quando não é "nome-sobrenome"
F1_SLUG = {"antonelli": "kimi-antonelli"}
NOT_STARTED = {"Did not start", "Withdrew", "Did not qualify", "Did not prequalify"}
RETRY_WAIT_S = [30, 60, 120, 240]  # o Jolpica respondeu "Too Many Requests": espera e tenta de novo
PAUSE_BETWEEN_DRIVERS_S = 1.0


def patient(call):
    """Repete a consulta quando o Jolpica pede para ir mais devagar (o cliente do FastF1 não repete)."""

    def wrapped(**kwargs):
        for wait in [*RETRY_WAIT_S, None]:
            try:
                return call(**kwargs)
            except Exception as exc:  # ErgastInvalidRequestError com 'Too Many Requests'
                if wait is None or "Too Many Requests" not in str(exc):
                    raise
                print(f"   Jolpica pediu calma; esperando {wait} s", flush=True)
                time.sleep(wait)

    return wrapped


def slugify(text: str) -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")


def age_on(dob: str, today: date) -> int:
    born = date.fromisoformat(dob)
    return today.year - born.year - ((today.month, today.day) < (born.month, born.day))


def build_driver(
    info: dict,
    results: list[dict],
    poles: list[dict],
    sprints: list[dict],
    season_standings: dict[int, list[dict]],
    current: dict | None,
    year: int,
    title_decided: bool,
    team_colors: dict[str, str],
    today: date,
) -> dict:
    """Resumo da carreira de um piloto a partir das respostas cruas do Jolpica."""
    color_of = lambda team: team_colors.get(team) or TEAM_COLORS.get(team) or "#8b8b97"  # noqa: E731
    did = info["driverId"]
    races = []
    for race in results:
        r = race["Results"][0]
        races.append({
            "season": int(race["season"]),
            "name": race["raceName"],
            "pos": int(r["position"]) if r["positionText"].isdigit() else None,
            "text": r["positionText"],
            "status": r["status"],
            "points": float(r["points"]),
            "team": r["Constructor"]["name"],
            "fastest": r.get("FastestLap", {}).get("rank") == "1",
        })
    races.sort(key=lambda x: x["season"])  # o Jolpica já vem em ordem; garante o ano
    started = [r for r in races if r["text"] != "W" and r["status"] not in NOT_STARTED]
    poles_by: dict[int, int] = defaultdict(int)
    for q in poles:
        poles_by[int(q["season"])] += 1
    sprint_points: dict[int, float] = defaultdict(float)
    for s in sprints:
        sprint_points[int(s["season"])] += float(s["SprintResults"][0]["points"])

    by_season: dict[int, list[dict]] = defaultdict(list)
    for r in races:
        by_season[r["season"]].append(r)
    seasons = []
    for y in sorted(by_season):
        rs = by_season[y]
        teams = list(dict.fromkeys(r["team"] for r in rs))
        standing = next((x for x in season_standings.get(y, []) if x["driverId"] == did), None)
        seasons.append({
            "year": y,
            "teams": teams,
            "color": color_of(teams[-1]),
            "races": sum(r in started for r in rs),
            "wins": sum(r["pos"] == 1 for r in rs),
            "podiums": sum(r["pos"] in (1, 2, 3) for r in rs),
            "poles": poles_by[y],
            "points": round(sum(r["points"] for r in rs) + sprint_points[y], 1),
            "position": standing["position"] if standing else None,
        })

    teams = []
    for s in seasons:
        for t in s["teams"]:
            if teams and teams[-1]["team"] == t:
                teams[-1]["to"] = s["year"]
            else:
                teams.append({"team": t, "from": s["year"], "to": s["year"], "color": color_of(t)})

    wins = [r for r in races if r["pos"] == 1]
    finished = [r["pos"] for r in started if r["pos"]]
    best = min(finished, default=None)
    country, code = COUNTRIES.get(info.get("nationality", ""), (info.get("nationality", ""), None))
    team_now = (current or {}).get("teams", [races[-1]["team"] if races else ""])[-1]
    mark = lambda r: {"season": r["season"], "name": r["name"], "team": r["team"]} if r else None  # noqa: E731
    return {
        "id": did,
        "code": info.get("code"),
        "number": info.get("permanentNumber"),
        "givenName": info["givenName"],
        "familyName": info["familyName"],
        "dateOfBirth": info["dateOfBirth"],
        "age": age_on(info["dateOfBirth"], today),
        "country": country,
        "countryCode": code,
        "team": team_now,
        "teamColor": (current or {}).get("teamColor") or color_of(team_now),
        "position": (current or {}).get("position"),
        "points": (current or {}).get("points"),
        "titles": [s["year"] for s in seasons if s["position"] == 1 and (s["year"] < year or title_decided)],
        "starts": len(started),
        "wins": len(wins),
        "podiums": sum(r["pos"] in (1, 2, 3) for r in races),
        "poles": sum(poles_by.values()),
        "fastestLaps": sum(r["fastest"] for r in races),
        "careerPoints": round(sum(s["points"] for s in seasons), 1),
        "dnf": sum(r["text"] == "R" for r in races),
        "bestFinish": best,
        "bestFinishCount": sum(r["pos"] == best for r in races) if best else 0,
        "bestChampionship": min((s["position"] for s in seasons if s["position"]), default=None),
        "debut": mark(races[0] if races else None),
        "firstPodium": mark(next((r for r in races if r["pos"] in (1, 2, 3)), None)),
        "firstWin": mark(wins[0] if wins else None),
        "lastWin": mark(wins[-1] if wins else None),
        "seasons": seasons,
        "teams": teams,
        "links": {
            "f1": "https://www.formula1.com/en/drivers/" + F1_SLUG.get(did, slugify(f"{info['givenName']} {info['familyName']}")),
            "wikipedia": info.get("url"),
        },
    }


def title_decided(standings: dict, calendar: dict) -> bool:
    """O líder já não pode ser alcançado (vale para marcar o título do ano em andamento)."""
    left = sum(25 + (8 if r["sprint"] else 0) for r in calendar["rounds"] if r["round"] > standings["afterRound"])
    pts = sorted((d["points"] for d in standings["drivers"]), reverse=True)
    return len(pts) > 1 and pts[0] - pts[1] > left


def export_drivers(year: int, data_dir: Path = DATA_DIR, today: date | None = None) -> Path:
    from fastf1.ergast import Ergast

    setup_cache()
    ergast = Ergast(result_type="raw", auto_cast=False)
    today = today or date.today()
    out = data_dir / str(year)
    standings = json.loads((out / "standings.json").read_text())
    calendar = json.loads((out / "calendar.json").read_text())
    current = {d["driver"]: d for d in standings["drivers"]}
    team_colors = {c["team"]: c["teamColor"] for c in standings["constructors"] if c.get("teamColor")}

    # grid: quem correu a última corrida do ano
    last = list(patient(ergast.get_race_results)(season=year, round="last"))
    grid = [r["Driver"] for r in last[0]["Results"]] if last else []

    first_season = year
    careers = {}
    for info in grid:
        did = info["driverId"]
        results = fetch_all(patient(ergast.get_race_results), driver=did)
        # todas as classificações do GP: o filtro "qualifying/1" do Jolpica também conta a pole da sprint
        qualifying = fetch_all(patient(ergast.get_qualifying_results), driver=did)
        poles = [q for q in qualifying if q["QualifyingResults"][0].get("position") == "1"]
        sprints = fetch_all(patient(ergast.get_sprint_results), driver=did)
        careers[did] = (info, results, poles, sprints)
        if results:
            first_season = min(first_season, int(results[0]["season"]))
        time.sleep(PAUSE_BETWEEN_DRIVERS_S)

    # classificação final de cada temporada (um pedido por ano, com todos os pilotos)
    season_standings: dict[int, list[dict]] = {}
    for y in range(first_season, year + 1):
        lists = list(patient(ergast.get_driver_standings)(season=y, limit=PAGE_SIZE))
        if lists:
            season_standings[y] = [
                {"driverId": x["Driver"]["driverId"], "position": int(x["position"]) if x.get("position") else None}
                for x in lists[0]["DriverStandings"]
            ]

    decided = title_decided(standings, calendar)
    drivers = [
        build_driver(info, results, poles, sprints, season_standings, current.get(info.get("code")), year, decided, team_colors, today)
        for info, results, poles, sprints in careers.values()
    ]
    drivers.sort(key=lambda d: d["position"] or 99)
    write_json(out / "drivers.json", {
        "schemaVersion": SCHEMA_VERSION,
        "year": year,
        "afterRound": standings["afterRound"],
        "generatedAt": now_iso(),
        "drivers": drivers,
    })
    print(f"OK: data/{year}/drivers.json ({len(drivers)} pilotos, carreiras desde {first_season})")
    return out


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Uso: python export_drivers.py <ano>   ex.: 2026")
    export_drivers(int(sys.argv[1]))

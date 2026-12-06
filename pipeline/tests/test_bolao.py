import json
from datetime import datetime, timedelta, timezone

import pytest

import bolao
from bolao import MAX_PER_RACE, Bolao, MemoryStore, career, race_result, ranking, score_pick, score_round

DRIVERS = ["ANT", "RUS", "VER", "HAD", "LEC", "HAM", "NOR", "PIA", "ALO", "STR", "GAS", "COL"]
TEAMS = {
    "ANT": "Mercedes", "RUS": "Mercedes", "VER": "Red Bull Racing", "HAD": "Red Bull Racing",
    "LEC": "Ferrari", "HAM": "Ferrari", "NOR": "McLaren", "PIA": "McLaren",
    "ALO": "Aston Martin", "STR": "Aston Martin", "GAS": "Alpine", "COL": "Alpine",
}
NOW = datetime(2026, 12, 6, 12, tzinfo=timezone.utc)


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data))


def make_round(data, year, rnd, order, *, pole="ANT", fl="VER", sc=True, retired=(), dns=()):
    rd = data / str(year) / f"{rnd:02d}-pista"
    rows = []
    for i, d in enumerate(order):
        status = "Retired" if d in retired else "Did not start" if d in dns else "Finished" if i < 5 else "Lapped"
        rows.append({"driver": d, "fullName": d.title(), "team": TEAMS[d], "teamColor": "#123456",
                     "position": i + 1, "status": status})
    write(rd / "R" / "results.json", rows)
    write(rd / "R" / "meta.json", {"eventName": f"GP {rnd}", "country": "Brasil", "location": "Interlagos"})
    write(rd / "Q" / "results.json", [{"driver": pole, "position": 1}, {"driver": "RUS", "position": 2}])
    write(rd / "R" / "laps.json", [
        {"driver": fl, "lapTime": 80.1, "deleted": False},
        {"driver": "NOR", "lapTime": 79.0, "deleted": True},  # volta apagada não conta
        {"driver": "LEC", "lapTime": 81.0, "deleted": False},
        {"driver": "HAM", "lapTime": None},
    ])
    statuses = [{"code": "1"}, {"code": "6"}] + ([{"code": "4"}] if sc else [])
    write(rd / "R" / "track_status.json", statuses)
    return rd


@pytest.fixture
def data(tmp_path):
    write(tmp_path / "2026" / "drivers.json", {"drivers": [
        {"code": d, "givenName": d.title(), "familyName": "", "team": TEAMS[d], "teamColor": "#123456", "position": i + 1}
        for i, d in enumerate(DRIVERS)
    ]})
    return tmp_path


def test_race_result_reads_the_exported_session(data):
    make_round(data, 2026, 1, DRIVERS, retired=("GAS", "COL"), dns=("STR",))
    r = race_result(2026, 1, data)
    assert r["top10"] == DRIVERS[:10]
    assert r["pole"] == "ANT"
    assert r["fl"] == "VER"  # a volta apagada do NOR não vale
    assert r["sc"] is True
    assert r["dnf"] == 2  # quem não largou não conta como abandono
    assert r["teamPoints"]["mercedes"] == 43
    assert r["teamWinners"] == ["mercedes"]


def test_race_result_vsc_is_not_safety_car_and_missing_race_is_none(data):
    make_round(data, 2026, 1, DRIVERS, sc=False)
    assert race_result(2026, 1, data)["sc"] is False
    assert race_result(2026, 2, data) is None


def test_team_tie_counts_for_both_teams(data):
    # Mercedes 25+1 = 26; Red Bull 18+8 = 26
    order = ["ANT", "VER", "LEC", "NOR", "ALO", "HAD", "HAM", "PIA", "STR", "RUS", "GAS", "COL"]
    make_round(data, 2026, 1, order)
    r = race_result(2026, 1, data)
    assert r["teamPoints"]["mercedes"] == 26 and r["teamPoints"]["redbull"] == 26
    assert r["teamWinners"] == ["mercedes", "redbull"]


def test_team_keys_match_between_fastf1_and_jolpica_names():
    pairs = [("Alpine", "Alpine F1 Team"), ("Racing Bulls", "RB F1 Team"), ("Cadillac", "Cadillac F1 Team"),
             ("Red Bull Racing", "Red Bull"), ("Haas F1 Team", "Haas F1 Team"), ("Audi", "Kick Sauber")]
    for fastf1, jolpica in pairs:
        assert bolao.team_key(fastf1) == bolao.team_key(jolpica)
    assert bolao.grid_entry("GAS", None, "Alpine F1 Team", None)["team"] == "Alpine"


RESULT = {"top10": DRIVERS[:10], "pole": "ANT", "fl": "VER", "sc": True, "dnf": 2, "teamWinners": ["mercedes"]}


def test_perfect_pick_scores_the_maximum():
    pick = {"top10": DRIVERS[:10], "sc": True, "dnf": 2, "pole": "ANT", "fl": "VER", "team": "mercedes"}
    s = score_pick(pick, RESULT)
    assert s["total"] == MAX_PER_RACE == 88
    assert s["order"] and s["grid"]


def test_partial_pick_counts_each_rule():
    pick = {"top10": ["RUS", "ANT", "LEC"] + [None] * 6 + ["VER"], "sc": False, "dnf": 3, "pole": "RUS", "fl": "VER", "team": "ferrari"}
    s = score_pick(pick, RESULT)
    # pódio: RUS e ANT trocados (5 + 5), LEC fora; top 10: RUS, ANT, LEC, VER dentro (4 x 2), nenhum exato
    assert s["got"] == {"podium": 10, "order": 0, "top10": 8, "sc": 0, "pole": 0, "fl": 3, "dnf": 0, "team": 0}
    assert s["total"] == 21


def test_dnf_three_or_more_is_one_bucket():
    result = {**RESULT, "dnf": 5}
    assert score_pick({"top10": [], "dnf": 3}, result)["got"]["dnf"] == 3
    assert score_pick({"top10": [], "dnf": 2}, result)["got"]["dnf"] == 0


def test_empty_pick_scores_zero():
    assert score_pick({}, RESULT)["total"] == 0


def test_zebra_needs_a_podium_driver_few_people_picked():
    picks = {f"u{i}": {"top10": ["ANT", "RUS", "LEC"]} for i in range(10)}
    picks["z"] = {"top10": ["ANT", "RUS", "VER"]}  # só 1 em 11 pôs VER no pódio
    r = score_round(picks, RESULT)
    assert r["players"]["z"]["zebra"] == 1
    assert r["players"]["u0"]["zebra"] == 0
    assert r["count"] == 11 and r["crowd"]["winner"][0] == ["ANT", 100]


def round_doc(rid, totals, best=None):
    players = {uid: {"total": t, "order": o, "grid": False, "zebra": 0,
                     "got": {"fl": 3 if t > 40 else 0, "pole": 0, "team": 0}} for uid, (t, o) in totals.items()}
    return {"id": rid, "round": 1, "name": rid, "players": players,
            "best": best if best is not None else max(t for t, _ in totals.values())}


def test_ranking_orders_by_points_then_exact_podiums_and_tracks_movement():
    rounds = [round_doc("r1", {"a": (50, False), "b": (40, True)}), round_doc("r2", {"a": (0, False), "b": (10, False), "c": (60, True)})]
    rows = ranking(rounds, {"a": {"nick": "ana"}, "b": {"nick": "bia"}, "c": {"nick": "caio"}})
    assert [(r["uid"], r["total"], r["rank"], r["prev"], r["last"]) for r in rows] == [
        ("c", 60, 1, None, 60), ("b", 50, 2, 2, 10), ("a", 50, 3, 1, 0),
    ]


def test_career_counts_specials_and_streaks():
    rounds = [round_doc(f"r{i}", {"a": (60, i == 0), "b": (10, False)}) for i in range(3)]
    out = career([{"scope": "teste", "label": "teste", "rounds": rounds, "champ": {"bonus": {"a": 100, "b": 0}}}], {"teste": 3})
    a = out["a"]
    assert a["pts"] == 280
    assert a["got"]["embalado"] == 3 and a["got"]["rodada"] == 3 and a["got"]["podio"] == 1
    assert a["got"]["visionario"] == 1 and a["got"]["presenca"] == 1 and a["got"]["lenda"] == 3
    assert out["b"]["got"]["embalado"] == 0
    assert a["seasons"] == [{"scope": "teste", "label": "teste", "pts": 280, "gps": 3, "of": 3}]


def test_test_round_flow_opens_scores_and_resets(data):
    make_round(data, 2026, 21, DRIVERS)
    store = MemoryStore()
    b = Bolao(store, NOW, data)
    rid = b.test_open(2026, 21, hours=2)
    race = store.get(f"races/{rid}")
    assert rid == "teste-2026-21" and race["status"] == "open" and race["test"]
    assert [g["driver"] for g in race["grid"]] == DRIVERS  # ordem do campeonato, não a de chegada
    assert store.get("scores/meta")["scope"] == "teste"

    store.set(f"races/{rid}/picks/u1", {"top10": DRIVERS[:10], "sc": True, "dnf": 0, "pole": "ANT", "fl": "VER", "team": "mercedes"})
    store.set(f"races/{rid}/picks/u2", {"top10": ["VER"] + [None] * 9})
    store.set("profiles/u1", {"nick": "ana", "color": "#ff0000"})
    assert b.score_due() == []  # ainda aberta

    later = Bolao(store, NOW + timedelta(hours=3), data)
    assert later.score_due() == ["teste"]
    assert store.get(f"races/{rid}")["status"] == "scored"
    table = store.get("scores/teste")
    assert [(p["nick"], p["total"]) for p in table["players"]] == [("ana", 88), ("?", 7)]
    assert store.get("scores/career-teste")["players"]["u1"]["pts"] == 88
    assert store.get("scores/career") is None  # teste não mexe na carreira de verdade

    store.writes.clear()
    assert later.score_due() == []  # nada mudou: não regrava
    assert store.writes == []

    later.test_reset()
    assert not [p for p in store.docs if p.startswith(("races/", "scores/", "seasons/"))]


def test_sync_opens_the_next_race_and_the_champions(data):
    write(data / "2027" / "calendar.json", {"rounds": [
        {"round": r, "eventName": f"GP {r}", "locality": "X", "country": "Y", "sessions": [
            {"code": "Q", "start": f"2027-03-0{r}T05:00:00Z"}, {"code": "R", "start": f"2027-03-0{r + 1}T04:00:00Z"}]}
        for r in (1, 2)
    ]})
    store = MemoryStore()
    b = Bolao(store, NOW, data)
    assert b.open_next(2027) == "2027-01"
    race = store.get("races/2027-01")
    assert race["lockAt"] == datetime(2027, 3, 1, 5, tzinfo=timezone.utc)
    assert len(race["grid"]) == len(DRIVERS)  # sem drivers.json de 2027: usa o de 2026
    assert store.get("seasons/2027")["champLockAt"] == race["lockAt"]
    assert b.open_next(2027) == "2027-01"  # não duplica


def test_champions_bonus_after_the_final_standings(data):
    write(data / "2026" / "calendar.json", {"rounds": [{"round": 1, "eventName": "GP", "sessions": []}]})
    write(data / "2026" / "standings.json", {"afterRound": 1, "drivers": [{"driver": "ANT"}], "constructors": [{"team": "Mercedes"}]})
    store = MemoryStore()
    b = Bolao(store, NOW, data)
    b.test_champs(2026, hours=1)
    store.set("seasons/teste/champs/u1", {"driver": "ANT", "team": "mercedes"})
    store.set("seasons/teste/champs/u2", {"driver": "RUS", "team": "mercedes"})
    Bolao(store, NOW + timedelta(hours=2), data).score_due()
    assert store.get("seasons/teste")["result"]["bonus"] == {"u1": 100, "u2": 50}
    assert {p["uid"]: p["total"] for p in store.get("scores/teste")["players"]} == {"u1": 100, "u2": 50}


def test_main_without_service_account_does_nothing(monkeypatch, caplog):
    monkeypatch.delenv("FIREBASE_SERVICE_ACCOUNT", raising=False)
    bolao.main(["sync"])
    assert "Sem FIREBASE_SERVICE_ACCOUNT" in caplog.text

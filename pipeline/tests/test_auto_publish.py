import json
from datetime import datetime, timedelta, timezone

from auto_publish import Due, commit_message, drivers_due, due_sessions, standings_due, token_hours_left

UTC = timezone.utc


def write_year(tmp_path, sessions, after_round=21):
    year_dir = tmp_path / "2026"
    year_dir.mkdir()
    (year_dir / "calendar.json").write_text(json.dumps({"rounds": [
        {"round": 22, "eventName": "Qatar Grand Prix", "locality": "Lusail", "sessions": sessions},
    ]}))
    (year_dir / "standings.json").write_text(json.dumps({"afterRound": after_round}))
    return year_dir


def exported(year_dir, code, generated):
    folder = year_dir / "22-lusail" / code
    folder.mkdir(parents=True)
    (folder / "meta.json").write_text(json.dumps({"round": 22, "generatedAt": generated}))


QATAR = [
    {"code": "FP1", "start": "2026-11-27T13:30:00Z"},
    {"code": "FP3", "start": "2026-11-28T14:30:00Z"},
    {"code": "Q", "start": "2026-11-28T18:00:00Z"},
    {"code": "R", "start": "2026-11-29T16:00:00Z"},
]


def test_due_sessions_waits_for_the_data_and_skips_exported(tmp_path):
    year_dir = write_year(tmp_path, QATAR)
    exported(year_dir, "FP1", "2026-11-27T15:10:00+00:00")
    now = datetime(2026, 11, 28, 19, 0, tzinfo=UTC)  # Q acabou há pouco, dados ainda não saíram
    assert due_sessions(2026, now, tmp_path) == [Due(22, "FP3", "Lusail", False)]
    now = datetime(2026, 11, 28, 19, 40, tzinfo=UTC)
    assert [d.code for d in due_sessions(2026, now, tmp_path)] == ["FP3", "Q"]


def test_due_sessions_ignores_old_sessions(tmp_path):
    write_year(tmp_path, QATAR)
    now = datetime(2026, 11, 30, 20, tzinfo=UTC)  # TL1 acabou há mais de 3 dias
    assert [d.code for d in due_sessions(2026, now, tmp_path)] == ["FP3", "Q", "R"]
    assert due_sessions(2026, datetime(2026, 12, 3, tzinfo=UTC), tmp_path) == []
    assert due_sessions(2025, now, tmp_path) == []  # ano sem calendário


def test_race_gets_a_final_pass_after_penalties(tmp_path):
    year_dir = write_year(tmp_path, QATAR[3:])
    exported(year_dir, "R", "2026-11-29T19:00:00+00:00")
    assert due_sessions(2026, datetime(2026, 11, 29, 21, tzinfo=UTC), tmp_path) == []
    assert due_sessions(2026, datetime(2026, 11, 29, 22, 5, tzinfo=UTC), tmp_path) == [Due(22, "R", "Lusail", True)]
    # depois da passada final, nada mais
    (year_dir / "22-lusail" / "R" / "meta.json").write_text(
        json.dumps({"round": 22, "generatedAt": "2026-11-29T22:10:00+00:00"})
    )
    assert due_sessions(2026, datetime(2026, 11, 29, 23, tzinfo=UTC), tmp_path) == []


def test_standings_due_after_the_race_until_they_advance(tmp_path):
    write_year(tmp_path, QATAR)
    assert not standings_due(2026, datetime(2026, 11, 29, 17, tzinfo=UTC), tmp_path)
    assert standings_due(2026, datetime(2026, 11, 29, 19, tzinfo=UTC), tmp_path)
    (tmp_path / "2026" / "standings.json").write_text(json.dumps({"afterRound": 22}))
    assert not standings_due(2026, datetime(2026, 11, 29, 19, tzinfo=UTC), tmp_path)


def test_token_hours_left(tmp_path):
    token = tmp_path / "token.json"
    assert token_hours_left(token) == 0.0
    token.write_text(json.dumps({"version": 1, "value": "x", "expires_at": 7200}))
    assert token_hours_left(token, now=0) == 2.0
    assert token_hours_left(token, now=10800) < 0


def test_commit_message():
    q = Due(22, "Q", "Lusail", False)
    fp3 = Due(22, "FP3", "Lusail", False)
    r = Due(22, "R", "Lusail", True)
    assert commit_message(2026, [q], False).splitlines()[0] == "Dados: classificação de Lusail 2026"
    assert commit_message(2026, [fp3, q], False).splitlines()[0] == (
        "Dados: treino livre 3 e classificação de Lusail 2026"
    )
    assert commit_message(2026, [r], True).splitlines()[0] == (
        "Dados: corrida (revisão) de Lusail 2026; campeonato após Lusail 2026"
    )
    assert commit_message(2026, [], True).splitlines()[0] == "Dados: campeonato de 2026"


def test_drivers_due_follows_the_championship(tmp_path):
    year_dir = write_year(tmp_path, QATAR, after_round=22)
    assert drivers_due(2026, tmp_path)  # ainda não existe
    (year_dir / "drivers.json").write_text(json.dumps({"afterRound": 21}))
    assert drivers_due(2026, tmp_path)
    (year_dir / "drivers.json").write_text(json.dumps({"afterRound": 22}))
    assert not drivers_due(2026, tmp_path)
    assert commit_message(2026, [], True, True).splitlines()[0] == "Dados: campeonato de 2026; carreira dos pilotos de 2026"

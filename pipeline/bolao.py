"""Robô do Bolão: abre as corridas, fecha os palpites e calcula pontos, ranking e capacetes.

Roda no GitHub Actions (.github/workflows/bolao.yml) com a conta de serviço do Firebase no
Secret FIREBASE_SERVICE_ACCOUNT (o JSON inteiro). A conta de serviço não passa pelas regras do
Firestore: só ela grava corridas, resultados e pontos (firebase/firestore.rules).

Uso (dentro de pipeline/):
    python bolao.py sync                         # abre a próxima corrida e pontua as que fecharam
    python bolao.py test-open 2026 21 --hours 48 # rodada de teste com uma corrida já disputada
    python bolao.py test-champs 2026 --hours 48  # palpite de campeões de teste (final de 2026)
    python bolao.py test-reset                   # apaga tudo o que é de teste
    python bolao.py sync --dry-run               # mostra o que faria, sem gravar

Firestore (o site lê; tipos em web/src/lib/bolao.ts):
    races/{id}                 corrida: horário de fechamento (lockAt), grid e, depois, o resultado
    races/{id}/picks/{uid}     palpites (gravados pelo site; as regras fecham em lockAt)
    seasons/{escopo}           palpite de campeões: champLockAt, grid e, no fim, o resultado
    seasons/{escopo}/champs/{uid}
    scores/meta                qual temporada o site mostra ({"scope": "2027"} ou "teste")
    scores/{escopo}            ranking da temporada
    scores/{escopo}/rounds/{id} pontos de cada jogador numa corrida e como a galera palpitou
    scores/career, scores/career-teste  pontuação da conta e capacetes especiais

Escopo: o ano ("2027") ou "teste". Tudo é recalculado do zero a cada pontuação (idempotente).
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import re
import sys
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable, Protocol

log = logging.getLogger("bolao")

# mesma pasta de common.DATA_DIR, sem importar o FastF1 (o robô só precisa do Firestore)
DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# ---------- Regras (iguais às da tela; web/src/lib/bolao.ts) ----------

RULES = {
    "podiumExact": 10,  # cada piloto na posição exata do pódio
    "podiumOther": 5,  # no pódio, em outra posição
    "podiumOrder": 10,  # bônus: os 3 na ordem exata
    "top10In": 2,  # cada piloto certo entre os 10
    "top10Exact": 1,  # ... e na posição exata
    "sc": 3,
    "pole": 5,
    "fl": 3,
    "dnf": 3,
    "team": 4,
}
MAX_PER_RACE = (
    RULES["podiumExact"] * 3 + RULES["podiumOrder"] + (RULES["top10In"] + RULES["top10Exact"]) * 10
    + RULES["sc"] + RULES["pole"] + RULES["fl"] + RULES["dnf"] + RULES["team"]
)
CHAMP_POINTS = 50  # cada campeão (pilotos e construtores) acertado
RACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
DNF_MAX = 3  # o palpite de abandonos vai até "3 ou mais"
ZEBRA_SHARE = 0.10  # piloto no pódio que menos de 10% da galera pôs no pódio
STREAK_POINTS = 50  # "Embalado": 50 pts ou mais em GPs seguidos
VETERAN_GPS = 20  # "Veterano": temporadas com palpite em pelo menos 20 GPs
TEST_SCOPE = "teste"
FINISHED = ("Finished", "Lapped")
NOT_DNF = ("Did not start", "Disqualified", "Withdrawn", "Excluded")

# mesmas chaves de equipe do site (web/src/lib/h2h.ts: teamKey). Os nomes vêm de duas fontes:
# FastF1 nos resultados ("Alpine", "Racing Bulls") e Jolpica no campeonato ("Alpine F1 Team",
# "RB F1 Team"); as duas precisam dar a mesma chave, senão o palpite de equipe nunca bate.
TEAM_KEY = {
    "Mercedes": "mercedes", "Ferrari": "ferrari", "Red Bull Racing": "redbull", "Red Bull": "redbull",
    "McLaren": "mclaren", "Racing Bulls": "racingbulls", "RB F1 Team": "racingbulls", "RB": "racingbulls",
    "Alpine": "alpine", "Alpine F1 Team": "alpine", "Haas F1 Team": "haas", "Haas": "haas",
    "Audi": "audi", "Kick Sauber": "audi", "Sauber": "audi", "Williams": "williams",
    "Aston Martin": "astonmartin", "Cadillac": "cadillac", "Cadillac F1 Team": "cadillac",
}
# nome mostrado no Bolão (curto, igual nas duas fontes)
TEAM_NAME = {
    "mercedes": "Mercedes", "ferrari": "Ferrari", "redbull": "Red Bull", "mclaren": "McLaren",
    "racingbulls": "Racing Bulls", "alpine": "Alpine", "haas": "Haas", "audi": "Audi",
    "williams": "Williams", "astonmartin": "Aston Martin", "cadillac": "Cadillac",
}


def team_key(team: str) -> str:
    """Chave da equipe (só letras minúsculas, como pedem as regras do Firestore)."""
    return TEAM_KEY.get(team) or re.sub(r"[^a-z]", "", team.lower())[:20] or "equipe"


# ---------- Dados exportados ----------


def read_json(path: Path) -> Any:
    return json.loads(path.read_text())


def parse_time(iso: str) -> datetime:
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(timezone.utc)


def round_dir(year: int, rnd: int, data_dir: Path = DATA_DIR) -> Path | None:
    hits = sorted((data_dir / str(year)).glob(f"{rnd:02d}-*"))
    return hits[0] if hits else None


def calendar(year: int, data_dir: Path = DATA_DIR) -> list[dict]:
    path = data_dir / str(year) / "calendar.json"
    return read_json(path)["rounds"] if path.exists() else []


def session_start(event: dict, code: str) -> datetime | None:
    s = next((s for s in event.get("sessions", []) if s["code"] == code), None)
    return parse_time(s["start"]) if s else None


def grid_entry(driver: str, name: str | None, team: str | None, color: str | None) -> dict:
    key = team_key(team or "")
    return {
        "driver": driver,
        "name": name or driver,
        "team": TEAM_NAME.get(key, team or ""),
        "teamKey": key,
        "color": color or "#8b8b97",
    }


def season_grid(year: int, data_dir: Path = DATA_DIR) -> list[dict]:
    """Grid para o palpite: pilotos da temporada (drivers.json), na ordem do campeonato. Sem
    arquivo do ano, usa o do ano anterior (pré-temporada)."""
    for y in (year, year - 1):
        path = data_dir / str(y) / "drivers.json"
        if path.exists():
            drivers = sorted(read_json(path)["drivers"], key=lambda d: d.get("position") or 99)
            return [
                grid_entry(d["code"], f"{d.get('givenName', '')} {d.get('familyName', '')}".strip(), d.get("team"), d.get("teamColor"))
                for d in drivers
                if d.get("code")
            ]
    return []


def race_grid(year: int, rnd: int, data_dir: Path = DATA_DIR) -> list[dict]:
    """Grid de uma corrida já disputada (rodadas de teste): quem correu, na ordem do campeonato
    (nunca na ordem de chegada, que entregaria o resultado)."""
    rd = round_dir(year, rnd, data_dir)
    path = rd / "R" / "results.json" if rd else None
    if not path or not path.exists():
        return []
    order = {g["driver"]: i for i, g in enumerate(season_grid(year, data_dir))}
    rows = sorted(read_json(path), key=lambda r: (order.get(r["driver"], 99), r["driver"]))
    return [grid_entry(r["driver"], r.get("fullName"), r.get("team"), r.get("teamColor")) for r in rows]


def teams_of(grid: list[dict]) -> list[dict]:
    teams: dict[str, dict] = {}
    for g in grid:
        t = teams.setdefault(g["teamKey"], {"key": g["teamKey"], "name": g["team"], "color": g["color"], "drivers": []})
        t["drivers"].append(g["driver"])
    return list(teams.values())


def dnf_count(results: list[dict]) -> int:
    """Abandonos: quem largou e não terminou (não conta quem não largou nem desclassificado)."""
    n = 0
    for r in results:
        status = r.get("status") or ""
        if status in FINISHED or status.startswith("+") or status in NOT_DNF or not status:
            continue
        n += 1
    return n


def race_result(year: int, rnd: int, data_dir: Path = DATA_DIR) -> dict | None:
    """Resultado oficial para o Bolão, a partir dos dados exportados (None se a corrida não saiu)."""
    rd = round_dir(year, rnd, data_dir)
    if rd is None or not (rd / "R" / "results.json").exists():
        return None
    results = read_json(rd / "R" / "results.json")
    ranked = sorted((r for r in results if r.get("position")), key=lambda r: r["position"])
    if len(ranked) < 10:
        return None
    top10 = [r["driver"] for r in ranked[:10]]
    pole = None
    if (rd / "Q" / "results.json").exists():
        q = sorted((r for r in read_json(rd / "Q" / "results.json") if r.get("position")), key=lambda r: r["position"])
        pole = q[0]["driver"] if q else None
    fl = None
    if (rd / "R" / "laps.json").exists():
        laps = [l for l in read_json(rd / "R" / "laps.json") if l.get("lapTime") and not l.get("deleted")]
        fl = min(laps, key=lambda l: l["lapTime"])["driver"] if laps else None
    sc = None
    if (rd / "R" / "track_status.json").exists():
        sc = any(str(s.get("code")) == "4" for s in read_json(rd / "R" / "track_status.json"))
    team_of = {r["driver"]: team_key(r.get("team") or "") for r in results}
    pts: Counter = Counter()
    for i, d in enumerate(top10):
        pts[team_of[d]] += RACE_POINTS[i]
    best = max(pts.values())
    return {
        "top10": top10,
        "pole": pole,
        "fl": fl,
        "sc": sc,
        "dnf": dnf_count(results),
        "teamPoints": dict(pts),
        "teamWinners": sorted(k for k, v in pts.items() if v == best),
    }


def final_champions(year: int, data_dir: Path = DATA_DIR) -> dict | None:
    """Campeões do ano, só quando a classificação já cobre a última rodada."""
    path = data_dir / str(year) / "standings.json"
    if not path.exists():
        return None
    s = read_json(path)
    total = len(calendar(year, data_dir))
    if not total or s.get("afterRound") != total or not s.get("drivers") or not s.get("constructors"):
        return None
    return {"driver": s["drivers"][0]["driver"], "team": team_key(s["constructors"][0]["team"])}


# ---------- Pontuação ----------


def score_pick(pick: dict, result: dict) -> dict:
    """Pontos de um palpite: total e quanto veio de cada pergunta, mais os feitos dos capacetes."""
    top = list(pick.get("top10") or [None] * 10)[:10]
    top += [None] * (10 - len(top))
    real = result["top10"]
    podium = sum(
        RULES["podiumExact"] if real[i] == d else RULES["podiumOther"] if d in real[:3] else 0
        for i, d in enumerate(top[:3])
        if d
    )
    order = all(d and real[i] == d for i, d in enumerate(top[:3]))
    inside = sum(1 for d in top if d and d in real)
    exact = sum(1 for i, d in enumerate(top) if d and real[i] == d)
    dnf = pick.get("dnf")
    got = {
        "podium": podium,
        "order": RULES["podiumOrder"] if order else 0,
        "top10": inside * RULES["top10In"] + exact * RULES["top10Exact"],
        "sc": RULES["sc"] if pick.get("sc") is not None and result.get("sc") is not None and pick["sc"] == result["sc"] else 0,
        "pole": RULES["pole"] if pick.get("pole") and pick["pole"] == result.get("pole") else 0,
        "fl": RULES["fl"] if pick.get("fl") and pick["fl"] == result.get("fl") else 0,
        "dnf": RULES["dnf"] if dnf is not None and min(int(dnf), DNF_MAX) == min(result["dnf"], DNF_MAX) else 0,
        "team": RULES["team"] if pick.get("team") and pick["team"] in result["teamWinners"] else 0,
    }
    return {
        "total": sum(got.values()),
        "got": got,
        "order": order,
        "grid": exact == 10,
        "podiumHits": [d for d in top[:3] if d and d in real[:3]],
    }


def crowd_stats(picks: dict[str, dict], result: dict) -> dict:
    """Como a galera palpitou (porcentagens inteiras)."""
    n = len(picks)
    if not n:
        return {}
    pct = lambda k: round(100 * k / n)  # noqa: E731
    first = Counter(p["top10"][0] for p in picks.values() if p.get("top10") and p["top10"][0])
    poles = Counter(p["pole"] for p in picks.values() if p.get("pole"))
    teams = Counter(p["team"] for p in picks.values() if p.get("team"))
    sc_yes = sum(1 for p in picks.values() if p.get("sc") is True)
    podium = sum(1 for p in picks.values() if list(p.get("top10") or [])[:3] == result["top10"][:3])
    return {
        "winner": [[d, pct(c)] for d, c in first.most_common(3)],
        "pole": [[d, pct(c)] for d, c in poles.most_common(1)],
        "team": [[t, pct(c)] for t, c in teams.most_common(1)],
        "sc": pct(sc_yes),
        "podium": pct(podium),
    }


def score_round(picks: dict[str, dict], result: dict) -> dict:
    """Pontos de todos numa corrida, a galera e as zebras (piloto no pódio pouco escolhido)."""
    players = {uid: score_pick(p, result) for uid, p in picks.items()}
    n = len(picks)
    in_podium = Counter(d for p in picks.values() for d in set(list(p.get("top10") or [])[:3]) if d)
    for s in players.values():
        s["zebra"] = sum(1 for d in s.pop("podiumHits") if n and in_podium[d] / n < ZEBRA_SHARE)
    best = max((s["total"] for s in players.values()), default=0)
    return {"players": players, "crowd": crowd_stats(picks, result), "count": n, "best": best, "max": MAX_PER_RACE}


def ranking(rounds: list[dict], nicks: dict[str, dict], champ: dict | None = None) -> list[dict]:
    """Ranking da temporada: total, última rodada, pódios exatos e a posição antes da última."""

    def table(rs: list[dict], with_champ: bool) -> list[dict]:
        rows: dict[str, dict] = {}
        for r in rs:
            for uid, s in r["players"].items():
                row = rows.setdefault(uid, {"uid": uid, "total": 0, "podiums": 0, "gps": 0, "rounds": {}})
                row["total"] += s["total"]
                row["podiums"] += 1 if s["order"] else 0
                row["gps"] += 1
                row["rounds"][r["id"]] = s["total"]
        if with_champ and champ:
            for uid, bonus in champ.get("bonus", {}).items():
                row = rows.setdefault(uid, {"uid": uid, "total": 0, "podiums": 0, "gps": 0, "rounds": {}})
                row["total"] += bonus
                row["champ"] = bonus
        out = sorted(rows.values(), key=lambda x: (-x["total"], -x["podiums"], (nicks.get(x["uid"]) or {}).get("nick", "").lower()))
        for i, row in enumerate(out):
            row["rank"] = i + 1
        return out

    now = table(rounds, True)
    before = {r["uid"]: r["rank"] for r in table(rounds[:-1], False)} if len(rounds) > 1 else {}
    last = rounds[-1]["id"] if rounds else None
    for row in now:
        p = nicks.get(row["uid"]) or {}
        row["nick"] = p.get("nick") or "?"
        row["color"] = p.get("color") or "#f5c400"
        row["last"] = row["rounds"].get(last) if last else None
        row["prev"] = before.get(row["uid"])
    return now


def career(seasons: list[dict], total_rounds: dict[str, int]) -> dict[str, dict]:
    """Pontuação da conta (soma das temporadas, nunca diminui) e progresso de cada capacete especial.

    `seasons`: [{"scope", "label", "rounds": [round docs em ordem], "champ": {...} | None}]
    """
    out: dict[str, dict] = {}

    def player(uid: str) -> dict:
        return out.setdefault(uid, {
            "pts": 0,
            "seasons": [],
            "got": {k: 0 for k in ("lenda", "podio", "pole", "presenca", "visionario", "grid", "zebra", "rodada", "embalado", "chefe", "veterano")},
        })

    for season in seasons:
        totals: Counter = Counter()
        gps: Counter = Counter()
        streak: Counter = Counter()
        for r in season["rounds"]:
            for uid, s in r["players"].items():
                g = player(uid)["got"]
                totals[uid] += s["total"]
                gps[uid] += 1
                g["lenda"] += 1 if s["got"]["fl"] else 0
                g["podio"] += 1 if s["order"] else 0
                g["pole"] += 1 if s["got"]["pole"] else 0
                g["grid"] += 1 if s["grid"] else 0
                g["zebra"] += s.get("zebra", 0)
                g["chefe"] += 1 if s["got"]["team"] else 0
                g["rodada"] += 1 if s["total"] == r["best"] and r["best"] > 0 else 0
                streak[uid] = streak[uid] + 1 if s["total"] >= STREAK_POINTS else 0
                g["embalado"] = max(g["embalado"], streak[uid])
            for uid in streak:  # quem não palpitou nesta corrida perde a sequência
                if uid not in r["players"]:
                    streak[uid] = 0
        champ = season.get("champ") or {}
        for uid, bonus in (champ.get("bonus") or {}).items():
            totals[uid] += bonus
            player(uid)["got"]["visionario"] += 1 if bonus else 0
        for uid, pts in totals.items():
            p = player(uid)
            p["pts"] += pts
            p["seasons"].append({"scope": season["scope"], "label": season["label"], "pts": pts, "gps": gps[uid], "of": total_rounds.get(season["scope"], 0)})
            total = total_rounds.get(season["scope"], 0)
            p["got"]["presenca"] += 1 if total and gps[uid] >= total else 0
            if gps[uid] >= VETERAN_GPS:
                p["got"]["veterano"] += 1
    return out


def champ_bonus(champs: dict[str, dict], result: dict) -> dict[str, int]:
    return {
        uid: (CHAMP_POINTS if c.get("driver") and c["driver"] == result["driver"] else 0)
        + (CHAMP_POINTS if c.get("team") and c["team"] == result["team"] else 0)
        for uid, c in champs.items()
    }


# ---------- Firestore ----------


class Store(Protocol):
    def get(self, path: str) -> dict | None: ...
    def set(self, path: str, data: dict) -> None: ...
    def delete(self, path: str) -> None: ...
    def list(self, collection: str) -> list[tuple[str, dict]]: ...


class MemoryStore:
    """Firestore em memória, para os testes e o --dry-run."""

    def __init__(self, docs: dict[str, dict] | None = None, read_only: bool = False) -> None:
        self.docs = dict(docs or {})
        self.read_only = read_only
        self.writes: list[str] = []

    def get(self, path: str) -> dict | None:
        return self.docs.get(path)

    def set(self, path: str, data: dict) -> None:
        self.writes.append(f"set {path}")
        if not self.read_only:
            self.docs[path] = data

    def delete(self, path: str) -> None:
        self.writes.append(f"delete {path}")
        if not self.read_only:
            self.docs.pop(path, None)

    def list(self, collection: str) -> list[tuple[str, dict]]:
        depth = collection.count("/") + 1
        return sorted(
            (p.rsplit("/", 1)[1], d) for p, d in self.docs.items() if p.startswith(collection + "/") and p.count("/") == depth
        )


class FirestoreStore:
    """Firestore de verdade, com a conta de serviço (JSON no ambiente FIREBASE_SERVICE_ACCOUNT)."""

    def __init__(self, dry_run: bool = False) -> None:
        from google.cloud import firestore
        from google.oauth2 import service_account

        info = json.loads(os.environ["FIREBASE_SERVICE_ACCOUNT"])
        creds = service_account.Credentials.from_service_account_info(info)
        self.db = firestore.Client(project=info["project_id"], credentials=creds)
        self.dry_run = dry_run

    def get(self, path: str) -> dict | None:
        snap = self.db.document(path).get()
        return snap.to_dict() if snap.exists else None

    def set(self, path: str, data: dict) -> None:
        log.info("%s %s", "faria set" if self.dry_run else "set", path)
        if not self.dry_run:
            self.db.document(path).set(data)

    def delete(self, path: str) -> None:
        log.info("%s %s", "faria delete" if self.dry_run else "delete", path)
        if not self.dry_run:
            self.db.document(path).delete()

    def list(self, collection: str) -> list[tuple[str, dict]]:
        return [(s.id, s.to_dict()) for s in self.db.collection(collection).stream()]


# ---------- Ações ----------


@dataclass
class Bolao:
    store: Store
    now: datetime
    data_dir: Path = DATA_DIR

    # --- abrir ---

    def open_next(self, year: int) -> str | None:
        """Cria a próxima corrida do calendário (a primeira cuja classificação ainda não começou)."""
        events = calendar(year, self.data_dir)
        for ev in events:
            lock = session_start(ev, "Q")
            race = session_start(ev, "R")
            if not lock or not race or lock <= self.now:
                continue
            rid = f"{year}-{ev['round']:02d}"
            if self.store.get(f"races/{rid}"):
                return rid
            grid = season_grid(year, self.data_dir)
            self.store.set(f"races/{rid}", {
                "season": str(year), "year": year, "round": ev["round"], "name": ev["eventName"],
                "locality": ev.get("locality"), "country": ev.get("country"), "sprint": bool(ev.get("sprint")),
                "lockAt": lock, "raceAt": race, "test": False, "status": "open",
                "grid": grid, "teams": teams_of(grid), "result": None,
            })
            log.info("Aberta: %s (%s), fecha %s", rid, ev["eventName"], lock.isoformat())
            if ev["round"] == events[0]["round"] and not self.store.get(f"seasons/{year}"):
                # campeões: fecham junto com a 1ª corrida da temporada
                self.store.set(f"seasons/{year}", {"season": str(year), "year": year, "test": False, "champLockAt": lock,
                                                    "grid": grid, "teams": teams_of(grid), "result": None})
            meta = self.store.get("scores/meta")
            if not meta or not meta.get("test"):  # as rodadas de teste seguem na tela até o test-reset
                self.store.set("scores/meta", {"scope": str(year), "test": False, "updatedAt": self.now})
            return rid
        return None

    def test_open(self, year: int, rnd: int, hours: float) -> str:
        """Rodada de teste: reabre uma corrida já disputada para palpitar até daqui a `hours` horas."""
        rd = round_dir(year, rnd, self.data_dir)
        if rd is None or race_result(year, rnd, self.data_dir) is None:
            raise SystemExit(f"{year} R{rnd}: corrida sem resultado exportado em data/")
        meta = read_json(rd / "R" / "meta.json")
        grid = race_grid(year, rnd, self.data_dir)
        lock = self.now + timedelta(hours=hours)
        rid = f"{TEST_SCOPE}-{year}-{rnd:02d}"
        self.store.set(f"races/{rid}", {
            "season": TEST_SCOPE, "year": year, "round": rnd, "name": meta["eventName"],
            "locality": meta.get("location"), "country": meta.get("country"), "sprint": False,
            "lockAt": lock, "raceAt": lock, "test": True, "status": "open",
            "grid": grid, "teams": teams_of(grid), "result": None,
        })
        self.store.set("scores/meta", {"scope": TEST_SCOPE, "test": True, "updatedAt": self.now})
        log.info("Rodada de teste %s (%s) aberta até %s", rid, meta["eventName"], lock.isoformat())
        return rid

    def test_champs(self, year: int, hours: float) -> None:
        if final_champions(year, self.data_dir) is None:
            raise SystemExit(f"{year}: a classificação final ainda não saiu")
        grid = season_grid(year, self.data_dir)
        self.store.set(f"seasons/{TEST_SCOPE}", {
            "season": TEST_SCOPE, "year": year, "test": True, "champLockAt": self.now + timedelta(hours=hours),
            "grid": grid, "teams": teams_of(grid), "result": None,
        })
        self.store.set("scores/meta", {"scope": TEST_SCOPE, "test": True, "updatedAt": self.now})

    def test_reset(self) -> None:
        for rid, race in self.store.list("races"):
            if race.get("test"):
                for uid, _ in self.store.list(f"races/{rid}/picks"):
                    self.store.delete(f"races/{rid}/picks/{uid}")
                self.store.delete(f"races/{rid}")
        for uid, _ in self.store.list(f"seasons/{TEST_SCOPE}/champs"):
            self.store.delete(f"seasons/{TEST_SCOPE}/champs/{uid}")
        self.store.delete(f"seasons/{TEST_SCOPE}")
        for rid, _ in self.store.list(f"scores/{TEST_SCOPE}/rounds"):
            self.store.delete(f"scores/{TEST_SCOPE}/rounds/{rid}")
        self.store.delete(f"scores/{TEST_SCOPE}")
        self.store.delete(f"scores/career-{TEST_SCOPE}")
        meta = self.store.get("scores/meta")
        if meta and meta.get("test"):
            real = sorted({r["season"] for _, r in self.store.list("races") if not r.get("test")})
            if real:
                self.store.set("scores/meta", {"scope": real[-1], "test": False, "updatedAt": self.now})
            else:
                self.store.delete("scores/meta")

    # --- pontuar ---

    def score_due(self) -> list[str]:
        """Pontua as corridas que já fecharam e têm resultado; repontua se o resultado mudou
        (punição depois da corrida). Depois, refaz ranking e carreira de quem mudou."""
        races = self.store.list("races")
        changed: set[str] = set()
        for rid, race in races:
            if as_utc(race["lockAt"]) > self.now:
                continue
            result = race_result(race["year"], race["round"], self.data_dir)
            if result is None or (race.get("status") == "scored" and race.get("result") == result):
                continue
            picks = {uid: p for uid, p in self.store.list(f"races/{rid}/picks")}
            scored = score_round(picks, result)
            self.store.set(f"scores/{race['season']}/rounds/{rid}", {
                "id": rid, "round": race["round"], "name": race["name"], "year": race["year"], "result": result, **scored,
            })
            self.store.set(f"races/{rid}", {**race, "status": "scored", "result": result, "scoredAt": self.now})
            log.info("Pontuada: %s · %d palpites · melhor %d", rid, scored["count"], scored["best"])
            changed.add(race["season"])
        for scope, season in self.store.list("seasons"):
            if as_utc(season["champLockAt"]) > self.now or season.get("result"):
                continue
            result = final_champions(season["year"], self.data_dir)
            if result is None:
                continue
            champs = {uid: c for uid, c in self.store.list(f"seasons/{scope}/champs")}
            self.store.set(f"seasons/{scope}", {**season, "result": {**result, "bonus": champ_bonus(champs, result)}})
            log.info("Campeões pontuados: %s", scope)
            changed.add(scope)
        if changed:
            self.rebuild(changed)
        return sorted(changed)

    def rebuild(self, scopes: Iterable[str]) -> None:
        races = dict(self.store.list("races"))
        profiles = dict(self.store.list("profiles"))
        for scope in scopes:
            self.store.set(f"scores/{scope}", self.season_table(scope, races, profiles))
        test = any(s == TEST_SCOPE for s in scopes)
        real = any(s != TEST_SCOPE for s in scopes)
        if test:
            self.store.set(f"scores/career-{TEST_SCOPE}", self.career_doc([TEST_SCOPE], races))
        if real:
            years = sorted({r["season"] for r in races.values() if not r.get("test")})
            self.store.set("scores/career", self.career_doc(years, races))

    def season_rounds(self, scope: str, races: dict[str, dict]) -> list[dict]:
        ids = sorted((r["lockAt"], rid) for rid, r in races.items() if r["season"] == scope and r.get("status") == "scored")
        return [d for _, rid in ids if (d := self.store.get(f"scores/{scope}/rounds/{rid}"))]

    def season_table(self, scope: str, races: dict[str, dict], profiles: dict[str, dict]) -> dict:
        rounds = self.season_rounds(scope, races)
        season = self.store.get(f"seasons/{scope}") or {}
        champ = season.get("result")
        total = len(calendar(int(scope), self.data_dir)) if scope.isdigit() else sum(1 for r in races.values() if r["season"] == scope)
        return {
            "scope": scope, "test": scope == TEST_SCOPE, "updatedAt": self.now, "roundsTotal": total,
            "rounds": [{"id": r["id"], "round": r["round"], "name": r["name"], "best": r["best"], "count": r["count"]} for r in rounds],
            "players": ranking(rounds, profiles, champ),
            "champ": {"driver": champ["driver"], "team": champ["team"]} if champ else None,
        }

    def career_doc(self, scopes: list[str], races: dict[str, dict]) -> dict:
        seasons, totals = [], {}
        for scope in scopes:
            rounds = self.season_rounds(scope, races)
            season = self.store.get(f"seasons/{scope}") or {}
            seasons.append({"scope": scope, "label": scope, "rounds": rounds, "champ": season.get("result")})
            totals[scope] = len(calendar(int(scope), self.data_dir)) if scope.isdigit() else sum(1 for r in races.values() if r["season"] == scope)
        return {"updatedAt": self.now, "players": career(seasons, totals)}

    def sync(self, year: int) -> None:
        self.open_next(year)
        self.score_due()


def as_utc(value: Any) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    return parse_time(str(value))


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="mostra o que faria, sem gravar")
    sub = parser.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("sync", help="abre a próxima corrida e pontua as que fecharam")
    s.add_argument("--year", type=int, default=datetime.now(timezone.utc).year)
    t = sub.add_parser("test-open", help="rodada de teste com uma corrida já disputada")
    t.add_argument("year", type=int)
    t.add_argument("round", type=int)
    t.add_argument("--hours", type=float, default=48)
    c = sub.add_parser("test-champs", help="palpite de campeões de teste")
    c.add_argument("year", type=int)
    c.add_argument("--hours", type=float, default=48)
    sub.add_parser("test-reset", help="apaga tudo o que é de teste")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    if not os.environ.get("FIREBASE_SERVICE_ACCOUNT"):
        log.warning("Sem FIREBASE_SERVICE_ACCOUNT: nada a fazer (o Bolão ainda não tem a conta de serviço).")
        return
    bolao = Bolao(FirestoreStore(dry_run=args.dry_run), datetime.now(timezone.utc))
    if args.cmd == "sync":
        # dezembro: a próxima temporada já pode ter calendário
        bolao.sync(args.year)
        if datetime.now(timezone.utc).month == 12:
            bolao.open_next(args.year + 1)
    elif args.cmd == "test-open":
        bolao.test_open(args.year, args.round, args.hours)
    elif args.cmd == "test-champs":
        bolao.test_champs(args.year, args.hours)
    elif args.cmd == "test-reset":
        bolao.test_reset()


if __name__ == "__main__":
    main(sys.argv[1:])

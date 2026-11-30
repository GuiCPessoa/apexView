"""Exporta o traçado geográfico (lon/lat) de cada circuito da temporada, para o mapa do calendário.

Fonte: f1-circuits (https://github.com/bacinger/f1-circuits), GeoJSON dos circuitos de F1 com o
traçado atual de cada um, licença MIT. O arquivo é baixado uma vez e guardado em pipeline/cache/;
use --refresh para baixar de novo (por exemplo, quando um circuito muda de traçado).

Cada rodada do calendar.json recebe o circuito do f1-circuits mais próximo das suas coordenadas
(até MAX_DISTANCE_KM). Rodadas sem circuito próximo ficam de fora e o site mostra só o ponto.

Saída: data/{ano}/circuits.json
Uso: python export_circuits.py 2026 [--refresh]
"""

from __future__ import annotations

import json
import math
import sys
import urllib.request
from pathlib import Path

from common import CACHE_DIR, DATA_DIR, SCHEMA_VERSION, now_iso, write_json

SOURCE_URL = "https://raw.githubusercontent.com/bacinger/f1-circuits/master/f1-circuits.geojson"
SOURCE = {
    "name": "f1-circuits",
    "url": "https://github.com/bacinger/f1-circuits",
    "license": "MIT",
    "copyright": "Copyright (c) 2019-2025 Tomislav Bacinger",
}
CACHE_FILE = CACHE_DIR / "f1-circuits.geojson"
MAX_DISTANCE_KM = 8.0  # o ponto do Jolpica fica dentro ou ao lado da pista; 8 km evita casar com outro circuito
DECIMALS = 5  # ~1 m de precisão


def load_source(refresh: bool = False, cache_file: Path = CACHE_FILE) -> dict:
    """GeoJSON do f1-circuits, do cache local ou baixado do GitHub."""
    if cache_file.exists() and not refresh:
        return json.loads(cache_file.read_text())
    req = urllib.request.Request(SOURCE_URL, headers={"User-Agent": "apexView-pipeline"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        raw = resp.read().decode()
    data = json.loads(raw)
    cache_file.parent.mkdir(exist_ok=True)
    cache_file.write_text(raw)
    return data


def line_coords(geometry: dict) -> list[list[float]]:
    """Pontos [lon, lat] de um LineString; num MultiLineString, a linha mais longa."""
    kind = geometry.get("type")
    if kind == "LineString":
        return geometry["coordinates"]
    if kind == "MultiLineString":
        return max(geometry["coordinates"], key=len, default=[])
    return []


def centroid(coords: list[list[float]]) -> tuple[float, float]:
    n = len(coords)
    return sum(p[0] for p in coords) / n, sum(p[1] for p in coords) / n


def distance_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Distância de círculo máximo entre dois pontos (lon, lat)."""
    lon1, lat1, lon2, lat2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6371.0 * math.asin(math.sqrt(min(1.0, h)))


def compact(coords: list[list[float]], decimals: int = DECIMALS) -> list[list[float]]:
    """Arredonda os pontos e tira os repetidos em sequência."""
    out: list[list[float]] = []
    for lon, lat, *_ in coords:
        p = [round(lon, decimals), round(lat, decimals)]
        if not out or out[-1] != p:
            out.append(p)
    return out


def match_circuits(rounds: list[dict], features: list[dict], max_km: float = MAX_DISTANCE_KM) -> dict[str, dict]:
    """Rodada -> circuito do f1-circuits mais próximo das coordenadas do calendário."""
    candidates = []
    for f in features:
        coords = line_coords(f.get("geometry") or {})
        if len(coords) >= 3:
            candidates.append((f, coords, centroid(coords)))
    out: dict[str, dict] = {}
    for rnd in rounds:
        if rnd.get("lat") is None or rnd.get("lon") is None or not candidates:
            continue
        here = (rnd["lon"], rnd["lat"])
        f, coords, _ = min(candidates, key=lambda c: distance_km(c[2], here))
        if distance_km(centroid(coords), here) > max_km:
            continue
        props = f.get("properties") or {}
        out[str(rnd["round"])] = {
            "id": props.get("id"),
            "name": props.get("Name"),
            "coordinates": compact(coords),
        }
    return out


def build_circuits(year: int, rounds: list[dict], source: dict) -> dict:
    return {
        "schemaVersion": SCHEMA_VERSION,
        "year": year,
        "generatedAt": now_iso(),
        "source": SOURCE,
        "circuits": match_circuits(rounds, source.get("features", [])),
    }


def main(argv: list[str]) -> int:
    args = [a for a in argv if not a.startswith("--")]
    if len(args) != 1 or not args[0].isdigit():
        print(__doc__)
        return 2
    year = int(args[0])
    calendar_path = DATA_DIR / str(year) / "calendar.json"
    if not calendar_path.exists():
        print(f"Falta {calendar_path}. Rode antes: python export_standings.py {year}")
        return 1
    rounds = json.loads(calendar_path.read_text())["rounds"]
    data = build_circuits(year, rounds, load_source(refresh="--refresh" in argv))
    out = DATA_DIR / str(year) / "circuits.json"
    write_json(out, data)
    missing = [r["round"] for r in rounds if str(r["round"]) not in data["circuits"]]
    print(f"OK: {out} ({len(data['circuits'])}/{len(rounds)} rodadas com traçado)")
    if missing:
        print(f"   sem traçado próximo: rodadas {missing}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

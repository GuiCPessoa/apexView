from export_circuits import build_circuits, compact, distance_km, line_coords, load_source, match_circuits


def square(lon: float, lat: float, d: float = 0.005) -> list[list[float]]:
    return [[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d], [lon - d, lat - d]]


def feature(fid: str, coords, kind: str = "LineString") -> dict:
    return {"type": "Feature", "properties": {"id": fid, "Name": fid.upper()}, "geometry": {"type": kind, "coordinates": coords}}


MONZA = (9.28111, 45.6156)
IMOLA = (11.7167, 44.3439)


def test_distance_km():
    assert distance_km(MONZA, MONZA) == 0
    assert 225 < distance_km(MONZA, IMOLA) < 250


def test_line_coords_handles_multiline_and_unknown():
    assert line_coords({"type": "LineString", "coordinates": [[1, 2]]}) == [[1, 2]]
    assert line_coords({"type": "MultiLineString", "coordinates": [[[1, 2]], [[3, 4], [5, 6]]]}) == [[3, 4], [5, 6]]
    assert line_coords({"type": "Point", "coordinates": [1, 2]}) == []


def test_compact_rounds_and_drops_repeats():
    assert compact([[9.123456789, 45.1, 120.0], [9.1234571, 45.1], [9.2, 45.2]]) == [[9.12346, 45.1], [9.2, 45.2]]


def test_match_circuits_picks_nearest_and_skips_far_rounds():
    features = [feature("it-1922", square(*MONZA)), feature("it-1953", square(*IMOLA))]
    rounds = [
        {"round": 13, "lat": 45.6156, "lon": 9.28111},
        {"round": 7, "lat": 44.34, "lon": 11.72},
        {"round": 99, "lat": 0.0, "lon": 0.0},  # nenhum circuito por perto
        {"round": 100, "lat": None, "lon": None},
    ]
    out = match_circuits(rounds, features)
    assert set(out) == {"13", "7"}
    assert out["13"]["id"] == "it-1922"
    assert out["13"]["name"] == "IT-1922"
    assert out["7"]["id"] == "it-1953"
    assert out["13"]["coordinates"][0] == [9.27611, 45.6106]


def test_match_circuits_ignores_broken_geometry():
    assert match_circuits([{"round": 1, "lat": 45.6, "lon": 9.28}], [feature("x", [[9.28, 45.6]])]) == {}


def test_build_circuits_has_source_and_license():
    data = build_circuits(2026, [{"round": 13, "lat": 45.6156, "lon": 9.28111}], {"features": [feature("it-1922", square(*MONZA))]})
    assert data["year"] == 2026
    assert data["source"]["license"] == "MIT"
    assert "Bacinger" in data["source"]["copyright"]
    assert list(data["circuits"]) == ["13"]


def test_load_source_uses_cache(tmp_path):
    cache = tmp_path / "f1-circuits.geojson"
    cache.write_text('{"type": "FeatureCollection", "features": []}')
    assert load_source(cache_file=cache) == {"type": "FeatureCollection", "features": []}

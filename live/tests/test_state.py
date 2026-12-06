import base64
import json
import zlib

from feed import Message, decode
from state import LiveState, merge, parse_duration, parse_time

T0 = 1_794_150_000.0  # epoch qualquer


def utc(t: float) -> str:
    from datetime import datetime, timezone

    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def test_merge_patches_do_feed():
    base = {"Lines": {"1": {"Sectors": [{"Value": ""}, {"Value": ""}], "Position": "2"}}}
    merge(base, {"Lines": {"1": {"Sectors": {"1": {"Value": "23.1"}}, "Position": "1"}}})
    assert base["Lines"]["1"]["Position"] == "1"
    assert base["Lines"]["1"]["Sectors"][1] == {"Value": "23.1"}
    # índice novo numa lista vira append; "_deleted" remove chaves
    msgs = {"Messages": [{"Message": "A"}]}
    merge(msgs, {"Messages": {"1": {"Message": "B"}}})
    assert [m["Message"] for m in msgs["Messages"]] == ["A", "B"]
    d = merge({"a": 1, "b": 2}, {"_deleted": ["a"]})
    assert d == {"b": 2}


def test_parse_time_e_duracao():
    assert parse_time("1:12.345") == 72.345
    assert parse_time("+1.234") == 1.234
    assert parse_time("1 L") is None
    assert parse_time("LAP 5") is None
    assert parse_duration("01:00:30") == 3630


def test_decode_topicos_comprimidos():
    raw = json.dumps({"Entries": []}).encode()
    comp = zlib.compressobj(wbits=-zlib.MAX_WBITS)
    data = base64.b64encode(comp.compress(raw) + comp.flush()).decode()
    assert decode("CarData.z", data) == ("CarData", {"Entries": []})
    assert decode("TrackStatus", {"Status": "1"}) == ("TrackStatus", {"Status": "1"})


def feed_state():
    st = LiveState()
    st.apply(Message(T0, "DriverList", {
        "1": {"Tla": "NOR", "TeamColour": "F47600", "TeamName": "McLaren", "Line": 1},
        "3": {"Tla": "VER", "TeamColour": "4781D7", "TeamName": "Red Bull Racing", "Line": 2},
    }))
    st.apply(Message(T0, "TimingData", {"Lines": {
        "1": {"Position": "1", "GapToLeader": "", "NumberOfLaps": 10, "LastLapTime": {"Value": "1:12.000", "OverallFastest": True}},
        "3": {"Position": "2", "GapToLeader": "+1.500", "IntervalToPositionAhead": {"Value": "+1.500"}},
    }}))
    st.apply(Message(T0, "TimingAppData", {"Lines": {"1": {"Stints": [{"Compound": "HARD", "TotalLaps": 3, "New": "true"}]}}}))
    st.apply(Message(T0, "TrackStatus", {"Status": "4", "Message": "SCDeployed"}))
    return st


def test_snapshot_normaliza_pilotos():
    snap = feed_state().snapshot()
    nor, ver = snap["drivers"]
    assert nor["driver"] == "NOR" and nor["position"] == 1 and nor["teamColor"] == "#F47600"
    assert nor["lastLap"] == {"time": 72.0, "best": "overall"}
    assert nor["compound"] == "HARD" and nor["tyreAge"] == 3 and nor["newTyre"] is True
    assert ver["gap"] == "+1.500" and ver["interval"] == "+1.500"
    assert snap["trackStatus"] == "sc"
    # troca de posição por patch
    st = feed_state()
    st.apply(Message(T0 + 1, "TimingData", {"Lines": {"1": {"Position": "2"}, "3": {"Position": "1"}}}))
    assert [d["driver"] for d in st.snapshot()["drivers"]] == ["VER", "NOR"]


def test_posicao_interpolada_em_metros():
    st = feed_state()
    st.apply(Message(T0 + 1, "Position", {"Position": [
        {"Timestamp": utc(T0), "Entries": {"1": {"Status": "OnTrack", "X": 0, "Y": 0}}},
        {"Timestamp": utc(T0 + 1), "Entries": {"1": {"Status": "OnTrack", "X": 1000, "Y": 0}}},
    ]}))
    nor = st.snapshot(now=T0 + 0.5 + 2.0)["drivers"][0]  # o snapshot olha 2 s para trás
    assert nor["x"] == 50.0 and nor["y"] == 0.0


def test_tracado_sai_de_uma_volta_limpa():
    st = feed_state()
    # volta circular de 100 s com raio 300 m, amostras a cada 0,5 s
    import math

    samples = []
    for i in range(201):
        a = 2 * math.pi * i / 200
        samples.append({"Timestamp": utc(T0 + i * 0.5), "Entries": {"1": {"Status": "OnTrack", "X": 3000 * math.cos(a), "Y": 3000 * math.sin(a)}}})
    st.apply(Message(T0 - 100, "TimingData", {"Lines": {"1": {"NumberOfLaps": 10}}}))  # 1ª leitura: não conta
    st.apply(Message(T0, "TimingData", {"Lines": {"1": {"NumberOfLaps": 11}}}))
    st.apply(Message(T0 + 100, "Position", {"Position": samples}))
    assert st.outline is None
    st.apply(Message(T0 + 100, "TimingData", {"Lines": {"1": {"NumberOfLaps": 12}}}))
    assert st.outline is not None and len(st.outline) >= 150


def test_volta_com_pit_nao_vira_tracado():
    st = feed_state()
    st.apply(Message(T0, "TimingData", {"Lines": {"1": {"NumberOfLaps": 11}}}))
    st.apply(Message(T0 + 50, "TimingData", {"Lines": {"1": {"InPit": True}}}))
    st.apply(Message(T0 + 100, "TimingData", {"Lines": {"1": {"NumberOfLaps": 12}}}))
    assert st.outline is None


def car_data(t: float, speed: int, throttle: int = 100, brake: int = 0) -> Message:
    return Message(t, "CarData", {"Entries": [{"Utc": utc(t), "Cars": {"1": {"Channels": {"0": 11000, "2": speed, "3": 7, "4": throttle, "5": brake, "45": 0}}}}]})


def test_canais_do_carro_sincronizados_com_o_mapa():
    st = feed_state()
    st.apply(car_data(T0 + 10, 200))
    st.apply(car_data(T0 + 12, 300))
    # o snapshot mostra o carro 2 s atrás: em T0+12.5 vale T0+10.5, 1/4 do caminho entre as amostras
    assert st.snapshot(now=T0 + 12.5)["drivers"][0]["speed"] == 225
    assert st.snapshot(now=T0 + 14.5)["drivers"][0]["speed"] == 300


def test_tracos_da_volta_atual_e_anterior():
    st = feed_state()
    for lap, t in [(9, T0), (10, T0 + 100), (11, T0 + 200)]:
        st.apply(Message(t, "TimingData", {"Lines": {"1": {"NumberOfLaps": lap}}}))
    for k in range(0, 301):  # 180 km/h constantes = 50 m/s, uma amostra por segundo
        st.apply(car_data(T0 + k, 180, brake=100 if k % 50 == 0 else 0))
    tr = st.traces(["NOR", "XXX"], now=T0 + 252)["NOR"]
    assert tr["previous"]["lap"] == 11 and tr["previous"]["d"][-1] == 5000
    assert tr["current"]["lap"] == 12 and tr["current"]["d"][-1] == 2500  # 50 s depois da linha
    assert tr["current"]["brake"][0] == 1 and set(tr["current"]["throttle"]) == {100}


def test_sem_passagem_confiavel_nao_ha_traco():
    st = feed_state()  # NumberOfLaps só da leitura inicial
    st.apply(car_data(T0 + 5, 200))
    st.apply(car_data(T0 + 6, 200))
    assert st.traces(["NOR"], now=T0 + 10)["NOR"] == {"current": None, "previous": None}


def test_mensagens_da_direcao_de_prova_completas_e_ate_o_instante():
    st = feed_state()
    st.apply(Message(T0, "RaceControlMessages", {"Messages": [
        {"Utc": utc(T0 - 60), "Lap": 1, "Category": "Flag", "Flag": "GREEN", "Scope": "Track", "Message": "GREEN LIGHT - PIT EXIT OPEN"},
    ]}))
    # patches chegam como dicionário de índice
    st.apply(Message(T0 + 5, "RaceControlMessages", {"Messages": {"1": {
        "Utc": utc(T0 + 5), "Lap": 3, "Category": "Flag", "Flag": "BLUE", "Scope": "Driver", "RacingNumber": "3",
        "Message": "WAVED BLUE FLAG FOR CAR 3 (VER)",
    }}}))
    st.apply(Message(T0 + 9, "RaceControlMessages", {"Messages": {"2": {
        "Utc": utc(T0 + 9), "Lap": 4, "Category": "Other",
        "Message": "FIA STEWARDS: INCIDENT INVOLVING CAR 1 (NOR) UNDER INVESTIGATION",
    }}}))
    for i in range(20):  # mais que o antigo limite de 12 mensagens
        st.apply(Message(T0 + 10 + i, "RaceControlMessages", {"Messages": {str(3 + i): {
            "Utc": utc(T0 + 10 + i), "Lap": 5, "Category": "Flag", "Flag": "CLEAR", "Scope": "Sector", "Sector": 4,
            "Message": "CLEAR IN TRACK SECTOR 4",
        }}}))

    rc = st.snapshot(T0 + 40)["raceControl"]
    assert len(rc) == 23
    green, blue, stewards = rc[:3]
    assert green["time"] == round(T0 - 60, 3) and green["flag"] == "GREEN"
    assert blue["driver"] == "VER"  # pelo número do carro
    assert stewards["driver"] == "NOR"  # pelo texto
    assert rc[-1]["sector"] == 4 and rc[-1]["scope"] == "Sector"
    # com atraso, só as mensagens até o instante mostrado
    assert len(st.snapshot(T0 + 6)["raceControl"]) == 2


def test_historico_do_clima():
    st = LiveState()
    st.apply(Message(T0, "WeatherData", {"AirTemp": "22.1", "TrackTemp": "40.5", "Humidity": "55.0", "Pressure": "1012.3",
                                        "Rainfall": "0", "WindSpeed": "1.8", "WindDirection": "205"}))
    st.apply(Message(T0 + 30, "WeatherData", {"AirTemp": "22.1"}))  # nada mudou: não repete
    st.apply(Message(T0 + 60, "WeatherData", {"TrackTemp": "39.0", "Rainfall": "1"}))
    snap = st.snapshot(T0 + 90)
    assert snap["weather"] == {"airTemp": 22.1, "trackTemp": 39.0, "humidity": 55.0, "pressure": 1012.3,
                               "rainfall": True, "windSpeed": 1.8, "windDirection": 205}
    history = snap["weatherHistory"]
    assert [w["time"] for w in history] == [T0, T0 + 60]
    assert history[0]["trackTemp"] == 40.5 and history[0]["rainfall"] is False
    assert len(st.snapshot(T0 + 10)["weatherHistory"]) == 1


def test_volta_atual_nao_cresce_com_o_carro_parado():
    from state import CarHistory

    h = CarHistory()
    t = T0
    for _ in range(20):  # andando a 180 km/h
        h.add(t, {"2": 180, "4": 100, "5": 0})
        t += 0.25
    for _ in range(400):  # parado na garagem por 100 s
        h.add(t, {"2": 0, "4": 0, "5": 0})
        t += 0.25
    tr = h.trace(T0, t, lap=3)
    assert len(tr["d"]) < 30  # antes: 420 amostras
    assert len(tr["d"]) == len(tr["speed"]) == len(tr["throttle"]) == len(tr["brake"])
    assert tr["d"][-1] == tr["d"][-2]  # a última amostra (parado) sempre entra
    assert tr["speed"][-1] == 0


def test_canais_do_carro_interpolados_entre_amostras():
    from state import CarHistory

    h = CarHistory()
    h.add(T0, {"0": 10000, "2": 200, "3": 6, "4": 40, "5": 0, "45": 0})
    h.add(T0 + 0.28, {"0": 11000, "2": 220, "3": 7, "4": 100, "5": 1, "45": 12})
    mid = h.at(T0 + 0.07)  # um quarto do caminho
    assert (mid["0"], mid["2"], mid["4"]) == (10250, 205, 55)
    assert (mid["3"], mid["5"], mid["45"]) == (6, 0, 0)  # marcha, freio e DRS em degrau
    assert h.at(T0 + 0.28)["0"] == 11000
    assert h.at(T0 + 1)["0"] == 11000  # depois da última amostra: o último valor
    h.add(T0 + 10, {"0": 5000, "2": 80, "4": 0})  # buraco de 9,7 s no feed: não interpola
    assert h.at(T0 + 3)["0"] == 11000


def _timing(time, lines):
    return Message(time, "TimingData", {"Lines": lines})


def test_dominio_da_pista_guarda_o_ultimo_roxo_e_onde_o_trecho_termina():
    st = LiveState()
    st.apply(Message(T0, "DriverList", {"1": {"Tla": "NOR"}, "16": {"Tla": "LEC"}}))
    sectors = [{"Segments": [{"Status": 0}, {"Status": 0}]}, {"Segments": [{"Status": 0}]}]
    st.apply(_timing(T0, {"1": {"Sectors": sectors}, "16": {"Sectors": sectors}}))
    for num in ("1", "16"):  # carros parados em pontos conhecidos
        for k in range(20):
            st.tracks.setdefault(num, __import__("state").CarTrack()).add(T0 + k, 100.0, 50.0)
    st.apply(_timing(T0 + 1, {"1": {"Sectors": {"0": {"Segments": {"1": {"Status": 2051}}}}}}))
    st.apply(_timing(T0 + 2, {"16": {"Sectors": {"1": {"Segments": {"0": {"Status": 2049}}}}}}))
    d = st.dominance()
    assert d["sizes"] == [2, 1]
    assert d["owners"] == [None, "NOR", None]
    assert d["ends"][1] == [100.0, 50.0] and d["ends"][2] == [100.0, 50.0] and d["ends"][0] is None
    # outro roxo no mesmo trecho troca o dono
    st.apply(_timing(T0 + 3, {"16": {"Sectors": {"0": {"Segments": {"1": {"Status": 2051}}}}}}))
    assert st.dominance()["owners"][1] == "LEC"
    assert st.snapshot(T0 + 3)["dominance"] is st.dominance()  # cache entre snapshots


def test_setor_traz_mini_setores_e_tempo_anterior():
    from state import _sector, _speed

    s = _sector({"Value": "", "PreviousValue": "31.200", "OverallFastest": False, "Segments": [{"Status": 2049}, {"Status": 0}]})
    assert s == {"time": None, "best": None, "previous": 31.2, "segments": [2049, 0]}
    assert _speed({"Value": "283", "OverallFastest": True}) == {"value": 283, "best": "overall"}
    assert _speed({"Value": ""}) is None


def test_diferenca_para_o_lider_por_volta():
    st = LiveState()
    st.apply(Message(T0, "DriverList", {"1": {"Tla": "VER"}, "4": {"Tla": "NOR"}}))
    st.apply(Message(T0, "TimingData", {"Lines": {
        "1": {"Position": "1", "GapToLeader": "LAP 10", "NumberOfLaps": 10},
        "4": {"Position": "2", "GapToLeader": "+1.500", "NumberOfLaps": 10},
    }}))
    st.apply(Message(T0 + 5, "TimingData", {"Lines": {"4": {"GapToLeader": "+1.800"}}}))  # última da volta fica
    st.apply(Message(T0 + 90, "TimingData", {"Lines": {"4": {"GapToLeader": "+2.100", "NumberOfLaps": 11}}}))
    st.apply(Message(T0 + 95, "TimingData", {"Lines": {"4": {"GapToLeader": "1 L"}}}))  # volta de atraso: não vira número
    assert st.lap_gaps() == {"VER": [[10, 0.0]], "NOR": [[10, 1.8], [11, 2.1]]}

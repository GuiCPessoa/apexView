"""Publica sozinho os dados de cada sessão que acabou (treinos, sprint, classificação e corrida).

Roda de tempos em tempos na nuvem (GitHub Actions, .github/workflows/publish-data.yml, com --ci) ou
pelo agendador do macOS (install_auto_publish.sh), no checkout de publicação (HEAD solto em origin/main):

    1. atualiza o checkout com origin/main;
    2. procura no calendar.json as sessões que já acabaram e ainda não têm dados;
    3. exporta cada uma (export_session.py) e, depois de corrida, a classificação do campeonato;
    4. faz o commit só de data/ e o push para o main (a Vercel publica o site sozinha).

Corridas e sprints são exportadas de novo uma vez, horas depois, para pegar as punições.
Só olha os últimos dias (não refaz a temporada inteira). Precisa do login F1 TV: um token válido do
FastF1 ou, na nuvem, F1_USERNAME e F1_PASSWORD no ambiente (Secrets do GitHub), com que o FastF1 entra sozinho.

Uso:
    python auto_publish.py              # o que o agendador roda
    python auto_publish.py --dry-run    # só mostra o que faria
    python auto_publish.py --no-git     # exporta sem mexer no git (checkout de desenvolvimento)
    python auto_publish.py --ci         # GitHub Actions: checkout novo no main, login pelos Secrets
"""

from __future__ import annotations

import argparse
import fcntl
import json
import os
import subprocess
import sys
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

from common import CACHE_DIR, DATA_DIR, PIPELINE_DIR, update_index
from export_season import parse_start

# Minutos depois da largada até os dados da sessão costumarem estar completos (duração + folga)
READY_AFTER_MIN = {"FP1": 90, "FP2": 90, "FP3": 90, "SQ": 80, "Q": 95, "S": 95, "R": 165}
FINAL_AFTER = timedelta(hours=6)  # nova exportação de corrida e sprint, já com as punições
FINAL_CODES = {"R", "S"}
WINDOW = timedelta(days=3)  # só sessões que acabaram há menos que isso
MAX_ATTEMPTS = 8  # tentativas por sessão antes de desistir e avisar
EXPORT_TIMEOUT_S = 45 * 60


def _token_file() -> Path:
    """Arquivo do token do FastF1 (mesmo lugar que o FastF1 usa em cada sistema)."""
    try:
        import platformdirs

        return Path(platformdirs.user_data_dir("fastf1")) / "f1auth_token.json"
    except ImportError:  # pragma: no cover - o platformdirs vem com o FastF1
        return Path.home() / "Library" / "Application Support" / "fastf1" / "f1auth_token.json"


TOKEN_FILE = _token_file()
# tentativas e avisos já dados; na nuvem fica fora do cache do FastF1 (APEXVIEW_STATE), que não é guardado
STATE_FILE = Path(os.environ.get("APEXVIEW_STATE") or CACHE_DIR / "auto_publish_state.json")
LOCK_FILE = CACHE_DIR / "auto_publish.lock"

SESSION_LABEL = {
    "FP1": "treino livre 1",
    "FP2": "treino livre 2",
    "FP3": "treino livre 3",
    "SQ": "classificação sprint",
    "S": "sprint",
    "Q": "classificação",
    "R": "corrida",
}


@dataclass(frozen=True)
class Due:
    round: int
    code: str
    locality: str
    final: bool  # segunda passada (punições), a sessão já tinha dados

    @property
    def key(self) -> str:
        return f"{self.round:02d}-{self.code}" + ("-final" if self.final else "")


def find_meta(year: int, rnd: int, code: str, data_dir: Path = DATA_DIR) -> dict | None:
    for path in (data_dir / str(year)).glob(f"{rnd:02d}-*/{code}/meta.json"):
        meta = json.loads(path.read_text())
        if meta.get("round") == rnd:
            return meta
    return None


def due_sessions(year: int, now: datetime, data_dir: Path = DATA_DIR) -> list[Due]:
    """Sessões dos últimos dias que já acabaram e ainda não foram exportadas (ou pedem a passada final)."""
    calendar_path = data_dir / str(year) / "calendar.json"
    if not calendar_path.exists():
        return []
    todo = []
    for rnd in json.loads(calendar_path.read_text())["rounds"]:
        for s in rnd["sessions"]:
            start = parse_start(s["start"])
            wait = READY_AFTER_MIN.get(s["code"])
            if start is None or wait is None:
                continue
            ready = start + timedelta(minutes=wait)
            if not ready <= now < ready + WINDOW:
                continue
            meta = find_meta(year, rnd["round"], s["code"], data_dir)
            loc = rnd.get("locality") or rnd["eventName"]
            if meta is None:
                todo.append(Due(rnd["round"], s["code"], loc, final=False))
            elif s["code"] in FINAL_CODES and now >= start + FINAL_AFTER:
                generated = datetime.fromisoformat(meta["generatedAt"])
                if generated < start + FINAL_AFTER:
                    todo.append(Due(rnd["round"], s["code"], loc, final=True))
    return todo


def standings_due(year: int, now: datetime, data_dir: Path = DATA_DIR) -> bool:
    """A classificação do campeonato ainda não inclui a última corrida (dos últimos dias)."""
    year_dir = data_dir / str(year)
    if not (year_dir / "calendar.json").exists() or not (year_dir / "standings.json").exists():
        return False
    after = json.loads((year_dir / "standings.json").read_text()).get("afterRound") or 0
    for rnd in json.loads((year_dir / "calendar.json").read_text())["rounds"]:
        for s in rnd["sessions"]:
            start = parse_start(s["start"])
            if s["code"] != "R" or start is None:
                continue
            ready = start + timedelta(minutes=READY_AFTER_MIN["R"])
            if ready <= now < ready + WINDOW and rnd["round"] > after:
                return True
    return False


def token_hours_left(path: Path = TOKEN_FILE, now: float | None = None) -> float:
    """Horas até o token F1 TV do FastF1 vencer (negativo ou zero: vencido ou ausente)."""
    try:
        expires = float(json.loads(path.read_text())["expires_at"])
    except (OSError, ValueError, KeyError, TypeError):
        return 0.0
    return (expires - (time.time() if now is None else now)) / 3600


def drivers_due(year: int, data_dir: Path = DATA_DIR) -> bool:
    """A carreira dos pilotos (drivers.json) ainda não acompanha a classificação do campeonato."""
    year_dir = data_dir / str(year)
    if not (year_dir / "standings.json").exists():
        return False
    after = json.loads((year_dir / "standings.json").read_text()).get("afterRound") or 0
    path = year_dir / "drivers.json"
    return not path.exists() or (json.loads(path.read_text()).get("afterRound") or 0) < after


def commit_message(year: int, exported: list[Due], standings: bool, drivers: bool = False) -> str:
    """'Dados: classificação de Lusail 2026' no mesmo estilo dos commits feitos à mão."""
    parts = []
    by_place: dict[str, list[Due]] = {}
    for d in exported:
        by_place.setdefault(d.locality, []).append(d)
    for place, items in by_place.items():
        labels = [SESSION_LABEL.get(d.code, d.code) + (" (revisão)" if d.final else "") for d in items]
        joined = labels[0] if len(labels) == 1 else ", ".join(labels[:-1]) + " e " + labels[-1]
        parts.append(f"{joined} de {place} {year}")
    if standings:
        place = exported[-1].locality if exported else None
        parts.append(f"campeonato após {place} {year}" if place else f"campeonato de {year}")
    if drivers:
        parts.append(f"carreira dos pilotos de {year}")
    return "Dados: " + "; ".join(parts) + "\n\nPublicado automaticamente por pipeline/auto_publish.py."


# ---------- Estado, aviso e git ----------


def load_state() -> dict:
    try:
        return json.loads(STATE_FILE.read_text())
    except (OSError, ValueError):
        return {}


def save_state(state: dict) -> None:
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(state, indent=1))


def notify(message: str, title: str = "apexView") -> None:
    print(f"[aviso] {message}", flush=True)
    if sys.platform != "darwin" or os.environ.get("APEXVIEW_NOTIFY") == "0":
        return
    script = f"display notification {json.dumps(message)} with title {json.dumps(title)}"
    subprocess.run(["osascript", "-e", script], capture_output=True)


def notify_once(state: dict, key: str, message: str, every: timedelta = timedelta(hours=12)) -> None:
    """Não repete o mesmo aviso a cada rodada do agendador."""
    sent = state.setdefault("notified", {})
    last = sent.get(key)
    now = datetime.now(timezone.utc)
    if last and now - datetime.fromisoformat(last) < every:
        return
    sent[key] = now.isoformat(timespec="seconds")
    notify(message)


GIT_TIMEOUT_S = 10 * 60  # push/fetch parados (ex.: o macOS pedindo acesso ao Porta-Chaves) não travam a automação


def git(repo: Path, *args: str, check: bool = True) -> subprocess.CompletedProcess:
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}
    try:
        proc = subprocess.run(
            ["git", "-C", str(repo), *args], capture_output=True, text=True, env=env,
            stdin=subprocess.DEVNULL, timeout=GIT_TIMEOUT_S,
        )
    except subprocess.TimeoutExpired:
        raise RuntimeError(
            f"git {args[0]} sem resposta em {GIT_TIMEOUT_S // 60} min "
            "(o macOS pode estar pedindo acesso ao Porta-Chaves: clique em Permitir sempre)"
        ) from None
    if check and proc.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)}: {(proc.stderr or proc.stdout).strip()}")
    return proc


def sync_checkout(repo: Path) -> None:
    """Põe o checkout de publicação em origin/main. Só roda com HEAD solto (nunca num branch de trabalho)."""
    if git(repo, "symbolic-ref", "-q", "HEAD", check=False).returncode == 0:
        raise RuntimeError(
            f"{repo} está num branch: rode no checkout de publicação (install_auto_publish.sh) ou use --no-git"
        )
    if git(repo, "status", "--porcelain", "--untracked-files=no").stdout.strip():
        raise RuntimeError(f"{repo} tem alterações não commitadas; confira antes de publicar")
    git(repo, "fetch", "-q", "origin", "main")
    git(repo, "checkout", "-q", "--detach", "origin/main")


def discard_session(repo: Path, year: int, d: Due) -> None:
    """Desfaz uma exportação que falhou no meio (não publica arquivos pela metade)."""
    for folder in (repo / "data" / str(year)).glob(f"{d.round:02d}-*/{d.code}"):
        rel = folder.relative_to(repo).as_posix()
        git(repo, "checkout", "-q", "HEAD", "--", rel, check=False)
        git(repo, "clean", "-fdq", "--", rel, check=False)


def publish(repo: Path, message: str) -> str | None:
    """Commita data/ e sobe para o main. None: outro publicador (nuvem ou Mac) já subiu os mesmos dados."""
    git(repo, "add", "--", "data")
    git(repo, "commit", "-q", "-m", message)
    for attempt in range(3):
        if git(repo, "push", "-q", "origin", "HEAD:main", check=False).returncode == 0:
            break
        # alguém subiu algo no meio: traz e reaplica o commit de dados por cima
        git(repo, "fetch", "-q", "origin", "main")
        if git(repo, "rebase", "-q", "origin/main", check=False).returncode != 0:
            # conflito em data/: a mesma sessão já foi publicada pelo outro lado; fica a versão de lá
            git(repo, "rebase", "--abort", check=False)
            git(repo, "reset", "-q", "--hard", "origin/main")
            return None
    else:
        raise RuntimeError("push recusado três vezes")
    sha = git(repo, "rev-parse", "--short", "HEAD").stdout.strip()
    git(repo, "fetch", "-q", "origin", "main", check=False)
    update_main_checkout(repo)
    return sha


def update_main_checkout(repo: Path) -> None:
    """Se a pasta principal do projeto está no main, avança ela também (só fast-forward, sem forçar)."""
    common = git(repo, "rev-parse", "--path-format=absolute", "--git-common-dir", check=False).stdout.strip()
    if not common:
        return
    main = Path(common).parent
    if main == repo or git(main, "symbolic-ref", "-q", "--short", "HEAD", check=False).stdout.strip() != "main":
        return
    git(main, "merge", "--ff-only", "-q", "origin/main", check=False)


# ---------- Exportação ----------


def has_credentials() -> bool:
    return bool(os.environ.get("F1_USERNAME") and os.environ.get("F1_PASSWORD"))


def login_check() -> tuple[bool, str]:
    """Entra na conta F1 TV com F1_USERNAME e F1_PASSWORD (o FastF1 guarda o token para as exportações)."""
    code = "from fastf1.internals.f1account import get_token; get_token(); print('OK: login F1 TV')"
    try:
        proc = subprocess.run(
            [sys.executable, "-c", code], cwd=PIPELINE_DIR, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=120
        )
    except subprocess.TimeoutExpired:
        return False, "o login passou de 2 min"
    if proc.returncode != 0:
        tail = (proc.stderr or proc.stdout).strip().splitlines()[-1:] or ["sem saída"]
        return False, tail[0]
    return True, "ok"


def run_script(*args: str) -> tuple[bool, str]:
    try:
        proc = subprocess.run(
            [sys.executable, *args],
            cwd=PIPELINE_DIR,
            capture_output=True,
            text=True,
            stdin=subprocess.DEVNULL,  # sem terminal: o FastF1 nunca fica esperando digitar login
            timeout=EXPORT_TIMEOUT_S,
        )
    except subprocess.TimeoutExpired:
        return False, f"passou de {EXPORT_TIMEOUT_S // 60} min"
    lines = [ln for ln in proc.stdout.splitlines() if ln.startswith(("OK:", "Replay:", "Telemetria:", "Aviso:"))]
    if proc.returncode != 0:
        out = (proc.stderr or proc.stdout).strip().splitlines()
        # avisos do FastF1 (o que não carregou) ficam no log para entender a falha
        for ln in [x for x in out if "WARNING" in x or "Error" in x][-12:]:
            print(f"      {ln[:220]}")
        return False, (out[-1:] or ["sem saída"])[0]
    return True, " | ".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="só mostra o que faria")
    parser.add_argument("--no-git", action="store_true", help="exporta sem sincronizar, commitar nem subir")
    parser.add_argument("--ci", action="store_true", help="nuvem: checkout novo no main (sem sincronizar) e erro visível")
    parser.add_argument("--check-login", action="store_true", help="testa o login F1 TV (F1_USERNAME/F1_PASSWORD) antes de tudo")
    args = parser.parse_args()
    if args.check_login:
        ok, info = login_check() if has_credentials() else (False, "F1_USERNAME e F1_PASSWORD não estão definidos")
        print(f"Login F1 TV: {'ok' if ok else 'FALHOU: ' + info}", flush=True)
        if not ok:
            sys.exit(1)
    problems: list[str] = []  # na nuvem, deixam a execução vermelha (o GitHub avisa por e-mail)

    CACHE_DIR.mkdir(exist_ok=True)
    lock = open(LOCK_FILE, "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("Outra publicação ainda está rodando; pulando.")
        return

    stamp = datetime.now().astimezone().strftime("%Y-%m-%d %H:%M")
    repo = PIPELINE_DIR.parent
    use_git = not (args.dry_run or args.no_git)
    state = load_state()
    try:
        if use_git and not args.ci:
            sync_checkout(repo)
    except RuntimeError as exc:
        notify_once(state, "git", f"Publicação automática parada: {exc}")
        save_state(state)
        sys.exit(1)

    now = datetime.now(timezone.utc)
    years = sorted({now.year, (now - WINDOW).year})
    plan = {y: due_sessions(y, now) for y in years}
    standings = {y: standings_due(y, now) for y in years}
    drivers = {y: drivers_due(y) for y in years}
    attempts = state.setdefault("attempts", {})
    plan = {y: [d for d in todo if attempts.get(f"{y}-{d.key}", 0) < MAX_ATTEMPTS] for y, todo in plan.items()}

    if not any(plan.values()) and not any(standings.values()) and not any(drivers.values()):
        print(f"{stamp} nada a publicar")
        save_state(state)
        return
    for y in years:
        for d in plan[y]:
            print(f"{stamp} {y} R{d.round:02d} {d.locality} [{d.code}]{' (revisão)' if d.final else ''}")
        if standings[y]:
            print(f"{stamp} {y} classificação do campeonato")
    if args.dry_run:
        return

    hours = token_hours_left()
    if any(plan.values()) and hours <= 0 and has_credentials():
        ok, info = login_check()
        print(f"   login F1 TV: {'ok' if ok else 'FALHOU ' + info}", flush=True)
        if not ok:
            problems.append(f"login F1 TV falhou: {info}")
            plan = {y: [] for y in years}
    elif any(plan.values()) and hours <= 0:
        problems.append("sem token F1 TV válido nem F1_USERNAME/F1_PASSWORD")
        notify_once(
            state,
            "token",
            'Conta F1 TV vencida: os dados das sessões não sobem. Entre de novo pelo botão "Entrar com a F1 TV", na aba Ao vivo.',
        )
        plan = {y: [] for y in years}
    elif 0 < hours < 24:
        notify_once(state, "token-soon", f"A conta F1 TV vence em {hours:.0f} h. Entre de novo pela aba Ao vivo.", timedelta(hours=24))

    messages = []
    for y in years:
        exported: list[Due] = []
        for d in plan[y]:
            ok, info = run_script("export_session.py", str(y), str(d.round), d.code)
            print(f"   {d.key}: {'ok' if ok else 'FALHOU'} {info}", flush=True)
            if ok:
                exported.append(d)
                attempts.pop(f"{y}-{d.key}", None)
                continue
            if use_git:
                discard_session(repo, y, d)
            n = attempts[f"{y}-{d.key}"] = attempts.get(f"{y}-{d.key}", 0) + 1
            if n >= MAX_ATTEMPTS:
                problems.append(f"{d.key}: {n} tentativas, {info}")
                notify(f"Desisti de {SESSION_LABEL.get(d.code, d.code)} de {d.locality} depois de {n} tentativas: {info}")
        did_standings = False
        if standings[y]:
            ok, info = run_script("export_standings.py", str(y))
            print(f"   campeonato: {'ok' if ok else 'FALHOU'} {info}", flush=True)
            # o Jolpica demora a fechar a rodada: só conta quando a classificação avançou
            did_standings = ok and not standings_due(y, datetime.now(timezone.utc))
            if not did_standings and use_git:
                year_dir = f"data/{y}"
                git(repo, "checkout", "-q", "HEAD", "--", f"{year_dir}/standings.json", f"{year_dir}/calendar.json", check=False)
        # carreira dos pilotos: acompanha o campeonato (e se recupera de uma falha na rodada seguinte)
        did_drivers = False
        if drivers_due(y):
            ok, info = run_script("export_drivers.py", str(y))
            print(f"   pilotos: {'ok' if ok else 'FALHOU'} {info}", flush=True)
            did_drivers = ok
            if not ok and use_git:
                git(repo, "checkout", "-q", "HEAD", "--", f"data/{y}/drivers.json", check=False)
        if exported or did_standings or did_drivers:
            messages.append(commit_message(y, exported, did_standings, did_drivers))
    update_index()
    save_state(state)

    if not use_git:
        return
    if not messages:
        if args.ci and problems:
            print("PROBLEMAS: " + "; ".join(problems))
            sys.exit(1)
        # nada novo de verdade: limpa o que sobrou para a próxima rodada achar o checkout limpo
        git(repo, "checkout", "-q", "HEAD", "--", "data", check=False)
        git(repo, "clean", "-fdq", "--", "data", check=False)
        print("   nada novo para publicar")
        return
    message = "\n\n".join(messages)
    try:
        sha = publish(repo, message)
    except RuntimeError as exc:
        notify_once(state, "push", f"Os dados foram exportados, mas não subiram: {exc}")
        save_state(state)
        sys.exit(1)
    title = message.splitlines()[0].removeprefix("Dados: ")
    if sha is None:
        print(f"   já publicado por outro lado: {title}")
    else:
        print(f"   publicado: {sha} {title}")
        notify(f"No ar em ~1 min: {title}")
    if args.ci and problems:
        print("PROBLEMAS: " + "; ".join(problems))
        sys.exit(1)


if __name__ == "__main__":
    main()

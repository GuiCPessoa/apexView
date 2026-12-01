"""Prepara as fotos dos pilotos e os logotipos das equipes para o site (tela H2H).

As imagens oficiais são fornecidas à mão (não há download aqui) e o formato real nem sempre
bate com a extensão (ex.: AVIF salvo como .png). O script olha o conteúdo de cada arquivo:

- Pilotos: {sobrenome}.{ext} vira web/public/drivers/{SIGLA}.avif. A sigla vem do
  standings.json da temporada (sobrenome sem acento). Fotos em AVIF são copiadas; as demais
  são convertidas para AVIF.
- Equipes: {equipe}.{ext} vira web/public/teams/{equipe}.webp (ou .svg). O fundo liso (cor dos
  cantos) vira transparente, as sobras são cortadas, e logotipos escuros (que sumiriam no fundo
  preto do site) têm o brilho invertido. Em SVG, os desenhos sem cor (pretos) ficam cinza-claro.

Uso: python prepare_images.py 2026 --drivers ~/Downloads/drivers_photos --teams ~/Downloads/teams_logo
"""

from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import sys
import unicodedata
from pathlib import Path

from PIL import Image

from common import DATA_DIR, PIPELINE_DIR

WEB_PUBLIC = PIPELINE_DIR.parent / "web" / "public"
SURFACE = (0x13, 0x13, 0x17)  # cor dos cartões do site
LIGHT = (236, 236, 240)  # --text do site
TEAM_KEYS = {"mercedes", "ferrari", "redbull", "mclaren", "racingbulls", "alpine", "haas", "audi", "williams", "astonmartin", "cadillac"}
LOGO_MAX = 320  # px no lado maior
MIN_CONTRAST = 2.5  # pixel com contraste abaixo disso no fundo escuro do site conta como "escuro"
DARK_SHARE = 0.5  # logotipo com metade ou mais dos pixels escuros é clareado


def norm(text: str) -> str:
    """'Hülkenberg' -> 'hulkenberg'."""
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower().replace(" ", "")


def kind_of(path: Path) -> str:
    """Formato pelo conteúdo: 'avif', 'svg' ou 'raster' (o que o Pillow abrir)."""
    head = path.read_bytes()[:256]
    if head[4:8] == b"ftyp" and b"avif" in head[8:32]:
        return "avif"
    if b"<svg" in head or head.lstrip().startswith(b"<?xml"):
        return "svg"
    return "raster"


def _lin(c: float) -> float:
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def luminance(rgb: tuple[int, int, int]) -> float:
    r, g, b = rgb[:3]
    return 0.2126 * _lin(r) + 0.7152 * _lin(g) + 0.0722 * _lin(b)


def contrast(a: tuple[int, int, int], b: tuple[int, int, int]) -> float:
    la, lb = luminance(a), luminance(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def pixels(im: Image.Image) -> list[tuple[int, int, int, int]]:
    return list(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata())


def remove_flat_background(im: Image.Image) -> Image.Image:
    """Fundo liso (média dos 4 cantos) vira transparente, com borda suave. Imagens que já têm
    transparência nos cantos ficam como estão."""
    im = im.convert("RGBA")
    w, h = im.size
    corners = [im.getpixel(p) for p in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]]
    if any(c[3] < 250 for c in corners):
        return im
    bg = tuple(sum(c[i] for c in corners) // 4 for i in range(3))
    out = []
    for r, g, b, _ in pixels(im):
        d = math.sqrt((r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2)
        out.append((r, g, b, max(0, min(255, int((d - 14) * 255 / 36)))))
    im.putdata(out)
    return im


def trim(im: Image.Image, margin: float = 0.04) -> Image.Image:
    bbox = im.getchannel("A").point(lambda v: 255 if v > 10 else 0).getbbox()
    if not bbox:
        return im
    im = im.crop(bbox)
    m = int(max(im.size) * margin)
    canvas = Image.new("RGBA", (im.width + 2 * m, im.height + 2 * m), (0, 0, 0, 0))
    canvas.alpha_composite(im, (m, m))
    return canvas


def dark_share(im: Image.Image) -> float:
    """Fração dos pixels visíveis que quase somem no fundo escuro do site."""
    vals = [contrast((r, g, b), SURFACE) < MIN_CONTRAST for r, g, b, a in pixels(im) if a >= 128]
    return sum(vals) / len(vals) if vals else 0.0


def lighten(im: Image.Image) -> Image.Image:
    """Inverte o brilho (preto vira cinza-claro), mantendo transparência e detalhes internos."""
    out = []
    for r, g, b, a in pixels(im):
        v = max(150, 255 - round(0.299 * r + 0.587 * g + 0.114 * b))
        out.append((round(v * LIGHT[0] / 255), round(v * LIGHT[1] / 255), round(v * LIGHT[2] / 255), a))
    im.putdata(out)
    return im


def prepare_logo(src: Path, out_dir: Path) -> Path:
    key = norm(src.stem)
    if kind_of(src) == "svg":
        svg = src.read_text()
        # desenhos sem cor são pretos por padrão; no fundo escuro viram cinza-claro
        if not re.search(r"<svg\b[^>]*\bfill=", svg):
            svg = re.sub(r"<svg\b", '<svg fill="#ececf0"', svg, count=1)
        out = out_dir / f"{key}.svg"
        out.write_text(svg)
        return out
    im = trim(remove_flat_background(Image.open(src)))
    if dark_share(im) >= DARK_SHARE:
        im = lighten(im)
    im.thumbnail((LOGO_MAX, LOGO_MAX), Image.LANCZOS)
    out = out_dir / f"{key}.webp"
    im.save(out, "WEBP", quality=90, method=6)
    return out


def prepare_photo(src: Path, code: str, out_dir: Path) -> Path:
    out = out_dir / f"{code}.avif"
    if kind_of(src) == "avif":
        shutil.copyfile(src, out)
    else:
        Image.open(src).convert("RGBA").save(out, "AVIF", quality=70)
    return out


def driver_codes(year: int) -> dict[str, str]:
    """Sobrenome normalizado -> sigla, pelo standings.json da temporada."""
    standings = json.loads((DATA_DIR / str(year) / "standings.json").read_text())
    return {norm(d["familyName"]): d["driver"] for d in standings["drivers"]}


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("year", type=int)
    ap.add_argument("--drivers", type=Path, help="pasta com as fotos ({sobrenome}.ext)")
    ap.add_argument("--teams", type=Path, help="pasta com os logotipos ({equipe}.ext)")
    args = ap.parse_args(argv)
    if not args.drivers and not args.teams:
        ap.error("informe --drivers e/ou --teams")

    if args.drivers:
        codes = driver_codes(args.year)
        out_dir = WEB_PUBLIC / "drivers"
        out_dir.mkdir(parents=True, exist_ok=True)
        done = []
        for src in sorted(p for p in args.drivers.expanduser().iterdir() if p.is_file() and not p.name.startswith(".")):
            code = codes.get(norm(src.stem))
            if not code:
                print(f"   foto sem piloto na temporada: {src.name}")
                continue
            prepare_photo(src, code, out_dir)
            done.append(code)
        missing = sorted(set(codes.values()) - set(done))
        print(f"OK: {len(done)} fotos em {out_dir}" + (f" (sem foto: {', '.join(missing)})" if missing else ""))

    if args.teams:
        out_dir = WEB_PUBLIC / "teams"
        out_dir.mkdir(parents=True, exist_ok=True)
        done = []
        for src in sorted(p for p in args.teams.expanduser().iterdir() if p.is_file() and not p.name.startswith(".")):
            if norm(src.stem) not in TEAM_KEYS:
                print(f"   logotipo de equipe desconhecida: {src.name} (nomes aceitos: {', '.join(sorted(TEAM_KEYS))})")
                continue
            done.append(prepare_logo(src, out_dir).name)
        print(f"OK: {len(done)} logotipos em {out_dir}: {', '.join(done)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

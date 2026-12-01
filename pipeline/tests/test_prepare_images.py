from PIL import Image

from prepare_images import dark_share, kind_of, lighten, norm, prepare_logo, remove_flat_background, trim


def test_norm_tira_acentos():
    assert norm("Hülkenberg") == "hulkenberg"
    assert norm("Pérez") == "perez"


def test_kind_of_olha_o_conteudo_e_nao_a_extensao(tmp_path):
    avif = tmp_path / "x.png"
    avif.write_bytes(b"\x00\x00\x00\x20ftypavif" + b"\x00" * 40)
    svg = tmp_path / "y.avif"
    svg.write_text('<svg viewBox="0 0 1 1"></svg>')
    png = tmp_path / "z.avif"
    Image.new("RGB", (4, 4)).save(png, "PNG")
    assert (kind_of(avif), kind_of(svg), kind_of(png)) == ("avif", "svg", "raster")


def logo_on_white() -> Image.Image:
    im = Image.new("RGB", (40, 20), (255, 255, 255))
    for x in range(10, 30):
        for y in range(5, 15):
            im.putpixel((x, y), (0, 0, 0))
    return im


def test_fundo_liso_vira_transparente_e_sobras_sao_cortadas():
    im = trim(remove_flat_background(logo_on_white()), margin=0)
    assert im.size == (20, 10)
    assert im.getpixel((0, 0))[3] == 255


def test_logo_escuro_e_clareado():
    im = trim(remove_flat_background(logo_on_white()), margin=0)
    assert dark_share(im) == 1.0
    light = lighten(im)
    assert light.getpixel((5, 5))[:3] == (236, 236, 240)
    assert dark_share(light) == 0.0


def test_svg_sem_cor_ganha_cinza_claro(tmp_path):
    src = tmp_path / "mercedes.avif"
    src.write_text('<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><path d="M0 0h10v10z"/></svg>')
    out = prepare_logo(src, tmp_path)
    assert out.name == "mercedes.svg"
    assert out.read_text().startswith('<svg fill="#ececf0"')

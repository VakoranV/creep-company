"""Media banners: real deer in front, CREEP E-SPOR centered, no rules."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets"
LOGO = ROOT / "assets" / "brand" / "creep-deer.png"
FONT = "/usr/share/fonts/truetype/noto/NotoSansDisplay-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/noto/NotoSansDisplay-Regular.ttf"

W, H = 1600, 640
INK = (244, 244, 244)
GROUND = (12, 12, 12)
TITLE = "CREEP E-SPOR"


def load_logo():
    im = Image.open(LOGO).convert("RGBA")
    px = im.load()
    minx, miny, maxx, maxy = im.width, im.height, 0, 0
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a > 24 and (r > 30 or g > 30):
                minx, miny = min(minx, x), min(miny, y)
                maxx, maxy = max(maxx, x), max(maxy, y)
    return im.crop((minx, miny, maxx + 1, maxy + 1))


def fit(im, height):
    width = max(1, round(im.width * height / im.height))
    return im.resize((width, height), Image.Resampling.LANCZOS)


def drips(draw, x, y):
    cursor = x
    for length in (18, 10, 24):
        draw.rounded_rectangle((cursor, y, cursor + 6, y + length), radius=3, fill=INK)
        cursor += 12


def banner(logo, label):
    canvas = Image.new("RGBA", (W, H), GROUND + (255,))
    draw = ImageDraw.Draw(canvas)
    title_font = ImageFont.truetype(FONT, 118)
    label_font = ImageFont.truetype(FONT_REG, 36)
    title_box = draw.textbbox((0, 0), TITLE, font=title_font)
    title_w = title_box[2] - title_box[0]
    title_h = title_box[3] - title_box[1]
    text_x = (W - title_w) // 2 - title_box[0]
    text_y = (H - title_h) // 2 - title_box[1] - 18
    draw.text((text_x, text_y), TITLE, font=title_font, fill=INK)
    drips(draw, text_x + title_box[2] - 22, text_y + title_box[3] + 3)
    label_w = draw.textlength(label, font=label_font)
    draw.text(((W - label_w) / 2, text_y + title_box[3] + 44), label, font=label_font, fill=INK)
    mark = fit(logo, 560)
    canvas.alpha_composite(mark, (28, (H - mark.height) // 2))
    print(label, "title_x", text_x, "title_w", title_w, "deer_w", mark.width)
    return canvas.convert("RGB")


def main():
    logo = load_logo()
    specs = {
        "banner-media-web.png": "WEB SİTESİ",
        "banner-media-x.png": "X",
        "banner-media-youtube.png": "YOUTUBE",
    }
    for name, label in specs.items():
        image = banner(logo, label)
        image.save(OUT / name, "PNG", optimize=True)
        print(name, image.size, (OUT / name).stat().st_size)


if __name__ == "__main__":
    main()

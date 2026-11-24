"""Render sharp link banners from the official deer logo. No upscaling."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets"
LOGO = ROOT / "assets" / "brand" / "creep-deer.png"
FONT_BOLD = "/usr/share/fonts/truetype/croscore/Arimo-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/croscore/Arimo-Regular.ttf"

W, H = 1600, 600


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


def recolor(im, rgb):
    _, _, _, alpha = im.split()
    solid = Image.new("RGBA", im.size, (*rgb, 255))
    solid.putalpha(alpha)
    return solid


def fit(im, height):
    width = max(1, round(im.width * height / im.height))
    return im.resize((width, height), Image.Resampling.LANCZOS)


def banner(logo, spec):
    canvas = Image.new("RGBA", (W, H), spec["bg"] + (255,))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle((0, 0, 12, H), fill=spec["accent"])
    mark = fit(recolor(logo, spec["mark"]), 500)
    canvas.alpha_composite(mark, (56, (H - mark.height) // 2))
    x = 56 + mark.width + 72
    title_size = spec.get("title_size", 92)
    title_y = 188 if title_size >= 120 else 220
    eyebrow = ImageFont.truetype(FONT_BOLD, 28)
    title = ImageFont.truetype(FONT_BOLD, title_size)
    sub = ImageFont.truetype(FONT_REG, 32)
    draw.text((x, title_y - 52), spec["eyebrow"], font=eyebrow, fill=spec["accent"])
    draw.text((x, title_y), spec["title"], font=title, fill=spec["title_color"])
    line_y = title_y + title_size + 16
    draw.rectangle((x, line_y, x + 180, line_y + 3), fill=spec["accent"])
    draw.text((x, line_y + 22), spec["sub"], font=sub, fill=spec["muted"])
    return canvas.convert("RGB")


def thumb(logo):
    mark = fit(recolor(logo, (224, 179, 58)), 440)
    canvas = Image.new("RGBA", (512, 512), (16, 14, 12, 255))
    canvas.alpha_composite(mark, ((512 - mark.width) // 2, (512 - mark.height) // 2))
    return canvas.convert("RGB")


SPECS = {
    "banner-site.png": {
        "bg": (14, 12, 11),
        "accent": (224, 179, 58),
        "mark": (224, 179, 58),
        "title_color": (244, 239, 228),
        "muted": (196, 176, 132),
        "eyebrow": "CREEP E-SPOR",
        "title": "WEB SİTESİ",
        "sub": "creepe-sports.com",
    },
    "banner-youtube.png": {
        "bg": (16, 8, 9),
        "accent": (255, 42, 42),
        "mark": (224, 179, 58),
        "title_color": (255, 255, 255),
        "muted": (255, 186, 186),
        "eyebrow": "CREEP E-SPOR",
        "title": "YOUTUBE",
        "sub": "@CreepEspor",
    },
    "banner-x.png": {
        "bg": (0, 0, 0),
        "accent": (255, 255, 255),
        "mark": (255, 255, 255),
        "title_color": (255, 255, 255),
        "muted": (176, 176, 176),
        "eyebrow": "CREEP E-SPOR",
        "title": "X",
        "title_size": 140,
        "sub": "@CreepEspor",
    },
}


def main():
    logo = load_logo()
    OUT.mkdir(parents=True, exist_ok=True)
    for name, spec in SPECS.items():
        image = banner(logo, spec)
        path = OUT / name
        image.save(path, "PNG", optimize=True)
        print(name, image.size, path.stat().st_size)
    mark = thumb(logo)
    mark_path = OUT / "thumb-deer.png"
    mark.save(mark_path, "PNG", optimize=True)
    print(mark_path.name, mark.size, mark_path.stat().st_size)


if __name__ == "__main__":
    main()

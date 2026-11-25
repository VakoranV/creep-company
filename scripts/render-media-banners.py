"""Stencil banners for the media panel. Real deer mark, no rules, no gold."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets"
LOGO = ROOT / "assets" / "brand" / "creep-deer.png"
FONT = "/usr/share/fonts/truetype/noto/NotoSansDisplay-Bold.ttf"

W, H = 1600, 640
INK = (244, 244, 244)
GROUND = (12, 12, 12)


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


def drips(draw, x, y, lengths):
    cursor = x
    for length in lengths:
        draw.rounded_rectangle((cursor, y, cursor + 7, y + length), radius=3, fill=INK)
        cursor += 22


def banner(logo, word):
    canvas = Image.new("RGBA", (W, H), GROUND + (255,))
    mark = fit(recolor(logo, INK), 560)
    canvas.alpha_composite(mark, (48, (H - mark.height) // 2))
    draw = ImageDraw.Draw(canvas)
    text_x = 48 + mark.width + 64
    max_width = W - text_x - 72
    size = 300 if len(word) == 1 else 168
    font = ImageFont.truetype(FONT, size)
    while size > 88 and draw.textlength(word, font=font) > max_width:
        size -= 4
        font = ImageFont.truetype(FONT, size)
    box = draw.textbbox((0, 0), word, font=font)
    text_h = box[3] - box[1]
    text_y = (H - text_h) // 2 - box[1]
    draw.text((text_x, text_y), word, font=font, fill=INK)
    advance = draw.textlength(word, font=font)
    last = draw.textlength(word[-1], font=font)
    drip_x = text_x + advance - last * 0.55
    drips(draw, drip_x, text_y + box[3] - 4, (26, 14, 36))
    print(word, "size", size, "text_x", text_x, "advance", round(advance))
    return canvas.convert("RGB")


def main():
    logo = load_logo()
    specs = {
        "banner-media-web.png": "WEB SİTESİ",
        "banner-media-x.png": "X",
        "banner-media-youtube.png": "YOUTUBE",
    }
    for name, word in specs.items():
        image = banner(logo, word)
        image.save(OUT / name, "PNG", optimize=True)
        print(name, image.size, (OUT / name).stat().st_size)


if __name__ == "__main__":
    main()

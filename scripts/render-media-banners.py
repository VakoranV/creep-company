"""One wall for the media panel. Real deer, sharp wordmark, spray tags."""

import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "banner-media.png"
LOGO = ROOT / "assets" / "brand" / "creep-deer.png"
SPRAY = ROOT / "assets" / "fonts" / "RubikWetPaint-full.ttf"
WORD = "/usr/share/fonts/truetype/noto/NotoSansDisplay-Bold.ttf"

W, H = 1600, 2200
INK = (246, 246, 246, 255)
SHADOW = (18, 18, 18, 210)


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


def wall():
    rng = random.Random(11)
    small = Image.new("L", (160, 220))
    pix = small.load()
    for y in range(small.height):
        for x in range(small.width):
            pix[x, y] = rng.randint(52, 96)
    small = small.filter(ImageFilter.GaussianBlur(1.1))
    grain = small.resize((W, H), Image.Resampling.BICUBIC)
    speckle = Image.effect_noise((W, H), 28).convert("L").point(lambda v: 128 + (v - 128) // 3)
    grain = Image.blend(grain, speckle, 0.22)
    color = Image.merge(
        "RGB",
        (grain, grain.point(lambda v: max(0, v - 2)), grain.point(lambda v: max(0, v - 5)))
    )
    stain = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(stain)
    for _ in range(14):
        x = rng.randint(-40, W)
        y = rng.randint(0, H)
        draw.ellipse(
            (x, y, x + rng.randint(40, 260), y + rng.randint(16, 90)),
            fill=(20, 20, 20, rng.randint(30, 70))
        )
    return Image.alpha_composite(color.convert("RGBA"), stain.filter(ImageFilter.GaussianBlur(4)))


def spray(word, size, angle):
    font = ImageFont.truetype(SPRAY, size)
    probe = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    box = probe.textbbox((0, 0), word, font=font)
    pad = 70
    layer = Image.new("RGBA", (box[2] - box[0] + pad * 2, box[3] - box[1] + pad * 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    origin = (pad - box[0], pad - box[1])
    draw.text((origin[0] + 5, origin[1] + 6), word, font=font, fill=(30, 30, 30, 140))
    draw.text(origin, word, font=font, fill=INK)
    alpha = layer.split()[-1]
    halo = alpha.filter(ImageFilter.GaussianBlur(7))
    mist = Image.new("RGBA", layer.size, (236, 236, 236, 0))
    mist.putalpha(halo.point(lambda v: int(v * 0.28)))
    layer = Image.alpha_composite(mist, layer)
    rng = random.Random(sum(ord(ch) for ch in word))
    edge = alpha.load()
    dots = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    dot = ImageDraw.Draw(dots)
    hits = 0
    for y in range(0, layer.height, 3):
        for x in range(0, layer.width, 3):
            if 8 < edge[x, y] < 180 and rng.random() < 0.045:
                ox = x + rng.randint(-14, 14)
                oy = y + rng.randint(-14, 10)
                r = rng.choice((2, 2, 3, 4))
                dot.ellipse((ox - r, oy - r, ox + r, oy + r), fill=(246, 246, 246, rng.randint(140, 230)))
                hits += 1
                if hits > 220:
                    break
        if hits > 220:
            break
    layer = Image.alpha_composite(layer, dots)
    edge = layer.split()[-1].load()
    drip = ImageDraw.Draw(layer)
    runs = 0
    for x in range(8, layer.width - 8, 11):
        bottom = None
        for y in range(layer.height - 1, 0, -1):
            if edge[x, y] > 200:
                bottom = y
                break
        if bottom and rng.random() < 0.22:
            length = rng.randint(16, 54)
            width = rng.choice((4, 5, 7))
            drip.rounded_rectangle(
                (x, bottom - 2, x + width, bottom + length),
                radius=2,
                fill=(246, 246, 246, 235)
            )
            runs += 1
            if runs > 7:
                break
    return layer.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)


def sharp(text, size):
    font = ImageFont.truetype(WORD, size)
    probe = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    box = probe.textbbox((0, 0), text, font=font)
    pad = 8
    layer = Image.new("RGBA", (box[2] - box[0] + pad * 2, box[3] - box[1] + pad * 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    origin = (pad - box[0], pad - box[1])
    for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2), (-2, -2), (2, 2)):
        draw.text((origin[0] + dx, origin[1] + dy), text, font=font, fill=(12, 12, 12, 255))
    draw.text(origin, text, font=font, fill=INK)
    return layer


def paste_center(canvas, layer, y):
    x = (W - layer.width) // 2
    canvas.alpha_composite(layer, (x, y))
    return y + layer.height


def main():
    canvas = wall()
    y = 70
    y = paste_center(canvas, spray("X", 280, -4), y) + 10
    y = paste_center(canvas, spray("YOUTUBE", 168, 2), y) + 36
    logo = fit(load_logo(), 560)
    title = sharp("CREEP E-SPOR", 92)
    group_w = logo.width + 36 + title.width
    group_h = max(logo.height, title.height)
    left = (W - group_w) // 2
    top = y + 10
    canvas.alpha_composite(logo, (left, top + (group_h - logo.height) // 2))
    canvas.alpha_composite(title, (left + logo.width + 36, top + (group_h - title.height) // 2))
    y = top + group_h + 30
    end = paste_center(canvas, spray("WEB SİTESİ", 132, -2), y)
    image = canvas.crop((0, 0, W, min(H, end + 70))).convert("RGB")
    image.save(OUT, "PNG", optimize=True)
    print(OUT.name, image.size, OUT.stat().st_size)


if __name__ == "__main__":
    main()

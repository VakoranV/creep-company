"""Creep plate icons for the media buttons. Same frame as assets/icons/*.svg."""

import subprocess
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "assets" / "icons"

FRAME = """<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="plate" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#32291a"/>
      <stop offset="0.45" stop-color="#1a1611"/>
      <stop offset="1" stop-color="#0d0b09"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6e2a8"/>
      <stop offset="0.45" stop-color="#e0b33a"/>
      <stop offset="1" stop-color="#a97822"/>
    </linearGradient>
  </defs>
  <rect x="7" y="7" width="114" height="114" rx="34" fill="url(#plate)" stroke="#e0b33a" stroke-width="3"/>
  <rect x="14" y="14" width="100" height="100" rx="28" fill="none" stroke="#f6e2a8" stroke-opacity="0.22" stroke-width="1.5"/>
  {glyph}
</svg>
"""

GLYPHS = {
    "web": """
    <circle cx="64" cy="64" r="22" fill="none" stroke="url(#gold)" stroke-width="6"/>
    <ellipse cx="64" cy="64" rx="9" ry="22" fill="none" stroke="url(#gold)" stroke-width="5"/>
    <path d="M42 64h44" stroke="url(#gold)" stroke-width="5" stroke-linecap="round"/>
    """,
    "x": """
    <path d="M44 44l40 40M84 44L44 84" stroke="url(#gold)" stroke-width="10" stroke-linecap="round"/>
    """,
    "youtube": """
    <rect x="32" y="42" width="64" height="44" rx="12" fill="url(#gold)"/>
    <path d="M56 54l22 10-22 10z" fill="#14110d"/>
    """,
    "instagram": """
    <rect x="36" y="36" width="56" height="56" rx="16" fill="none" stroke="url(#gold)" stroke-width="6"/>
    <circle cx="64" cy="66" r="12" fill="none" stroke="url(#gold)" stroke-width="6"/>
    <circle cx="78" cy="50" r="4" fill="url(#gold)"/>
    """,
}


def main():
    for name, glyph in GLYPHS.items():
        svg = OUT / f"{name}.svg"
        png = OUT / f"{name}.png"
        svg.write_text(FRAME.format(glyph=glyph), encoding="utf-8")
        subprocess.run(["rsvg-convert", "-w", "128", "-h", "128", "-o", str(png), str(svg)], check=True)
        print(png.name, png.stat().st_size)


if __name__ == "__main__":
    main()

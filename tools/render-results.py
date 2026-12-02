"""Prepare photo fixture and render benchmark RGB artifacts and plots with Pillow."""
import csv
import json
import math
from pathlib import Path
import sys
from xml.sax.saxutils import escape

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
WIDTH, HEIGHT = 256, 192
BENCH = ROOT / "artifacts" / "benchmarks"
ASSETS = ROOT / "docs" / "assets"
PHOTO_SOURCE = ROOT / "artifacts" / "sources" / "earthrise-nasa.jpg"
photo_dir = BENCH / "photo"
photo_dir.mkdir(parents=True, exist_ok=True)
with Image.open(PHOTO_SOURCE) as im:
    im = im.convert("RGB").crop((0, 150, 1200, 1050)).resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    im.save(photo_dir / "earthrise-photo.png", format="PNG")
    (photo_dir / "earthrise-photo.rgb").write_bytes(im.tobytes())

for fixture_dir in sorted(p for p in BENCH.iterdir() if p.is_dir()):
    for raw_path in fixture_dir.glob("*.rgb"):
        raw = raw_path.read_bytes()
        if len(raw) != WIDTH * HEIGHT * 3:
            continue
        Image.frombytes("RGB", (WIDTH, HEIGHT), raw).save(fixture_dir / f"{raw_path.stem}.png", format="PNG")

if not (BENCH / "metrics.csv").exists():
    print("Prepared Earthrise crop; run tools/benchmark.mjs before rendering plots.")
    sys.exit(0)
with (BENCH / "metrics.csv").open(newline="", encoding="utf-8") as f:
    rows = list(csv.DictReader(f))
groups = {}
for row in rows:
    if row["mode"] == "temporal":
        groups.setdefault(row["input"], []).append(row)

# SVG frontier: RMS temporal flicker (linear-light sRGB/channel) against MSE.
colors = {"gradient": "#2674b8", "sunset": "#d45a36", "noise": "#6e9a43", "photo": "#8c5bad"}
names = {"gradient": "RGB gradient", "sunset": "Synthetic sunset", "noise": "Seeded noise", "photo": "Earthrise"}
points = [(float(r["mse"]), math.sqrt(max(0.0, float(r["flicker"])))) for series in groups.values() for r in series]
xmin, xmax = min(x for x, _ in points), max(x for x, _ in points)
ymin, ymax = 0.0, max(y for _, y in points)
if xmax == xmin:
    xmax = xmin + 1e-6
if ymax == 0:
    ymax = 1e-6
W, H = 940, 620
left, right, top, bottom = 98, 36, 34, 100
plot_w, plot_h = W - left - right, H - top - bottom
def sx(x):
    return left + (x - xmin) / (xmax - xmin) * plot_w
def sy(y):
    return top + plot_h - (y - ymin) / (ymax - ymin) * plot_h

svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
       '<rect width="100%" height="100%" fill="#fff"/>',
       '<text x="470" y="23" text-anchor="middle" font-family="sans-serif" font-size="17" font-weight="bold">Temporal flicker versus reconstruction error</text>']
for i in range(6):
    y = ymin + (ymax - ymin) * i / 5
    py = sy(y)
    svg.append(f'<line x1="{left}" y1="{py:.2f}" x2="{W-right}" y2="{py:.2f}" stroke="#d8dce2"/>')
    svg.append(f'<text x="{left-12}" y="{py+4:.2f}" text-anchor="end" font-family="sans-serif" font-size="11">{y:.3f}</text>')
for i in range(6):
    x = xmin + (xmax - xmin) * i / 5
    px = sx(x)
    svg.append(f'<line x1="{px:.2f}" y1="{top}" x2="{px:.2f}" y2="{H-bottom}" stroke="#edf0f3"/>')
    svg.append(f'<text x="{px:.2f}" y="{H-bottom+20}" text-anchor="middle" font-family="sans-serif" font-size="11">{x:.3f}</text>')
svg.extend([f'<line x1="{left}" y1="{top}" x2="{left}" y2="{H-bottom}" stroke="#222"/>',
            f'<line x1="{left}" y1="{H-bottom}" x2="{W-right}" y2="{H-bottom}" stroke="#222"/>',
            f'<text x="{left + plot_w/2}" y="{H-18}" text-anchor="middle" font-family="sans-serif" font-size="13">MSE (linear-light sRGB² per channel)</text>',
            f'<text x="22" y="{top + plot_h/2}" transform="rotate(-90 22 {top + plot_h/2})" text-anchor="middle" font-family="sans-serif" font-size="13">RMS flicker (linear-light sRGB/channel)</text>'])
for idx, (fixture, series) in enumerate(groups.items()):
    coords = [(sx(float(r["mse"])), sy(math.sqrt(max(0.0, float(r["flicker"])))) ) for r in series]
    color = colors[fixture]
    svg.append('<polyline fill="none" stroke="{}" stroke-width="2.5" points="{}"/>'.format(color, " ".join(f"{x:.2f},{y:.2f}" for x, y in coords)))
    for x, y in coords:
        svg.append(f'<circle cx="{x:.2f}" cy="{y:.2f}" r="4" fill="{color}"/>')
    lx, ly = left + 10 + (idx % 2) * 205, top + 16 + (idx // 2) * 24
    svg.append(f'<line x1="{lx}" y1="{ly}" x2="{lx+24}" y2="{ly}" stroke="{color}" stroke-width="3"/>')
    svg.append(f'<text x="{lx+30}" y="{ly+4}" font-family="sans-serif" font-size="12">{escape(names[fixture])}</text>')
svg.append(f'<text x="{left}" y="{H-bottom+48}" font-family="sans-serif" font-size="10" fill="#444">Each point uses λ=0, 0.005, 0.02, 0.08, 0.25, ordered along its line.</text>')
svg.append('</svg>')
ASSETS.mkdir(parents=True, exist_ok=True)
frontier = ASSETS / "frontier.svg"
comparison = ASSETS / "comparison.png"
frontier.write_text("\n".join(svg) + "\n", encoding="utf-8")

# Comparison plate: original, exact static, temporal mean, and both temporal frames.
photo = BENCH / "photo"
labels = ["Input", "Static", "Temporal mean", "Frame A", "Frame B"]
files = ["input.png", "static.png", "mean.png", "frameA.png", "frameB.png"]
scale = 2
margin, label_h, gap = 18, 30, 12
cell_w, cell_h = WIDTH * scale, HEIGHT * scale
canvas = Image.new("RGB", (margin * 2 + len(files) * cell_w + (len(files)-1) * gap, margin * 2 + label_h + cell_h), "#f4f4f4")
draw = ImageDraw.Draw(canvas)
font = ImageFont.load_default()
for i, (label, filename) in enumerate(zip(labels, files)):
    x = margin + i * (cell_w + gap)
    draw.text((x, margin), label, fill="#111", font=font)
    im = Image.open(photo / filename).convert("RGB").resize((cell_w, cell_h), Image.Resampling.NEAREST)
    canvas.paste(im, (x, margin + label_h))
canvas.save(comparison, format="PNG", optimize=True)

with (BENCH / "results.json").open(encoding="utf-8") as f:
    json.load(f)
print(f"Prepared Earthrise crop and rendered {sum(1 for _ in BENCH.glob('*/*.rgb'))} RGB PNGs")
print(f"Wrote {frontier.relative_to(ROOT)} and {comparison.relative_to(ROOT)}")

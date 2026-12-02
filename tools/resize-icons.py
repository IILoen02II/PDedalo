"""Crea los tamaños de Chrome a partir del PNG aprobado, sin deformar el símbolo.

Uso: python tools/resize-icons.py ruta/al/icono-original.png
Requiere Pillow únicamente durante el desarrollo.
"""
from pathlib import Path
import sys
from PIL import Image

source = Image.open(sys.argv[1]).convert("RGBA")
# El adjunto incluye píxeles casi transparentes aislados alrededor del icono.
alpha = source.getchannel("A")
content = alpha.point(lambda value: 255 if value > 1 else 0).getbbox()
if content is None:
    raise ValueError("La imagen no contiene un icono visible")
source = source.crop(content)
side = max(source.size)
square = Image.new("RGBA", (side, side))
square.paste(source, ((side - source.width) // 2, (side - source.height) // 2))
output = Path(__file__).resolve().parents[1] / "assets" / "icons"
output.mkdir(parents=True, exist_ok=True)
for size in (16, 32, 48, 128):
    square.resize((size, size), Image.Resampling.LANCZOS).save(
        output / f"icon-{size}.png", optimize=True
    )

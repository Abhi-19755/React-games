"""Packs CC0 scans from ambientCG, as shipped in the Terrain3D demo, into the layout the terrain shaders read:
normal in red and green, height in blue, cavity in alpha.

    python3 tools/forge/import/ground.py path/to/Terrain3D/project/demo/assets/textures public/textures
"""
import sys
import numpy as np
from PIL import Image

src, out = sys.argv[1:3]
for name, target in (('rock023', 'rock'), ('ground037', 'soil')):
    ah = np.asarray(Image.open(f'{src}/{name}_alb_ht.png').convert('RGBA').resize((1024, 1024), Image.LANCZOS), np.float32) / 255
    nr = np.asarray(Image.open(f'{src}/{name}_nrm_rgh.png').convert('RGBA').resize((1024, 1024), Image.LANCZOS), np.float32) / 255
    luma = ah[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32); norm = lambda a: np.clip((a - np.percentile(a, 1)) / (np.percentile(a, 99) - np.percentile(a, 1)), 0, 1)
    h = norm(ah[..., 3]) * 0.6 + norm(luma) * 0.4; around = sum(np.roll(h, s, a) for s in (-8, 8) for a in (0, 1)) / 4
    packed = np.stack([nr[..., 0], nr[..., 1], h, np.clip(1 - np.maximum(0, around - h) * 1.6, 0.2, 1)], -1)
    Image.fromarray((packed * 255).round().astype(np.uint8), 'RGBA').save(f'{out}/{target}.webp', quality=88, method=6, exact=True); print(target, h.mean().round(2), nr[..., :3].mean((0, 1)).round(2))

"""Bake the R2 samples for the Ultra arcade in an isolated Blender process.

Supply the four 1K source sets under .local/surface04 as described in
docs/sunbeam-arcade.md. Never loads, resets or saves the user's scene.
"""
from pathlib import Path
from zipfile import ZipFile
import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / '.local/surface04'
OUT = ROOT / 'desktop-assets/models/arcade'
SIZE = 512


def read(path):
    image = bpy.data.images.load(str(path), check_existing=False)
    try:
        # Work in stored channel values, including encoded sRGB for the colour map.
        image.colorspace_settings.name = 'Non-Color'
        assert tuple(image.size) == (1024, 1024), path
        pixels = np.empty(1024 * 1024 * 4, np.float32)
        image.pixels.foreach_get(pixels)
        return pixels.reshape(SIZE, 2, SIZE, 2, 4).mean(axis=(1, 3))[:, :, :3]
    finally:
        bpy.data.images.remove(image)


def write(path, data):
    h, w, _ = data.shape
    image = bpy.data.images.new(path.stem, w, h, alpha=False, float_buffer=False)
    try:
        image.colorspace_settings.name = 'Non-Color'
        pixels = np.ones((h, w, 4), np.float32)
        pixels[:, :, :3] = data.clip(0, 1)
        image.pixels.foreach_set(pixels.ravel())
        image.file_format = 'PNG'
        image.filepath_raw = str(path)
        image.save()
    finally:
        bpy.data.images.remove(image)


def bake(name, asset, relief):
    if asset == 'Plaster001':
        with ZipFile(SOURCE / 'plaster.zip') as bundle:
            def get(key):
                file = 'Plaster001_1K-JPG_' + key + '.jpg'
                return read(bundle.extract(file, SOURCE))
            rgb, normal, height, rough = map(get, ['Color', 'NormalGL', 'Displacement', 'Roughness'])
            ao = np.ones_like(rough[:, :, 0])
            rough = rough[:, :, 0]
    else:
        def get(key):
            return read(SOURCE / f'{asset}_{key}_1k.jpg')
        rgb, normal, height, arm = map(get, ['diff', 'nor_gl', 'disp', 'arm'])
        ao, rough = arm[:, :, 0], arm[:, :, 1]
    h = height[:, :, 0]
    # Wrapped differences preserve the tile seam. Blend measured edge slopes with
    # scan normals and capture recessed joints over two radii in ambient occlusion.
    n = normal * 2 - 1
    for axis in (0, 1):
        for r in (1, 4):
            a, b = np.roll(h, r, axis), np.roll(h, -r, axis)
            ao = ao * (1 - np.clip((a+b-2*h)*relief/r, 0, .29))
            if r == 1:
                n[:, :, 1-axis] += relief*(a-b)
    n /= np.maximum(.001, np.linalg.norm(n, axis=2, keepdims=True))
    luminance = rgb.mean(axis=2, keepdims=True)
    # Neutralise strong scan casts for tinting with each shop's original swatches.
    colour = .86 + (luminance-luminance.mean())*.84 + (rgb-luminance)*.25
    packed = np.stack((ao, rough.clip(.43, .97), h), axis=2)
    write(OUT / (name+'-color.png'), colour)
    write(OUT / (name+'-normal.png'), n*.5+.5)
    write(OUT / (name+'-arm.png'), packed)
    print(name, 'AO/rough/height', packed.mean(axis=(0, 1)))
    return colour[::2, ::2]


swatches = [bake('paving', 'cobblestone_pavement', 1.16),
            bake('plaster', 'painted_plaster_wall', .27),
            bake('tile', 'roof_tiles', .85),
            bake('stucco', 'Plaster001', .38)]
write(SOURCE / 'samples.png', np.concatenate(swatches, axis=1))


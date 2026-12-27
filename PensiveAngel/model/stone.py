"""Weathered ashlar, a fractured relief and dislodged fragments."""

from itertools import pairwise

import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree

from mesh import mesh, rgb, rot, sphere, spline, surface, tube, unit

noise = np.random.default_rng(15).standard_normal((64, 64, 64))
rng = np.random.default_rng(445)


def grain(p):
    return map_coordinates(noise, np.moveaxis(p, -1, 0), order=1, mode="grid-wrap")


def block(center, size, angle=(0, 0, 0), bevel=0.062, wear=0.024, broken=False, material="Stone"):
    rotation = rot(angle)
    half = np.array(size) / 2
    inner = np.maximum(0.002, half - bevel)
    offsets = rng.uniform(-20, 20, 3)
    pigment = rgb("c4af96") * rng.uniform(0.91, 1.06)
    # Sampling the rounded box on six patches preserves the same chipped
    # outline on either side of every corner.
    steps = [np.linspace(-extent, extent, int(np.clip(28 * extent, 6, 52))) for extent in half]
    for k in range(3):
        a, b = (k + 1) % 3, (k + 2) % 3
        u, t = np.meshgrid(steps[a], steps[b])
        for side in [-1, 1]:
            p = np.zeros((*u.shape, 3))
            p[..., a], p[..., b], p[..., k] = u, t, side * half[k]
            q = np.clip(p, -inner, inner)
            edge = p - q
            n = unit(edge)
            p = q + n * bevel
            coarse = grain(p * 1.9 + offsets)
            fine = grain(p * 8.25 + offsets)
            depth = wear * (0.63 * coarse + 0.39 * fine + 0.30 * grain(p * 21 + offsets))
            chipped = np.maximum(0, np.linalg.norm(edge, axis=-1) / bevel - 0.97)
            p += n * (depth - chipped * 0.55 * bevel)[..., None]
            if broken:
                local = p / half
                cut = np.maximum(0, local[..., 1] + 0.89 * local[..., 2] - 0.39 + 0.192 * coarse)
                p[..., 1] -= cut * half[1] * 0.5
                p[..., 2] -= cut * half[2] * 0.43
            color = (1 + 0.042 * coarse + 0.047 * fine - 0.051 * chipped)[..., None] * pigment
            v = p @ rotation.T + center
            v[..., 1] = np.maximum(0, v[..., 1])
            surface(material, v, color, flip=side < 0)


def relief(v, f):
    # A fractured version of the hanging face, set into the broken pier.
    origin = np.array([-3.54, 3.43, 2.93])
    r = rot([1, -11, -4])
    q = v * [0.94, 1.038, 1.06]
    seeds = [
        [-0.78, 0.66],
        [-0.29, 0.62],
        [0.42, 0.64],
        [0.84, 0.37],
        [-0.57, 0.11],
        [-0.02, 0.14],
        [0.51, 0.089],
        [-0.91, -0.46],
        [-0.41, -0.49],
        [0.053, -0.53],
        [0.60, -0.36],
        [0.94, -0.86],
        [-0.66, -1.03],
        [-0.14, -1.01],
        [0.34, -1.12],
        [-0.42, -1.52],
        [0.12, -1.58],
        [0.72, -1.63],
    ]
    dist, index = cKDTree(seeds).query(q[:, :2] + 0.011 * grain(q * 6)[:, None], k=2)
    cracks = np.exp(-(((dist[:, 1] - dist[:, 0]) / 0.027) ** 2))
    height = rng.uniform(-0.021, 0.021, len(seeds))[index[:, 0]]
    depth = grain(q * 12)
    q[:, 2] += height - 0.046 * cracks + 0.014 * depth
    q += 0.008 * unit(q) * grain(q * 6)[:, None]
    color = rgb("c4ad91") * (1 - 0.285 * cracks + 0.061 * depth + height)[:, None]
    mesh("Relief", q @ r.T + origin, f, color)
    sphere("Stone", [-3.45, 3.02, 2.31], [0.964, 1.23, 0.413], "ac967f", orientation=r)
    for x, y, z in [[-3.35, 4.12, 2.54], [-3.3, 1.78, 2.57]]:
        s = 1 if y > 3 else -1
        t = np.linspace(0, 1, 20)
        p = spline(
            [
                [x, y, z],
                [x + 0.086, y + 0.31 * s, z],
                [x - 0.14, y + 0.57 * s, z],
                [x + 0.018, y + 0.998 * s, z],
                [x - 0.25, y + 1.45 * s, z],
            ],
            t,
        )
        tube("Relief", p, 0.018 * (1 - t**3), "76624f", m=5)


def masonry(cast):
    # Offset joints between courses. The capstone carries the figure.
    for i, (y, h) in enumerate(
        [(0.20, 0.395), (0.934, 1.05), (2.015, 1.09), (3.193, 1.244), (4.077, 0.49)]
    ):
        split = [-3.51, -1.95, 1.53, 3.51] if i % 2 else [-3.51, -0.63, 3.51]
        for a, b in pairwise(split):
            block([(a + b) / 2, y, -0.12], [b - a - 0.016, h, 5.43], bevel=0.045)
    for y, h, w, d in [
        (4.335, 0.102, 7.28, 5.78),
        (4.52, 0.283, 7.16, 5.56),
        (4.709, 0.112, 7.38, 5.87),
        (4.80, 0.113, 7.55, 5.98),
    ]:
        block([0, y, -0.096], [w, h, d], bevel=0.034, wear=0.013)
    for x in np.arange(-3.48, 3.56, 0.32):
        block([x, 4.519, 2.70], [0.18, 0.26, 0.094], bevel=0.016, wear=0.006)
    # Crumbling left armrest.
    block([-3.414, 2.48, 1.421], [1.64, 4.954, 2.26], bevel=0.110, wear=0.043)
    block([-3.447, 5.01, 1.415], [1.784, 0.186, 2.43], bevel=0.05)
    block([-3.45, 5.212, 1.426], [1.964, 0.283, 2.686], bevel=0.065, wear=0.038)
    block([-3.40, 6.03, 1.09], [1.47, 1.498, 2.29], bevel=0.112, wear=0.086, broken=True)
    block(
        [-3.21, 6.58, 0.535], [1.33, 0.706, 1.37], angle=[25, 7, 12], bevel=0.089, wear=0.06, broken=True
    )
    block([3.34, 4.83, 0.518], [0.976, 0.88, 2.69], angle=[0, 3, 3], bevel=0.092, wear=0.08, broken=True)
    relief(*cast)
    # Stones beneath the feet, with small fallen chips around the perimeter.
    for c, sz, angle in [
        ([-1.59, 0.60, 3.33], [1.83, 1.24, 1.39], [0, -9, 0]),
        ([-1.715, 1.305, 3.67], [1.201, 0.58, 1.27], [12, -11, 4]),
        ([-0.08, 0.45, 3.01], [1.39, 1.09, 1.216], [7, -18, -21]),
        ([0.645, 0.62, 3.38], [1.20, 1.89, 1.25], [28, 11, -32]),
        ([2.7, 0.417, 3.53], [1.28, 1.04, 1.605], [10, 6, -8]),
        ([-3.246, 0.338, 3.092], [1.47, 0.756, 1.23], [7, 17, 3]),
        ([3.68, 0.24, 2.17], [1.16, 0.673, 1.426], [9, -23, 5]),
    ]:
        block(c, sz, angle, 0.117, 0.054, True)
    for _ in range(19):
        x = rng.uniform(-3.97, 3.96)
        if 1.2 < x < 2.38:
            continue
        w, h, d = rng.uniform(0.33, 0.91, 3)
        block(
            [x, h * 0.25, rng.uniform(3.65, 4.15)],
            [w, h, d],
            rng.uniform(-33, 33, 3),
            0.083,
            0.045,
            True,
        )

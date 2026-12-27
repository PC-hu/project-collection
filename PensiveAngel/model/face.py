"""Enamel eyes, brows and a cast of the face trimmed into a silver mask."""

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene
from scipy.ndimage import gaussian_filter

from human import faces, points, transform, world
from mesh import TAU, grid, mesh, rgb, rot, sphere, spline, subdivide, surface, tube


def portrait():
    rng = np.random.default_rng(42)
    for s in [-1, 1]:
        pos = [0.303 * s, 7.786, 1.256]
        center = transform("head", pos)
        sphere("Enamel", center, 0.151, "efdfcb", n=26, m=48)
        # A curved inlay with a dark limbus and radial fibres.
        u, a = np.meshgrid(np.arange(64) * TAU / 64, np.linspace(0.001, 0.49, 16))
        v = np.stack([np.sin(a) * np.cos(u), np.sin(a) * np.sin(u), np.cos(a)], -1)
        fiber = 0.84 + 0.15 * np.sin(43 * u) + 0.15 * np.sin(17 * u + np.sin(a * 16))
        c = (0.92 - 0.45 * np.sin(u)) * fiber
        color = np.where((a < 0.211)[..., None], rgb("171317"), c[..., None] * rgb("61716b"))
        color[a > 0.44] = rgb("382c27")
        r = world["head"][0] @ rot([-4, -3 * s, 0])
        surface("Iris", center + 0.152 * v @ r.T, color, True, True)
        sphere("Glint", center + r @ [-0.029, 0.032, 0.146], 0.0092, "fff9ee", n=7, m=10)
        # Follow the upper eyelid and the arc of the brow bone.
        t = np.linspace(0, 1, 25)
        lash = spline(
            [
                [0.171, 7.775, 1.402],
                [0.22, 7.821, 1.432],
                [0.30, 7.845, 1.441],
                [0.37, 7.836, 1.422],
                [0.43, 7.81, 1.378],
                [0.462, 7.79, 1.334],
            ],
            t,
        )
        tube(
            "Lash",
            transform("head", lash * [s, 1, 1]),
            (0.001 + 0.007 * np.sin(t * np.pi) ** 0.7),
            "663e33",
        )
        for i in range(26):
            path = spline(
                [
                    [0.122, 7.925, 1.471],
                    [0.238, 7.961, 1.469],
                    [0.374, 7.98, 1.43],
                    [0.478, 7.966, 1.367],
                    [0.568, 7.916, 1.259],
                ],
                t,
            )
            path[:, 1] += (i / 25 - 0.5) * (0.058 - 0.039 * t) + rng.uniform(-0.003, 0.003)
            path[:, 2] += rng.uniform(-0.024, -0.017) + 0.002 * np.sin(5 * t + 0.7 * i)
            path[:, 0] += rng.uniform(-0.024, 0.027) + 0.027 * (i / 25 - 0.5)
            tube(
                "Brow",
                transform("head", path * [s, 1, 1]),
                0.005 * np.sin(np.pi * t) ** 0.4,
                rgb("b69379") * rng.uniform(0.8, 1.24),
                m=4,
            )


def cast(holes=True):
    """Sample the face cylindrically. The grid follows the open edges of both eyes."""
    v, f = subdivide(points, faces)
    scene = EmbreeScene()
    TriangleMesh(scene, v.astype("f4"), f[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3).astype("i4"))
    n, m = 116, 165
    u, t = np.meshgrid(np.linspace(-1, 1, m), np.linspace(0, 1, n))
    theta = u * (1.12 + 0.19 * t)
    low = 6.63 + 0.83 * abs(u) ** 1.72
    high = np.interp(
        u,
        [-1, -0.84, -0.58, -0.44, -0.28, -0.07, 0.18, 0.36, 0.6, 0.85, 1],
        [8.09, 8.02, 8.16, 8.135, 8.31, 8.24, 8.32, 8.22, 8.25, 8.12, 8.06],
    )
    eye = 7.78 + 0.04 * (abs(u) - 0.3)
    y = np.where(t < 0.70, low + (eye - low) * t / 0.70, eye + (high - eye) * (t - 0.70) / 0.30)
    direction = np.stack([np.sin(theta), np.zeros_like(t), np.cos(theta)], -1)
    org = np.stack([np.zeros_like(t), y, np.full_like(t, 0.48)], -1)
    d = scene.run(
        (org + 2 * direction).reshape(-1, 3).astype("f4"),
        -direction.reshape(-1, 3).astype("f4"),
        query="DISTANCE",
    )
    radius = 2 - np.clip(d.reshape(u.shape), 0.6, 1.5)
    er = ((abs(theta) - 0.33) / 0.166) ** 2 + ((y - eye) / 0.069) ** 2
    # Bridge the inner eye sockets before cutting the holes.
    if holes:
        radius = np.where(er < 1.6, 0.976 - 0.29 * theta**2, radius)
    else:
        lid = (
            0.978
            - 0.29 * theta**2
            + 0.019 * np.exp(-er)
            - 0.035 * np.exp(-(((y - eye + 0.014) / 0.013) ** 2))
        )
        radius = np.where(er < 1.8, lid, radius)
    mouth = (y < 7.18) & (y > 6.94) & (abs(theta) < 0.25)
    radius[mouth] = np.maximum(radius[mouth], gaussian_filter(radius, 2.6)[mouth] - 0.026)
    radius = gaussian_filter(radius, 1.08)
    v = org + (radius[..., None] * direction)
    f = grid(n, m)
    if holes:
        f = f[er.ravel()[f].mean(1) > 1]
    outer = v.reshape(-1, 3)
    inner = outer - direction.reshape(-1, 3) * 0.045
    all_edges = np.stack([f, np.roll(f, -1, axis=1)], -1).reshape(-1, 2)
    _, i, count = np.unique(np.sort(all_edges, axis=1), axis=0, return_index=True, return_counts=True)
    a, b = all_edges[i[count == 1]].T
    # Snap cut vertices to the eye contour.
    rim = np.unique(a[er.ravel()[a] < 3])
    scale = 1 / np.sqrt(er.ravel()[rim])
    angle = theta.ravel()[rim]
    fixed = np.sign(angle) * 0.33 + (angle - np.sign(angle) * 0.33) * scale
    for layer in (inner, outer):
        r = np.hypot(layer[rim, 0], layer[rim, 2] - 0.48)
        layer[rim, 0] = np.sin(fixed) * r
        layer[rim, 2] = 0.48 + np.cos(fixed) * r
        layer[rim, 1] = eye.ravel()[rim] + (y.ravel()[rim] - eye.ravel()[rim]) * scale
    k = len(outer)
    walls = np.column_stack([b, a, a + k, b + k])
    vertices = np.vstack([outer, inner])
    faces_out = np.vstack([f, f[:, ::-1] + k, walls])
    used, inverse = np.unique(faces_out, return_inverse=True)
    # Two passes of boundary relaxation take the stair steps out of the eye rims.
    vertices = vertices[used]
    faces_out = inverse.reshape(-1, 4)
    edges = np.stack([faces_out, np.roll(faces_out, -1, 1)], -1).reshape(-1, 2)
    count = np.bincount(edges[:, 0])[:, None]
    for _ in range(4):
        accum = np.zeros_like(vertices)
        np.add.at(accum, edges[:, 0], vertices[edges[:, 1]])
        vertices = 0.44 * vertices + 0.56 * accum / count
    return (vertices - [0, 7.78, 1.43]) * [1.55, 1.47, 1.32], faces_out


def mask(v, f):
    mesh("Silver", v @ rot([-7, -5, 3]).T + [0.82, 6.85, 6.145], f, "e0ded8")

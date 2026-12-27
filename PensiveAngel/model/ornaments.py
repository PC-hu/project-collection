"""Hoop earrings, chain, armlet, silver cuffs and bands at the ankles."""

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene
from scipy.ndimage import gaussian_filter1d

from human import joints, transform
from mesh import TAU, combine, frame, scene, sphere, spline, surface, tube, unit

gold = "f1bf6b"


def jewelry():
    skin = EmbreeScene()
    v, f, _ = combine(scene["Skin"])
    TriangleMesh(skin, v.astype("f4"), f.astype("i4"))

    def band(start, end, at, width, silver=False, arm=False):
        # Fit the section to the posed limb, allowing for the taper of the wrist.
        axis = unit(end - start)
        center = start + at * (end - start)
        basis = frame(axis, [1, 0, 0])
        angle = np.linspace(0, TAU, 101)[:, None]
        direction = np.cos(angle) * basis[:, 1] + np.sin(angle) * basis[:, 2]

        def ring(offset, lift):
            o = np.tile(center + offset * axis, (len(angle), 1)).astype("f4")
            dist = skin.run(o, direction.astype("f4"), query="DISTANCE")
            dist = gaussian_filter1d(dist.clip(0, 0.85), 1.6, mode="wrap")
            return o + direction * (dist[:, None] + lift)

        a, b = ring(-width / 2, 0.017), ring(width / 2, 0.017)
        c = "e8e5df" if silver else gold
        name = "Cuffs" if silver else "Gold"
        surface(name, np.stack([a, b]), c)
        for path in [a, b]:
            tube(name, path, 0.017 if silver else 0.011, c, 8, hint=axis)
        if silver:
            for sign in (-1, 1):
                path = (a + b) * 0.5 + (b - a) * 0.45 * sign * np.sin(4 * angle)
                tube(name, path + 0.026 * direction, 0.018, "fff4e6", 7, hint=axis)
        if arm:
            for sign in (-1, 1):
                path = ring((width * 0.5 + 0.042) * sign, 0.018)
                tube(name, path, 0.016, gold, 7, hint=axis)
            for i in range(0, 100, 2):
                sphere(name, (a[i] + b[i]) * 0.5 + 0.007 * direction[i], 0.019, "ffdc87", n=6, m=8)

    for side in [".L", ".R"]:
        band(joints["lowerleg02" + side][0], joints["foot" + side][0], 0.733, 0.081)
        band(
            joints["lowerarm02" + side][0],
            joints["wrist" + side][0],
            0.71 if side == ".R" else 0.78,
            0.135,
            True,
        )
    band(joints["upperarm01.R"][0], joints["lowerarm01.R"][0], 0.309, 0.136, arm=True)

    for s in [-1, 1]:
        a = np.linspace(0, TAU, 41)
        p = np.stack(
            [s * (0.734 + 0.042 * np.sin(a)), 7.315 + 0.084 * np.cos(a), 0.563 + 0.063 * np.sin(a)], -1
        )
        tube("Gold", transform("head", p), 0.013, gold, 8)
        sphere("Gold", transform("head", [0.748 * s, 7.386, 0.608]), 0.023, gold, n=7, m=12)
    # Interleaved strands of the braided necklace.
    guides = [
        [0.41, 10.85, 1.126],
        [-0.211, 10.79, 1.213],
        [-0.45, 10.58, 1.626],
        [-0.484, 10.2, 2.063],
        [-0.164, 9.824, 2.194],
        [0.116, 9.57, 2.236],
        [0.364, 9.318, 2.244],
        [0.728, 9.561, 2.179],
        [0.986, 9.754, 2.049],
        [1.11, 10.07, 1.903],
        [1.023, 10.42, 1.456],
        [0.867, 10.586, 1.175],
        [0.41, 10.85, 1.126],
    ]
    t = np.linspace(0, 1, 451)
    path = spline(guides, t)
    center = np.array([0.315, 9.5, 1.45])
    rays = unit(path - center)
    distances = skin.run(np.tile(center, (len(t), 1)).astype("f4"), rays.astype("f4"), query="DISTANCE")
    path = center + rays * (gaussian_filter1d(distances, 3, mode="wrap")[:, None] + 0.042)
    path[:, 2] += 0.029 * np.exp(-(((t - 0.5) / 0.095) ** 2))
    for s in [-1, 1]:
        p = path + 0.011 * s * np.stack(
            [np.sin(61 * TAU * t), np.cos(61 * TAU * t), np.sin(61 * TAU * t)], -1
        )
        tube("Gold", p, 0.011, "e5bb79", 6)
    for i in range(7):
        sphere("Gold", [0.364, 9.31 - 0.029 * i, 2.251], 0.018, gold, n=6, m=8)
    tube("Gold", np.array([[0.31, 9.15, 2.25], [0.416, 9.15, 2.25]]), 0.013, gold)
    tube("Gold", np.array([[0.363, 9.21, 2.25], [0.363, 9.035, 2.25]]), 0.014, gold)

"""Combed silver hair. Each lock has a swept fluted section and fine flyaways."""

import numpy as np

from human import faces, points, transform
from mesh import TAU, mesh, rgb, spline, surface, tube, unit


def hair():
    rng = np.random.default_rng(625)
    # Underlayer follows the skull behind the temples and the nape.
    _, y, z = points.T
    edge = np.interp(
        z, [-0.5, 0.04, 0.32, 0.64, 0.93, 1.27, 1.52], [6.62, 6.95, 7.86, 7.98, 8.04, 8.43, 8.93]
    )
    roots = faces[(y - edge)[faces].mean(1) > 0]
    p = points + unit(points - [0, 7.92, 0.46]) * [0.047, 0.047, 0.05]
    mesh("Hair", transform("head", p), roots, "91897e")

    def lock(control, width, wisp=False):
        t = np.linspace(0, 1, 22)
        p = spline(control, t)
        normal = unit((p - [0, 7.87, 0.5]) * [1.28, 0.73, 1])
        tangent = unit(np.gradient(p, axis=0))
        across = unit(np.cross(tangent, normal))
        up = unit(np.cross(across, tangent))
        phase = rng.random() * TAU
        p += (
            across * (0.017 * np.sin(10 * t + phase))[:, None]
            + up * (0.015 * np.cos(7 * t + phase))[:, None]
        )
        w = width * np.interp(t, [0, 0.17, 0.48, 0.82, 1], [0.19, 1, 0.965, 0.67, 0.029])
        base = rgb("e1dbd2") * rng.uniform(0.79, 1.092)
        grad = 0.76 + 0.21 * np.sin(2.7 * t) + 0.07 * t
        count = 10 if wisp else 18
        u = TAU * np.arange(count)[None, :] / count
        r = 0.37 + 0.049 * np.cos(7 * u) + 0.025 * np.sin(5 * u)
        v = p[:, None] + (
            w[:, None, None]
            * (across[:, None] * np.cos(u)[..., None] + up[:, None] * (np.sin(u) * r)[..., None])
        )
        sheen = (
            0.94 + 0.05 * np.cos(7 * u) + 0.042 * np.sin(5 * u) + rng.uniform(-0.055, 0.055, (1, count))
        )
        c = (grad[:, None] * sheen)[..., None] * base
        surface("Hair", transform("head", v), c, True, True)
        if not wisp:
            for k in [-0.68, -0.26, 0.38, 0.81]:
                strand = p + w[:, None] * (across * k + up * 0.37 * np.sqrt(1 - k * k))
                strand += up * (0.009 * np.sin(9 * t + phase + k) + 0.018)[:, None]
                tube(
                    "Hair",
                    transform("head", strand),
                    0.0053 * np.sin(np.pi * t) ** 0.52,
                    base * rng.uniform(0.83, 1.18),
                    4,
                )

    # Overlapping layers around the occiput.
    for layer in range(3):
        for angle in np.linspace(1.79, 4.49, 27 - 3 * layer):
            a = angle + rng.uniform(-0.04, 0.04)

            def point(phi, y, size):
                return [np.sin(phi) * 0.794 * size, y, 0.47 + np.cos(phi) * 1.062 * size]

            height = rng.uniform(-0.15, 0.18)
            shift = rng.uniform(-0.18, 0.18)
            sign = np.sign(np.pi - a)
            size = 1 + layer * 0.049
            lock(
                [
                    [0.07, 8.85, 0.58],
                    point(a - 0.19, 8.86, 0.52),
                    point(a - 0.11, 8.63, 0.81 * size),
                    point(a, 8.22, 1 * size),
                    point(a + 0.06 * sign, 7.80 + layer * 0.11, 1.019 * size),
                    point(a + shift * 0.7, 7.31 + layer * 0.29, 0.97 * size),
                    point(a + shift, 6.86 + layer * 0.39 + height, 0.77 * size),
                ],
                rng.uniform(0.092, 0.164),
            )

    # Side part and longer curtain over the forehead.
    for s in (-1, 1):
        for i in range(17):
            k = i / 16
            z = 0.47 + 0.92 * k
            lock(
                [
                    [0.075, 8.909 - 0.37 * k * k, z - 0.13],
                    [0.29 * s, 8.97 - 0.33 * k * k, z - 0.056],
                    [0.53 * s, 8.76 - 0.26 * k * k, z],
                    [0.708 * s, 8.47 - 0.18 * k, 0.44 + 0.76 * k],
                    [0.785 * s, 8.04 - 0.09 * k, 0.43 + 0.55 * k],
                    [0.762 * s, 7.78 - 0.06 * k, 0.065 + 0.59 * k],
                    [
                        (0.685 + rng.uniform(0, 0.065)) * s,
                        7.29 + 0.48 * k + rng.uniform(-0.07, 0.09),
                        -0.16 + 0.38 * k,
                    ],
                ],
                rng.uniform(0.10, 0.159),
            )
        for i in range(19):
            k = i / 18
            drift = rng.uniform(-0.046, 0.046)
            start = 0.090 - 0.024 * k
            end = (0.255 + 0.51 * k + drift) * s + 0.052
            lift = 0.09 if s == 1 else 0
            lock(
                [
                    [start, 8.86 - 0.18 * (1 - k), 0.78 + 0.46 * (1 - k)],
                    [start + 0.134 * s, 8.907 - 0.142 * (1 - k), 1.25 - 0.29 * k],
                    [(0.173 + 0.24 * k) * s + 0.10, 8.736 + 0.065 * k, 1.528 - 0.23 * k],
                    [(0.189 + 0.392 * k) * s + 0.052, 8.475 + 0.125 * k, 1.57 - 0.29 * k],
                    [(0.249 + 0.433 * k) * s + 0.048, 8.271 + 0.095 * k, 1.571 - 0.48 * k],
                    [end, 7.951 + 0.16 * np.sin(k * 3.1) + drift + lift, 1.536 - 0.785 * k**1.6],
                ],
                rng.uniform(0.066, 0.118),
                wisp=i % 3 == 0,
            )
        for i in range(10):
            k = i / 9
            lock(
                [
                    [0.25 * s, 8.89, 0.93],
                    [0.6 * s, 8.68, 1.22],
                    [0.73 * s, 8.31, 1.242 - 0.25 * k],
                    [0.795 * s, 8.05, 1.09 - 0.28 * k],
                    [0.79 * s, 7.91, 0.92 - 0.44 * k],
                    [(0.715 - 0.032 * k) * s, 7.52 + 0.34 * k, 0.798 - 0.73 * k],
                ],
                rng.uniform(0.032, 0.071),
                True,
            )
        for i in range(10):
            k = i / 9
            lock(
                [
                    [0.075, 8.75, 1.01],
                    [0.083 + 0.06 * s, 8.76, 1.35],
                    [0.086 + 0.128 * s, 8.57, 1.531],
                    [0.069 + (0.16 + 0.11 * k) * s, 8.32, 1.593],
                    [0.04 + (0.19 + 0.13 * k) * s, 7.936 + 0.25 * k + rng.uniform(-0.05, 0.05), 1.52],
                ],
                rng.uniform(0.025, 0.069),
                True,
            )

        # Individual strands falling across the temples and framing the eyes.
        for i in range(15):
            k = i / 14
            t = np.linspace(0, 1, 27)
            path = spline(
                [
                    [0.105, 8.81, 1.19],
                    [0.108 + s * 0.203, 8.802, 1.468],
                    [0.104 + s * (0.28 + 0.16 * k), 8.58, 1.613 - 0.163 * k],
                    [0.079 + s * (0.331 + 0.27 * k), 8.274, 1.618 - 0.258 * k],
                    [0.048 + s * (0.41 + 0.21 * k), 7.87 + 0.047 * rng.normal(), 1.46 - 0.32 * k],
                ],
                t,
            )
            tube(
                "Hair",
                transform("head", path),
                (0.003 + 0.005 * rng.random()) * np.sin(np.pi * t) ** 0.69,
                rgb("e0d7c9") * rng.uniform(0.79, 1.16),
                5,
            )

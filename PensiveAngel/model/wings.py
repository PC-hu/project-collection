"""Two folded wings. The mantle carries overlapping rows on both surfaces."""

import numpy as np

from mesh import TAU, grid, mesh, rgb, spline, surface, tube, unit


def mantle(u, t):
    # Primary feathers trail downward and back from the shoulder.
    top = spline(
        [
            [0.80, 9.29, 0.9],
            [1.33, 11.31, 0.27],
            [1.83, 12.06, -0.42],
            [2.42, 11.81, -1.17],
            [2.85, 11.26, -1.84],
            [3.08, 10.22, -2.53],
        ],
        u,
    )
    tip = spline(
        [
            [0.766, 7.62, 0.21],
            [1.62, 6.58, -0.81],
            [2.12, 5.69, -1.82],
            [2.61, 4.91, -2.70],
            [3.09, 4.66, -3.62],
            [3.44, 5.24, -4.33],
        ],
        u,
    )
    bow = np.stack([0.27 + 0.18 * u, 0.24 * u, -0.28 * u + 0.10], -1)
    return top * (1 - t[..., None]) + tip * t[..., None] + bow * np.sin(t * np.pi)[..., None]


def wing(side):
    rng = np.random.default_rng(152 + side)
    mirror = [side, 1, 1]

    def point(u, t, face):
        cu, ct = u.clip(0, 1), t.clip(0, 1)
        p = mantle(cu, ct)
        across = unit(mantle(cu + 0.002, ct) - mantle(cu - 0.002, ct))
        down = unit(mantle(cu, ct + 0.002) - mantle(cu, ct - 0.002))
        normal = unit(np.cross(down, across)) * face
        d = np.maximum(0.001, np.sin(np.pi * cu)) ** 0.48
        height = (
            (0.27 + 0.145 * np.sin(ct * np.pi * 1.33)) * (1 - ct**2) * d * np.sqrt(1 - np.exp(-ct * 32))
        )
        return p, normal, across, height

    # Rounded leading edge, front and reverse.
    theta, t = np.meshgrid(np.linspace(-np.pi / 2, 3 * np.pi / 2, 100), np.linspace(0, 0.79, 31))
    u = (np.sin(theta) + 1) / 2
    p, normal, _, height = point(u, t, 1)
    p += normal * (height * np.sign(np.cos(theta)))[..., None]
    surface("Down", p * mirror, "ebdfce", side > 0)
    # The compact row of down folds over the crest, joining the two faces.
    for q in np.linspace(0.05, 0.99, 32):
        angle = np.linspace(-1.51, 1.51, 19)
        u = q + 0.029 * np.sin(angle) * np.cos(q * TAU)
        t = 0.053 * (1 - np.cos(angle))
        p, normal, _, height = point(u, t, 1)
        curve = p + normal * np.sign(angle[:, None]) * (height + 0.136 * np.abs(np.sin(angle)))[:, None]
        curve[:, 1] += 0.069 * np.cos(angle)
        tube(
            "Down",
            curve * mirror,
            0.122 * np.cos(angle) ** 0.54,
            rgb("fff8eb") * rng.uniform(0.92, 1.0),
            10,
            hint=unit(mantle(u + 0.001, t) - mantle(u - 0.001, t)),
            flat=0.69,
        )
    # Number of feathers, start, end, half width, outward curl.
    rows = [
        (14, 0.25, 1.0, 0.244, 0.022),
        (16, 0.23, 0.786, 0.207, 0.041),
        (17, 0.175, 0.606, 0.188, 0.06),
        (18, 0.113, 0.481, 0.18, 0.08),
        (19, 0.065, 0.354, 0.175, 0.085),
        (20, 0.022, 0.254, 0.16, 0.065),
        (22, -0.003, 0.168, 0.15, 0.052),
        (24, -0.01, 0.093, 0.138, 0.04),
    ]
    for face in [1, -1]:
        for layer, (count, begin, end, width, curl) in enumerate(rows):
            n, m = (24, 11) if layer < 2 else (13, 9)
            # Generate an entire row together. The slightly irregular shafts keep
            # adjacent ends from lining up along a straight seam.
            along = np.sin(np.linspace(0, np.pi / 2, n))[None, :, None]
            across = np.linspace(-1, 1, m)[None, None, :]

            def random(a, b, count=count):
                return rng.uniform(a, b, (count, 1, 1))

            q = (np.arange(count)[:, None, None] + 0.5 + random(-0.14, 0.14)) / count
            u = q + curl * (along**1.4 - 0.27) + random(-0.019, 0.019) * along
            u = u / (1 + curl * 0.56)
            wave = (0.046 * np.sin(5 * q + layer * 0.26) - 0.038 * np.cos(3 * q)) * np.sin(end * np.pi)
            t0 = begin + random(-0.02, 0.018)
            t1 = end + random(-0.039, 0.031) + wave
            if layer >= 6:
                t0 = np.abs(t0) * 0.083
            t = t0 + (t1 - t0) * along
            center, normal, _, height = point(u, t, face)
            tangent = unit(np.gradient(center, axis=1))
            lateral = unit(np.cross(normal, tangent)) * face
            # Width falls away in an ogive at the tip. The shaft sits proud
            # of the vanes, with a little twist across each row.
            tip = 1 - along ** (7 if layer > 2 else 4)
            profile = (0.64 + 0.36 * np.sin(along * 2.35)) * tip**0.37
            w = profile * width * random(0.91, 1.15) * (1 + 0.2 * np.cos(q * TAU))
            w *= np.clip(q * 6.6, 0.58, 1)
            x = across * w
            split = 0.006 * np.sin(78 * along + random(0, 6)) * abs(across) ** 5
            offset = (
                height[..., None]
                + (0.016 * layer + 0.031) * np.minimum(1, t[..., None] * 45)
                + along[..., None] * 0.117
                + (
                    0.068 * (1 - across**2)
                    + 0.014 * np.exp(-(across**2) * 56)
                    + (0.042 * face * across)
                    + split
                )[..., None]
                * profile[..., None]
            )
            v = center + lateral * x[..., None] + normal * offset
            tint = rgb("fffaf5") * random(0.938, 1.005)[..., None]
            value = 0.85 + 0.147 * along**0.52 + 0.029 * (1 - across**2)
            v *= mirror
            indices = grid(n, m)
            triangles = (indices[None] + np.arange(count)[:, None, None] * n * m).reshape(-1, 4)
            mesh("Feathers", v, triangles, value[..., None] * tint, side * face > 0)
            if layer < 4:
                for a in v:
                    tube(
                        "Shaft",
                        a[:, m // 2]
                        + 0.010
                        * unit(
                            np.cross(
                                a[:, m // 2 + 1] - a[:, m // 2 - 1], np.gradient(a[:, m // 2], axis=0)
                            )
                        )
                        * (-side * face),
                        np.linspace(0.012, 0.0015, n),
                        "fff8e8",
                        4,
                    )

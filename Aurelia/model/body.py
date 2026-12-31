"""Armoured thorax, segmented tail, two compound eyes, feelers and six folding legs."""

import itertools

import geometry as g
import numpy as np
from geometry import BLUE, BRONZE, GOLD, ICE, INK, LIGHT, ROSE, STEEL, TAU, Z, xyz
from jewelry import gem, stud, wheel_case
from numpy import cos, pi, sin

# A barrel turned about Y, with a small amount of longitudinal fluting.
AXIS = g.turn(x=-pi / 2)


def thorax():
    g.ellipsoid([0, 0.34, 0.072], [0.48, 0.86, 0.483], INK, "Enamel", 64, 36)
    g.ellipsoid([0, 0.71, 0.071], [0.41, 0.45, 0.421], BRONZE, "Metal", 48, 28)
    for d in [-1, 1]:
        # Wing-root bearings, collar and coaxial pins visible from the side.
        for y, r in [(0.44, 0.19), (0.06, 0.147)]:
            q = np.array([d * 0.401, y, 0.105])
            rot = g.turn(y=d * pi / 2)
            g.disc(q, r, 0.196, BRONZE, 32, rot)
            g.ring(q + rot[:, 2] * 0.087, r, 0.019, GOLD, 36, 7, rot)
            stud(q + rot[:, 2] * 0.112, r * 0.48, rot)
        for side in [1, -1]:

            def plate(coords, w, c, d=d, side=side):
                pts = np.array(coords)
                pts[:, 0] *= d
                pts[:, 2] = 0.07 + side * pts[:, 2]
                path = g.spline(pts, 43)
                g.tube(path, w, c, 11)
                return path

            path = plate(
                [
                    (0.08, 1.036, 0.25),
                    (0.324, 0.907, 0.235),
                    (0.47, 0.534, 0.23),
                    (0.453, 0.13, 0.269),
                    (0.30, -0.25, 0.23),
                    (0.148, -0.448, 0.163),
                ],
                0.059,
                GOLD,
            )
            g.beads(path[3:40:3] + [0, 0, side * 0.056], 0.020, LIGHT)
            plate(
                [
                    (0.17, 1.073, 0.207),
                    (0.29, 0.862, 0.32),
                    (0.385, 0.437, 0.359),
                    (0.34, 0.045, 0.394),
                    (0.23, -0.26, 0.274),
                    (0.089, -0.426, 0.223),
                ],
                0.028,
                ROSE,
            )
            plate(
                [(0.29, 0.846, 0.323), (0.213, 0.846, 0.364), (0.098, 0.947, 0.35), (0.04, 1.079, 0.216)],
                0.026,
                LIGHT,
            )
    # Layered neck and dorsal brooch.
    for y, r, color in [(1.02, 0.269, GOLD), (1.08, 0.232, STEEL), (1.114, 0.206, LIGHT)]:
        g.ring([0, y, 0.103], r, 0.035, color, 44, 9, AXIS)
    p = np.array([0, 0.478, 0.556])
    g.ellipsoid(p, [0.334, 0.526, 0.102], "0b2236", "Enamel", 48, 28)
    for scale, thick, h, color in [
        (1, 0.039, 0, GOLD),
        (0.916, 0.016, 0.055, LIGHT),
        (0.785, 0.014, 0.080, ROSE),
    ]:
        a = np.arange(80) * TAU / 80
        v = xyz(
            0.344 * cos(a) * scale * (1 - 0.073 * sin(a)), 0.519 * sin(a) * scale, h - 0.064 * sin(a) ** 2
        )
        g.tube(p + v, thick, color, 10, closed=True)
    a = np.arange(34) * TAU / 34
    g.beads(p + xyz(0.283 * cos(a), 0.437 * sin(a), 0.074 - 0.040 * sin(a) ** 2), 0.02, LIGHT)
    gem(p + Z * 0.107, 0.218, "06b9e4", g.turn(z=pi / 2), 1.55, 16)
    wheel_case([0, -0.176, 0.465], 0.222, 19, LIGHT, g.turn(x=0.42))
    # The ventral escapement is visible between the legs.
    for y, r, z in [(0.48, 0.35, -0.456), (-0.119, 0.218, -0.365), (0.895, 0.157, -0.311)]:
        wheel_case([0, y, z], r, 22, GOLD, g.turn(x=pi))
    g.tube(
        g.spline(
            [
                [-0.39, 0.14, -0.245],
                [-0.22, 0.31, -0.43],
                [0, 0.35, -0.52],
                [0.219, 0.28, -0.445],
                [0.394, 0.131, -0.254],
            ],
            43,
        ),
        0.033,
        LIGHT,
        10,
    )


def abdomen():
    # Hand-turned sections telescope around a curved flexible core.
    path = g.spline(
        [[0, -0.22, 0.094], [0, -0.76, 0.087], [0, -1.33, 0.045], [0, -2.21, -0.125], [0, -2.61, -0.136]], 96
    )
    g.tube(path, np.linspace(0.2, 0.113, len(path)), INK, 32, "Enamel")
    y = -0.341
    for i, (r, h) in enumerate(
        [
            (0.259, 0.322),
            (0.269, 0.334),
            (0.258, 0.330),
            (0.239, 0.314),
            (0.221, 0.29),
            (0.201, 0.269),
            (0.174, 0.238),
            (0.141, 0.207),
            (0.095, 0.193),
        ]
    ):
        p = np.array([0, y - h * 0.5, 0.012 + 0.105 * np.tanh(1.6 * (y + 1.47))])
        a = np.arange(48) * TAU / 48
        t = np.array([0, 0.095, 0.155, 0.27, 0.39, 0.60, 0.82, 0.926, 1.0])[:, None]
        rad = np.array([0.74, 0.86, 0.95, 0.982, 1.0, 0.961, 0.91, 0.83, 0.68])[:, None]

        def section(v, width, a, r=r, h=h):
            shift = -0.092 * cos(a) ** 6
            rho = width * r * (0.977 + 0.023 * cos(8 * a))
            return xyz(rho * sin(a), (-v + 0.5) * h + shift * (v * 0.56 + 0.34), rho * cos(a))

        surface = p + section(t, rad, a)
        colors = [INK, "173852", "102a41", "133049"]
        g.surface("Enamel", surface, colors[i % 4], flip=True, wrap=True)
        for j, c, s in [(1, BRONZE, 0.078), (2, LIGHT, 0.066), (6, GOLD, 0.077), (7, ROSE, 0.061)]:
            g.tube(surface[j], s * r, c, 7, closed=True)
        for side in [-1, 1]:
            crown = p + [0, 0, side * r]
            if i < 7:
                mount = g.turn(y=0.0 if side == 1 else pi)
                gem(
                    crown + mount[:, 2] * 0.012,
                    0.047 if i < 4 else 0.036,
                    ICE if i == 1 else BLUE,
                    mount,
                    1,
                    8,
                )
            for sign in [-1, 1]:
                a = np.linspace(0.06, 1.91, 28) * sign
                v = 0.62 - 0.37 * sin(abs(a))
                stripe = section(v, 0.997, a)
                stripe[:, 2] *= side
                g.tube(p + stripe, 0.044 * r, LIGHT, 7)
        for d in [-1, 1]:
            stud(p + [d * r, 0.002, 0], 0.127 * r, g.turn(y=d * pi / 2))
        y -= 0.938 * h
    tip = p + [0, -0.106, -0.013]
    g.ellipsoid(tip, [0.064, 0.153, 0.073], GOLD, m=20, n=14)
    gem(tip + [0, -0.04, 0.066], 0.037, ICE)


def eye(center, d):
    # A tessellated convex compound eye, bordered in a beaded bezel.
    rot = g.turn(y=0.70 * d, x=-0.16)
    p = np.array(center)
    g.ellipsoid(p, [0.15, 0.189, 0.144], INK, "Enamel", 32, 20, rot)
    for w, h, c in [(0.023, 0.006, BRONZE), (0.012, 0.039, LIGHT)]:
        a = np.arange(52) * TAU / 52
        g.tube(p + xyz(0.149 * cos(a), 0.19 * sin(a), h) @ rot.T, w, c, 8, closed=True)
    rng = np.random.default_rng(4311)
    for j in range(-7, 8):
        for k in range(-8, 9):
            x, y = (j + 0.5 * (k % 2)) * 0.147, k * 0.115
            if x * x + y * y > 0.899:
                continue
            n = np.array([x, y, np.sqrt(1 - x * x - y * y)])
            pos = p + rot @ (n * [0.15, 0.189, 0.144])
            color = g.rgb("12608b") * rng.uniform(0.51, 1.26)
            g.ellipsoid(pos, [0.012, 0.012, 0.007], color, "Crystal", 6, 4, rot @ g.basis(n))


def head():
    p = np.array([0, 1.302, 0.154])
    g.ellipsoid(p, [0.29, 0.274, 0.28], INK, "Enamel", 46, 28)
    for side in [-1, 1]:
        eye([0.189 * side, 1.336, 0.244], side)
        q = g.spline(
            [
                [0.212, 1.092, 0.243],
                [0.166, 1.176, 0.354],
                [0.083, 1.27, 0.424],
                [0.057, 1.4, 0.427],
                [0.117, 1.516, 0.347],
            ],
            46,
        )
        q[:, 0] *= side
        g.tube(q, 0.021, GOLD, 9)
        g.beads(q[4:-3:4] + Z * 0.014, 0.011, LIGHT)
        # Palps and a folded spiral proboscis under the head.
        q = g.spline(
            [[0.076, 1.43, 0.108], [0.114, 1.598, 0.096], [0.089, 1.674, 0.174], [0.023, 1.73, 0.181]], 27
        )
        q[:, 0] *= side
        g.tube(q, np.linspace(0.056, 0.003, len(q)), GOLD, 9)
    a = np.linspace(-1, pi * 4.91, 114)
    r = np.linspace(0.22, 0.016, len(a))
    g.tube(xyz(0, 1.376 + r * cos(a), -0.096 + r * sin(a)), 0.018, ROSE, 9)
    gem([0, 1.322, 0.451], 0.059, "0094ba")
    g.ring([0, 1.507, 0.233], 0.119, 0.022, LIGHT, 32, 7, AXIS)


def antenna(side):
    pts = g.spline(
        [
            [0.112, 1.436, 0.269],
            [0.182, 1.647, 0.325],
            [0.328, 2.078, 0.412],
            [0.55, 2.55, 0.447],
            [0.91, 2.921, 0.384],
            [1.28, 3.102, 0.295],
            [1.552, 3.163, 0.32],
            [1.713, 3.178, 0.415],
        ],
        187,
    )
    pts[:, 0] *= side
    t = np.linspace(0, 1, len(pts))
    radius = 0.009 + 0.019 * (1.0 - t) ** 2 + 0.018 * np.exp(-(((t - 0.89) / 0.085) ** 2))
    g.tube(pts, radius, BRONZE, 12)
    a, b = g.frame(pts)
    thread = (a * cos(8 * pi * t[:, None]) + b * sin(8 * pi * t[:, None])) * radius[:, None]
    g.tube(pts + thread, 0.006, LIGHT, 6)
    g.tube(pts - thread, 0.006, GOLD, 6)
    for i in range(4, len(t) - 5, 6):
        align = g.basis(pts[i + 1] - pts[i - 1])
        g.ring(pts[i], radius[i] * 1.1, 0.0056, LIGHT, 12, 5, align)
    g.ellipsoid(pts[3], 0.069, BRONZE, m=20, n=10)
    tangent = g.unit(pts[-1] - pts[-4])
    rot = g.basis(tangent)
    profile = np.array(
        [
            [0, -0.143],
            [0.031, -0.113],
            [0.036, -0.088],
            [0.039, -0.02],
            [0.048, 0.044],
            [0.035, 0.103],
            [0.013, 0.147],
            [0, 0.158],
        ]
    )
    g.lathe(pts[-1], profile, GOLD, 20, rot)
    g.ring(pts[-1] + tangent * 0.019, 0.043, 0.008, BRONZE, 21, 6, rot)
    g.ellipsoid(pts[-1] + tangent * 0.088, [0.033, 0.033, 0.062], BLUE, "Crystal", 18, 10, rot)


def leg(pivots, side):
    pts = np.array(pivots) * [side, 1, 1]
    for i, (p, q) in enumerate(itertools.pairwise(pts)):
        axis = g.unit(q - p)
        r = [0.071, 0.054, 0.034, 0.022][i]
        rot = g.basis(axis)
        profile = np.array(
            [
                [0.0, 0.0],
                [0.99, 0.01],
                [1.17, 0.09],
                [1.03, 0.16],
                [0.80, 0.21],
                [0.59, 0.69],
                [0.68, 0.79],
                [0.53, 0.95],
                [0.44, 1.0],
                [0.0, 1.0],
            ]
        )
        g.lathe(p, profile * [r, g.norm(q - p)], BRONZE, 16, rot)
        for u, w in [(0.16, 1.0), (0.21, 0.83), (0.72, 0.59)]:
            g.ring(p + (q - p) * u, r * w, r * 0.14, LIGHT, 14, 6, rot)
        for d in [-1, 1]:
            g.tube([p + rot[:, 0] * r * d, q + rot[:, 0] * r * 0.48 * d], 0.13 * r, LIGHT, 6)
        g.ellipsoid(p, r * 1.24, INK, "Enamel", 16, 10)
        stud(p - Z * r, r * 0.67, g.turn(x=pi))
    p = pts[-1]
    delta = g.unit(pts[-1] - pts[-2])
    for d in [-1, 1]:
        q = g.spline(
            [
                p,
                p + delta * 0.064 + Z * 0.016,
                p + delta * 0.123 + Z * 0.005 + [d * 0.033, 0, 0],
                p + delta * 0.161 - Z * 0.027 + [d * 0.028, 0, 0],
            ],
            13,
        )
        g.tube(q, np.linspace(0.022, 0.002, len(q)), GOLD, 7)


def body():
    thorax()
    abdomen()
    head()
    for d in [-1, 1]:
        antenna(d)
        leg(
            [
                [0.19, 0.72, -0.21],
                [0.38, 0.76, -0.31],
                [0.536, 1.05, -0.52],
                [0.294, 1.33, -0.614],
                [0.366, 1.41, -0.63],
            ],
            d,
        )
        leg(
            [
                [0.26, 0.349, -0.152],
                [0.59, 0.272, -0.278],
                [0.948, 0.73, -0.494],
                [1.24, 0.291, -0.732],
                [1.42, 0.163, -0.802],
            ],
            d,
        )
        leg(
            [
                [0.2, -0.071, -0.238],
                [0.43, -0.233, -0.327],
                [0.88, -0.406, -0.487],
                [0.503, -1.246, -0.659],
                [0.619, -1.593, -0.667],
            ],
            d,
        )

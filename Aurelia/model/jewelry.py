"""Tapered wheels, brilliant-cut stones and hand-bent gold wires."""

import geometry as g
import numpy as np
from geometry import BLUE, BRONZE, GOLD, ICE, INK, LIGHT, ROSE, RUBY, TAU, Z, xyz
from numpy import cos, pi, sin

IDENTITY = np.eye(3)


def gem(center, r, color=BLUE, rot=IDENTITY, aspect=1.0, sides=12, setting=True):
    """A step cut under the crown. Facets have separate normals and pavilion colours."""
    c = np.asarray(center)
    sizes = np.array([r * aspect, r, r])

    def world(v):
        return (v * sizes) @ rot.T + c

    t = np.arange(sides) * TAU / sides
    # radius, height, angular stagger
    rings = [
        (0.0, -0.51, 0.0),
        (0.94, -0.12, 0.0),
        (1.0, 0.0, 0.0),
        (0.98, 0.09, 0.0),
        (0.77, 0.35, 0.5),
        (0.52, 0.50, 0.0),
        (0.36, 0.54, 0.5),
    ]
    v = []
    for radius, z, phase in rings:
        a = t + phase * TAU / sides
        v.append(world(xyz(radius * cos(a), radius * sin(a), z)))
    v = np.array(v)
    quads = g.grid(len(v), sides, True)
    tri = quads[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)
    tri = v.reshape(-1, 3)[tri]
    table = np.stack(
        [v[-1], np.roll(v[-1], -1, axis=0), np.broadcast_to(world(np.array([0, 0, 0.54])), (sides, 3))],
        axis=1,
    )
    tri = np.concatenate([tri, table])
    rng = np.random.default_rng(sides + 7)
    base = g.rgb(color)
    facet = rng.uniform(0.36, 1.33, (len(tri), 1))
    tint = rng.uniform(0, 1, (len(tri), 1)) ** 5
    colors = base * facet + np.array([0.73, 0.91, 0.98]) * 0.63 * tint
    colors[-sides:] = base * 0.94
    g.mesh("Diamond", tri, np.arange(tri.size // 3).reshape(-1, 3), np.repeat(colors, 3, axis=0))
    if setting:
        for radius, w, z, metal in [(1.03, 0.103, -0.03, GOLD), (1.19, 0.048, -0.099, LIGHT)]:
            a, b = np.meshgrid(np.arange(40) * TAU / 40, np.linspace(0, TAU, 9))
            rr = radius + w * cos(b)
            g.surface("Metal", world(xyz(rr * cos(a), rr * sin(a), w * sin(b) + z)), metal, wrap=True)
        a = np.arange(6) * TAU / 6
        g.beads(world(xyz(cos(a) * 0.966, sin(a) * 0.966, 0.095)), r * 0.097, LIGHT)


def stud(p, r, rot=IDENTITY, color=LIGHT):
    g.disc(p, r, r * 0.35, BRONZE, 16, rot)
    g.ellipsoid(p + rot[:, 2] * r * 0.24, [r * 0.82, r * 0.82, r * 0.38], color, m=14, n=7, rot=rot)
    g.tube(np.outer([-0.65 * r, 0.65 * r], rot[:, 0]) + p + rot[:, 2] * r * 0.58, r * 0.08, INK, 6)


def gear(p, r, teeth, spokes=6, metal=GOLD, phase=0.0, stone=RUBY, rot=IDENTITY):
    """Annular gear with relieved teeth, an empty web, turned boss and open spokes."""
    p = np.array(p)

    def world(v):
        return p + (v * r) @ rot.T

    # Sections along the gear axis. Flush inner lip, rolled bevel and recessed foot.
    profile = np.array(
        [
            [0.68, -0.088, 0],
            [0.84, -0.088, 1],
            [0.86, -0.069, 1],
            [0.86, 0.019, 1],
            [0.842, 0.044, 1],
            [0.757, 0.044, 0],
            [0.749, 0.026, 0],
            [0.735, 0.025, 0],
            [0.722, 0.043, 0],
            [0.684, 0.043, 0],
            [0.664, 0.02, 0],
            [0.664, -0.075, 0],
            [0.68, -0.088, 0],
        ]
    )
    a = (np.arange(teeth)[:, None] + [0.06, 0.15, 0.215, 0.46, 0.525, 0.61]).reshape(-1) * TAU / teeth + phase
    tooth = np.tile([0, 0.111, 0.135, 0.135, 0.111, 0], teeth)
    radius = profile[:, 0:1] + tooth * np.minimum(1, 24 / teeth) * profile[:, 2:]
    z = profile[:, 1:2]
    v = world(xyz(radius * cos(a), radius * sin(a), z))
    g.surface("Metal", v, metal, wrap=True)
    for angle in phase + np.arange(spokes) * TAU / spokes:
        s = np.array([0.165, 0.22, 0.29, 0.57, 0.64, 0.69])[:, None]
        width = np.array([0.14, 0.091, 0.060, 0.044, 0.066, 0.114])[:, None]
        bevel = [1.0, 0.86, -0.86, -1.0, -1.0, -0.86, 0.86, 1.0]
        h = np.array([0.002, 0.024, 0.024, 0.002, -0.061, -0.073, -0.073, -0.061])
        a = angle + 0.096 * s
        u = width * bevel
        loc = xyz(s * cos(a) - u * sin(a), s * sin(a) + u * cos(a), h)
        g.surface("Metal", world(loc), metal, wrap=True)
    g.lathe(
        p,
        r
        * np.array(
            [
                [0, -0.13],
                [0.22, -0.13],
                [0.255, -0.1],
                [0.255, 0.039],
                [0.225, 0.07],
                [0.185, 0.07],
                [0.17, 0.112],
                [0, 0.112],
            ]
        ),
        metal,
        36,
        rot,
    )
    g.ring(world(np.array([0, 0, 0.091])), r * 0.186, r * 0.021, LIGHT, 28, 6, rot)
    if stone:
        gem(world(np.array([0, 0, 0.136])), r * 0.137, stone, rot, sides=9, setting=False)
    else:
        stud(world(np.array([0, 0, 0.131])), r * 0.117, rot)


def wheel_case(p, r, count, metal=GOLD, rot=IDENTITY):
    p = np.array(p)
    w = rot[:, 2]
    g.disc(p - w * r * 0.18, r * 1.05, r * 0.2, INK, 64, rot, mat="Enamel")
    g.ring(p - w * r * 0.136, r * 1.047, r * 0.042, BRONZE, 72, 8, rot)
    g.ring(p - w * r * 0.04, r * 0.535, r * 0.024, ROSE, 52, 7, rot)
    g.ring(p - w * r * 0.042, r * 0.441, r * 0.012, LIGHT, 48, 6, rot)
    g.ring(p - w * r * 0.091, r * 1.056, r * 0.014, LIGHT, 72, 6, rot)
    gear(p, r, count, 6, metal, phase=0.3, rot=rot)


def curl(wing, controls, width=0.024, color=GOLD, lift=0.078, double=False):
    xy = g.spline(controls, n=12 * (len(controls) - 1))
    x, y = xy.T
    t = np.linspace(0, 1, len(x))
    w = width * (1.0 - 0.67 * t**3 + 0.26 * sin(pi * t))
    p = xyz(x, y, wing.z(x, y) + lift + 0.009 * sin(3 * pi * t))
    g.tube(p, w, color, 8)
    if double:
        tangent = g.unit(np.gradient(p, axis=0))
        g.tube(p + np.cross(tangent, Z) * (w * 1.58)[:, None], w * 0.38, LIGHT, 6)
    g.ellipsoid(p[-1], width * 0.87, LIGHT, m=10, n=6)


def forework(w):
    # A watch plate follows the high arch of the forewing. Each milled recess
    # faces slightly away from its neighbour.
    curl(
        w,
        [
            (0.36, 0.19),
            (0.64, 0.78),
            (1.36, 1.51),
            (2.46, 2.16),
            (3.1, 2.29),
            (3.33, 2.18),
            (3.24, 2.02),
            (3.09, 2.11),
        ],
        0.029,
        LIGHT,
        0.083,
        True,
    )
    curl(
        w,
        [
            (0.44, 0.21),
            (1.22, 0.04),
            (1.9, 0.06),
            (2.67, 0.57),
            (3.12, 0.94),
            (3.5, 0.99),
            (3.67, 0.83),
            (3.44, 0.69),
            (3.35, 0.80),
        ],
        0.027,
        GOLD,
        0.070,
        True,
    )
    curl(
        w,
        [(0.80, 0.31), (1.63, 0.14), (2.19, 0.42), (2.86, 0.47), (3.03, 0.31), (2.9, 0.20), (2.81, 0.30)],
        0.018,
        ROSE,
        0.077,
    )
    curl(
        w,
        [
            (0.78, 0.60),
            (1.04, 1.04),
            (1.71, 1.43),
            (2.54, 1.35),
            (3.09, 1.57),
            (3.26, 1.79),
            (3.12, 1.92),
            (2.98, 1.77),
            (3.08, 1.71),
        ],
        0.027,
        GOLD,
        0.095,
        True,
    )
    curl(
        w,
        [(1.28, 1.32), (1.99, 1.69), (2.38, 1.91), (2.73, 1.92), (2.86, 1.74), (2.73, 1.63), (2.65, 1.76)],
        0.019,
        LIGHT,
        0.090,
    )
    for x, y, h, r, n, m in [
        (1.41, 0.84, 0.342, 0.554, 33, GOLD),
        (0.78, 0.312, 0.354, 0.336, 20, ROSE),
        (2.155, 1.096, 0.300, 0.301, 18, LIGHT),
        (1.924, 0.310, 0.354, 0.225, 15, BRONZE),
    ]:
        slope = np.array([w.z(x + 0.5, y) - w.z(x - 0.5, y), w.z(x, y + 0.5) - w.z(x, y - 0.5)])
        rot = g.basis(np.r_[-slope, 1])
        wheel_case([x, y, h], r, n, m, rot)
    # Crescent of tiny pearls along the lower edge of the largest bezel.
    a = np.linspace(-1.86, -0.66, 13)
    g.beads(xyz(1.41 + 0.613 * cos(a), 0.84 + 0.613 * sin(a), 0.328), 0.018, LIGHT)
    # Articulated bridge between the pivots.
    p = g.spline(
        [
            [0.32, 0.52, 0.41],
            [0.58, 0.57, 0.42],
            [0.78, 0.49, 0.416],
            [0.968, 0.34, 0.412],
            [1.13, 0.341, 0.399],
            [1.44, 0.55, 0.397],
        ],
        36,
    )
    g.tube(p, 0.038, BRONZE, 10)
    g.tube(p + [0, 0, 0.024], 0.023, LIGHT, 8)
    stud(p[1] + Z * 0.034, 0.064)
    stud(p[-1] + Z * 0.02, 0.053)
    # Small cabochons set into the plated veins.
    for x, y, r in [(2.48, 1.747, 0.102), (2.91, 0.87, 0.070), (1.234, 0.15, 0.070)]:
        gem([x, y, w.z(x, y) + 0.112], r, ICE)
    # Fine reed inlay and graduated pearl wire at the leading edge.
    u = np.linspace(0.45, 0.974, 51)
    g.beads(w.point(u, 0.245, 0.028), 0.008 + 0.013 * sin(np.linspace(0, pi, len(u))), LIGHT)


def hindwork(w):
    curl(
        w,
        [
            (0.36, 0.024),
            (0.565, -0.55),
            (0.77, -1.18),
            (1.48, -1.57),
            (2.42, -2.01),
            (2.69, -2.22),
            (2.64, -2.35),
            (2.50, -2.23),
        ],
        0.027,
        LIGHT,
        0.087,
        True,
    )
    curl(
        w,
        [
            (0.67, -0.28),
            (1.33, -0.83),
            (1.9, -0.925),
            (2.62, -0.99),
            (3.11, -1.42),
            (3.38, -1.44),
            (3.4, -1.29),
            (3.26, -1.25),
        ],
        0.025,
        GOLD,
        0.082,
        True,
    )
    curl(
        w,
        [
            (0.48, -0.41),
            (0.45, -0.92),
            (0.73, -1.34),
            (1.23, -1.79),
            (1.29, -2.02),
            (1.18, -2.07),
            (1.09, -1.95),
        ],
        0.018,
        ROSE,
        0.078,
    )
    curl(
        w,
        [
            (1.48, -1.04),
            (2.14, -1.025),
            (2.70, -1.41),
            (2.98, -1.92),
            (3.39, -2.1),
            (3.47, -2.0),
            (3.35, -1.94),
        ],
        0.022,
        LIGHT,
        0.092,
    )
    curl(
        w,
        [
            (0.78, -1.04),
            (1.44, -1.05),
            (1.76, -1.57),
            (1.786, -1.94),
            (1.62, -2.06),
            (1.51, -1.93),
            (1.62, -1.85),
        ],
        0.018,
        GOLD,
        0.092,
    )
    rot = g.basis([-0.09, -0.06, 1])
    wheel_case([1.057, -0.797, 0.104], 0.409, 27, GOLD, rot)
    wheel_case([1.49, -1.21, 0.099], 0.238, 16, ROSE, rot)
    # Peacock eye. Two twisted wires enclose an oval, faceted lagoon sapphire.
    p = np.array([2.237, -1.58, 0.116])
    rot = g.basis([-0.103, -0.082, 1]) @ g.turn(z=-0.79)
    g.ellipsoid(p, [0.545, 0.381, 0.094], "06122d", "Enamel", 52, 16, rot)
    for rx, ry, d, r, color in [
        (0.546, 0.389, 0.02, 0.044, BRONZE),
        (0.562, 0.407, 0.042, 0.015, LIGHT),
        (0.463, 0.311, 0.071, 0.021, GOLD),
        (0.387, 0.256, 0.089, 0.014, LIGHT),
    ]:
        t = np.arange(76) * TAU / 76
        g.tube(p + xyz(rx * cos(t), ry * sin(t), d) @ rot.T, r, color, 8, closed=True)
    t = np.arange(32) * TAU / 32
    g.beads(p + xyz(0.503 * cos(t), 0.349 * sin(t), 0.074) @ rot.T, 0.021, LIGHT)
    gem(p + rot[:, 2] * 0.135, 0.223, "039ae2", rot, 1.51, 16)
    for side in [-1, 1]:
        for v in [0.26, 0.46, 0.61]:
            q = p + (rot @ [side * 0.76 * v, 0.33 + 0.15 * cos(v * 2.4), 0.0])
            g.ellipsoid(q, [0.024, 0.039, 0.021], LIGHT, m=10, n=6, rot=rot)


def backing(w):
    """Chased underside of the movement with small recessed retaining screws."""
    centers = (
        [(1.41, 0.84, 0.533), (0.78, 0.312, 0.271), (2.155, 1.096, 0.274)]
        if w.front
        else [(1.057, -0.797, 0.365), (2.237, -1.58, 0.364)]
    )
    for x, y, r in centers:
        slope = np.array([w.z(x + 0.5, y) - w.z(x - 0.5, y), w.z(x, y + 0.5) - w.z(x, y - 0.5)])
        rot = g.basis(np.r_[slope, -1])
        axis = rot[:, 2]
        p = np.array([x, y, w.z(x, y) - 0.078])
        g.disc(p, r, 0.094, INK, 52, rot, "Enamel")
        p = p + 0.046 * axis
        for scale, width, c in [
            (1.0, 0.045, BRONZE),
            (0.90, 0.027, LIGHT),
            (0.71, 0.044, ROSE),
            (0.34, 0.027, LIGHT),
        ]:
            g.ring(p, r * scale, r * width, c, 56, 7, rot)
        t = np.arange(128) * TAU / 128
        for phase in [0, pi]:
            rho = 0.526 + 0.15 * cos(t * 8 + phase)
            path = p + (xyz(rho * cos(t), rho * sin(t), 0.040 + 0.024 * sin(t * 8 + phase)) * r) @ rot.T
            g.tube(path, r * 0.028, GOLD, 6, closed=True)
        t = np.arange(24) * TAU / 24
        g.beads(p + (xyz(0.817 * cos(t), 0.817 * sin(t), 0.021) * r) @ rot.T, r * 0.029, LIGHT)
        stud(p + axis * 0.025, r * 0.241, rot)
    v = np.linspace(0, 10, 321)
    g.tube(w.point(0.970, v, -0.029), 0.009, LIGHT, 7)
    g.tube(w.point(0.790 + 0.027 * sin(v * pi) ** 2, v, -0.031), 0.012, GOLD, 7)
    for i in range(10):
        a = np.linspace(-0.48, 0.48, 31)
        u = 0.916 + 0.033 * cos(a * TAU)
        g.tube(w.point(u, i + 0.5 + a, -0.033), 0.007, LIGHT, 6)
        p = w.point(0.974, i + 0.5, -0.035)
        g.ellipsoid(p, 0.032, GOLD, m=11, n=7)

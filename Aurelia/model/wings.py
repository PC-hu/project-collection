"""Bezier vanes, imbricated lamellae, ribbing and the goldwork along the margins."""

import geometry as g
import numpy as np
from geometry import BRONZE, GOLD, INK, LIGHT, xyz
from numpy import cos, pi, sin
from scipy.interpolate import CubicSpline

# Each row defines a cubic meridian from the shoulder to the scalloped rim.
FORE = np.array(
    [
        [1.94, 2.45, 4.64, 3.85, 6.03, 3.50],
        [1.85, 2.28, 4.46, 3.45, 6.08, 3.07],
        [2.05, 2.3, 3.90, 2.75, 5.75, 2.34],
        [1.92, 1.95, 3.84, 2.36, 5.52, 1.65],
        [1.95, 1.82, 3.6, 1.80, 5.10, 0.98],
        [1.75, 1.48, 3.4, 1.34, 4.75, 0.38],
        [1.56, 1.1, 3.5, 0.88, 4.28, -0.16],
        [1.58, 0.78, 2.98, 0.41, 3.77, -0.50],
        [1.5, 0.49, 2.56, 0.01, 3.18, -0.74],
        [1.17, 0.24, 2.11, -0.17, 2.51, -0.79],
        [0.84, 0.12, 1.45, -0.41, 1.88, -0.66],
    ]
)
HIND = np.array(
    [
        [1.56, 0.58, 3.61, 0.67, 4.22, 0.17],
        [1.72, 0.15, 3.63, 0.14, 4.31, -0.50],
        [1.83, -0.10, 3.76, -0.63, 4.24, -1.13],
        [1.78, -0.28, 3.59, -0.93, 4.04, -1.77],
        [1.6, -0.45, 3.35, -1.35, 3.75, -2.25],
        [1.5, -0.53, 2.86, -1.65, 3.24, -2.57],
        [1.05, -0.59, 2.20, -1.85, 2.53, -2.85],
        [0.82, -0.56, 1.61, -1.95, 1.96, -2.89],
        [0.67, -0.74, 1.02, -1.89, 1.37, -2.64],
        [0.40, -0.74, 0.57, -1.64, 0.81, -2.25],
        [0.14, -0.69, 0.21, -1.40, 0.41, -1.85],
    ]
)


class Wing:
    def __init__(self, front):
        self.front = front
        self.start = np.array([0.23, 0.37 if front else 0.13])
        self.curve = CubicSpline(np.arange(11), FORE if front else HIND, bc_type="natural")
        self.scallop = CubicSpline(
            np.arange(11),
            (
                [-0.01, 0.02, 0.06, 0.09, 0.1, 0.1, 0.1, 0.09, 0.07, 0.07, 0.04]
                if front
                else [0.02, 0.055, 0.08, 0.105, 0.12, 0.11, 0.10, 0.10, 0.095, 0.06, 0.045]
            ),
        )

    def point(self, u, v, lift=0):
        u, v = np.broadcast_arrays(u, v)
        a, b, c, d, e, f = np.moveaxis(self.curve(v), -1, 0)
        s = 1 - u
        # The span of each bay has a slight transverse vault.
        sin2 = sin(v * pi) ** 2
        lip = self.scallop(v) * sin2
        if self.front:
            lip -= 0.05 * np.exp(-(((v - 0.48) / 0.37) ** 2))
            e -= 0.050 * np.exp(-((v / 0.19) ** 2))
            f -= 0.02 * np.exp(-((v / 0.19) ** 2))
        else:
            # Sweep the fifth hind rib out into a swallowtail.
            tail = np.exp(-(((v - 5.0) / 0.29) ** 2))
            f -= tail * 1.19
            e += tail * 0.65
            c -= 0.06 * tail
            d -= 0.18 * tail
        phase = np.arctan2(f - self.start[1], e - self.start[0])
        x = s**3 * self.start[0] + 3 * s * s * u * a + 3 * s * u * u * c + u**3 * (e - lip * cos(phase))
        y = s**3 * self.start[1] + 3 * s * s * u * b + 3 * s * u * u * d + u**3 * (f - lip * sin(phase))
        h = self.z(x, y) + (0.034 * u + 0.008) * sin2 * u + lift
        return xyz(x, y, h)

    def z(self, x, y):
        if self.front:
            return 0.12 + 0.048 * x + 0.053 * y**2 + 0.055 * x * cos(y * 1.8 + x * 0.64) - 0.036 * y
        return -0.125 + 0.04 * x + 0.041 * y**2 + 0.05 * x * cos(1.3 * y + 0.38 * x) + 0.075 * y

    def colors(self, u, v):
        """A bright band of structural colour, broken up by the dark ribs."""
        u, v = np.broadcast_arrays(u, v)
        lobe = sin(pi * v) ** 2
        z = v % 1 - 0.5
        if self.front:
            edge = 0.705 + 0.11 * np.sin(v * 0.45 - 0.8) + 0.038 * lobe
            gradient = 0.6 * u + 0.28 * cos(v * 0.56 - 2.7) + 0.1 * sin(3 * v + 2 * u)
            tone = ["112337", "0c388b", "1067ce", "089ee7", "20dfed", "9af8ff"]
        else:
            edge = 0.77 + 0.05 * cos(v * 0.73) + 0.050 * lobe - 0.14 * np.exp(-(((v - 5) / 0.5) ** 2))
            gradient = 0.55 * u + 0.25 * cos(v * 0.84 - 2.7) + 0.14 * sin(v * 2.1)
            tone = ["0c224e", "11369a", "1551dc", "038fdf", "17d9eb", "80f5ef"]
        gradient += 0.13 * lobe - 0.28 * np.exp(-(((u - 0.18) / 0.13) ** 2))
        gradient += 0.05 * sin(22 * v + 2 * u) + 0.035 * cos(v * 7.0) + 0.05 * cos(u * 29 + v * 4)
        grad = np.clip(gradient, 0, 1)

        def blend(col, c, t):
            t = np.clip(t, 0, 1)[..., None]
            return col * (1 - t) + t * g.rgb(c)

        col = np.stack(
            [np.interp(grad, [0, 0.18, 0.39, 0.57, 0.81, 1], c) for c in np.array(list(map(g.rgb, tone))).T],
            -1,
        )
        shadow = 1 - 0.72 * np.exp(-lobe * 8.0)
        col *= (shadow * (0.54 + 0.46 * np.clip((edge - u) * 8, 0, 1)))[..., None]
        col = blend(col, "091125", (u - edge + 0.04) * 13.0)
        # Pearl, amber and aquamarine ocelli in the velvet border.
        if self.front:
            mid = 0.824 + 0.052 * np.sin(v * 0.53 - 0.64)
            spot = ((u - mid) / (0.029 + 0.011 * cos(v * 0.69))) ** 2 + (z / 0.32) ** 2
            col = blend(col, "86d4fd", (1.0 - spot) * 2.4)
            col = blend(col, "f8ebd1", (0.52 - spot) * 2.5)
        else:
            mid = 0.86 - 0.02 * sin(v)
            spot = ((u - mid) / 0.044) ** 2 + (z / 0.31) ** 2
            col = blend(col, "ed8626", (1.0 - spot) * 2.4)
            col = blend(col, "ffde83", (0.68 - spot) * 3.0)
            col = blend(col, "0b1629", (0.38 - spot) * 6.0)
        # Dark guard stripe and a final blue glint just inside each scallop.
        col = blend(col, "1169bb", np.exp(-(((u - 0.95) / 0.014) ** 2)) * lobe)
        return col

    def skin(self):
        u, v = np.mgrid[0.012:1:76j, 0:10:211j]
        g.surface("Satin", self.point(u, v), self.colors(u, v) * 0.56)
        g.surface("Satin", self.point(u, v, -0.029), self.colors(u, v) * 0.86, True)
        for a, b in [
            (np.ones(321), np.linspace(10, 0, 321)),
            (np.linspace(0, 1, 81), np.zeros(81)),
            (np.linspace(1, 0, 81), np.full(81, 10)),
        ]:
            p = self.point(a, b)
            g.surface("Metal", np.stack([p, p - [0, 0, 0.029]]), BRONZE)

    def scales(self, seed):
        rng = np.random.default_rng(seed)
        # A shingle has a narrow insertion, a raised keel and a fluted free edge.
        s, b = np.mgrid[0:1:5j, -1:1:4j]
        prof = np.array([0.46, 0.82, 0.99, 1.0, 0.85])[:, None]
        length = (-0.46 + 1.54 * s - 0.17 * (s**4) * (b**2)).ravel()
        width = (0.55 * b * prof).ravel()
        crest = (0.004 + 0.014 * s + 0.004 * (1 - b**2) * prof).ravel()
        tint = (0.66 + 0.38 * s + 0.1 * (1 - b**2) * prof).ravel()
        strips = []
        for i in range(10):
            p = self.point(np.linspace(0.12, 0.999, 200), i + 0.5)
            count = int(g.norm(np.diff(p, axis=0)).sum() / 0.043)
            for j in range(count):
                u = 0.12 + (j + 0.5) * 0.867 / count
                a = self.point(u, np.linspace(i, i + 1, 28))
                # Project off the slope, so a sheared cell gets no extra scales.
                axis = g.unit(p[min(199, int(j * 199 / count) + 1)] - p[int(j * 199 / count)])
                w = np.sum(g.norm(np.cross(np.diff(a, axis=0), axis)))
                m = max(1, round(w / 0.042))
                v = i + (np.arange(m) + 0.5 + 0.18 * (-1) ** j) / m
                strips.append(xyz(u, v, 0.867 / count))
        u, v, du = np.concatenate(strips).T
        # The spacing changes on every row, including at the tail.
        _, idx, counts = np.unique(np.round(u, 8) + 2 * np.floor(v), return_inverse=True, return_counts=True)
        dv = 1 / counts[idx]
        u += du * rng.uniform(-0.09, 0.09, len(u))
        v += dv * rng.uniform(-0.05, 0.05, len(v))
        x = u[:, None] + du[:, None] * length
        y = v[:, None] + dv[:, None] * width
        p = self.point(np.minimum(x, 0.998), np.clip(y, 0, 10), crest)
        base = self.colors(u + rng.normal(0, 0.008, len(u)), v)
        base *= rng.uniform(0.77, 1.20, (len(base), 1)) * rng.uniform(0.962, 1.04, base.shape)
        colors = base[:, None] * tint[None, :, None]
        # Sample the markings across each free edge in the outer bays.
        border = u > 0.7
        smooth = self.colors(x[border], y[border]) * tint[None, :, None]
        colors[border] = 0.84 * smooth + 0.16 * colors[border]
        f = g.grid(5, 4)[None] + (20 * np.arange(len(u)))[:, None, None]
        g.mesh("Scales", p, f.reshape(-1, 4), colors)
        return len(p)

    def metalwork(self):
        # Twin rolled gold wires and an inner enamel band follow both wing edges.
        for t in [0, 10]:
            u = np.linspace(0.025, 1, 108)
            p = self.point(u, t)
            g.tube(p, 0.045 - 0.018 * u, BRONZE, 10)
            g.tube(p + [0, 0, 0.023], 0.036 - 0.017 * u, LIGHT, 9)
            g.tube(self.point(u, t + (0.124 if t == 0 else -0.085), 0.030), 0.009, GOLD, 6)
        v = np.linspace(0, 10, 341)
        g.tube(self.point(1, v, -0.007), 0.031, BRONZE, 9)
        g.tube(self.point(1, v, 0.009), 0.021, LIGHT, 8)
        g.tube(self.point(0.975, v, 0.021), 0.011, GOLD, 7)
        for i in range(1, 10):
            u = np.linspace(0.055, 1, 62)
            r = 0.016 + 0.028 * (1 - u) ** 1.6
            g.tube(self.point(u, i, 0.014), r, INK, 8, "Metal")
            g.tube(self.point(u, i, 0.011 + r), 0.0075 + 0.012 * (1 - u), GOLD, 7)
            g.tube(self.point(u, i, -0.031), 0.012, BRONZE, 6)
            # Rivets, knotwork and the tapered inset running into the rib.
            g.ellipsoid(self.point(0.976, i, 0.042), [0.038, 0.038, 0.027], LIGHT, m=10, n=6)
            t = np.linspace(0, 1, 26)
            for side in [-1, 1]:
                u = 0.81 + t * 0.16
                v = i + side * (sin(pi * t) ** 1.33 * 0.106)
                g.tube(self.point(u, v, 0.030), 0.009 * (1 - 0.44 * t), GOLD, 6)
        for i in range(10):
            s = np.linspace(0.02, 0.98, 30)
            v = i + s
            u = 0.955 - 0.028 * sin(pi * s)
            g.tube(self.point(u, v, 0.025), 0.0075, LIGHT, 6)
            t = i + np.linspace(0.25, 0.75, 5)
            g.beads(self.point(0.954, t, 0.028), [0.010, 0.014, 0.023, 0.014, 0.010], LIGHT)
            # The gilt edge of each cell forks into a pair of secondary veins.
            for side in [-1, 1]:
                u = np.linspace(0.39, 0.79, 32)
                v = i + 0.5 + side * (0.492 - 0.236 * ((u - 0.39) / 0.4) ** 1.35)
                g.tube(self.point(u, v, 0.019), 0.012 * (0.9 - (u - 0.39) * 1.65), BRONZE, 5)

    def build(self, seed):
        self.skin()
        count = self.scales(seed)
        self.metalwork()
        return count

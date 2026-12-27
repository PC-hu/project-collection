"""Sculpted linen with gathered pleats, folded hems and a single shoulder sash."""

import numpy as np
from scipy.interpolate import CubicSpline

from mesh import TAU, sphere, spline, surface, tube, unit


def pleat(phase):
    return np.sin(phase + 0.56 * np.sin(phase - 0.9)) + 0.26 * np.cos(phase * 2.03 + 0.4)


def cloth(p, flip=False, hems=()):
    surface("Linen", p, "fff6e3", flip)
    for edge in hems:
        tube("Hem", edge, 0.022, "fff4dc", 8)


def sash():
    # Left and right selvages, from the covered hip over the left shoulder.
    inner = [
        [-1.51, 6.05, 1.12],
        [-0.86, 6.58, 1.49],
        [-0.36, 7.1, 1.68],
        [0.26, 7.73, 1.93],
        [0.61, 8.29, 2.14],
        [0.99, 9, 2.18],
        [1.197, 9.68, 2.03],
        [1.13, 10.19, 1.73],
        [1.02, 10.42, 1.26],
        [0.9, 10.44, 0.85],
        [0.70, 10.19, 0.32],
        [0.45, 9.66, 0.079],
        [0.21, 8.96, -0.037],
        [-0.13, 8.29, -0.22],
        [-0.56, 7.60, -0.37],
        [-0.87, 6.93, -0.53],
        [-1.35, 6.3, -0.54],
    ]
    outer = [
        [1, 5.74, 1.04],
        [1.37, 6.35, 1.12],
        [1.38, 6.97, 1.24],
        [1.52, 7.65, 1.54],
        [1.70, 8.21, 1.86],
        [1.95, 8.89, 2.13],
        [2.12, 9.47, 2.11],
        [2.20, 9.98, 1.76],
        [2.18, 10.23, 1.29],
        [2.08, 10.21, 0.86],
        [1.92, 9.96, 0.46],
        [1.87, 9.52, 0.24],
        [1.65, 8.85, 0.085],
        [1.34, 8.17, -0.07],
        [1.22, 7.49, -0.24],
        [1.14, 6.82, -0.48],
        [1.25, 6.12, -0.66],
    ]
    t = np.linspace(0, 1, 121)
    u = np.linspace(0, 1, 65)
    a, b = spline(inner, t), spline(outer, t)
    p = a[:, None] + (b - a)[:, None] * u[None, :, None]
    n = unit(np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0)))
    u, t = np.meshgrid(u, t)
    phase = 5.5 * u + 1.21 * t + 0.14 * np.sin(t * 11 + u * 4) + 0.092 * np.sin(t * 16 + u * 8)
    folds = (
        0.056 * pleat(phase * TAU) + 0.022 * np.sin(17 * u + 6 * t) + 0.014 * pleat(phase * TAU * 2.15)
    )
    depth = (
        0.045
        + 0.154 * np.exp(-(((t - 0.69) / 0.13) ** 2))
        + 0.13 * np.exp(-(((t - 0.39) / 0.06) ** 2))
        + folds * 0.80
        + np.sin(u * np.pi) * (0.079 + 0.092 * (np.cos(t * TAU) ** 2))
    )
    p += n * depth[..., None]
    cloth(p, hems=[p[:, 0], p[:, -1]])


def skirt(side):
    right = side < 0
    # Rings go over the thigh, down its outside, under the seat and into the lap.
    # Wider, lower inside hems fall between the knees.
    if right:
        rim = [
            [1.57, 7.86, 1.95],
            [2.14, 7.63, 2.05],
            [2.419, 7.11, 2.27],
            [2.24, 6.37, 2.44],
            [2.14, 5.59, 2.48],
            [1.94, 4.86, 2.53],
            [1.58, 4.71, 2.65],
            [1.09, 4.76, 2.64],
            [0.75, 5.03, 2.81],
            [0.59, 5.76, 2.76],
            [0.64, 6.55, 2.59],
            [0.84, 7.44, 2.21],
        ]
        mid = [
            [1.2, 7.77, 1.03],
            [1.92, 7.23, 1.13],
            [2.29, 6.65, 1.17],
            [2.18, 6.07, 1.25],
            [2.18, 5.47, 1.38],
            [1.97, 4.84, 1.48],
            [1.49, 4.59, 1.54],
            [0.78, 4.6, 1.52],
            [0.24, 4.67, 1.74],
            [-0.12, 5.38, 1.94],
            [-0.11, 6.21, 1.98],
            [0.45, 7.06, 1.49],
        ]
    else:
        rim = [
            [1.92, 7.01, 2.27],
            [2.5, 6.8, 2.35],
            [2.71, 6.24, 2.52],
            [2.57, 5.64, 2.69],
            [2.34, 5.17, 2.78],
            [1.99, 4.79, 2.76],
            [1.57, 4.69, 2.79],
            [1.17, 4.72, 2.78],
            [0.77, 4.9, 2.91],
            [0.64, 5.59, 2.83],
            [0.87, 6.42, 2.52],
            [1.27, 6.91, 2.29],
        ]
        mid = [
            [1.41, 7.19, 1.19],
            [2.08, 6.78, 1.32],
            [2.35, 6.29, 1.41],
            [2.34, 5.74, 1.51],
            [2.14, 5.21, 1.62],
            [1.88, 4.8, 1.73],
            [1.36, 4.62, 1.78],
            [0.72, 4.62, 1.91],
            [0.13, 4.76, 1.89],
            [-0.08, 5.28, 1.87],
            [0.12, 6.03, 1.81],
            [0.63, 6.79, 1.45],
        ]
    hip = [
        [0.95, 6.92, 0.38],
        [1.62, 6.52, 0.27],
        [1.95, 6.14, 0.27],
        [2.13, 5.64, 0.27],
        [2.11, 5.12, 0.29],
        [1.75, 4.7, 0.27],
        [1.23, 4.59, 0.33],
        [0.57, 4.63, 0.47],
        [0.11, 4.73, 0.7],
        [-0.11, 5.4, 0.98],
        [-0.12, 6.17, 1.23],
        [0.34, 6.62, 0.74],
    ]
    back = [
        [0.81, 6.55, -0.6],
        [1.29, 6.35, -0.63],
        [1.61, 5.95, -0.59],
        [1.73, 5.47, -0.55],
        [1.61, 5.04, -0.61],
        [1.36, 4.8, -0.72],
        [0.94, 4.71, -0.78],
        [0.33, 4.74, -0.88],
        [-0.16, 4.96, -0.84],
        [-0.29, 5.36, -0.88],
        [-0.36, 5.9, -0.92],
        [0.14, 6.36, -0.87],
    ]
    t, u = np.linspace(0, 1, 81), np.linspace(0, 1, 93)

    def ring(v):
        return CubicSpline(np.linspace(0, 1, 13), v + v[:1], bc_type="periodic")(u)

    p = spline([ring(back), ring(hip), ring(mid), ring(rim)], t)
    n = unit(np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)))
    u, t = np.meshgrid(u, t)
    phase = (
        t * 9
        + 0.61 * np.sin(u * TAU + 0.87 * t)
        + 0.42 * np.sin(u * TAU * 2 + 4 * t)
        + 0.14 * np.cos(u * TAU * 3 + 6 * t)
    )
    depth = (
        0.064 * pleat(phase * TAU)
        + 0.033 * pleat(phase * TAU * 1.72 + 2 * u)
        + 0.013 * np.sin(phase * TAU * 2.83)
        + 0.055 * np.sin(t * 25 + np.cos(TAU * u) * 3)
    )
    p += n * (0.07 + depth * (0.73 - 0.21 * np.cos(TAU * u)))[..., None]
    p[..., 0] *= side
    # Roll the cloth under at the leg opening.
    lip = p[-1] - (n[-1] * [side, 1, 1]) * 0.096
    tucked = lip.copy()
    tucked[:, 0] = 0.82 * lip[:, 0] + 0.18 * side * 1.55
    tucked[:, 1] += ((6.93 if right else 6.13) - lip[:, 1]) * 0.18
    tucked[:, 2] -= 0.41
    p = np.concatenate((p, lip[None, :, :], tucked[None, :, :]))
    cloth(p, flip=side > 0, hems=[p[-3]])


def drapery():
    sphere("Linen", [0, 5.6, 0.26], [1.86, 1.02, 1.36], "e5d6bf", n=24, m=40)
    for s in [-1, 1]:
        skirt(s)
    # Central cascade joining the two legs.
    u, t = np.meshgrid(np.linspace(0, 1, 59), np.linspace(0, 1, 74))
    edge_a = spline(
        [
            [-0.96, 7.23, 1.3],
            [-0.74, 6.89, 2.11],
            [-0.83, 6.28, 2.59],
            [-0.82, 5.41, 2.8],
            [-1.02, 4.8, 2.68],
        ],
        t[:, 0],
    )
    edge_b = spline(
        [
            [1.21, 6.79, 1.48],
            [1.13, 6.83, 2.1],
            [0.98, 6.16, 2.52],
            [0.94, 5.35, 2.69],
            [1.03, 4.82, 2.53],
        ],
        t[:, 0],
    )
    p = edge_a[:, None] + (edge_b - edge_a)[:, None] * u[..., None]
    p[..., 1] -= (0.31 + 0.16 * np.sin(t * 5)) * np.sin(u * np.pi)
    phase = u * 6.6 + 0.49 * np.sin(4 * t + u * 4) + 0.17 * np.sin(6 * t - 13 * u)
    p[..., 2] += (
        0.092 * pleat(phase * TAU) + 0.036 * pleat(phase * TAU * 1.91) + 0.09 * np.sin(t * np.pi)
    )
    cloth(p, True, [p[:, -1], p[:, 0]])
    sash()
    # Gathers across the lower back run from the waist to the top course of stone.
    u, t = np.meshgrid(np.linspace(-1, 1, 129), np.linspace(0, 1, 57))
    x = (1.61 + 0.30 * np.sin(np.pi * t)) * u
    y = 4.55 + 2.23 * t + 0.24 * u * t - 0.18 * np.cos(np.pi * u) * np.sin(np.pi * t)
    z = (
        -0.51
        - 0.78 * np.sin(2.75 * t)
        + 0.65 * u * u
        + 0.045 * pleat(12 * u + 27 * t + 4 * np.cos(3 * u))
        + 0.033 * pleat(18 * u - 28 * t + 0.7 * np.cos(5 * u))
    )
    p = np.stack([x, y, z], -1)
    cloth(p, True, [p[-1]])

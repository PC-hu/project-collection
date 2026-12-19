import numpy as np
from scipy import signal
from scipy.io import wavfile

rng = np.random.default_rng(1428)
sr = 48000
N = 7 * sr
t = np.arange(N) / sr
tau = np.pi * 2


def hz(n):
    return 440 * 2 ** ((n - 69) / 12)


def smooth(a, b, t=t):
    x = np.clip((t - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def curve(start, peak, fall, end):
    return smooth(start, peak) * smooth(end, fall)


def pulse(center, duration):
    return np.exp(-(((t - center) / duration) ** 2))


def filt(x, cutoff, kind="lowpass", order=2):
    return signal.sosfilt(
        signal.butter(order, cutoff, kind, fs=sr, output="sos"), x, axis=0
    )


def colored(lo, hi):
    q = filt(rng.normal(size=N), [lo, hi], "bandpass", 3)
    return q / (np.std(q) + 1e-15)


def pan(x, a):
    x = np.broadcast_to(x, (N,))
    return np.column_stack([np.sqrt((1 - a) * 0.5) * x, np.sqrt((1 + a) * 0.5) * x])


def osc(f):
    return tau * np.cumsum(np.broadcast_to(f, (N,))) / sr


def sine(x):
    return np.sin(x * tau)


def shift(x, t):
    n = int(t * sr)
    return np.concatenate([np.zeros_like(x[:n]), x[:-n]], 0)


def hall(seconds, pre=0.03):
    n = int((seconds + 0.3) * sr)
    q = np.arange(n) / sr
    ret = []
    for i in range(2):
        ir = (
            rng.normal(size=n)
            * np.exp(-q * 6.91 / seconds)
            * smooth(pre, pre + 0.043, q)
        )
        ir = filt(ir, 4700)
        ir /= np.linalg.norm(ir)
        for j in range(12):
            nt = int(sr * (pre + rng.uniform(0.006, 0.153)))
            ir[nt] += (
                rng.choice([-1, 1]) * rng.uniform(0.05, 0.23) * np.exp(-nt / sr * 5)
            )
        ret.append(ir)
    return np.array(ret).T


def wet(stereo, ir):
    return np.stack(
        [signal.fftconvolve(stereo[:, k], ir[:, k])[:N] for k in [0, 1]], axis=-1
    )


music = np.zeros((N, 2))
keys = np.zeros_like(music)
effects = np.zeros_like(music)
uni = rng.uniform


# Quiet, bowed chords. Each desk has a slightly different vibrato and entrance.
def desk(note, gain, beg, rise, hold, end, width=0.84, brass=False):
    global music
    mix = np.zeros((N, 2))
    f = hz(note)
    for j in range(5):
        delay = uni(0, 0.145)
        env = curve(beg + delay, rise + delay, hold + delay, end + delay)
        vibr = uni(0.7, 1.1)
        ph = f * t * (1 + (j - 2) * 0.00154 + uni(-0.00054, 0.00054))
        ph += vibr * (
            0.041 * sine(t * uni(4.21, 5.38) + uni(0, 1))
            + 0.093 * sine(t * uni(0.36, 0.65) + uni(0, 1))
        ) + uni(0, 1)
        wave = np.zeros(N)
        for k in range(1, 10):
            g = (
                1 / k**1.43
                if not brass
                else [1, 0.76, 0.46, 0.29, 0.15, 0.103, 0.046, 0.022, 0.01][k - 1]
            )
            g *= np.exp(-((k * f / (1970 if brass else 2980)) ** 1.25))
            if k > 1:
                g = g * (0.41 + 0.57 * env)
            wave += g * sine(k * ph + uni(0, 0.23))
        wave *= (
            1
            + 0.083 * sine(t * uni(2, 4) + uni(-1, 1))
            + 0.118 * sine(t * uni(0.37, 0.58) + uni(0, 1))
        )
        mix += pan(wave * env, ((j - 2) * 0.39 + uni(-0.14, 0.14)) * width)
    music += mix * gain / np.sqrt(5)


def bass(note, gain, beg, pk, off, end):
    global music
    f = hz(note)
    q = f * t + uni(0, 1)
    y = (
        sine(q)
        + 0.42 * sine(q * 2 + 0.025)
        + 0.21 * sine(q * 3 + 0.06)
        + 0.10 * sine(q * 4 + 0.13)
    )
    y += 0.27 * sine(q * 2.006 + 0.06 * sine(t * 1.03))
    music += pan(y * gain * curve(beg, pk, off, end), 0)


def key(on, note, gain, w=1.0, loc=0):
    global keys
    u = np.maximum(t - on, 0)
    f = hz(note)
    att = 1 - np.exp(-u * 75)
    env = att * np.exp(-u / (w * 1.23))
    ph = u * f + 0.002 * sine(u * 3.2)
    y = (
        sine(ph) + 0.28 * sine(ph * 1.0012 + 0.15) + 0.38 * sine(ph * 0.5 + 0.03)
    ) * env
    for k, g in zip(
        (2.002, 3.006, 4.012, 5.059, 6.79), (0.245, 0.072, 0.041, 0.019, 0.018)
    ):
        y += g * sine(ph * k + uni(0.03, 0.24)) * att * np.exp(-u * k / (1.86 * w))
    keys += pan(y * gain, loc)


# E minor, C major ninth, G add nine
for n, g in [
    (47, 0.041),
    (52, 0.065),
    (59, 0.041),
    (64, 0.039),
    (66, 0.029),
    (71, 0.017),
]:
    desk(n, g, -0.82, 0.64, 1.12, 2.14)
bass(28, 0.127, -0.25, 0.37, 1.16, 1.68)
for n, g in [
    (43, 0.064),
    (48, 0.06),
    (52, 0.056),
    (55, 0.047),
    (59, 0.049),
    (62, 0.034),
    (64, 0.031),
    (71, 0.026),
    (76, 0.018),
]:
    desk(n, g, 0.83, 1.82 + (n - 43) * 0.010, 3.22, 4.42, brass=n < 52)
bass(36, 0.171, 1.215, 1.57, 3.18, 3.985)
for n, g in [
    (43, 0.052),
    (50, 0.076),
    (55, 0.051),
    (59, 0.052),
    (62, 0.047),
    (67, 0.049),
    (69, 0.021),
    (71, 0.029),
    (74, 0.025),
    (79, 0.018),
]:
    desk(n, g, 3.12, 4.29 + (n - 43) * 0.011, 5.25, 6.72, brass=n <= 50)
bass(31, 0.184, 3.39, 3.89, 5.10, 6.49)
# High notes answer the sunrise
for a, n, g, w, l in [
    (0.22, 71, 0.029, 0.61, -0.31),
    (0.985, 76, 0.020, 0.67, 0.18),
    (1.42, 79, 0.065, 1.3, -0.19),
    (1.45, 67, 0.053, 1.24, 0.14),
    (2.27, 83, 0.048, 1.02, 0.21),
    (3.03, 81, 0.033, 0.78, 0.33),
    (3.785, 86, 0.042, 1.2, -0.3),
    (3.813, 74, 0.079, 1.14, 0.14),
    (4.976, 83, 0.036, 0.96, 0.20),
    (5.376, 79, 0.031, 0.79, -0.29),
]:
    key(a, n, g, w, l)
keys += 0.22 * shift(keys[:, ::-1], 0.392) + 0.116 * shift(keys, 0.774)
hallir = hall(3.29)
score = music + 0.84 * keys + wet(music * 0.34 + keys * 0.64, hallir)
score = filt(score, 29, "highpass")
# Turbine run-out, broadband, receding to the left, with a lower whine.
drift = -0.52 + 0.37 * smooth(0, 1.95) + 0.13 * smooth(4, 6)
ram = 0.89 * np.exp(-t / 1.34) + 0.18 * pulse(1.43, 0.46) + 0.14 * pulse(4.56, 1.25)
air = 0.8 * pulse(0.43, 0.76) + 0.56 * pulse(1.42, 0.4) + 0.12 * pulse(3.9, 0.83)
for side in [-1, 1]:
    rumble = (
        0.068 * colored(34, 94) + 0.046 * colored(83, 231) + 0.015 * colored(198, 467)
    )
    hiss = (
        0.012 * colored(346, 1070)
        + 0.008 * colored(967, 3810)
        + 0.004 * colored(3180, 11220)
    )
    mod = 1 + 0.11 * sine(16 * t + 0.5 * sine(1.6 * t)) + 0.075 * sine(42 * t)
    y = (rumble * ram + hiss * air) * mod
    effects += pan(y, drift * 0.64 + side * 0.516)
freq = 48.8 + 45.1 * np.exp(-t * 1.8) + 4.41 * pulse(1.3, 0.45)
rot = osc(freq)
jet = (
    np.sin(rot)
    + 0.51 * np.sin(rot * 2.02)
    + 0.30 * np.sin(rot * 3.026)
    + 0.15 * np.sin(rot * 5.075 + 0.26 * sine(4.2 * t))
)
jet += 0.079 * np.sin(osc(500 + 487 * np.exp(-t * 2)) + 1.51 * sine(12 * t))
effects += pan(0.079 * jet * ram, drift)
# Starlight swell with a soft low transient
for at, g in [(1.391, 1.0), (3.768, 0.57)]:
    u = np.maximum(0, t - at)
    y = (
        np.sin(tau * (39 * u + 3.31 * (1 - np.exp(-13.8 * u))))
        * smooth(0, 0.027, u)
        * np.exp(-u * 3.47)
    )
    effects += pan(y * 0.208 * g, 0.04)
    for side in [-1, 1]:
        mist = (colored(790, 3800) * 0.010 + colored(4000, 10500) * 0.0058) * pulse(
            at + 0.045, 0.473
        )
        silk = colored(214, 830) * 0.015 * pulse(at - 0.081, 0.414)
        effects += pan((mist + silk) * g, 0.76 * side)
effects += wet(filt(effects, 145, "highpass"), hall(1.83)) * 0.24


def db(x):
    return 20 * np.log10(np.mean(x * x) ** 0.5 + 1e-9)


print("score", db(score), "fx", db(effects))
z = score + effects * 0.965
z *= smooth(0, 0.078)[:, None] * smooth(6.985, 5.80)[:, None]
z = filt(z, 25, "highpass")
z = 0.924 * np.tanh(z * 1.675)
print("rms", db(z), "peak", np.abs(z).max(), "corr", np.corrcoef(z.T)[0, 1])
wavfile.write("arrival.wav", sr, (z * 32767).astype("int16"))

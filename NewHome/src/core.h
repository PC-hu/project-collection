#pragma once
#include <bits/stdc++.h>
#include <omp.h>
#include <embree4/rtcore.h>
using namespace std;
constexpr float PI = M_PI, TAU = 2 * PI;
inline float sq(float x) {
    return x * x;
}
inline float sat(float x) {
    return min(max(x, 0.f), 1.f);
}
inline float herm(float x) {
    return x * x * (3 - 2 * x);
}
inline float sm(float a, float b, float x) {
    return herm(sat((x - a) / (b - a)));
}
inline float frac(float f) {
    return f - floorf(f);
}
inline float gauss(float x) {
    return expf(-x * x);
}
inline float bump(float x) {
    return 1 / (1 + x * x);
}
struct V {
    float x = 0, y = 0, z = 0;
    V() = default;
    V(float a) : x(a), y(a), z(a) {}
    V(float a, float b, float c = 0) : x(a), y(b), z(c) {}
    float operator[](int i) const { return i == 0 ? x : (i == 1 ? y : z); }
    V operator+(V b) const { return {x + b.x, y + b.y, z + b.z}; }
    V operator-(V b) const { return {x - b.x, y - b.y, z - b.z}; }
    V operator-() const { return {-x, -y, -z}; }
    V operator*(V b) const { return {x * b.x, y * b.y, z * b.z}; }
    V operator*(float b) const { return {x * b, y * b, z * b}; }
    V operator/(V b) const { return {x / b.x, y / b.y, z / b.z}; }
    V operator/(float b) const { return (*this) * (1.f / b); }
    void operator+=(V b) { *this = *this + b; }
    void operator*=(V b) { *this = *this * b; }
    V rx(float t) const { return {x, y * cosf(t) - z * sinf(t), z * cosf(t) + y * sinf(t)}; }
    V ry(float t) const { return {x * cosf(t) + z * sinf(t), y, z * cosf(t) - x * sinf(t)}; }
    V rz(float t) const { return {x * cosf(t) - y * sinf(t), x * sinf(t) + y * cosf(t), z}; }
};
const V X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};
inline V operator*(float a, V b) {
    return b * a;
}
inline float dot(V a, V b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
}
inline float len2(V a) {
    return dot(a, a);
}
inline float len(V a) {
    return sqrtf(dot(a, a));
}
inline V norm(V a) {
    return a / sqrtf(max(len2(a), 1.e-20f));
}
inline V clampV(V a) {
    return V(sat(a.x), sat(a.y), sat(a.z));
}
inline V maxV(V a, float v = 0) {
    return V(max(a.x, v), max(a.y, v), max(a.z, v));
}
inline V sqrtV(V a) {
    return V(sqrtf(a.x), sqrtf(a.y), sqrtf(a.z));
}
inline float lum(V a) {
    return a.x * .25f + a.y * .64f + a.z * .11f;
}
inline V cross(V a, V b) {
    return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
inline V reflect(V a, V b) {
    return a - 2.f * dot(a, b) * b;
}
template <class T> inline T mix(T a, T b, float f) {
    return a + (b - a) * f;
}
struct Basis {
    V x = X, y = Y, z = Z;
    V f(V a) const { return x * a.x + y * a.y + z * a.z; }
    V inv(V a) const { return {dot(x, a), dot(y, a), dot(z, a)}; }
};
inline Basis look(V dir, float roll = 0) {
    V z = norm(dir), x = norm(cross(Y, z)), y = cross(z, x);
    return {x * cosf(roll) + y * sinf(roll), y * cosf(roll) - x * sinf(roll), z};
}
inline unsigned hash32(unsigned n) {
    n ^= n >> 16;
    n *= 0x7feb352d;
    n ^= n >> 15;
    n *= 0x846ca68b;
    n ^= n >> 16;
    return n;
}
inline float uni(unsigned a) {
    return (hash32(a) >> 8) * 0x1p-24f;
}
inline float rand2(int x, int y) {
    return uni(x * 166348711u + y * 179424673u);
}
inline float noise(float x, float y) {
    int i = floorf(x), j = floorf(y);
    float a = herm(x - i), b = herm(y - j);
    return mix(mix(rand2(i, j), rand2(i + 1, j), a), mix(rand2(i, j + 1), rand2(i + 1, j + 1), a), b);
}
inline float fbm(float x, float y, int n, float q = .52f) {
    float sum = 0, k = 1;
    for (int i = 0; i < n; i++) {
        sum += k * (noise(x, y) - .5f);
        float nx = 1.651f * x - 1.203f * y + 6.83f;
        y = 1.203f * x + 1.651f * y - 3.234f;
        x = nx;
        k *= q;
    }
    return sum;
}
struct Random {
    unsigned s = 74215;
    float operator()() {
        s = s * 1664525 + 1013904223;
        return (s >> 8) * 0x1p-24f;
    }
    float operator()(float a, float b) { return mix(a, b, (*this)()); }
    int i(int a, int b) { return a + int((b + 1 - a) * (*this)()); }
};
template <class T> struct Img {
    int w = 0, h = 0;
    vector<T> pix;
    Img() = default;
    Img(int W, int H) : w(W), h(H), pix(W * H) {}
    void reset(int W, int H) {
        w = W;
        h = H;
        pix.resize(w * h);
    }
    inline T &at(int i, int j) { return pix[j * w + i]; }
    inline T &cl(int i, int j) { return at(clamp(i, 0, w - 1), clamp(j, 0, h - 1)); }
    inline auto get(float x, float y) {
        x = clamp(x, 0.f, w - 1.01f);
        y = clamp(y, 0.f, h - 1.01f);
        int i = int(x), j = int(y);
        float a = x - i, b = y - j;
        T *p = &pix[j * w + i];
        return (p[0] * (1 - a) + p[1] * a) * (1 - b) + (p[w] * (1 - a) + p[w + 1] * a) * b;
    }
    void load(const char *fname, int W, int H) {
        reset(W, H);
        FILE *f = fopen(fname, "rb");
        if (!f) {
            cerr << "Missing " << fname << "\n";
            exit(1);
        }
        size_t n = fread(pix.data(), sizeof(T), W * H, f);
        fclose(f);
        if (n != pix.size())
            throw runtime_error(string("Incomplete file: ") + fname);
    }
    void save(const char *fname) {
        FILE *f = fopen(fname, "wb");
        if (!f)
            throw runtime_error(string("Cannot open: ") + fname);
        auto n = fwrite(pix.data(), sizeof(T), pix.size(), f);
        if (fclose(f) || n != pix.size())
            throw runtime_error(string("Write failed: ") + fname);
    }
};
using Image = Img<V>;
using Gray = Img<float>;
using Byte = Img<uint8_t>;
using Depth = Img<uint16_t>;
const V WARM(1, .798, .604), BLUE(.27, .58, 1), PALE(.79, .94, 1), SEA(.024, .41, .58);
const V LIGHT = norm(V(-.75, .66, -.34));
constexpr float WIDTH = 16.f / 9, FP = 1.83f;
const V HOME(.238f, -.021f), SUN(-.277f, .185f), LUNA(-.698f, .344f);
constexpr float RADIUS = .448f;
struct Cam {
    float t, zoom;
    Basis view;
    V axis, up, pos;
    V ray(float u, float v) const { return view.f(V(u, v, zoom)); }
    V proj(V p) const {
        V q = view.inv(p);
        return V(q.x, q.y) * (zoom / q.z);
    }
    Cam(float time) {
        t = time;
        float d = sat(t / 7.f), ease = sm(-.12, 1.15, d);
        zoom = FP * (.812f + .188f * (d * .58f + .42f * ease));
        float tilt = 1 - sm(.3, 6.35, t);
        V dir = V(-.10f * tilt, .165f * tilt, 1);
        view = look(dir, .105f * tilt - .012f * d);
        float a = .43f, b = -.492f + .10f * t - .0034f * t * t;
        axis = X.rz(a);
        up = (Y * cosf(b) + Z * sinf(b)).rz(a);
        pos = up * (1.0135f + .005f * t + .00097f * t * t);
    }
};

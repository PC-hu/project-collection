#include "film.h"
#include "space.h"
#include "moon.h"
#include "vessel.h"
#include "optics.h"
struct Movie {
    int w, h;
    Space sky;
    Moon moon;
    Vessel ship;
    Image A, vel, final;
    Gray depth;
    float fps = 30;

    Movie(int H) : w(H * 16 / 9), h(H), A(w, h), vel(w, h), final(w, h), depth(w, h) {
        double d = omp_get_wtime();
        RTCDevice dev = rtcNewDevice("threads=2");
        if (!dev)
            throw runtime_error("Cannot create Embree 4 device");
        sky.read();
        moon.init(dev);
        ship.init(dev);
        rtcReleaseDevice(dev); // Attached scenes keep the device alive.
        cerr << "prep " << omp_get_wtime() - d << "\n";
    }
    void sky_pass(float t) {
        Cam c(t), prev(t - .009f), next(t + .009f);
        V sunPt = c.proj(SUN + FP * Z);
        V sunDir = norm(SUN + FP * Z);
        float show = sm(-.012, .012, dot(c.up, sunDir) + sqrtf(1 - 1 / len2(c.pos)));
        float burst = gauss((t - 1.54f) * 2.6f);
#pragma omp parallel for schedule(dynamic, 6)
        for (int j = 0; j < h; j++)
            for (int i = 0; i < w; i++) {
                float x = (i + .5f - w * .5f) / h, y = (h * .5f - j - .5f) / h;
                V rd = norm(c.ray(x, y));
                V col, p, d, rel = V(x, y) - sunPt;
                float r2 = len2(rel);
                bool near = moon.cast(c.pos, rd, col, p);
                if (near) {
                    d = next.proj(p - next.pos) - prev.proj(p - prev.pos);
                    depth.at(i, j) = 1;
                } else {
                    V stepX = c.view.x * (.27f / h), stepY = c.view.y * (.27f / h);
                    V cd = c.ray(x, y);
                    col = (sky.bg(cd + stepX + stepY, t) + sky.bg(cd - stepX - stepY, t) +
                           sky.bg(cd - stepX + stepY, t) + sky.bg(cd + stepX - stepY, t)) *
                          .25f;
                    d = next.proj(rd) - prev.proj(rd);
                    col += V(20, 14, 6) * sm(.019, .015, sqrtf(r2));
                    depth.at(i, j) = 0;
                }
                d.y = -d.y;
                vel.at(i, j) = d * (h / (.018f * fps) * (near ? .171f : .53f));
                A.at(i, j) = col;
            }
#pragma omp parallel for schedule(dynamic, 6)
        for (int j = 0; j < h; j++)
            for (int i = 0; i < w; i++) {
                V v = vel.at(i, j);
                float l = len(v);
                V c = A.at(i, j);
                if (l > .55f) {
                    if (l > .12f * h)
                        v *= .12f * h / l;
                    int N = min(60, 1 + int(l));
                    V a = 0;
                    float ww = 0;
                    for (int k = 0; k < N; k++) {
                        float f = (k + .5f) / N - .5f;
                        float x = i + v.x * f, y = j + v.y * f;
                        float w1 = 1 - sq(f) * 2;
                        if (depth.at(i, j) > .5 && depth.cl(int(x + .5f), int(y + .5f)) < .5f)
                            continue;
                        a += A.get(x, y) * w1;
                        ww += w1;
                    }
                    if (ww > .0001)
                        c = a / ww;
                }
                float x = (i + .5f - w * .5f) / h, y = (h * .5f - j - .5f) / h;
                V rel = V(x, y) - sunPt;
                float r = len(rel);
                c += V(1, .475, .172) * ((3.4f + 2.6f * burst) * bump(r / .023f) + .17f * gauss(r / .18f)) *
                     show;
                final.at(i, j) = c;
            }
    }
    void frame(float t) {
        sky_pass(t);
        ship.draw(final, t, 8);
        glow(final);
        flare(final, t);
    }
};
int main(int argc, char **argv) {
    if (argc != 2 || (string(argv[1]) != "render" && string(argv[1]) != "preview")) {
        cerr << "Usage: shot render|preview\n";
        return 2;
    }
    omp_set_num_threads(2);
    if (string(argv[1]) == "preview") {
        Movie proxy(540);
        for (float time : {0.8f, 3.3f, 6.9f}) {
            proxy.frame(time);
            savePPM(proxy.final, "frame-" + to_string(lround(time * 10)) + ".ppm");
        }
        return 0;
    }
    Movie movie(1080);
    double start = omp_get_wtime();
    for (int i = 0; i < 210; i++) {
        double ts = omp_get_wtime();
        movie.frame((i + .5) / movie.fps);
        writeRGB(movie.final, stdout, i);
        if (i % 5 == 0 || i == 209)
            cerr << "Frame " << i << " in " << omp_get_wtime() - ts << "s, total " << omp_get_wtime() - start
                 << "s" << endl;
    }
    return fflush(stdout) != 0;
}

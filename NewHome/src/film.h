#pragma once
#include "core.h"
inline float mapC(float x) {
    x = max(0.f, x);
    return sqrtf(sat(x * (2.41f * x + .226f) / (x * (2.3f * x + .75f) + .238f)));
}
inline V grade(V p) {
    p = mix(V(lum(p)), p, 1.073f);
    float glow = lum(p);
    V film(mapC(p.x), mapC(p.y), mapC(p.z));
    film = mix(film, V(mapC(glow)), .22f * sm(1.23f, 4.5f, glow));
    return film;
}
void writeRGB(Image &a, FILE *f, int frame) {
    int w = a.w, h = a.h;
    vector<uint8_t> pix(w * h * 3);
#pragma omp parallel for
    for (int j = 0; j < h; j++)
        for (int i = 0; i < w; i++) {
            float x = (i - w * .5f) / w, y = (j - h * .5f) / h;
            int k = j * w + i;
            V p = grade(a.pix[k] * (.97f - .85f * (x * x + y * y)));
            float gr = (uni(k + 797981u * frame) + uni(k + 154262u * frame + 468u) - 1) * 2.21f;
            for (int c = 0; c < 3; c++)
                pix[k * 3 + c] = clamp(p[c] * 253 + 1.49f + gr, 0.f, 255.f);
        }
    if (fwrite(pix.data(), 1, pix.size(), f) != pix.size())
        throw runtime_error("Cannot write video frame");
}
void savePPM(Image &a, string path) {
    FILE *f = fopen(path.c_str(), "wb");
    if (!f)
        throw runtime_error("Cannot open " + path);
    fprintf(f, "P6\n%d %d\n255\n", a.w, a.h);
    writeRGB(a, f, 0);
    if (fclose(f))
        throw runtime_error("Cannot write " + path);
}

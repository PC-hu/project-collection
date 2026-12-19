#pragma once
#include "geometry.h"
enum Material {
    PEARL,
    LIGHTGRAY,
    ICE,
    GRAPHITE,
    IRON,
    BLACK,
    TITANIUM,
    STEEL,
    GLASS,
    SOLAR,
    GOLD,
    COPPER,
    IVORY,
    AMBER,
    CYAN,
    COLD,
    WARMLED,
    STARBOARD,
    PORT,
    ION,
    CORE,
    IONRING,
    CERAMIC
};
struct Mtl {
    V color;
    float rough, metal;
    V light;
};
Mtl materials[] = {{{.81, .85, .88}, .30f, .19f, 0},
                   {{.50, .55, .59}, .32f, .36f, 0},
                   {{.68, .749, .81}, .275f, .29f, 0},
                   {{.066, .089, .116}, .30f, .72f, 0},
                   {{.22, .246, .272}, .42f, .71f, 0},
                   {{.015, .024, .035}, .33f, .43f, 0},
                   {{.31, .30, .28}, .243f, .76f, 0},
                   {{.36, .45, .54}, .31f, .78f, 0},
                   {{.008, .042, .063}, .096f, .62f, 0},
                   {{.96, .178, .020}, .35f, .28f, 0},
                   {{.77, .45, .116}, .21f, .81f, 0},
                   {{.68, .272, .079}, .34f, .71f, 0},
                   {{.91, .90, .835}, .297f, .28f, 0},
                   {{1, .50, .047}, .311f, .38f, 0},
                   {{.11, .30, .50}, .20f, .33f, {.84, 4, 7}},
                   {{.75, .85, .92}, .28f, .2f, {4.9, 6.8, 8.7}},
                   {{.65, .6, .51}, .3f, .3f, {6, 3.1, 1.13}},
                   {{.01, .62, .48}, .25f, .3f, {.18, 9, 4}},
                   {{.86, .13, .02}, .25f, .3f, {13, .36, .068}},
                   {{.018, .13, .35}, .3f, .18f, {.38, 3.7, 11}},
                   {{.65, .89, 1}, .22f, .08f, {6, 16, 25}},
                   {{.43, .71, 1}, .29f, .32f, {2.6f, 11, 20}},
                   {{.57, .6, .56}, .315f, .17f, 0}};
struct Sct {
    float z, w, y, h, bevel;
    Sct(float a, float b, float c, float d, float e = .36f) : z(a), w(b), y(c), h(d), bevel(e) {}
    Sct dilate(float size) { return {z, w * size, y, h * size, bevel}; }
};
struct Drive {
    V center;
    float r;
};
struct Model : Geo {
    vector<int> ids;

    vector<Drive> plumes;
    Random R;
    void tri(int a, int b, int c, int id) {
        triangles.emplace_back(a, b, c);
        ids.push_back(id);
    }
    void quad(int a, int b, int c, int d, int id) {
        tri(a, b, c, id);
        tri(c, d, a, id);
    }
    void loops(const vector<vector<V>> &loops, int id, bool cap = true) {
        int k = verts.size(), n = loops[0].size(), m = loops.size();
        for (const auto &ring : loops)
            verts.insert(verts.end(), ring.begin(), ring.end());
        if (cap)
            for (int i = 1; i < n - 1; i++) {
                tri(k, k + i, k + i + 1, id);
                int l = k + n * (m - 1);
                tri(l, l + i + 1, l + i, id);
            }
        for (int j = 1; j < m; j++)
            for (int i = 0; i < n; i++) {
                int a = k + n * (j - 1) + i, b = k + n * (j - 1) + (i + 1) % n;
                quad(a, b, b + n, a + n, id);
            }
    }
    vector<V> ring(Sct s, float x0 = 0) {
        float x = s.w, y = s.h, b = min(y, x) * s.bevel;
        vector<V> pp = {{-x + b, -y}, {x - b, -y}, {x, -y + b}, {x, y - b},
                        {x - b, y},   {-x + b, y}, {-x, y - b}, {-x, -y + b}};
        for (auto &p : pp)
            p += V(x0, s.y, s.z);
        return pp;
    }
    void body(vector<Sct> ss, int id, float x0 = 0) {
        vector<vector<V>> loops0;
        for (auto s : ss)
            loops0.push_back(ring(s, x0));
        loops(loops0, id);
    }
    void block(V pos, V sz, int id, float b = .08f, Basis frame = {}) {
        V r = sz * .5;
        float m = b * min(r.x, min(r.y, r.z));
        vector<vector<V>> vs;
        for (int j = 0; j < 4; j++) {
            bool e = j == 0 || j == 3;
            Sct s((j <= 1 ? -1 : 1) * (r.z - (e ? 0 : m)), r.x - (e ? m * .71f : 0), 0,
                  r.y - (e ? m * .71f : 0), b * (e ? .52f : 1.f));
            auto a = ring(s);
            for (auto &p : a)
                p = pos + frame.f(p);
            vs.push_back(a);
        }
        loops(vs, id);
    }
    void tube(V start, V end, float r, int id, int seg = 12, float other = -1) {
        V z = norm(end - start);
        V x = norm(cross(abs(z.y) > .92f ? X : Y, z)), y = cross(z, x);
        vector<V> a, b;
        for (int i = 0; i < seg; i++) {
            float t = TAU * (i + .5f) / seg;
            V d = cosf(t) * x + sinf(t) * y;
            a.push_back(start + r * d);
            b.push_back(end + (other <= 0 ? r : other) * d);
        }
        loops({a, b}, id);
    }
    void strip(vector<V> face, V d, int id) {
        auto b = face;
        for (auto &p : b)
            p += d;
        loops({face, b}, id);
    }
    void mainbody() {
        // Keel, pressure hull and overlapping ceramic shields
        body({{-3.56, .86, 0, .488},
              {-2.94, 1.145, 0, .662},
              {-.74, 1.124, 0, .65},
              {2.23, .911, .06, .51},
              {4.56, .60, .098, .335},
              {5.69, .30, .13, .245},
              {6.04, .11, .154, .102}},
             GRAPHITE);
        body({{-3.07, .739, -.36, .44},
              {-.62, 1.026, -.39, .52},
              {2.6, .706, -.232, .46},
              {4.6, .393, -.125, .331},
              {5.4, .2, .015, .219}},
             STEEL);
        const vector<Sct> shell = {{-3.136, 1.04, .019, .658, .57}, {-2.77, 1.183, .024, .730, .55},
                                   {-2.37, 1.182, .024, .734, .55}, {-2.229, 1.178, .024, .734, .55},
                                   {-1.13, 1.17, .023, .720, .52},  {-.36, 1.144, .036, .699, .49},
                                   {.22, 1.11, .046, .68, .475},    {.89, 1.084, .072, .624, .50},
                                   {1.01, 1.077, .074, .622, .5},   {1.81, .973, .08, .574, .52},
                                   {2.56, .879, .083, .555, .52},   {3.22, .808, .102, .503, .47},
                                   {3.35, .79, .112, .485, .48},    {4.23, .686, .116, .426, .50},
                                   {4.70, .578, .132, .343, .55},   {5.19, .469, .142, .285, .58},
                                   {5.64, .334, .146, .262, .69},   {5.98, .164, .17, .152, .86},
                                   {6.06, .107, .16, .088, .87}};
        int coat[] = {LIGHTGRAY, PEARL, SOLAR, ICE, PEARL, ICE,   PEARL,     GRAPHITE, IVORY,
                      PEARL,     PEARL, SOLAR, ICE, PEARL, PEARL, LIGHTGRAY, IVORY,    STEEL};
        for (int i = 1; i < (int)shell.size(); i++) {
            auto a = shell[i - 1], b = shell[i];
            a.z += .009;
            b.z -= .009;
            auto c = a.dilate(.987), d = b.dilate(.987);
            a.z += .015;
            b.z -= .015;
            body({c, a, b, d}, coat[i - 1]);
        }
        // Passenger deck. Panoramic glazing and raised flight bridge
        body({{.46, .643, .536, .244, .63},
              {.87, .646, .578, .357, .56},
              {2.67, .501, .604, .337, .58},
              {3.40, .393, .543, .236, .62},
              {4.10, .237, .477, .082, .42}},
             BLACK);
        body({{.64, .655, .596, .169, .50},
              {1.32, .629, .769, .279, .58},
              {2.48, .56, .76, .29, .56},
              {3.21, .436, .660, .225, .53},
              {3.948, .273, .502, .097, .49}},
             GLASS);
        body({{.51, .68, .558, .199, .62},
              {1.043, .675, .778, .309, .55},
              {1.37, .655, .812, .303, .55},
              {2.38, .567, .895, .185, .81},
              {2.49, .43, .993, .079}},
             IVORY);
        body({{2.888, .512, .731, .248, .52}, {2.941, .50, .726, .238, .52}}, STEEL);
        body({{3.293, .432, .656, .221, .53}, {3.339, .419, .65, .21, .53}}, BLACK);
        tube({0, 1.071, 2.41}, {0, .593, 4.05}, .026, STEEL);
        for (int sign : {-1, 1}) {
            const float s = sign;
            for (int i = 0; i < 14; i++) {
                float z = 1.23 + i * .142f;
                float x = .621 - .082f * (z - 1.35);
                block({s * x, .762f - .084f * (z - 1.46f), z}, {.025, .068, .094},
                      i % 5 == 0 ? TITANIUM : WARMLED, .12);
            }
            for (int i = 0; i < 25; i++) {
                float z = -.12f + .15f * i;
                float a = 1.154 - .082 * (z + .12) - .055f * max(0.f, z - 1.1f);
                if (z < .9)
                    a = 1.144 - .053f * (z + .12f);
                block({s * a, .161, z}, {.057, .147, .146}, BLACK);
                block({s * (a + .027f), .163, z}, {.026, .062, .083},
                      (i % 6 == 1) ? BLACK : (i % 4 ? WARMLED : CYAN));
            }
            tube({s * .718f, .321, 4.04}, {s * .53f, .32, 5.053}, .046, GRAPHITE);
            tube({s * .536f, .321, 5.02}, {s * .362f, .304, 6.319}, .024, STEEL);
            tube({s * .363f, .304, 6.278}, {s * .351f, .304, 6.371}, .028, COLD);
            for (int i = 0; i < 9; i++)
                block({s * .59f, .739, float(-2.02 + i * .157)}, {.35, .069, .102}, i % 3 ? IRON : GRAPHITE,
                      .18);
            block({s * .532f, .739, -.208}, {.202, .081, .47}, SOLAR);
        }
        // dark dorsal radiator and raised heat shield
        body({{-3.607, .476, .441, .217},
              {-3.116, .617, .608, .317},
              {-2.36, .541, .707, .336},
              {-.49, .409, .718, .261},
              {.74, .32, .713, .119}},
             GRAPHITE);
        for (int i = 0; i < 15; i++) {
            float z = -2.32 + i * .119;
            block({0, 1.04f - i * .004f, z}, {.862f - .014f * i, .06, .056}, i == 6 || i == 7 ? COPPER : IRON,
                  .2);
        }
        body({{-3.141, .589, .808, .152}, {-2.78, .581, .906, .181}, {-2.35, .55, .971, .114}}, ICE);
        body({{-.58, .419, .854, .141},
              {-.21, .465, .912, .22},
              {.31, .443, .911, .227},
              {.809, .342, .746, .149}},
             PEARL);
        block({0, 1.14, .092}, {.585, .026, .342}, SOLAR, .14);
        block({0, 1.157, .092}, {.105, .012, .341}, PEARL, .08);
        // service hatch and central engine fairing
        body({{-3.88, .688, -.023, .421}, {-3.51, .977, -.027, .551}, {-3.1, 1.065, -.005, .652}}, IRON);
        body({{-3.762, .815, -.04, .493}, {-3.531, 1.034, -.022, .587}, {-3.261, 1.116, -.046, .623}},
             LIGHTGRAY);
        for (int i = -5; i <= 5; i++)
            block({.113f * i, .398, -3.799}, {.072, .099, .107}, i % 3 == 0 ? WARMLED : GRAPHITE);
        for (float s : {-1.f, 1.f}) {
            drive({s * .367f, -.023, -4.148}, .323, false);
            block({s * .992f, -.051, -3.32}, {.279, .63, .324}, BLACK, .37);
            for (int a = 0; a < 3; a++)
                block({s * .973f, .16f - .18f * a, -3.519}, {.238, .08, .215}, a == 0 ? SOLAR : STEEL);
            tube({.86f * s, -.45, -2.98}, {.84f * s, -.46, -3.86}, .071, COPPER);
        }
        for (float x : {-.29f, .29f}) {
            tube({x, .86, -2.68}, {x, 1.34, -2.96}, .032, TITANIUM);
            tube({x, 1.33, -2.94}, {x, 1.46, -3.01}, .018, AMBER);
        }
    }
    void drive(V p, float r, bool big) {
        auto pipe = [&](float z1, float z2, float r1, float r2, int id, int n = 32) {
            tube(p + Z * (r * z1), p + Z * (r * z2), r1 * r, id, n, r2 * r);
        };
        pipe(0, 1.73, .938, 1.07, BLACK);
        pipe(.065, .18, 1.02, 1.009, STEEL);
        pipe(.206, .32, .999, .971, GRAPHITE);
        pipe(.445, .651, .931, .996, COPPER);
        pipe(.68, .8, 1.024, 1.022, BLACK);
        pipe(.82, .896, 1.076, 1.068, TITANIUM);
        pipe(.966, 1.2, .978, 1.135, IRON);
        pipe(-.026, .04, .92, .943, TITANIUM);
        pipe(-.04, -.025, .859, .85, BLACK);
        pipe(-.048, -.037, .795, .799, IONRING);
        pipe(-.06, -.046, .723, .721, ION);
        pipe(-.069, -.056, .557, .529, CORE);
        int n = big ? 24 : 16;
        for (int i = 0; i < n; i++) {
            float a = TAU * i / n;
            Basis fr = {X.rz(a), Y.rz(a), Z};
            block(p + r * (fr.y * 1.001f + Z * .313f), V(.137, .09, .515) * r, i % 3 == 0 ? TITANIUM : IRON,
                  .20, fr);
            if (big) {
                block(p + r * (fr.y * .844f - Z * .041f), V(.073, .194, .067) * r,
                      i % 3 == 0 ? IRON : GRAPHITE, .13, fr);
                block(p + r * (fr.y * 1.051f + Z * .97f), V(.151, .102, .176) * r, i % 3 == 0 ? CYAN : STEEL,
                      .17, fr);
            }
        }
        plumes.push_back({p, r});
    }
    void pod(float s) {
        float x = s * 2.27f;
        V base(x, -.008f, -4.914f);
        drive(base, .71, true);
        tube({x, 0, -4.028}, {x, .038, -1.28}, .802, GRAPHITE, 24, .651);
        // armoured nacelle shroud
        body({{-4.11, .734, .073, .707, .573},
              {-3.95, .788, .061, .763, .6},
              {-3.637, .817, .056, .808, .604}},
             LIGHTGRAY, x);
        body({{-3.612, .82, .055, .807, .602}, {-3.391, .823, .061, .81, .604}}, SOLAR, x);
        body({{-3.361, .824, .058, .809, .606},
              {-2.84, .85, .052, .826, .60},
              {-2.126, .814, .023, .812, .604}},
             PEARL, x);
        body({{-2.097, .811, .027, .807, .601}, {-1.97, .805, .024, .804, .603}}, IRON, x);
        body({{-1.951, .801, .018, .806, .61},
              {-1.27, .754, .004, .763, .604},
              {-.739, .712, .003, .701, .603}},
             ICE, x);
        body({{-.71, .707, .01, .691, .59},
              {.023, .601, .008, .571, .61},
              {.846, .387, .023, .401, .62},
              {1.09, .327, .02, .258, .633}},
             PEARL, x);
        body({{1.11, .317, .015, .244, .63}, {1.359, .183, .02, .175, .635}}, IRON, x);
        for (int j = 0; j < 5; j++) {
            float z = -3.2 + j * .205;
            block({x + s * .825f, .014, z}, {.061, .53, .151}, GRAPHITE, .175);
            block({x + s * .863f, .014, z}, {.048, .39, .054}, j % 3 ? STEEL : COPPER);
        }
        block({x + s * .761f, .051, -1.64}, {.155, .307, .517}, SOLAR, .145);
        block({x + s * .851f, .051, -1.64}, {.037, .049, .308}, PEARL);
        // long raised radiator over each cowling
        block({x, .793, -2.68}, {.51, .179, 1.123}, GRAPHITE, .125);
        for (int j = 0; j < 7; j++)
            block({x, .897, -3.132f + .138f * j}, {.466, .059, .087}, j == 1 ? SOLAR : IRON, .17);
        for (int j = -1; j <= 1; j += 2) {
            float xx = x + j * .422f;
            tube({xx, .695, -3.906}, {xx, .706, -2.107}, .069, GRAPHITE);
            tube({xx, .692, -3.826}, {xx, .696, -2.186}, .078, STEEL);
            for (float z : {-3.731f, -2.978f, -2.287f})
                tube({xx, .693, z - .034f}, {xx, .693, z + .034f}, .09, TITANIUM);
        }
        body({{-1.925, .299, .731, .107, .26},
              {-1.52, .32, .763, .133, .25},
              {-.927, .274, .702, .126},
              {-.41, .169, .569, .052}},
             GRAPHITE, x);
        for (int i = 0; i < 3; i++)
            block({x, .894, -1.61f + .115f * i}, {.432, .014, .034}, i == 1 ? SOLAR : LIGHTGRAY);
        // swept outer tail surfaces
        auto f = [&](float dx, float y, float z) { return V(s * (2.56f + dx), y, z); };
        strip({f(0, .39, -3.95), f(.64, 1.819, -4.728), f(.64, 1.839, -4.062), f(0, .408, -1.426)},
              V(.145f * s, .014, 0), GRAPHITE);
        strip(
            {f(-.017, .611, -4.067), f(.505, 1.657, -4.614), f(.505, 1.676, -3.954), f(-.017, .638, -1.977)},
            V(.233f * s, .007, 0), IVORY);
        strip({f(.486, 1.555, -4.561), f(.584, 1.721, -4.671), f(.584, 1.735, -3.91), f(.486, 1.564, -3.569)},
              V(.212f * s, 0, 0), SOLAR);
        strip({f(.18, .926, -3.897), f(.336, 1.236, -4.083), f(.336, 1.231, -3.908), f(.18, .902, -3.542)},
              V(s * .243f, 0, 0), GRAPHITE);
        tube(f(.69, 1.842, -4.71), f(.69, 1.842, -4.478), .031, s < 0 ? PORT : STARBOARD);
    }
    void wing(float s) {
        auto v = [&](float x, float y, float z) { return V(s * x, y, z); };
        strip({v(.75, -.28, 3.035), v(2.04, -.256, 1.042), v(2.32, -.29, -2.878), v(.759, -.29, -3.24)},
              V(0, .50, 0), GRAPHITE);
        strip({v(.81, .018, 2.76), v(2.24, .011, .581), v(2.19, .025, -2.72), v(.78, .019, -2.942)},
              V(0, .282, 0), ICE);
        strip({v(.88, .214, 2.736), v(2.22, .214, .656), v(2.18, .217, .384), v(.86, .222, 2.343)},
              V(0, .114, 0), SOLAR);
        strip({v(.859, .28, 1.787), v(1.96, .301, .086), v(1.91, .28, -1.52), v(.81, .28, -.229)},
              V(0, .078, 0), PEARL);
        block(v(1.407, .324, -1.969), {.511, .115, 1.646}, BLACK, .136);
        for (int i = 0; i < 10; i++)
            block(v(1.365, .397, -2.615f + i * .137f), {.355, .059, .068}, i % 4 ? STEEL : SOLAR, .20);
        for (float x : {1.261f, 1.405f, 1.543f})
            tube(v(x, -.065, -2.63), v(x, -.065, -3.462), .063f, x < 1.3 ? COPPER : STEEL, 10);
        block(v(1.417, -.049, -3.02), {.57, .452, .13}, BLACK, .303);
        strip({v(2.54, -.049, .058), v(4.78, -.431, -2.425), v(4.815, -.43, -3.15), v(2.625, -.049, -3.422)},
              V(0, .13, 0), GRAPHITE);
        strip({v(2.69, .047, -.398), v(4.686, -.296, -2.56), v(4.654, -.296, -3.06), v(2.72, .063, -3.227)},
              V(0, .077, 0), PEARL);
        strip(
            {v(3.44, -.012, -1.214), v(3.73, -.066, -1.523), v(3.755, -.066, -3.199), v(3.461, -.01, -3.238)},
            V(0, .044, 0), SOLAR);
        strip({v(4.455, -.176, -2.307), v(4.717, -.234, -2.585), v(4.689, -.234, -3.032),
               v(4.465, -.18, -3.083)},
              V(0, .043, 0), LIGHTGRAY);
        tube(v(4.728, -.311, -3.41), v(4.748, -.312, -1.73), .105, STEEL, 10, .042);
        tube(v(4.742, -.311, -3.518), v(4.743, -.312, -3.386), .077, s < 0 ? PORT : STARBOARD);
        for (int j = 0; j < 3; j++)
            tube(v(3.168 + .263 * j, -.136 - .04 * j, -3.32), v(3.167 + .263 * j, -.136 - .04 * j, -3.475),
                 .03, COLD);
    }
    void init(RTCDevice dev) {
        mainbody();
        for (float s : {-1.f, 1.f}) {
            wing(s);
            pod(s);
        }
        ready(dev);
        cerr << triangles.size() << " hull faces\n";
    }
};

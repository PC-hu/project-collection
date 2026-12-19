#pragma once
#include "core.h"
struct Tri {
    unsigned i, j, k;
    Tri(int a, int b, int c) : i(a), j(b), k(c) {}
};
struct Geo {
    vector<V> verts;
    vector<Tri> triangles;
    RTCScene scene = nullptr;
    Geo() = default;
    Geo(const Geo &) = delete;
    Geo &operator=(const Geo &) = delete;
    ~Geo() {
        if (scene)
            rtcReleaseScene(scene);
    }
    void ready(RTCDevice dev) {
        // Embree may read a full 16-byte vector from the last 12-byte vertex.
        verts.reserve(verts.size() + 1);
        scene = rtcNewScene(dev);
        auto g = rtcNewGeometry(dev, RTC_GEOMETRY_TYPE_TRIANGLE);
        rtcSetSharedGeometryBuffer(g, RTC_BUFFER_TYPE_VERTEX, 0, RTC_FORMAT_FLOAT3, verts.data(), 0,
                                   sizeof(V), verts.size());
        rtcSetSharedGeometryBuffer(g, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, triangles.data(), 0,
                                   sizeof(Tri), triangles.size());
        rtcSetGeometryBuildQuality(g, RTC_BUILD_QUALITY_MEDIUM);
        rtcCommitGeometry(g);
        rtcAttachGeometry(scene, g);
        rtcReleaseGeometry(g);
        rtcCommitScene(scene);
        if (rtcGetDeviceError(dev) != RTC_ERROR_NONE)
            throw runtime_error("Embree scene build failed");
    }
    inline bool hit(V start, V dir, RTCRayHit &ray, float limit = 1e9f) const {
        ray.ray = {start.x, start.y, start.z, 0.f, dir.x, dir.y, dir.z, 0.f, limit, 0xFFFFFFFF, 0, 0};
        ray.hit.geomID = RTC_INVALID_GEOMETRY_ID;
        rtcIntersect1(scene, &ray);
        return ray.hit.geomID != RTC_INVALID_GEOMETRY_ID;
    }
    inline bool shadow(V start, V dir, float limit = 1e9f) const {
        RTCRay r = {start.x, start.y, start.z, 0, dir.x, dir.y, dir.z, 0, limit, 0xFFFFFFFF, 0, 0};
        rtcOccluded1(scene, &r);
        return r.tfar < 0;
    }
    template <class T> inline T interp(vector<T> &data, const RTCHit &hit) {
        auto [a, b, c] = triangles[hit.primID];
        return data[a] * (1 - hit.u - hit.v) + data[b] * hit.u + data[c] * hit.v;
    }
};

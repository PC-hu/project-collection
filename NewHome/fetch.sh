#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p assets

fetch_checked() {
    local path="assets/$1" url="$2" digest="$3"
    if [[ ! -f "$path" ]]; then
        echo "Downloading $1"
        curl -fSL --retry 3 --connect-timeout 20 --max-time 300 "$url" -o "$path.part"
        printf '%s  %s\n' "$digest" "$path.part" | sha256sum --check -
        mv "$path.part" "$path"
    else
        printf '%s  %s\n' "$digest" "$path" | sha256sum --check -
    fi
}

nasa=https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720
fetch_checked cloud3.jpg https://www.solarsystemscope.com/textures/download/8k_earth_clouds.jpg \
    c792eca228989d36ebb45d3ea6ff1198be5e21a25d70d2fbcb2124ffd14ba7f5
fetch_checked ldem_16_uint.tif "$nasa/ldem_16_uint.tif" \
    45a2b32d56e81ed30db07fead8abc842b249b6511219d9ca2c53f81bc2dc5d62
fetch_checked lroc_color_poles_4k.tif "$nasa/lroc_color_poles_4k.tif" \
    918649a7f8ed2f1329b2cd95bb0d25483befdcb60ae1a66db681a637cc21344f

# Some Debian 13 images ship the runtime without development headers.
if [[ ! -f /usr/include/embree4/rtcore.h ]]; then
    if [[ "$(dpkg-query -W -f='${Version}_${Architecture}' libembree4-4 2>/dev/null)" != '4.3.3+dfsg-1_amd64' ]]; then
        echo "Install libembree-dev (Embree 4) before building." >&2
        exit 1
    fi
    fetch_checked embree-dev.deb 'https://deb.debian.org/debian/pool/main/e/embree/libembree-dev_4.3.3+dfsg-1_amd64.deb' \
        674a8b3d1a00612f46730da29f4cc146267b4917bbf0242113d0568429e78726
    dpkg-deb -x assets/embree-dev.deb build/embree
fi

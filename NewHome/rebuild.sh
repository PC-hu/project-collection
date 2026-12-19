#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mode=${1:-render}
if [[ "$mode" != render && "$mode" != preview ]]; then
    echo "Usage: ./rebuild.sh [render|preview]" >&2
    exit 2
fi

mkdir -p build out
if [[ "$mode" == render ]]; then
    python3 -c 'import numpy, scipy.signal'
fi
bash fetch.sh
cd build

for target in space shot; do
    g++ -std=c++20 -march=native -fopenmp -Ofast -Wall -Wextra \
        -Iembree/usr/include "../src/$target.cpp" -o "$target" -l:libembree4.so.4
done

ffmpeg -v error -y -i ../assets/cloud3.jpg -pix_fmt gray -f rawvideo clouds.bin
ffmpeg -v error -y -i ../assets/ldem_16_uint.tif -pix_fmt gray16le -f rawvideo elev.bin
ffmpeg -v error -y -i ../assets/lroc_color_poles_4k.tif -pix_fmt gray -f rawvideo rock.bin
./space

if [[ "$mode" == preview ]]; then
    ./shot preview
    for frame in 8 33 69; do
        ffmpeg -v error -y -i "frame-$frame.ppm" -frames:v 1 "../out/frame-$frame.png"
    done
    exit 0
fi

OPENBLAS_NUM_THREADS=1 python3 ../src/soundtrack.py
ffmpeg -v error -y -i arrival.wav \
    -af "bass=g=-2.4:f=142:w=0.62,treble=g=2.4:f=1880:w=0.63,volume=-0.2dB" \
    -c:a aac -b:a 256k -ar 48000 -ac 2 score.m4a

./shot render | ffmpeg -y -nostdin -v error -f rawvideo -framerate 30 \
    -video_size 1920x1080 -pixel_format rgb24 -i pipe:0 \
    -vf "scale=out_color_matrix=bt709:flags=lanczos+accurate_rnd,format=yuv420p" \
    -an -c:v libx264 -preset fast -threads 3 -crf 15.8 \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart master.mp4
credits='Cloud layer adapted and relit from Earth Clouds by Solar System Scope (https://www.solarsystemscope.com/textures/), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Elevation and reflectance adapted from the CGI Moon Kit by Ernie Wright, NASA Goddard Scientific Visualization Studio, LRO, LROC and LOLA science teams (https://svs.gsfc.nasa.gov/4720/).'
ffmpeg -v error -y -i master.mp4 -i score.m4a -map 0:v:0 -map 1:a:0 -c copy -map_metadata -1 -metadata title="新家园" -metadata comment="$credits" -metadata description="一艘星际飞船飞越荒凉的卫星，在晨光中发现了有海洋与云层的新家园。" -movflags +faststart New-Home.mp4
mv New-Home.mp4 ../out/New-Home.mp4
echo 'Created NewHome/out/New-Home.mp4'

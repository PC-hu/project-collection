#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/out"
movie=New-Home.mp4
ffprobe -v error -show_entries stream=index,codec_name,codec_type,pix_fmt,width,height,r_frame_rate,nb_frames,duration,sample_rate,channels,start_time:format=duration,size:format_tags=title,comment -of json "$movie" > summary.json
cat summary.json
ffmpeg -y -hide_banner -nostats -xerror -i "$movie" -map 0:v -map 0:a -vf 'blackdetect=d=0.03:pic_th=0.99:pix_th=0.05,freezedetect=n=-58dB:d=0.1' -af 'ebur128=peak=true:framelog=verbose' -f null - 2> check.log
tail -18 check.log
ffmpeg -y -loglevel error -i "$movie" -vf 'select=not(mod(n\,14)),scale=432:243,tile=3x5:padding=2:margin=2' -frames:v 1 -q:v 2 review.jpg
ffmpeg -y -loglevel error -i "$movie" -vf 'scale=320:180:flags=area,format=gray' -f rawvideo motion.bin
python3 - <<'PY'
import numpy as np, json
raw=np.fromfile('motion.bin',np.uint8).reshape(-1,180,320).astype(np.float32)
diff=np.abs(raw[1:]-raw[:-1]).mean(axis=(1,2))
print('Frames',len(raw),'luminance',np.round(raw.mean(axis=(1,2))[::10],1))
print('Adjacent frame differences per percentile',np.round(np.percentile(diff,[0,5,25,75,95,100]),3))
print('Largest changes',sorted([(int(i+1),float(round(diff[i],2))) for i in diff.argsort()[-8:]]))
v,a=json.load(open('summary.json'))['streams']
assert v['codec_name']=='h264' and a['codec_name']=='aac' and v['width']==1920 and v['height']==1080 and len(raw)==210
assert abs(float(v['duration'])-float(a['duration']))<.01 and diff.min()>.02
PY
if grep -Eq 'black_start:|freeze_start:' check.log; then
    echo 'Detected black or frozen frames. See out/check.log.' >&2
    exit 1
fi

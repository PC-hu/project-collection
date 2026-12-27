"""Convert the Guangdong PBF into a static archive of local MapLibre vector tiles."""
import collections
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

import osmium
import shapely as geo

# Clip to the Shenzhen relation (including Shenshan) with context at the border.
bounds = (113.65, 22.24, 115.34, 23.07)
extent = geo.box(*bounds)
pbf = sys.argv[1]
factory = osmium.geom.WKBFactory()
levels = dict(land=8, water=8, blocks=13, houses=14, major=8, roads=11,
              streets=12, paths=14, towns=8, places=12, poi=14, rivers=11)
files = {}
count = collections.Counter()
coast = []


def boundary():
    ids = set()
    for rel in osmium.FileProcessor(pbf, osmium.osm.RELATION).with_filter(osmium.filter.IdFilter([3464353])):
        ids.update(m.ref for m in rel.members if m.type == 'w' and m.role == 'outer')
    ways = osmium.FileProcessor(pbf).with_locations().with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
    lines = [geo.from_wkb(factory.create_linestring(w)) for w in ways.with_filter(osmium.filter.IdFilter(ids))]
    return geo.union_all(list(geo.polygonize(lines).geoms)).buffer(.023).intersection(extent)


def add(layer, shape, kind, name=''):
    if shape.is_empty:
        return
    props = {'k': kind}
    if name:
        props['n'] = name
    file = files[layer]
    if count[layer]:
        file.write(',\n')
    count[layer] += 1
    file.write('{"type":"Feature","geometry":' + geo.to_geojson(shape)
               + ',"properties":' + json.dumps(props, ensure_ascii=False) + '}')


def feature(obj, region):
    tags = obj.tags
    if obj.is_node():
        if not geo.contains_xy(region, obj.lon, obj.lat):
            return
        geom = geo.Point(obj.lon, obj.lat)
    elif obj.is_way():
        if len(obj.nodes) < 2 or not obj.nodes[0].location.valid():
            return
        if tags.get('natural') == 'coastline':
            line = geo.from_wkb(factory.create_linestring(obj))
            if line.intersects(extent):
                coast.append(line)
        if not geo.contains_xy(region, obj.nodes[0].lon, obj.nodes[0].lat):
            return
        highway = tags.get('highway', '')
        if highway and highway not in ('construction', 'proposed', 'abandoned', 'platform'):
            layer = ('major' if highway.startswith(('motorway', 'trunk', 'primary'))
                     else 'roads' if highway.startswith(('secondary', 'tertiary'))
                     else 'streets' if highway in ('unclassified', 'residential', 'living_street', 'service')
                     else 'paths')
            add(layer, geo.from_wkb(factory.create_linestring(obj)), highway.removesuffix('_link'), tags.get('name', ''))
        elif tags.get('waterway') in ('river', 'stream', 'canal'):
            add('rivers', geo.from_wkb(factory.create_linestring(obj)), 'water')
        return
    elif obj.is_area():
        ring = next(iter(obj.outer_rings()), None)
        if not ring:
            return
        first = ring[0]
        if not geo.contains_xy(region, first.lon, first.lat):
            return
        geom = geo.from_wkb(factory.create_multipolygon(obj))
        if tags.get('natural') in ('water', 'bay') or tags.get('landuse') in ('reservoir', 'basin') or tags.get('waterway') == 'riverbank':
            add('water', geom, 'water')
        elif tags.get('natural') in ('wood', 'grassland', 'scrub', 'wetland') or tags.get('landuse') in ('forest', 'grass', 'meadow', 'orchard', 'village_green') or tags.get('leisure') in ('park', 'garden', 'golf_course', 'nature_reserve', 'pitch'):
            add('land' if geom.area > .000015 else 'blocks', geom, 'green')
        elif tags.get('building'):
            add('houses', geom, 'building')
        elif tags.get('amenity') in ('school', 'college', 'university', 'hospital') or tags.get('landuse') in ('retail', 'commercial', 'industrial'):
            add('blocks', geom, 'area')
        geom = geom.representative_point()
    else:
        return
    name = tags.get('name:zh', tags.get('name'))
    if not name or len(name) > 24:
        return
    if tags.get('place') in ('city', 'town', 'borough', 'suburb', 'district'):
        add('towns', geom, tags['place'], name)
    elif tags.get('railway') == 'station' or tags.get('aeroway') == 'aerodrome':
        add('places', geom, 'station', name)
    elif tags.get('leisure') == 'park' or tags.get('natural') == 'peak':
        add('places', geom, 'park', name)
    elif tags.get('tourism') in ('attraction', 'museum', 'theme_park', 'zoo') or tags.get('amenity') in ('university', 'hospital', 'arts_centre', 'townhall') or tags.get('shop') == 'mall':
        add('places', geom, 'landmark', name)
    elif tags.get('amenity') or tags.get('building') or tags.get('shop') or tags.get('place'):
        add('poi', geom, 'detail', name)


def tile(x, y, z):
    return int((x + 180) / 360 * 2**z), int((1 - math.asinh(math.tan(math.radians(y))) / math.pi) / 2 * 2**z)


def generate(work):
    region = boundary()
    geo.prepare(region)
    features = work / 'features'
    features.mkdir()
    for layer in levels:
        files[layer] = (features / (layer + '.geojson')).open('w', encoding='utf8')
        files[layer].write('{"type":"FeatureCollection","features":[\n')
    stream = osmium.FileProcessor(pbf).with_areas().with_filter(osmium.filter.KeyFilter(
        'highway', 'natural', 'waterway', 'landuse', 'leisure', 'place', 'amenity',
        'tourism', 'railway', 'aeroway', 'shop', 'building'))
    for obj in stream:
        try:
            feature(obj, region)
        except (osmium.InvalidLocationError, RuntimeError):
            continue
    # Polygonize the clipped coastline with the boundary, choosing the sea by an offshore point.
    water = geo.union_all([geo.union_all(coast).intersection(extent), extent.boundary])
    sea = next(p for p in geo.polygonize([water]).geoms if p.contains(geo.Point(114.5, 22.4)))
    if sea.contains(geo.Point(114.06, 22.54)):
        raise ValueError('Incomplete coastline in source')
    add('water', sea, 'water')
    for file in files.values():
        file.write(']}')
        file.close()
    print(count, flush=True)
    encode_tiles(work)


def encode_tiles(work):
    source = work / 'layers.vrt'
    source.write_text('<OGRVRTDataSource>' + ''.join(
        f'<OGRVRTLayer name="{name}"><SrcDataSource relativeToVRT="1">features/{name}.geojson</SrcDataSource></OGRVRTLayer>'
        for name in levels) + '</OGRVRTDataSource>')
    tiles = work / 'tiles'
    config = json.dumps({k: dict(minzoom=v, maxzoom=14) for k, v in levels.items()})
    subprocess.run(['ogr2ogr', '-f', 'MVT', tiles, source, '-dsco', 'MINZOOM=8', '-dsco', 'MAXZOOM=14',
                    '-dsco', 'MAX_SIZE=3000000', '-dsco', 'BUFFER=180', '-dsco', 'COMPRESS=NO',
                    '-dsco', 'CONF=' + config], check=True)
    output = Path(__file__).resolve().parents[1] / 'map.zip'
    with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for z in range(8, 15):
            west, south = tile(*bounds[:2], z)
            east, north = tile(*bounds[2:], z)
            for x in range(west, east + 1):
                for y in range(north, south + 1):
                    name = f'{z}/{x}/{y}.pbf'
                    path = tiles / name
                    archive.writestr(zipfile.ZipInfo(name), path.read_bytes() if path.exists() else b'',
                                     compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    print(output, output.stat().st_size)


with tempfile.TemporaryDirectory(dir='.') as directory:
    generate(Path(directory))

"""Produce the static Shenzhen routing graph and gazetteer from a Geofabrik extract."""
import argparse
from collections import Counter, defaultdict
from dataclasses import dataclass
import gzip
import json
from pathlib import Path
import struct

import numpy as np
import osmium
import shapely


CITY = 3464353  # OpenStreetMap relation 深圳市, including 深汕特别合作区
WALK, BIKE, CAR = 1, 2, 4
ALL = WALK | BIKE | CAR
SPEED = {
    'motorway': 100, 'motorway_link': 50, 'trunk': 70, 'trunk_link': 40,
    'primary': 50, 'primary_link': 30, 'secondary': 40, 'secondary_link': 25,
    'tertiary': 35, 'tertiary_link': 20, 'unclassified': 30, 'residential': 25,
    'road': 25, 'living_street': 15, 'service': 15, 'track': 10,
    'pedestrian': 10, 'footway': 10, 'steps': 10, 'corridor': 10, 'path': 10,
    'cycleway': 10,
}
MODES = {'vehicle': BIKE | CAR, 'motor_vehicle': CAR, 'motorcar': CAR,
         'bicycle': BIKE, 'foot': WALK}


def access(tags, default, direction=''):
    # Less-specific rules may close a road. A specific mode can reopen it.
    mask = default
    for key, bits in [('access', ALL), *MODES.items()]:
        value = tags.get(key + direction, tags.get(key))
        if value in ('no', 'private', 'permit', 'customers', 'destination', 'service',
                     'bus', 'agricultural', 'forestry', 'use_sidepath', 'dismount'):
            mask &= ~bits
        elif value in ('yes', 'designated', 'official', 'permissive'):
            # access=yes on a footway is not a motorcar permission.
            mask |= (default if key in ('access', 'vehicle') else ALL) & bits
    return mask


def permissions(tags):
    kind = tags['highway']
    if kind in ('motorway', 'motorway_link', 'trunk', 'trunk_link') or tags.get('motorroad') == 'yes':
        default = CAR
    elif kind in ('pedestrian', 'footway', 'steps', 'corridor'):
        default = WALK
    elif kind == 'cycleway':
        default = BIKE
    elif kind == 'path':
        default = WALK | BIKE
    else:
        default = ALL
    forward = access(tags, default, ':forward')
    backward = access(tags, default, ':backward')
    implicit = kind in ('motorway', 'motorway_link') or tags.get('junction') == 'roundabout'
    oneway = tags.get('oneway', 'yes' if implicit else 'no')
    vehicle = tags.get('oneway:vehicle', oneway)
    cycle = 'no' if tags.get('cycleway', '').startswith('opposite') else vehicle
    for mode, value in [(CAR, tags.get('oneway:motorcar', tags.get('oneway:motor_vehicle', vehicle))),
                        (BIKE, tags.get('oneway:bicycle', cycle)), (WALK, tags.get('oneway:foot'))]:
        if value in ('yes', '1', 'true'):
            backward &= ~mode
        elif value in ('-1', 'reverse'):
            forward &= ~mode
        elif value in ('alternating', 'reversible'):
            forward &= ~mode
            backward &= ~mode
    return forward, backward


def barrier_access(tags):
    barrier = tags.get('barrier')
    allowed = ALL
    if barrier in ('bollard', 'block', 'chain'):
        allowed = WALK | BIKE
    elif barrier in ('cycle_barrier', 'turnstile', 'wicket_gate', 'stile'):
        allowed = WALK
    elif barrier in ('wall', 'fence', 'hedge', 'jersey_barrier'):
        allowed = 0
    return access(tags, allowed)


def boundary_and_sites(source):
    """Resolve the city boundary and named multipolygons in the same passes."""
    relations = osmium.FileProcessor(source, osmium.osm.RELATION)
    objects, ids = [], set()
    for rel in relations.with_filter(osmium.filter.TagFilter(('type', 'multipolygon'),
                                                           ('type', 'boundary'))):
        if rel.id != CITY and (rel.tags.get('type') != 'multipolygon' or not label(rel.tags)):
            continue
        refs = [m.ref for m in rel.members if m.type == 'w']
        ids.update(refs)
        objects.append((rel.id, dict(rel.tags), refs))

    data = osmium.FileProcessor(source).with_locations()
    data.with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
    lines = {}
    for way in data.with_filter(osmium.filter.IdFilter(ids)):
        if len(way.nodes) > 1 and all(n.location.valid() for n in way.nodes):
            lines[way.id] = shapely.LineString([(n.lon, n.lat) for n in way.nodes])
    boundary = next((m for ref, _, m in objects if ref == CITY), [])
    if not boundary or any(m not in lines for m in boundary):
        raise ValueError('Missing OSM boundary, use the full Guangdong extract')
    city = shapely.build_area(shapely.MultiLineString([lines[m] for m in boundary]))
    if city.area < 0.4:
        raise ValueError('Incomplete OSM boundary, use the full Guangdong extract')
    # Keep an apron so junctions near the edge aren't needlessly severed.
    city = city.buffer(0.01)
    sites = []
    for ref, tags, members in objects:
        if ref == CITY or not members or any(m not in lines for m in members):
            continue
        if not city.intersects(lines[members[0]]):
            continue
        polygons = shapely.polygonize([lines[m] for m in members])
        if not polygons.is_empty:
            sites.append((tags, max(polygons.geoms, key=lambda polygon: polygon.area)))
    return city, sites


def site_labels(city, sites, places):
    for tags, area in sites:
        anchor = area.representative_point()
        if not city.contains(anchor):
            continue
        x, y = round(anchor.x, 6), round(anchor.y, 6)
        aliases = [label(tags), tags.get('short_name'), tags.get('alt_name')]
        if tags.get('aeroway') == 'aerodrome':
            # A transit stop named for the airport is a better destination than a runway.
            aliases.extend([tags.get('iata'), tags.get('addr:place')])
            matching = [(u, v) for rank, name, u, v in places
                        if rank == 0 and name in aliases and area.distance(shapely.Point(u, v)) < .02]
            if matching:
                x, y = min(matching)
        for name in aliases:
            if name:
                places.append((place_priority(tags), name, x, y))


def label(tags):
    return tags.get('name:zh-Hans') or tags.get('name:zh') or tags.get('name', '')


def place_priority(tags):
    if 'railway' in tags or 'aeroway' in tags or 'place' in tags:
        return 0
    if any(tag in tags for tag in ('leisure', 'tourism', 'amenity', 'office', 'shop')):
        return 1
    return 2


@dataclass
class Way:
    id: int
    nodes: list  # (OSM id, longitude E6, latitude E6)
    name: str
    kind: str
    speed: int
    forward: int
    backward: int
    roundabout: bool


def collect(source):
    city, sites = boundary_and_sites(source)
    shapely.prepare(city)
    west, south, east, north = city.bounds

    def nearby(x, y):
        return west <= x <= east and south <= y <= north

    roads, places, relations, barriers = [], [], [], {}
    data = osmium.FileProcessor(source).with_locations()
    data.with_filter(osmium.filter.KeyFilter(
        'name', 'name:zh', 'name:zh-Hans', 'highway', 'barrier', 'access', 'type', *MODES
    ))
    for obj in data:
        if obj.is_relation():
            if obj.tags.get('type', '').startswith('restriction'):
                relations.append((dict(obj.tags), [(m.role, m.type, m.ref) for m in obj.members]))
        elif obj.is_node():
            x, y = obj.lon, obj.lat
            if not nearby(x, y) or not shapely.intersects_xy(city, x, y):
                continue
            tags = dict(obj.tags)
            allowed = barrier_access(tags)
            if allowed != ALL:
                barriers[obj.id] = allowed
            if label(tags):
                places.append((place_priority(tags), label(tags), round(x, 6), round(y, 6)))
        elif len(obj.nodes) >= 2:
            if not nearby(obj.nodes[0].lon, obj.nodes[0].lat):
                continue
            tags = dict(obj.tags)
            kind = tags.get('highway')
            title = label(tags)
            if kind in SPEED and tags.get('area') != 'yes':
                fwd, rev = permissions(tags)
                if not (fwd | rev):
                    continue
                nodes = [(n.ref, round(n.lon * 1e6), round(n.lat * 1e6)) for n in obj.nodes]
                _, xs, ys = zip(*nodes)
                inside = shapely.intersects_xy(city, np.array(xs) / 1e6, np.array(ys) / 1e6)
                if not inside.any():
                    continue
                posted = tags.get('maxspeed', '')
                speed = min(130, int(posted)) if posted.isdecimal() and int(posted) else SPEED[kind]
                start = 0
                for stop in [*np.flatnonzero(~inside), len(nodes)]:
                    if stop - start >= 2:
                        roads.append(Way(obj.id, nodes[start:stop], title or tags.get('ref', ''),
                                         kind, speed, fwd, rev, tags.get('junction') == 'roundabout'))
                    start = stop + 1
            elif title and (obj.is_closed() or 'railway' not in tags):
                # A facility represented by a closed way can lack a separate point.
                points = obj.nodes
                if obj.is_closed():
                    x = sum(p.lon for p in points) / len(points)
                    y = sum(p.lat for p in points) / len(points)
                else:
                    mid = points[len(points) // 2]
                    x, y = mid.lon, mid.lat
                if shapely.intersects_xy(city, x, y):
                    places.append((place_priority(tags), title, round(x, 6), round(y, 6)))
    site_labels(city, sites, places)
    return data.header.get('osmosis_replication_timestamp'), roads, places, relations, barriers


@dataclass
class Segment:
    way: Way
    start: int
    end: int
    middle: list


def split_roads(roads, barriers, relations):
    """Only common OSM node ids connect. A visual crossing is not a junction."""
    uses = Counter(ref for road in roads for ref, _, _ in road.nodes)
    cuts = {ref for ref, count in uses.items() if count > 1}
    cuts.update(barriers)
    cuts.update(ref for _, members in relations for role, t, ref in members
                if role == 'via' and t == 'n')
    vertices, segments = {}, []

    def add(way, points):
        first, last = points[0], points[-1]
        if first[0] == last[0]:
            if len(points) >= 3:  # keep both directions distinct on a ring
                mid = len(points) // 2
                add(way, points[:mid+1])
                add(way, points[mid:])
            return
        a = vertices.setdefault(first[0], len(vertices))
        b = vertices.setdefault(last[0], len(vertices))
        segments.append(Segment(way, a, b, points[1:-1]))

    for road in roads:
        start = 0
        for stop in range(1, len(road.nodes)):
            if road.nodes[stop][0] in cuts or stop == len(road.nodes) - 1:
                add(road, road.nodes[start:stop+1])
                start = stop
    return vertices, segments


def turn_types(tags):
    exceptions = tags.get('except', '').replace(',', ';').split(';')
    excluded = 0
    for mode in exceptions:
        excluded |= MODES.get(mode.strip(), 0)
    # Vehicle restrictions don't implicitly prohibit walking.
    for key, bits in [('restriction', BIKE | CAR), *[('restriction:' + m, b) for m, b in MODES.items()]]:
        rule = tags.get(key, '')
        if rule.startswith(('no_', 'only_')) and bits & ~excluded:
            yield rule, bits & ~excluded


def turn_rules(vertices, segments, relations, barriers):
    """Translate OSM ways to sequences of directed segments at each via node/way."""
    turns, sequences = [], []
    way_edges, node_edges = defaultdict(list), defaultdict(list)
    for i, edge in enumerate(segments):
        way_edges[edge.way.id].append(i)
        node_edges[edge.start].append(i)
        node_edges[edge.end].append(i)

    def modes(edge, via, arriving):
        segment = segments[edge]
        if (segment.end == via) == arriving:
            return segment.way.forward
        return segment.way.backward

    def follow(node, ways, chain, mask):
        # A via way may itself contain many junctions. Continue along that way
        # or consume the next member where they intersect.
        for eid in node_edges[node]:
            edge = segments[eid]
            active = mask & modes(eid, node, False)
            if not active or edge.way.id != ways[0]:
                continue
            step = 2 * eid + int(node == edge.end)
            if len(ways) == 1:
                yield chain + [step], active
            elif all(prev // 2 != eid for prev in chain):
                target = edge.end if node == edge.start else edge.start
                yield from follow(target, ways[1:], chain + [step], active)
                yield from follow(target, ways, chain + [step], active)

    for tags, members in relations:
        sources = [r for role, t, r in members if role == 'from' and t == 'w' and r in way_edges]
        targets = [r for role, t, r in members if role == 'to' and t == 'w' and r in way_edges]
        via = [r for role, t, r in members if role == 'via' and t == 'n']
        passes = [r for role, t, r in members if role == 'via' and t == 'w']
        for origin in sources:
            for dest in targets:
                for rule, mask in turn_types(tags):
                    only = rule.startswith('only_')
                    for first in way_edges[origin]:
                        segment = segments[first]
                        if passes:
                            for d, point in enumerate((segment.end, segment.start)):
                                active = mask & modes(first, point, True)
                                for path, bits in follow(point, passes + [dest], [2 * first + d], active):
                                    sequences.append(dict(edges=path, mask=bits, only=only))
                        elif len(via) == 1 and via[0] in vertices:
                            point = vertices[via[0]]
                            if point not in (segment.start, segment.end):
                                continue
                            for last in node_edges[point]:
                                if segments[last].way.id != dest:
                                    continue
                                if origin == dest and (rule.endswith('u_turn') != (first == last)):
                                    continue
                                bits = mask & modes(first, point, True) & modes(last, point, False)
                                if bits:
                                    turns.append({'via': point, 'from': first, 'to': last,
                                                  'only': only, 'mask': bits})

    # A bollard or gate blocks the crossing without deleting the roads up to it.
    for ref, allowed in barriers.items():
        if ref not in vertices:
            continue
        node = vertices[ref]
        for first in node_edges[node]:
            for last in node_edges[node]:
                bits = modes(first, node, True) & modes(last, node, False) & ~allowed
                if first != last and bits:
                    turns.append({'via': node, 'from': first, 'to': last, 'mask': bits, 'only': False})
    return turns, sequences


def gazetteer(places, roads):
    # Prefer stations and facilities over duplicate labels (platforms, entrances).
    result = []
    seen = defaultdict(list)
    for road in roads:
        if road.name:
            _, x, y = road.nodes[len(road.nodes) // 2]
            places.append((3, road.name, x / 1e6, y / 1e6))
    for priority, name, x, y in sorted(places):
        radius = .012 if priority == 3 else .001
        if not any(abs(x - u) < radius and abs(y - v) < radius for u, v in seen[name]):
            seen[name].append((x, y))
            result.append([name, x, y])
    return result


def build(target, timestamp, roads, places, relations, barriers):
    vertices, edges = split_roads(roads, barriers, relations)
    turns, sequences = turn_rules(vertices, edges, relations, barriers)
    names = {name: i for i, name in enumerate(dict.fromkeys(['', *(r.name for r in roads)]))}
    kinds = list(SPEED)
    xy = np.empty((len(vertices), 2), dtype='<i4')
    for road in roads:
        for ref, x, y in road.nodes:
            if ref in vertices:
                xy[vertices[ref]] = x, y
    shape = [(x, y) for e in edges for _, x, y in e.middle]
    offsets = np.cumsum([0, *(len(e.middle) for e in edges)], dtype='<u4')
    labels = gazetteer(places, roads)
    metadata = json.dumps({
        'timestamp': timestamp, 'kinds': kinds, 'names': list(names), 'turns': turns,
        'viaTurns': sequences, 'places': labels,
        'roundabouts': [i for i, e in enumerate(edges) if e.way.roundabout],
    }, separators=(',', ':'), ensure_ascii=False).encode('utf-8')

    # See decode.js. Keep all multi-byte columns aligned and use a shared buffer.
    with gzip.GzipFile(filename=target, mode='wb', mtime=0) as out:
        out.write(struct.pack('<4s4I', b'SZN1', len(vertices), len(edges), len(shape), len(metadata)))
        out.write(xy.tobytes())
        out.write(np.array([e.start for e in edges], '<u4').tobytes())
        out.write(np.array([e.end for e in edges], '<u4').tobytes())
        out.write(np.array([names[e.way.name] for e in edges], '<u4').tobytes())
        out.write(offsets.tobytes())
        out.write(np.array(shape, '<i4').tobytes())
        out.write(bytes(kinds.index(e.way.kind) for e in edges))
        out.write(bytes(e.way.speed for e in edges))
        out.write(bytes(e.way.forward for e in edges))
        out.write(bytes(e.way.backward for e in edges))
        out.write(metadata)
        print(f'{out.tell():,} bytes raw')
    print(f'{target.stat().st_size:,} bytes gzip; OSM {timestamp}')
    print(f'{len(roads):,} ways, {len(vertices):,} nodes, {len(edges):,} segments, {len(shape):,} shape points')
    print(f'{len(labels):,} labels, {len(turns):,} node rules, {len(sequences):,} via-way rules')
    print(f'bounds {xy.min(axis=0) / 1e6} – {xy.max(axis=0) / 1e6}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--out', type=Path, default=Path('public/data/graph.bin.gz'))
    args = parser.parse_args()
    args.out.parent.mkdir(exist_ok=True, parents=True)
    build(args.out, *collect(args.source))

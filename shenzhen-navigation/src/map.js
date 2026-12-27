import { Map, Marker, LngLatBounds, ScaleControl, setWorkerUrl } from 'maplibre-gl'
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { DATA_BOUNDS } from './engine/geo.js'

setWorkerUrl(mapWorkerUrl)

const zoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops]
const kind = ['get', 'k']
const round = { 'line-cap': 'round', 'line-join': 'round' }
const fill = (layer, color, minzoom = 8) => ({
  id: layer, source: 'city', 'source-layer': layer, type: 'fill', minzoom,
  paint: { 'fill-color': color },
})
function roads(layer, z, width, color, outline) {
  return {
    id: layer + (outline ? '-edge' : ''), source: 'city', 'source-layer': layer, type: 'line',
    minzoom: z, layout: round,
    paint: {
      'line-width': zoom(z, outline ? 1.8 : 1, 15, width + (outline ? 1.6 : 0), 19, 10 * width),
      'line-color': outline ? '#d1d8df' : color,
    },
  }
}

function names(layer, z, size, color, line = false) {
  return {
    id: layer + '-labels', source: 'city', 'source-layer': layer, type: 'symbol',
    minzoom: z, filter: ['has', 'n'],
    layout: {
      'text-field': ['get', 'n'], 'text-font': ['sans-serif'], 'text-size': size,
      'text-padding': 6, 'text-max-width': 8,
      ...(line ? { 'symbol-placement': 'line', 'symbol-spacing': 350, 'text-max-angle': 28 }
        : { 'symbol-sort-key': ['match', kind, 'city', 1, 'station', 2, 'park', 3, 4] }),
    },
    paint: { 'text-color': color, 'text-halo-width': 1.8, 'text-halo-color': '#ffffffed' },
  }
}

const empty = () => ({ type: 'FeatureCollection', features: [] })
const feature = (type, coordinates, k) => ({ type: 'Feature', properties: { k }, geometry: { type, coordinates } })
const line = (coords, k) => feature('LineString', coords, k)
const point = (coords, k) => feature('Point', coords, k)
const filter = value => ['==', kind, value]

function stroke(id, value, width, color, extra) {
  return {
    id, source: 'overlay', type: 'line', filter: filter(value), layout: round,
    paint: { 'line-width': width, 'line-color': color, ...extra },
  }
}

function dots(id, source, size, color, value) {
  return {
    id, source, type: 'circle', ...(value ? { filter: filter(value) } : {}),
    paint: { 'circle-radius': size, 'circle-color': color, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
  }
}

function style() {
  return {
    version: 8,
    sources: {
      city: {
        type: 'vector', minzoom: 8, maxzoom: 14, bounds: DATA_BOUNDS,
        tiles: [new URL(import.meta.env.BASE_URL + 'tiles/', location.href).href + '{z}/{x}/{y}.pbf?v=' + __MAP_VERSION__],
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
      },
      overlay: { type: 'geojson', data: empty() },
      nodes: { type: 'geojson', data: empty() },
    },
    layers: [
      { id: 'paper', type: 'background', paint: { 'background-color': '#edf0f4' } },
      fill('land', '#c9e8cc'),
      fill('blocks', ['match', kind, 'green', '#d1ebd2', '#e5e7ef'], 13),
      fill('water', '#abd9f7'),
      { id: 'river', type: 'line', source: 'city', 'source-layer': 'rivers',
        paint: { 'line-color': '#abd9f7', 'line-width': zoom(11, 1, 16, 6, 19, 22) } },
      fill('houses', '#dce1e8', 14.5),
      roads('paths', 14.1, 1.6, '#fff'),
      ...[true, false].flatMap(outline => [
        roads('streets', 12, 3.8, '#fff', outline),
        roads('roads', 11, 6.4, '#fff', outline),
        roads('major', 8, 7.4, ['match', kind, 'motorway', '#ffca83', 'trunk', '#ffda94', '#ffe4a4'], outline),
      ]),
      names('major', 11, 12, '#646059', true),
      names('roads', 12, 12, '#536073', true),
      names('streets', 14.5, 11.5, '#667386', true),
      { ...names('towns', 8, zoom(9, 15, 13, 18), '#344664'), maxzoom: 13.3 },
      names('places', 12, 13, ['match', kind, 'station', '#4662a7', 'park', '#277e50', '#536078']),
      names('poi', 14.6, 12, '#778394'),
      stroke('base-route', 'original', 6, '#7d8ca9', { 'line-dasharray': [2, 1.5] }),
      stroke('route-halo', 'route', 11, '#ffffff', { 'line-opacity': .92 }),
      stroke('route-edge', 'route', 8, '#1249cc'),
      stroke('route', 'route', 5, '#347cff'),
      { id: 'arrows', source: 'overlay', type: 'symbol', filter: filter('route'),
        layout: { 'symbol-placement': 'line', 'symbol-spacing': 95, 'text-field': '›', 'text-font': ['sans-serif'],
          'text-allow-overlap': true, 'text-keep-upright': false, 'text-size': 22, 'text-offset': [0, -.06] },
        paint: { 'text-color': 'white' } },
      stroke('custom', 'virtual', 5, '#9143db', { 'line-dasharray': [2, 1.6] }),
      stroke('closed', 'road', 7, '#f04852'),
      dots('junctions', 'nodes', 4, '#536783'),
      dots('blocked', 'overlay', 7, '#ef3544', 'node'),
      stroke('preview-edge', 'selected', 12, '#fff'),
      stroke('preview', 'selected', 8, '#ff8a20'),
      dots('tap', 'overlay', 8, '#ff8a20', 'tap'),
    ],
  }
}

export function createMap() {
  const map = new Map({
    container: 'map', style: style(), center: [113.955, 22.524], zoom: 12.5,
    maxZoom: 19, dragRotate: false, pitchWithRotate: false,
    attributionControl: { compact: false }, renderWorldCopies: false,
  })
  map.touchZoomRotate.disableRotation()
  map.keyboard.disableRotation()
  map.addControl(new ScaleControl({ maxWidth: 90 }), 'bottom-left')
  const markers = {}
  function marker(key, place) {
    markers[key]?.remove()
    if (!place) return
    const el = document.createElement('div')
    el.className = key === 'gps' ? 'gps' : 'pin ' + key
    if (key !== 'gps') {
      const label = document.createElement('span')
      label.textContent = place.name
      el.append(label)
    }
    markers[key] = new Marker({
      element: el, anchor: key === 'gps' ? 'center' : 'bottom',
      rotationAlignment: key === 'gps' ? 'map' : 'viewport',
    }).setLngLat(place.point).addTo(map)
  }

  function draw({ route, original, changes, selected, first, compare }) {
    const data = empty()
    if (compare && original) data.features.push(line(original.coordinates, 'original'))
    if (route) data.features.push(line(route.coordinates, 'route'))
    for (const item of changes) {
      data.features.push(item.type === 'node' ? point(item.point, 'node') : line(item.coordinates, item.type))
    }
    if (first) data.features.push(point(first, 'tap'))
    if (selected) {
      if (selected.coordinates?.length > 1) data.features.push(line(selected.coordinates, 'selected'))
      if (selected.point) data.features.push(point(selected.point, 'tap'))
    }
    map.getSource('overlay')?.setData(data)
  }

  function showNodes(points) {
    map.getSource('nodes')?.setData({ type: 'FeatureCollection', features: points.map(p => point(p, 'junction')) })
  }

  // The desktop card sits on the left, the mobile sheet below the useful map.
  function padding() {
    const card = document.querySelector('#panel').getBoundingClientRect()
    if (window.matchMedia('(max-width: 720px)').matches) {
      return { top: Math.min(136, card.top * .4), left: 76, right: 76,
        bottom: innerHeight - card.top + Math.min(48, card.top * .15) }
    }
    return { top: Math.min(115, innerHeight * .26), left: card.right + 90, right: 115,
      bottom: Math.min(90, innerHeight * .2) }
  }

  function overview(points, duration = 430) {
    if (!points.length) return
    const box = new LngLatBounds()
    for (const p of points) box.extend(p)
    map.fitBounds(box, { padding: padding(), maxZoom: 17.5, linear: true, duration })
  }

  function focus(center, zoom = 16, bearing = 0) {
    const p = padding()
    // MapLibre eases through the shortest angle and keeps the offset in screen pixels.
    map.easeTo({ center, zoom, bearing, duration: 380, offset: [(p.left - p.right) / 2, (p.top - p.bottom) / 2] })
  }
  function locate(coords, heading) {
    if (markers.gps) markers.gps.setLngLat(coords)
    else marker('gps', { point: coords })
    markers.gps.getElement().classList.toggle('oriented', Number.isFinite(heading))
    markers.gps.setRotation(heading)
  }
  return { map, marker, draw, showNodes, overview, focus, locate }
}

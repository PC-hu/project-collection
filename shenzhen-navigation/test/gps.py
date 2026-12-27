"""Run against the root dist/ after npm run build. Uses Chromium's GPS override."""

import json
import math
import os
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


# Observe real watchPosition callbacks and the page's actual routing worker.
# Neither the browser's positions nor routing requests/results are replaced here.
OBSERVE = """
window.probe = { routes: [], fixes: 0, watches: new Set(), notices: [] }
const post = Worker.prototype.postMessage
Worker.prototype.postMessage = function (request, ...rest) {
  if (request?.type === 'route' && request.args) {
    const record = { request: request.args[0] }
    probe.routes.push(record)
    this.addEventListener('message', function receive({data}) {
      if (data.id !== request.id) return
      record.route = data.value?.route
      record.original = data.value?.original
      this.removeEventListener('message', receive)
    })
  }
  return post.call(this, request, ...rest)
}
const geo = navigator.geolocation
const watch = geo.watchPosition.bind(geo), clear = geo.clearWatch.bind(geo)
geo.watchPosition = (receive, ...args) => {
  const id = watch(position => { probe.fixes++; receive(position) }, ...args)
  probe.watches.add(id)
  return id
}
geo.clearWatch = id => { probe.watches.delete(id); clear(id) }
document.addEventListener('DOMContentLoaded', () => {
  const toast = document.querySelector('#toast')
  if (toast) new MutationObserver(() => probe.notices.push(toast.textContent))
    .observe(toast, {childList:true, subtree:true, characterData:true})
})
"""


def gps(point):
    return dict(longitude=point[0], latitude=point[1], accuracy=5)


def move(page, point):
    count = page.evaluate("probe.fixes")
    page.context.set_geolocation(gps(point))
    page.wait_for_function("count => probe.fixes > count", arg=count)


def check_follow(page):
    # On desktop the map's usable area is to the right of the planning card.
    page.wait_for_function("""() => {
      const p = document.querySelector('.gps')?.getBoundingClientRect()
      const panel = document.querySelector('#panel').getBoundingClientRect()
      return p && Math.abs(p.x + p.width / 2 - (panel.right + innerWidth) / 2) < 60
        && Math.abs(p.y + p.height / 2 - innerHeight / 2) < 60
    }""")


def check_orientation(page, start):
    # Playwright's geolocation helper omits speed and heading. Use Chromium's
    # full override at a fixed start, so only the camera angle can change.
    cdp = page.context.new_cdp_session(page)

    def course(heading, speed):
        count = page.evaluate('probe.fixes')
        cdp.send('Emulation.setGeolocationOverride', dict(gps(start), heading=heading, speed=speed))
        page.wait_for_function("count => probe.fixes > count", arg=count)

    def bearing(degrees):
        # Measure the destination relative to the GPS dot on the rendered map.
        page.wait_for_function("""degrees => {
          const {from, to} = probe.routes.at(-1).request
          const geo = Math.atan2((to[0] - from[0]) * Math.cos(from[1] * Math.PI / 180), to[1] - from[1])
          const p = document.querySelector('.gps').getBoundingClientRect()
          const t = document.querySelector('.pin.to').getBoundingClientRect()
          const screen = Math.atan2(t.left + t.width/2 - p.left - p.width/2, p.top + p.height/2 - t.bottom)
          return Math.cos(geo - screen - degrees * Math.PI / 180) > .99999
        }""", arg=degrees)
        check_follow(page)

    heading = page.get_by_role('button', name='行进方向朝上')
    north = page.get_by_role('button', name='北向朝上')
    expect(heading).to_have_attribute('aria-pressed', 'true')
    course(90, 8)
    bearing(90)
    north.click()
    expect(north).to_have_attribute('aria-pressed', 'true')
    bearing(0)
    course(270, 0.2)
    heading.click()
    bearing(90)
    page.locator('#zoomOut').click()
    expect(page.locator('#follow')).to_have_text('回到当前位置')
    course(315, 8)
    page.locator('#follow').click()
    bearing(315)
    cdp.detach()
    print('OK · GPS 地图旋转、北向切换、低速保持、手动缩放后恢复跟随')


def edit_during_navigation(page, route, middle):
    # Select a road on the upcoming part of this route, not the current GPS match.
    edges = route['edges']
    here = next(i for i, edge in enumerate(edges) if middle in edge['coordinates'])
    road = next(edge for edge in edges[here + 4:] if edge['type'] == 'road' and edge['distance'] > 100)
    page.locator('[data-tab="edit"]').click()
    with page.expect_download() as download:
        page.locator('#export').click()
    backup = json.loads(download.value.path().read_text(encoding='utf-8'))
    assert backup['edits'] == []
    change = {'type': 'road', 'id': road['id']}
    backup['edits'].append(change)
    page.locator('#file').set_input_files({
        'name': 'closure.json', 'mimeType': 'application/json', 'buffer': json.dumps(backup).encode()
    })
    page.wait_for_function("probe.routes.at(-1)?.original && probe.routes.at(-1)?.route")
    changed = page.evaluate('probe.routes.at(-1)')
    assert math.dist(changed['request']['from'], middle) < .0001
    assert changed['request']['edits'] == [change]
    assert road['id'] in [edge['id'] for edge in changed['original']['edges']]
    assert road['id'] not in [edge['id'] for edge in changed['route']['edges']]
    assert changed['route']['duration'] > changed['original']['duration']
    page.locator('#undo').click()
    page.wait_for_function("probe.routes.at(-1)?.route && !probe.routes.at(-1).request.edits.length")
    assert page.evaluate('probe.routes.at(-1).route.coordinates') == changed['original']['coordinates']
    page.locator('[data-tab="plan"]').click()
    expect(page.locator('#navigation')).to_be_visible()
    page.locator('#follow').click()
    assert page.evaluate('probe.watches.size') == 1
    print(f"OK · 导航中拉黑{road['name']}路段，从当前位置绕行，撤销后恢复原路线")


def navigate(page, base):
    page.add_init_script(OBSERVE)
    page.goto(base + '/portal/')
    page.locator('nav a[href="../shenzhen-navigation/"]').click()
    page.wait_for_url(base + '/shenzhen-navigation/')
    page.wait_for_function("probe.routes.at(-1)?.route", timeout=60000)
    start = page.evaluate("probe.routes.at(-1).request.from")
    page.context.set_geolocation(gps(start))
    page.locator('#start').click()
    expect(page.locator('#navigation')).to_be_visible(timeout=15000)
    page.wait_for_function("probe.watches.size === 1 && probe.fixes && probe.routes.at(-1)?.route")
    check_follow(page)
    expect(page.locator('#eta')).to_have_text(re.compile(r'\d+:\d+'))
    check_orientation(page, start)
    direction = page.locator('#instruction').inner_text()
    before = page.locator('#remaining').inner_text()
    assert direction and before

    # Headless Chromium keeps tabs visible. Exercise the app's lifecycle handler
    # by dispatching the actual events with the corresponding visibility states.
    watches = page.evaluate("""() => {
      const active = []
      for (const state of ['hidden', 'visible']) {
        Object.defineProperty(document, 'visibilityState', {value: state, configurable:true})
        Object.defineProperty(document, 'hidden', {value: state === 'hidden', configurable:true})
        document.dispatchEvent(new Event('visibilitychange'))
        active.push(probe.watches.size)
      }
      delete document.visibilityState
      delete document.hidden
      return active
    }""")
    assert watches == [0, 1], watches

    # Move through the real route. Confirm a large position jump with a second
    # fix nearby, just as a GPS receiver would after regaining a signal.
    result = page.evaluate('probe.routes.at(-1)')
    line = result['route']['coordinates']
    target = result['request']['to']
    middle = line[len(line) // 2]
    move(page, middle)
    move(page, [middle[0] + .000002, middle[1]])
    expect(page.locator('#instruction')).not_to_have_text(direction)
    expect(page.locator('#remaining')).not_to_have_text(before)
    check_follow(page)
    print('OK · Portal → GPS 跟随、前台恢复、转向更新、剩余距离与到达时间')
    edit_during_navigation(page, result['route'], middle)

    # Pick a location well outside the route, on the opposite side of its origin.
    offset = math.copysign(.004, start[0] - target[0])
    away = [start[0] + offset, start[1]]
    count = page.evaluate('probe.routes.length')
    for i in range(4):
        move(page, [away[0], away[1] + i * .000004])
    page.wait_for_function("count => probe.routes.length > count && probe.routes.at(-1).route", arg=count)
    assert page.evaluate("probe.notices.some(text => text.includes('已偏离路线'))")
    new_start = page.evaluate('probe.routes.at(-1).request.from')
    assert math.dist(new_start, away) < .0001, new_start
    check_follow(page)
    page.locator('#stop').click()
    page.wait_for_function("probe.watches.size === 0")
    expect(page.locator('#navigation')).not_to_be_visible()
    print('OK · 持续偏航触发从当前位置重算，结束后停止定位')

    count = page.evaluate('probe.routes.length')
    page.locator('#start').click()
    page.wait_for_function('count => probe.watches.size === 1 && probe.routes.length > count && probe.routes.at(-1)?.route', arg=count)
    expect(page.locator('[data-orientation="heading"]')).to_have_attribute('aria-pressed', 'true')
    move(page, [target[0] - .00001, target[1]])
    if page.evaluate('probe.watches.size'):
        move(page, target)
    expect(page.locator('#turnIn')).to_have_text('已到达目的地')
    page.wait_for_function("probe.watches.size === 0")
    print('OK · 重启导航、到达提示与定位释放')


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    dist = Path(__file__).resolve().parents[2] / 'dist'
    if not (dist / 'shenzhen-navigation' / 'index.html').is_file():
        raise SystemExit('Run npm run build from the repository root first.')
    handler = partial(QuietHandler, directory=str(dist))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as playwright:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = playwright.chromium.launch(
            executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
            args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
        )
        page = browser.new_page(permissions=['geolocation'], viewport={'width': 1280, 'height': 800})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        try:
            navigate(page, f'http://127.0.0.1:{server.server_port}')
            assert not errors, errors
        finally:
            browser.close()
            server.shutdown()


if __name__ == '__main__':
    main()

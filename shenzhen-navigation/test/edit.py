"""Exercise the built Portal and navigation UI with genuine map clicks in Chromium."""

import math
import os
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from gps import OBSERVE, QuietHandler


# The two service roads in engine.test.js are separate OSM components.
WEST = [114.038781, 22.522443]
SOUTH = [114.038959, 22.521616]
BRIDGE = [[114.0391823, 22.5222721], [114.0391739, 22.521977]]


def result(page, previous=0):
    page.wait_for_function("""n => probe.routes.length > n &&
      Object.hasOwn(probe.routes.at(-1), 'route')""", arg=previous, timeout=60000)
    return page.evaluate('probe.routes.at(-1)')


def replan(page, selector):
    n = page.evaluate('probe.routes.length')
    page.locator(selector).click()
    return result(page, n)


def marker_tips(page):
    page.evaluate('probe.tips = null')
    page.wait_for_function("""() => {
      const tips = ['from', 'to'].map(key => {
        const b = document.querySelector('.pin.' + key)?.getBoundingClientRect()
        return b && [b.left + b.width/2, b.bottom]
      })
      if (tips.some(p => !p || p[0] < 0 || p[0] > innerWidth || p[1] < 0 || p[1] > innerHeight)) return false
      if (JSON.stringify(tips) !== JSON.stringify(probe.tips)) {
        probe.tips = tips
        probe.stableSince = performance.now()
      }
      return performance.now() - probe.stableSince > 150
    }""")
    return page.evaluate('probe.tips')


def check_free_pan(page):
    # At zoom 8 the default endpoints are about 16 px apart. Go below the
    # lowest tile zoom, then drag past the old western edge of the map.
    initial = marker_tips(page)
    page.emulate_media(reduced_motion='reduce')
    for _ in range(8):
        page.locator('#zoomOut').click()
    zoomed = marker_tips(page)
    assert math.dist(*zoomed) < 12, zoomed
    page.mouse.move(600, 400)
    page.mouse.down()
    page.mouse.move(950, 400, steps=8)
    page.mouse.up()
    assert marker_tips(page)[0][0] > zoomed[0][0] + 300
    page.locator('#overview').click()
    for a, b in zip(initial, marker_tips(page)):
        assert math.dist(a, b) < 3, (a, b)
    page.emulate_media(reduced_motion='no-preference')
    print('OK · 缩小至最低瓦片层级以下，跨界拖动并全览恢复')


def project(page, request):
    # Recover the Mercator transform from the two rendered marker tips.
    # The app is north-up with zero pitch. No test-only map API is necessary.
    start, end = marker_tips(page)

    def mercator(p):
        return math.radians(p[0]), -math.asinh(math.tan(math.radians(p[1])))

    a, b = mercator(request['from']), mercator(request['to'])
    scale = math.dist(start, end) / math.dist(a, b)

    def screen(point):
        x, y = mercator(point)
        return start[0] + (x - a[0]) * scale, start[1] + (y - a[1]) * scale

    return screen


def edit_road(page):
    before = result(page)
    expect(page.locator('#numbers')).to_be_visible()
    check_free_pan(page)
    page.locator('[data-tab="edit"]').click()
    page.locator('[data-tool="road"]').click()
    screen = project(page, before['request'])
    roads = [e for e in before['route']['edges'] if e['type'] == 'road']
    road = max(roads[2:-2], key=lambda e: e['distance'])
    points = road['coordinates']
    a, b = max(zip(points, points[1:]), key=lambda pair: math.dist(*pair))
    middle = [(a[0] + b[0])/2, (a[1] + b[1])/2]
    page.mouse.click(*screen(middle))
    expect(page.locator('#apply')).to_have_text('确认拉黑道路')
    expect(page.locator('#selectionText')).to_have_text(road['name'])
    changed = replan(page, '#apply')
    closure = [{'type': 'road', 'id': road['id']}]
    assert changed['request']['edits'] == closure, (changed['request'], road)
    assert changed['original']['coordinates'] == before['route']['coordinates']
    if changed['route']:
        assert all(s['id'] != road['id'] for s in changed['route']['edges'])
        assert changed['route']['duration'] >= before['route']['duration']
    expect(page.locator('#count')).to_have_text('1')
    page.reload()
    restored = result(page)
    assert restored['request']['edits'] == closure
    assert restored['route'] == changed['route']
    page.locator('[data-tab="edit"]').click()
    original = replan(page, '#changes .road button.link')
    assert original['request']['edits'] == []
    assert original['route'] == before['route']
    print(f"OK · 点选并禁行{road['name']}，原始路线对比、刷新恢复与解除后重算")

    page.locator('[data-tool="node"]').click()
    screen = project(page, original['request'])
    junction = points[-1]
    page.mouse.click(*screen(junction))
    expect(page.locator('#apply')).to_have_text('确认拉黑节点')
    blocked = replan(page, '#apply')
    assert [e['type'] for e in blocked['request']['edits']] == ['node']
    assert not blocked['route'] or junction not in blocked['route']['coordinates']
    assert replan(page, '#undo')['route'] == before['route']
    page.locator('[data-tab="plan"]').click()
    print('OK · 实点路段末端的节点，禁行后绕开路口，撤销后恢复')


def enter(page, field, point):
    page.locator('#' + field).click()
    page.locator('#' + field).fill(', '.join(map(str, point)))
    expect(page.locator('#results button')).to_have_count(1)
    route = replan(page, '#results button')
    assert route['request'][field] == point
    return route


def edit_bridge(page):
    enter(page, 'from', WEST)
    before = enter(page, 'to', SOUTH)
    assert before['route'] is None
    expect(page.locator('#message')).to_contain_text('无可行路线')
    page.locator('[data-tab="edit"]').click()
    page.locator('[data-tool="virtual"]').click()
    screen = project(page, before['request'])
    page.mouse.click(*screen(BRIDGE[0]))
    expect(page.locator('#selectionText')).to_contain_text('已选第一点')
    page.mouse.click(*screen(BRIDGE[1]))
    expect(page.locator('#apply')).to_have_text('添加虚拟道路')
    forward = replan(page, '#apply')
    assert forward['original'] is None
    assert forward['route'] and 120 < forward['route']['distance'] < 132
    assert any(s['type'] == 'virtual' for s in forward['route']['edges'])
    page.locator('[data-tab="plan"]').click()
    reverse = replan(page, '#swap')
    assert reverse['request']['from'] == SOUTH and reverse['request']['to'] == WEST
    assert reverse['original'] is None
    assert math.isclose(reverse['route']['distance'], forward['route']['distance'])
    assert any(s['type'] == 'virtual' for s in reverse['route']['edges'])
    page.locator('[data-tab="edit"]').click()
    removed = replan(page, '#changes .virtual button.link')
    assert removed['request']['edits'] == [] and removed['route'] is None
    expect(page.locator('#message')).to_contain_text('无可行路线')
    print(f"OK · 断路间两点新增虚拟道路，双向可达 {forward['route']['distance']:.1f} 米，删除后无路")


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
        page = browser.new_page(viewport={'width': 1440, 'height': 900})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        try:
            page.add_init_script(OBSERVE)
            base = f'http://127.0.0.1:{server.server_port}'
            page.goto(base + '/portal/')
            page.locator('nav a[href="../shenzhen-navigation/"]').click()
            page.wait_for_url(base + '/shenzhen-navigation/')
            edit_road(page)
            edit_bridge(page)
            assert not errors, errors
        finally:
            browser.close()
            server.shutdown()


if __name__ == '__main__':
    main()

"""Touch interactions on the built Portal and Shenzhen app. No external services."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from gps import QuietHandler, gps


def check_follow(page):
    page.wait_for_function("""() => {
      const p = document.querySelector('.gps')?.getBoundingClientRect()
      const panel = document.querySelector('#panel').getBoundingClientRect()
      return p && Math.abs(p.x + p.width / 2 - innerWidth / 2) < 4 &&
        Math.abs(p.y + p.height / 2 - (panel.top / 2 + 44)) < 12
    }""")


def check(browser, base):
    context = browser.new_context(
        is_mobile=True, has_touch=True, viewport={'width': 390, 'height': 844},
        permissions=['geolocation'], geolocation=gps([114.055832, 22.54443]))
    page = context.new_page()
    page.set_default_timeout(30000)
    errors, requests = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else requests.append(r.url))
    page.goto(base + '/portal/')
    page.locator('nav a[href="../shenzhen-navigation/"]').tap()
    page.wait_for_url(base + '/shenzhen-navigation/')
    expect(page.locator('#start')).to_be_enabled(timeout=60000)
    expect(page.locator('#distance')).to_contain_text('公里')
    assert any('/tiles/' in url for url in requests)
    assert page.evaluate('document.documentElement.scrollWidth == innerWidth')
    page.locator('#fold').tap()
    expect(page.locator('#fields')).not_to_be_visible()
    page.locator('#fold').tap()
    page.locator('#myPlace').tap()
    expect(page.locator('#from')).to_have_value('我的位置', timeout=20000)
    page.locator('#to').tap()
    page.locator('#to').fill('深圳北站')
    page.locator('#results button').first.tap()
    expect(page.locator('#to')).to_have_value('深圳北站')
    for mode in ['bike', 'walk', 'drive']:
        page.locator(f'[data-mode="{mode}"]').tap()
        expect(page.locator('#start')).to_be_enabled(timeout=20000)
        expect(page.locator('#distance')).to_contain_text('公里')
    page.locator('[data-strategy="distance"]').tap()
    page.locator('#steps').tap()
    expect(page.locator('#content')).to_contain_text('到达目的地')
    page.locator('#dismiss').tap()
    print('OK · 手机门户、定位、地名搜索、切换模式与偏好、转向列表')

    page.locator('#start').tap()
    expect(page.locator('#remaining')).to_contain_text('分钟', timeout=20000)
    expect(page.locator('.gps.oriented')).to_be_visible()
    check_follow(page)
    page.locator('#fold').tap()
    check_follow(page)
    page.locator('#fold').tap()
    check_follow(page)
    page.get_by_role('button', name='北向朝上').tap()
    expect(page.locator('[data-orientation="north"]')).to_have_attribute('aria-pressed', 'true')
    check_follow(page)
    page.locator('#stop').tap()
    expect(page.locator('#start')).to_be_enabled(timeout=20000)
    page.locator('[data-tab="edit"]').tap()
    page.locator('[data-tool="node"]').tap()
    page.locator('#locate').tap()
    check_follow(page)
    p = page.locator('.gps').bounding_box()
    page.touchscreen.tap(p['x'] + 11, p['y'] + 11)
    expect(page.locator('#apply')).to_have_text('确认拉黑节点', timeout=12000)
    page.locator('#apply').tap()
    expect(page.locator('#count')).to_have_text('1')
    page.reload()
    expect(page.locator('#count')).to_have_text('1', timeout=60000)
    page.locator('[data-tab="edit"]').tap()
    page.once('dialog', lambda d: d.accept())
    page.locator('#reset').tap()
    expect(page.locator('#count')).to_be_hidden()
    assert sum('/data/graph.bin.gz' in url for url in requests) == 1
    assert not errors, errors
    print('OK · 手机模拟导航、触摸选点、拉黑节点、刷新恢复、复用路网缓存与重置')
    context.close()


if __name__ == '__main__':
    dist = Path(__file__).resolve().parents[2] / 'dist'
    handler = partial(QuietHandler, directory=str(dist))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as playwright:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                                             args=['--enable-unsafe-swiftshader'])
        try:
            check(browser, f'http://127.0.0.1:{server.server_port}')
        finally:
            browser.close()
            server.shutdown()

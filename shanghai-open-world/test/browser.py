"""Production smoke test from the built Portal. Requires Python Playwright + Chromium."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

dist = Path(__file__).resolve().parents[2] / 'dist'
slug = '/shanghai-open-world/'
if not (dist / 'shanghai-open-world/index.html').is_file():
    raise SystemExit('Run npm run build at the repository root first.')


def point(page, selector, pointer, top=0.5):
    box = page.locator(selector).bounding_box()
    return dict(x=box['x'] + box['width'] / 2, y=box['y'] + box['height'] * top, id=pointer)


def test(browser, base, mobile):
    page = browser.new_page(
        viewport=dict(width=844, height=390) if mobile else dict(width=1024, height=620),
        has_touch=mobile, is_mobile=mobile, service_workers='block')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not m.location['url'].endswith('/favicon.ico') else None)
    page.set_default_timeout(60000)
    page.goto(base + '/portal/')
    page.locator('nav a[href="../shanghai-open-world/"]').click()
    page.wait_for_url(base + slug)
    page.locator('#loading').wait_for(state='detached')

    assert page.locator('#scene').is_visible()
    assert page.locator('#place').inner_text() == '外滩'
    assert not errors, errors
    if mobile:
        page.locator('#photoBtn').tap()
    else:
        page.keyboard.press('p')
    page.wait_for_url(base + slug + '?view=bund')
    page.locator('#photoExit').wait_for()
    assert page.locator('#hud').is_hidden()
    assert abs(page.locator('#scene').evaluate('(c) => c.width / c.height') - 1.5) < 0.01
    if mobile:
        page.locator('#photoHide').tap()
        assert page.locator('#photoTools').is_hidden()
        page.locator('#scene').tap()
        page.locator('#photoExit').tap()
    else:
        page.keyboard.press('h')
        assert page.locator('#photoTools').is_hidden()
        page.keyboard.press('Escape')
    assert page.url == base + slug and page.locator('#hud').is_visible()
    assert not errors, errors
    if mobile:
        assert page.locator('#stick').is_visible()
        page.locator('button[data-mode="drive"]').tap()
        assert page.locator('body').get_attribute('data-mode') == 'drive'
        cdp = page.context.new_cdp_session(page)

        def touch(kind, touches):
            cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': touches})

        stick = point(page, '#stick', 1, 0.18)
        touch('touchStart', [stick])
        page.wait_for_function('parseFloat(document.querySelector("#reading").textContent)>2')
        touch('touchEnd', [])
        page.locator('button[data-mode="fly"]').tap()
        up = point(page, '[data-hold="up"]', 2)
        touch('touchStart', [stick, up])
        page.wait_for_function('parseFloat(document.querySelector("#reading").textContent)>5')
        touch('touchEnd', [])
        page.wait_for_function('!document.querySelector(".pressed")')
        page.locator('button[data-mode="walk"]').tap()
        assert page.locator('body').get_attribute('data-mode') == 'walk'
        page.locator('#mapBtn').tap()
        page.locator('#destinations button').nth(5).tap()
        page.wait_for_function('document.querySelector("#place").textContent === "陆家嘴"')
        page.set_viewport_size(dict(width=390, height=844))
        page.locator('#rotate').wait_for()
        page.set_viewport_size(dict(width=844, height=390))
        page.locator('#rotate').wait_for(state='hidden')
    else:
        page.keyboard.press('Escape')
        page.locator('#quality button').nth(0).click()
        with page.expect_download() as archive:
            page.locator('a[download]').click()
        with ZipFile(archive.value.path()) as contents:
            assert len([f for f in contents.namelist() if f.endswith('.glb')]) == 21
            assert 'aurora.glb' in contents.namelist()
            assert 'conference.glb' in contents.namelist()
            assert contents.testzip() is None
        page.locator('.resume').click()
        page.reload()
        page.locator('#loading').wait_for(state='detached')

        assert page.url == base + slug
        assert page.locator('#quality button').first.get_attribute('aria-pressed') == 'true'
        page.mouse.move(350, 240)
        page.mouse.down()
        page.mouse.move(460, 260)
        page.mouse.up()
        page.mouse.wheel(0, 180)
        page.keyboard.press('2')
        page.keyboard.down('w')
        page.wait_for_function('parseFloat(document.querySelector("#reading").textContent)>3')
        page.keyboard.up('w')
        page.keyboard.press('3')
        page.keyboard.down('Space')
        page.wait_for_function('parseFloat(document.querySelector("#reading").textContent)>5')
        page.keyboard.up('Space')
        page.keyboard.press('1')
        page.keyboard.press('m')
        page.locator('#beginTrial').click()
        page.keyboard.down('w')
        page.keyboard.down('Shift')
        page.wait_for_function('document.querySelector("#trialStats").textContent.startsWith("2/9")')
        page.keyboard.up('Shift')
        page.keyboard.up('w')
        page.keyboard.press('r')
        page.locator('#trial').wait_for(state='hidden')
        page.wait_for_function('document.querySelector("#place").textContent === "外滩"')
    assert not errors, errors
    print('PASS', 'touch landscape' if mobile else 'keyboard / mouse', page.url, flush=True)
    page.close()


with ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(dist))) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                args=['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
            for touch in [True, False]:
                test(browser, f'http://127.0.0.1:{server.server_port}', touch)
            browser.close()
    finally:
        server.shutdown()

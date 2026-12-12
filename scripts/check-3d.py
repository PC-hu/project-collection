"""Verify built 3D pages in Chromium. Pass a generated project directory to test it alone."""
import json
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
pages = {
    'mono-studio': 'mono-studio.html',
    'cooling-unit': 'cooling-unit.html',
    'tide-s1': 'S1.html',
    'chip-assembly': 'chip-model.html',
}


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_download(page, selector, path):
    if page.locator(selector).is_hidden() and page.locator('#save').count():
        page.locator('#save').click()
    with page.expect_download() as result:
        page.locator(selector).click()
    download = result.value
    assert download.suggested_filename == path.name
    assert download.path().read_bytes() == path.read_bytes(), path


def center(page):
    # Compare actual rendered pixels, excluding buttons, status text and header.
    page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    w, h = page.viewport_size['width'], page.viewport_size['height']
    return page.screenshot(clip={'x': w // 2 - 100, 'y': h // 2 - 105, 'width': 200, 'height': 180})


def check_online(page, slug, folder, offline):
    initial = center(page)
    spin = page.locator('#spin, #turn')
    spin.click()
    assert spin.get_attribute('aria-pressed') == 'true'
    page.mouse.move(350, 265)
    page.mouse.down()
    page.mouse.move(445, 290, steps=2)
    page.mouse.up()
    assert spin.get_attribute('aria-pressed') == 'false'
    assert center(page) != initial, 'rotation did not change the model'
    page.locator('#reset').click()
    if slug == 'chip-assembly':
        page.locator('#gap').press('Home')
        assert page.locator('#gapValue').inner_text() == '0%'
        page.locator('.tag').first.click()
        page.locator('#levelName').wait_for()
        page.locator('#return').click()
        page.locator('#reset').click()
        assert page.locator('#gap').input_value() == '75'
    else:
        page.locator('[data-view="2"]').click()
        assert page.locator('[data-view="2"]').get_attribute('aria-pressed') == 'true'
        page.locator('#reset').click()
        assert page.locator('[data-view="0"]').get_attribute('aria-pressed') == 'true'
        before = center(page)
        if slug == 'tide-s1':
            page.locator('[data-paint]').nth(2).click()
            assert page.locator('#tone').inner_text() == '朱砂红'
        elif page.locator('[data-finish]').count():
            page.locator('[data-finish]').nth(1).click()
        elif page.locator('#gap').count():
            page.locator('#gap').press('Home')
            assert page.locator('output').inner_text() == '0%'
        if page.locator('[data-finish], [data-paint], #gap').count():
            assert center(page) != before, slug + ' model did not respond'
    check_download(page, '#offline', folder / offline)
    if page.locator('#source').count():
        check_download(page, '#source', folder / Path(page.locator('#source').get_attribute('href')).name)
    elif slug == 'tide-s1':
        check_download(page, '#archive', folder / 'S1.zip')


def check_touch(page):
    initial = center(page)
    session = page.context.new_cdp_session(page)
    for kind, x in [('touchStart', 150), ('touchMove', 225), ('touchMove', 270), ('touchEnd', None)]:
        points = [{'x': x, 'y': 360}] if x else []
        session.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': points})
    assert center(page) != initial, 'touch drag did not change the model'
    page.locator('#reset').tap()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


def check(browser, url, folder, slug, offline, portal):
    for mobile in [False, True]:
        context = browser.new_context(
            viewport={'width': 390, 'height': 780} if mobile else {'width': 760, 'height': 530},
            reduced_motion='reduce', is_mobile=mobile, has_touch=mobile, offline=mobile,
        )
        print('Checking', slug, 'touch' if mobile else 'desktop', flush=True)
        page = context.new_page()
        page.set_default_timeout(60000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
        page.on('requestfailed', lambda r: errors.append(r.url))
        if mobile:
            page.on('request', lambda r: errors.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
            # Managed Chromium may prohibit file: navigation. Load the exact downloaded
            # HTML in an offline blank page with no origin or server to supply assets.
            page.set_content((folder / offline).read_text(encoding='utf8'))
        elif portal:
            page.goto(url + '/portal/')
            page.locator('nav a[href="../' + slug + '/"]').click()
            page.wait_for_url(url + '/' + slug + '/')
        else:
            page.goto(url + '/')
        page.locator('canvas[data-viewer="ready"]').wait_for()
        if mobile:
            check_touch(page)
        else:
            check_online(page, slug, folder, offline)
        assert not errors, (slug, errors)
        print('OK', slug, 'offline + touch' if mobile else 'desktop + downloads', flush=True)
        context.close()


def run(project=None):
    directory = (project or root) / 'dist'
    targets = pages
    if project:
        slug = json.loads((project / 'package.json').read_text())['name']
        targets = {slug: pages.get(slug, slug + '.html')}
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(directory))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                                                     args=['--enable-unsafe-swiftshader'])
                for slug, offline in targets.items():
                    folder = directory if project else directory / slug
                    check(browser, 'http://127.0.0.1:' + str(server.server_port), folder, slug, offline, not project)
                browser.close()
        finally:
            server.shutdown()


if __name__ == '__main__':
    run(Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else None)

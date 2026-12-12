"""Click each built app's Portal link in Chromium. Run after the root build."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

dist = Path(__file__).resolve().parents[1] / 'dist'
apps = sorted(p.parent.name for p in dist.glob('*/index.html') if p.parent.name != 'portal')
if not apps or not (dist / 'portal/index.html').is_file():
    raise SystemExit('Run npm run build from the repository root first.')


def check(base):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        page = browser.new_page(service_workers='block')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
        page.on('requestfailed', lambda r: errors.append(f'{r.failure} {r.url}'))
        expected = {f'{base}/{slug}/' for slug in apps}
        for slug in apps:
            page.goto(f'{base}/portal/')
            target = f'{base}/{slug}/'
            links = page.locator('nav a[href]')
            urls = links.evaluate_all('links => links.map(link => link.href)')
            missing = [url for url in urls if url.startswith(base + '/') and url.endswith('/') and url not in expected]
            if missing:
                raise AssertionError(f'Portal links without a built app: {missing}')
            if urls.count(target) != 1:
                raise AssertionError(f'Expected one Portal link to {target}, found {urls.count(target)}')
            links.nth(urls.index(target)).click()
            page.wait_for_url(target)
            page.reload()
            page.locator('body').wait_for(state='visible')
            if not page.title() or page.url != target or errors:
                raise AssertionError(f'{target} failed at {page.url}: {errors}')
            print(f'OK /portal/ → /{slug}/ · {page.title()}')
        browser.close()


handler = partial(SimpleHTTPRequestHandler, directory=str(dist))
with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        check(f'http://127.0.0.1:{server.server_port}')
    finally:
        server.shutdown()

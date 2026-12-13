"""Browser regression for the computer map. Run against Vite or a built preview."""
import os
from shutil import which

from playwright.sync_api import sync_playwright

URL = os.environ.get('SRAM_LAB_URL', 'http://127.0.0.1:27431/')
CHROMIUM = os.environ.get('CHROMIUM') or which('chromium')


def frames(page):
    page.evaluate('() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')


def locate(page, name):
    page.fill('#cpu-location', name)
    page.press('#cpu-location', 'Enter')
    assert page.get_attribute('#cpu-location-result', 'data-kind') != 'missing', name
    frames(page)


def check_trace(page, net):
    """Check actual highlighted pixels outside the minimap as well as selection state."""
    frames(page)
    canvas = page.locator('#cpu-map')
    assert canvas.get_attribute('data-active-net') == net
    assert canvas.get_attribute('data-net-visible') == 'true', net
    pixels = canvas.evaluate("""c => {
      const rgb = document.querySelector('#cpu-track').style.getPropertyValue('--probe')
      const [red, green, blue] = rgb.match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16))
      const rect = c.getBoundingClientRect()
      const mini = document.querySelector('#cpu-mini').getBoundingClientRect()
      const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      let count = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] !== red || data[i+1] !== green || data[i+2] !== blue || data[i+3] !== 255) continue
        const x = rect.left + (i / 4 % c.width) * rect.width / c.width
        const y = rect.top + Math.floor(i / 4 / c.width) * rect.height / c.height
        if (mini.width && x >= mini.left && y >= mini.top) continue
        count++
      }
      return count
    }""")
    assert pixels > 100, (net, pixels)
    return float(canvas.get_attribute('data-scale'))


def desktop(page):
    locate(page, 'ALU.C4')
    check_trace(page, 'ALU.C4')
    page.keyboard.press('f')
    page.wait_for_function("document.fullscreenElement?.id === 'computer-lab'")
    page.click('#cpu-net-fit')
    check_trace(page, 'ALU.C4')
    devices = set()
    for _ in range(8):
        page.click('#cpu-net-next')
        check_trace(page, 'ALU.C4')
        assert page.locator('#cpu-device-pins [data-net="ALU.C4"][aria-pressed="true"]').count()
        devices.add(page.text_content('#cpu-device-id'))
    assert len(devices) == 8
    page.click('#cpu-toggle-panel')
    page.click('#cpu-clock')
    assert page.get_attribute('#cpu-phase', 'data-cycle') == '1'
    page.click('#cpu-toggle-panel')
    page.evaluate('document.exitFullscreen()')
    page.wait_for_selector('#computer-lab:not(.is-expanded)')
    check_trace(page, 'ALU.C4')
    page.click('#cpu-zoom-home')
    initial = check_trace(page, 'ALU.C4')
    box = page.locator('#cpu-map').bounding_box()
    page.mouse.move(box['x'] + 18, box['y'] + 10)
    for _ in range(11):
        page.mouse.wheel(0, -305)
        scale = check_trace(page, 'ALU.C4')
    assert scale > initial * 100
    page.click('#cpu-net-remove')
    locate(page, 'R0C0_A_Q')
    for pin, net in [('a', 'BL0'), ('b', 'R0C0_Q'), ('gate', 'WL0')]:
        page.click(f'#cpu-device-pins [data-pin="{pin}"]')
        check_trace(page, net)
    assert page.locator('#cpu-probes li').count() == 3
    assert '18' in page.text_content('#cpu-track-meta')


def mobile(page):
    # Simulate an embedded page where native fullscreen is unavailable.
    locate(page, 'ALU.C4')
    page.tap('#cpu-fullscreen')
    assert page.evaluate("""() => {
      const r = document.querySelector('#computer-lab').getBoundingClientRect()
      return !document.fullscreenElement && r.width === innerWidth && r.height === innerHeight
    }""")
    page.tap('#cpu-net-fit')
    initial = check_trace(page, 'ALU.C4')
    box = page.locator('#cpu-map').bounding_box()
    cdp = page.context.new_cdp_session(page)
    for distance in [20, 35, 55, 75, 100]:
        fingers = [{'x': box['x'] + box['width'] * .3 + i * distance,
                    'y': box['y'] + box['height'] * .25, 'id': 2 + i} for i in (-1, 1)]
        event = 'touchStart' if distance == 20 else 'touchMove'
        cdp.send('Input.dispatchTouchEvent', {'type': event, 'touchPoints': fingers})
        frames(page)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    assert check_trace(page, 'ALU.C4') > initial * 3
    assert page.locator('#cpu-probes li').count() == 1
    page.keyboard.press('Escape')
    page.wait_for_selector('#computer-lab:not(.is-expanded)')
    check_trace(page, 'ALU.C4')


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=CHROMIUM)
    for test in [desktop, mobile]:
        touch = test == mobile
        size = {'width': 390, 'height': 844} if touch else {'width': 1440, 'height': 900}
        page = browser.new_page(viewport=size, is_mobile=touch, has_touch=touch, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        if touch:
            page.add_init_script("Object.defineProperty(document, 'fullscreenEnabled', {value: false})")
        page.goto(URL)
        if not page.is_visible('#computer-lab'):
            page.click('#mode-computer')
        page.wait_for_selector('#cpu-map[data-scale]')
        test(page)
        assert not errors, errors
        print('OK', test.__name__)
        page.close()
    browser.close()

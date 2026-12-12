"""Run with Python Playwright, Chromium and a running static server."""
from math import isclose, log10
import os
from playwright.sync_api import sync_playwright

url = os.environ.get("LAB_URL", "http://127.0.0.1:53729/")
errors = []


def check(page):
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.goto(url)
    assert page.locator("#name").inner_text() == "地球"
    assert page.locator("#ruler span").inner_text() == "12,756 km"
    page.wait_for_function("() => performance.getEntriesByType('resource').some(r => r.name.endsWith('earth.jpg'))")


def depth(page):
    return float(page.locator("#axis").get_attribute("aria-valuenow"))


def until(page, x):
    page.wait_for_function("x => Math.abs(Number(document.querySelector('#axis').ariaValueNow)-x)<1e-8",
                           arg=x, timeout=6000)


def fits(page):
    assert page.evaluate("""() => {
        const nav = document.querySelector('nav').getBoundingClientRect()
        const article = document.querySelector('#note').getBoundingClientRect()
        return nav.bottom<=innerHeight && article.bottom<=document.querySelector('footer').getBoundingClientRect().top+1
          && document.documentElement.scrollWidth<=innerWidth
    }"""), page.viewport_size


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"))
    page = browser.new_page(viewport=dict(width=1366, height=768))
    check(page)
    home = depth(page)
    low = log10(1.616255e-35)
    high = log10(92e9*9.46e15)
    page.evaluate("""() => {
        window.samples = []
        const axis = document.querySelector('#axis')
        new MutationObserver(() => samples.push(+axis.ariaValueNow)).observe(axis,{attributes:true,attributeFilter:['aria-valuenow']})
    }""")
    page.mouse.move(800, 300)
    page.mouse.wheel(0, -100)
    until(page, home-.25)
    samples = page.evaluate("samples")
    assert len(set(samples)) >= 4 and all(a >= b for a, b in zip(samples, samples[1:])), samples
    print(f'Chromium {browser.version}, wheel: {len(samples)} frames')
    page.keyboard.press("ArrowRight")
    until(page, home-.15)
    page.keyboard.press("Home")
    until(page, low)
    assert page.locator("#name").inner_text() == "普朗克长度"
    assert page.locator("#plus").is_disabled()
    page.keyboard.press("End")
    until(page, high)
    assert page.locator("#name").inner_text() == "可观测宇宙"
    assert page.locator("#minus").is_disabled()
    assert "920 亿光年" in page.locator("#value").inner_text()
    page.locator("#source").click()
    assert "NASA" in page.locator("dialog").inner_text()
    page.keyboard.press("Escape")
    page.locator("#reset").click()
    until(page, home)
    # Cover the full range without using navigation shortcuts.
    for ticks, delta, expected in [(44, -400, low), (63, 400, high)]:
        for _ in range(ticks):
            page.mouse.wheel(0, delta)
        until(page, expected)
    print("Wheel-only sweep from Earth to both endpoints passed")
    page.emulate_media(reduced_motion="reduce")
    page.locator("#catalog").click()
    count = page.locator(".item").count()
    assert count == 23
    for i in range(count):
        if i:
            page.locator("#catalog").click()
        item = page.locator(".item").nth(i)
        name = item.inner_text().splitlines()[0]
        item.click()
        assert page.locator("#name").inner_text() == name
        fits(page)
    print(f'Keyboard, endpoints, source and {count} catalogue links passed')
    for w, h in [(320,568),(375,667),(390,844),(768,1024),(844,390),(568,320),(1440,900)]:
        page.set_viewport_size(dict(width=w,height=h))
        for key in ['Home','0','End']:
            page.keyboard.press(key)
            fits(page)
    print('7 viewport sizes passed')
    phone = browser.new_page(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True,device_scale_factor=2)
    check(phone)
    cdp = phone.context.new_cdp_session(phone)

    def touch(event, *coords):
        cdp.send('Input.dispatchTouchEvent',dict(type='touch'+event,
                 touchPoints=[dict(x=x,y=y,id=i) for i,(x,y) in enumerate(coords)]))
        phone.wait_for_timeout(50)

    touch('Start',(175,240))
    touch('Move',(175,330))
    touch('End')
    until(phone,home+.5)
    touch('Start',(150,220),(230,220))
    touch('Move',(110,220),(270,220))
    touch('End')
    until(phone,home+.5-log10(2))
    touch('Start',(110,220),(270,220))
    touch('Move',(150,220),(230,220))
    touch('End')
    until(phone,home+.5)
    box = phone.locator('#track').bounding_box()
    x,y = box['x'],box['y']+15
    touch('Start',(x+15,y))
    touch('Move',(x-2,y))
    until(phone,low)
    touch('Move',(x+box['width']/2,y))
    assert isclose(depth(phone),(low+high)/2,abs_tol=.005)
    touch('Move',(x+box['width']+3,y))
    touch('End')
    until(phone,high)
    phone.locator('nav [data-id="planck"]').tap()
    until(phone,low)
    phone.locator('nav [data-id="universe"]').tap()
    until(phone,high)
    assert not errors, errors
    print('Touch drag, pinch in both directions, axis sweep and endpoint taps passed')
    browser.close()

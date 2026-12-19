"""Run all six math presets through the web UI and check the physical outputs."""
import os
from shutil import which

from playwright.sync_api import sync_playwright

URL = os.environ.get('SRAM_LAB_URL', 'http://127.0.0.1:27431/')
CHROMIUM = os.environ.get('CHROMIUM') or which('chromium')


def check_result(page, cycles, led, result, a=None):
    page.wait_for_selector('#cpu-phase[data-halted="true"]', timeout=180_000)
    assert page.get_attribute('#cpu-phase', 'data-cycle') == str(cycles)
    assert page.text_content('#cpu-led-value') == led
    if a:
        assert page.text_content('[data-register="A"]') == a
    assert result in page.inner_text('#cpu-math-result')
    assert page.is_visible('#cpu-math-result')
    assert not page.is_visible('#cpu-failure')


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=CHROMIUM)
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    page.click('#mode-computer')
    assert page.input_value('#cpu-example') == 'increment'
    assert not page.is_visible('#cpu-try')
    for name, switches, cycles, led, result, a in [
        ('triple', '0x64', 28, '0x2C', '低 8 位为 44', '0x2C'),
        ('multiply', '0x64', 164, '0x2C', '积为 300', '0x01'),
        ('divide', '0x11', 144, '0x03', '商为 3，余数为 2', '0x02'),
        ('power', '0x04', 648, '0x51', '整数幂为 81', None),
        ('log2', '0x0C', 248, '0x03', '3.5547', '0x8E'),
        ('exp', '0x05', 380, '0xAE', '2.71875', None),
    ]:
        page.select_option('#cpu-example', name)
        page.click('#cpu-try')
        assert page.text_content('#cpu-switch-value') == switches
        check_result(page, cycles, led, result, a)
        print('OK', name, flush=True)

    # Selecting a new example changes the editor only. Manual assembly retains switches.
    page.select_option('#cpu-example', 'divide')
    assert '2.71875' in page.inner_text('#cpu-math-result')
    page.fill('#cpu-source', page.input_value('#cpu-source').replace('LDI 5', 'LDI 0'))
    assert not page.is_visible('#cpu-try')
    page.click('#cpu-assemble')
    assert page.text_content('#cpu-switch-value') == '0x05'
    assert not page.is_visible('#cpu-math-result')
    page.click('#cpu-run')
    check_result(page, 32, '0xFF', '除数不能为 0', '0xFF')
    page.fill('#cpu-source', 'HLT')
    page.click('#cpu-assemble')
    page.click('#cpu-instruction')
    assert page.get_attribute('#cpu-phase', 'data-halted') == 'true'
    assert not page.is_visible('#cpu-math-result')
    assert not errors, errors
    print('OK manual input and custom ROM')
    browser.close()

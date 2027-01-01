"""Regression checks for the built Portal entry, standalone preview or offline HTML."""
import argparse
import json
import os
import struct
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


def inspect(page, output):
    page.wait_for_selector("body[data-ready=yes]")
    assert page.locator("#cover").is_hidden()
    page.locator("#glasshouse").evaluate("image => image.decode()")
    assert page.locator("#atmosphere").evaluate("canvas => canvas.width > 300")
    triangles = int(page.locator("#triangles").inner_text().replace(",", ""))
    assert triangles > 1_000_000
    print("Full mesh loaded", triangles, flush=True)
    page.screenshot(path=output / "overview.png")
    with page.expect_download() as event:
        page.locator("#download").click()
    path = output / event.value.suggested_filename
    event.value.save_as(path)
    with path.open("rb") as stream:
        magic, version, size, length, kind = struct.unpack("<4sIII4s", stream.read(20))
        assert (magic, version, size, kind) == (b"glTF", 2, path.stat().st_size, b"JSON")
        doc = json.loads(stream.read(length))
    assert not doc.get("extensionsRequired")
    primitives = [p for mesh in doc["meshes"] for p in mesh["primitives"]]
    assert sum(doc["accessors"][p["indices"]]["count"] for p in primitives) == triangles * 3
    print("Exported and checked", path.name, flush=True)
    page.mouse.move(620, 366)
    page.mouse.wheel(0, -540)
    page.wait_for_selector("body.inspecting")
    page.keyboard.press("r")
    page.wait_for_selector("body:not(.inspecting)")
    # Pick the thorax. A non-finite target used to send the camera off the model.
    page.mouse.dblclick(640, 345)
    page.wait_for_selector("body.inspecting")
    page.screenshot(path=output / "focus.png")
    page.locator("#reset").click()
    page.wait_for_selector("body:not(.inspecting)")
    page.screenshot(path=output / "reset.png")
    print("Zoom, reset, double-click and second reset passed", flush=True)


def run():
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:54012/", help="Viewer URL, or portal with --portal")
    parser.add_argument("--portal", action="store_true")
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    with sync_playwright() as playwright, tempfile.TemporaryDirectory(dir=root / "tests") as temporary:
        b = playwright.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"), args=["--enable-unsafe-swiftshader"]
        )
        page = b.new_page(viewport={"width": 1280, "height": 800}, reduced_motion="reduce")
        page.set_default_timeout(150000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
        if args.offline:
            page.context.set_offline(True)
            page.set_content((root / "offline/Aurelia.html").read_text())
        else:
            page.goto(args.url)
            if args.portal:
                page.locator('a[href="../aurelia/"]').click()
                page.wait_for_url("**/aurelia/")
                page.reload()
        output = args.out or Path(temporary)
        output.mkdir(parents=True, exist_ok=True)
        inspect(page, output)
        assert not errors, errors
        b.close()


if __name__ == "__main__":
    run()

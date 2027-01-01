"""Render the opening frame from the real mesh. Run alongside npm run dev."""

import base64
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"), args=["--enable-unsafe-swiftshader"]
    )
    page = browser.new_page()
    page.on("console", lambda m: print(m.text) if m.type == "error" else None)
    page.route("**/poster", lambda r: r.fulfill(content_type="text/html", body="<title>Poster</title>"))
    page.goto("http://localhost:54012/poster")
    image = page.evaluate("""async () => {
        const {cameraFor, loadModel} = await import('/src/scene.js')
        const {WebGLRenderer, Scene} = await import('/node_modules/three/build/three.module.js')
        const r = new WebGLRenderer({antialias:true,alpha:true})
        r.setSize(2700,1800)
        const scene = new Scene()
        scene.add((await loadModel()).root)
        // Keep the original poster crop. The viewer scales it to fit the garden.
        const camera = cameraFor(2700,1800)
        camera.position.setLength(10.86 / (2 * Math.tan(camera.fov * Math.PI / 360)))
        r.render(scene,camera)
        return r.domElement.toDataURL("image/webp",.94)
    }""")
    (root / "public/cover.webp").write_bytes(base64.b64decode(image.split(",")[1]))
    browser.close()

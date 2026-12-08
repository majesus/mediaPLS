"""Smoke test for the static UI; optional real WebR execution."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    executable = os.getenv("MEDIAPLS_CHROMIUM")
    if not executable and os.path.isfile("/usr/lib/chromium/chromium"):
        executable = "/usr/bin/chromium"
    browser = p.chromium.launch(executable_path=executable, args=["--no-sandbox"])
    for width in (390, 1280):
        page = browser.new_page(viewport={"width": width, "height": 900}, accept_downloads=True,
                                is_mobile=width < 560, has_touch=width < 560)
        page.set_default_timeout(10000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(os.getenv("MEDIAPLS_URL", "http://127.0.0.1:8765"))
        page.locator("#demo").click()
        page.locator("#open-measure").click()
        page.locator("#grid tbody tr").first.wait_for()
        assert page.locator("#grid tbody tr").count() == 9
        assert page.locator("#grid input:checked").count() == 9
        page.locator('[data-close="measure"]').last.click()
        page.locator("#open-structure").click()
        assert page.locator("#path-grid input:checked").count() == 3
        page.get_by_role("checkbox", name="Facilidad → Intención", exact=True).uncheck()
        assert page.locator("#path-grid input:checked").count() == 2
        page.get_by_role("checkbox", name="Facilidad → Intención", exact=True).check()
        assert page.locator("#path-grid input:checked").count() == 3
        page.locator('[data-close="structure"]').last.click()
        assert page.locator("#graph [data-edge]").count() == 3
        graph = page.locator("#graph").bounding_box()
        assert graph["x"] + graph["width"] <= width
        page.locator('[data-tab="estimate"]').click()
        with page.expect_download() as dl:
            page.locator("#code").click()
        assert dl.value.suggested_filename in ("analysis_data.csv", "mediaPLS.R")
        for panel, fields in [
            ("estimate", [("engine", "SEMinR (R) · PLS-SEM clásico, formativos y PLSc"), ("boot", "200 (prueba)")]),
            ("advanced", [("mod-path", "Facilidad → Intención"), ("mod-w", "Utilidad"), ("mod-reps", "200 · Prueba"),
                          ("mga-var", "Selecciona una columna de grupos"), ("mga-reps", "199 · Prueba")]),
            ("nca", [("ceiling", "CR-FDH · techo lineal")]),
        ]:
            page.locator(f'[data-tab="{panel}"]').click()
            if panel == "estimate":
                page.locator(".adv-engine > summary").click()
            for field, name in fields:
                details = page.locator(f"#{field} + details.ssel")
                summary = details.locator("summary")
                summary.click()
                radio = details.get_by_role("radio", name=name, exact=True)
                radio.wait_for(state="visible")
                assert radio.bounding_box()["width"] <= 20, field
                assert details.locator(".ms-list").evaluate("(el) => el.scrollWidth <= el.clientWidth"), field
                details.get_by_text(name, exact=True).last.click()
                assert name in summary.inner_text()
                page.keyboard.press("Escape")
            if panel == "advanced":
                boxes = page.locator(".interaction-controls summary").evaluate_all(
                    "(fields) => fields.map(e => { const {x,y,width,height}=e.getBoundingClientRect(); return {x,y,width,height}; })"
                )
                axis = "x" if width < 560 else "y"
                assert max(box[axis] for box in boxes)-min(box[axis] for box in boxes) <= 1
                assert max(box["height"] for box in boxes)-min(box["height"] for box in boxes) <= 1
        page.locator('[data-tab="estimate"]').click()
        assert not errors, errors
        print(f"PASS viewport {width}: demo, matrix, paths, export, dropdown labels and alignment")
        if os.getenv("WEBR_TEST") and width == 1280:
            page.locator("#run").click()
            page.wait_for_function("document.querySelector('#run').disabled === false", timeout=240000)
            print("WebR status:", page.locator("#status").inner_text())
            assert page.locator("#results h3").count() == 1
        page.close()
    browser.close()

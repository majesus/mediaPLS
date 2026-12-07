"""Smoke test for the static UI; optional real WebR execution."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    executable = "/usr/bin/chromium" if os.path.isfile("/usr/lib/chromium/chromium") else None
    browser = p.chromium.launch(executable_path=executable, args=["--no-sandbox"])
    for width in (390, 1280):
        page = browser.new_page(viewport={"width": width, "height": 900}, accept_downloads=True)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("http://127.0.0.1:8765")
        page.locator("#demo").click()
        page.locator("#open-measure").click()
        page.locator("#grid tbody tr").first.wait_for()
        assert page.locator("#grid tbody tr").count() == 9
        assert page.locator("#grid input:checked").count() == 9
        page.locator('[data-close="measure"]').last.click()
        page.locator("#open-structure").click()
        assert page.locator("#paths .tag").count() == 3
        assert page.locator("#graph-modal [data-edge]").count() == 3
        page.get_by_role("checkbox", name="Facilidad → Intención", exact=True).uncheck()
        assert page.locator("#graph-modal [data-edge]").count() == 2
        page.get_by_role("checkbox", name="Facilidad → Intención", exact=True).check()
        assert page.locator("#graph-modal [data-edge]").count() == 3
        page.locator('[data-close="structure"]').last.click()
        assert page.locator("#graph [data-edge]").count() == 3
        assert page.locator("body").evaluate("(e)=>e.scrollWidth") <= width
        page.locator('[data-tab="estimate"]').click()
        with page.expect_download() as dl:
            page.locator("#code").click()
        assert dl.value.suggested_filename in ("analysis_data.csv", "mediaPLS.R")
        assert not errors, errors
        print(f"PASS viewport {width}: demo, matrix, paths, export, responsive")
        if os.getenv("WEBR_TEST") and width == 1280:
            page.locator("#run").click()
            page.wait_for_function("document.querySelector('#run').disabled === false", timeout=240000)
            print("WebR status:", page.locator("#status").inner_text())
            assert page.locator("#results h3").count() == 1
        page.close()
    browser.close()

"""Smoke test for the static UI; optional real WebR execution."""
import os
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    executable = os.getenv("MEDIAPLS_CHROMIUM")
    if not executable and os.path.isfile("/usr/lib/chromium/chromium"):
        executable = "/usr/bin/chromium"
    browser = p.chromium.launch(executable_path=executable, args=["--no-sandbox"])
    for width in (390, 1280):
        context = browser.new_context(viewport={"width": width, "height": 900}, accept_downloads=True,
                                      is_mobile=width < 560, has_touch=width < 560)
        page = context.new_page()
        page.set_default_timeout(10000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(os.getenv("MEDIAPLS_URL", "http://127.0.0.1:8765"))
        page.locator("#demo").click()
        # El ejemplo abre automáticamente un modal con las 10 primeras filas.
        page.wait_for_selector("#preview-dialog[open]")
        assert "primeros 10 de 240 casos" in page.locator("#preview-note").inner_text()
        page.click("#preview-dialog [data-close-preview]")
        # Flujo real: el ejemplo se queda en 01 · Datos (descriptivos); la matriz se abre desde 02 · Configuración del modelo.
        page.locator("#descriptive table").first.wait_for()
        before_csv = page.locator("#descriptive").inner_text()
        page.set_input_files("#file", dict(name="dos.csv", mimeType="text/csv", buffer=b"a;b\n1;2\n3;4\n"))
        page.wait_for_selector("#csv-preview[open]")
        assert "2 columnas" in page.locator("#preview-data").inner_text()
        page.click("#preview-cancel")
        assert page.locator("#descriptive").inner_text() == before_csv
        preview = page.locator("#descriptive .chart-preview").first
        modal = page.get_by_role("dialog", name="Distribución de los indicadores", exact=False)
        preview.locator("svg").click()
        modal.wait_for()
        page.wait_for_function('document.querySelector("#chart-image").naturalWidth > 0')
        dialog_box = modal.bounding_box()
        assert 0 < dialog_box["x"] < width and dialog_box["x"] + dialog_box["width"] <= width
        assert modal.locator("#chart-close").evaluate("(el) => el === document.activeElement")
        # No se cierra al pulsar dentro del gráfico.
        modal.locator("img").click()
        assert modal.is_visible()
        page.mouse.click(2, 2)
        modal.wait_for(state="hidden")
        assert preview.evaluate("(el) => el === document.activeElement")
        preview.press("Enter")
        modal.wait_for()
        page.keyboard.press("Escape")
        modal.wait_for(state="hidden")
        assert preview.evaluate("(el) => el === document.activeElement")
        with page.expect_download() as fig_dl:
            preview.locator("..").get_by_role("button", name="Descargar SVG").click()
        assert fig_dl.value.suggested_filename.startswith("mediaPLS-desc-")
        assert fig_dl.value.suggested_filename.endswith(".svg")
        assert not modal.is_visible()
        page.locator('[data-tab="model"]').click()
        page.locator("#open-measure").click()
        page.locator("#grid tbody tr").first.wait_for()
        # Una fila por columna del archivo: 9 indicadores del TAM y la columna de grupo GRUPO, que no se asigna a ningún constructo.
        assert page.locator("#grid tbody tr").count() == 10
        assert page.locator("#grid input:checked").count() == 9
        assert page.locator("#grid tbody tr", has_text="GRUPO").locator("input:checked").count() == 0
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
                page.locator(".adv-engine").evaluate("(el) => { el.open = true; }")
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
        # «Guardar proyecto» es la última casilla del menú de etapas: visible y dentro del menú en todas las etapas.
        for stage in ("data", "model", "estimate", "nca", "advanced", "audit"):
            page.locator(f'[data-tab="{stage}"]').click()
            save_box = page.locator("nav.tabs #save-project-global").bounding_box()
            nav_box = page.locator("nav.tabs").bounding_box()
            assert save_box and nav_box["x"] <= save_box["x"] and save_box["x"] + save_box["width"] <= nav_box["x"] + nav_box["width"] + 1
            if width < 560:
                assert save_box["width"] >= nav_box["width"] - 4, "en móvil ocupa toda la fila"
        assert page.locator("#data #open-project").count() == 1 and page.locator("#save-project").count() == 0
        page.locator('[data-tab="estimate"]').click()
        assert not errors, errors
        print(f"PASS viewport {width}: demo, matrix, paths, export, dropdown labels and alignment")
        if os.getenv("ENGINE_TEST") == "python" and width == 1280:
            # Ejecución real del motor local en el navegador (Pyodide en un worker): confirma que la estimación no depende de R nativo.
            page.locator(".adv-engine").evaluate("(el) => { el.open = true; }")
            details = page.locator("#engine + details.ssel")
            details.locator("summary").click()
            details.get_by_text("Motor local en Python · solo PLS-SEM clásico con reflectivos", exact=True).last.click()
            page.keyboard.press("Escape")
            page.locator("#run").click()
            # status() escribe «Estimación completada · <motor>» al terminar; el texto del motor en #results puede estar
            # dentro de un <details> plegado (inner_text no lo incluye), por eso se usa text_content.
            page.wait_for_function("/Estimación completada|rror/.test(document.querySelector('#status').textContent)", timeout=300000)
            final = page.locator("#status").text_content()
            assert "Estimación completada · PLS-PM local (Python)" in final, final
            assert "PLS-PM local" in page.locator("#results").text_content()
            assert not errors, errors
            print("Python engine status:", final)
        if os.getenv("WEBR_TEST") and width == 1280:
            page.locator("#run").click()
            page.wait_for_function("document.querySelector('#run').disabled === false", timeout=240000)
            print("WebR status:", page.locator("#status").inner_text())
            assert page.locator("#results h3").count() == 1
        if width == 390 or (width == 1280 and os.getenv("ENGINE_TEST") == "python"):
            analyzed = width == 1280
            if analyzed:
                page.locator('[data-tab="nca"]').click()
                for key, value in [("ceiling","ce_fdh"),("perms","199")]:
                    page.locator("#"+key).evaluate("(el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));}",value)
                page.locator("#conditions input").first.check()
                page.locator("#confirmed").check()
                page.locator("#run-nca").click()
                page.wait_for_function("/NCA completado/.test(document.querySelector('#status').textContent)", timeout=180000)
            section = "nca" if analyzed else "advanced"
            page.locator(f'[data-tab="{section}"]').click()
            with page.expect_download() as save:
                page.locator("#save-project-global").click()
            assert save.value.suggested_filename.endswith(".mediapls.json")
            project = Path(save.value.path()).read_bytes()
            baseline = json.loads(project)
            assert bool(baseline["analyses"]["result"]) == analyzed
            assert bool(baseline["analyses"]["nca"]) == analyzed
            fresh = browser.new_context(accept_downloads=True)
            restored = fresh.new_page()
            fresh.route("**/python-worker.js**", lambda route: route.abort())
            fresh.route("https://webr.r-wasm.org/**", lambda route: route.abort())
            restored.goto(page.url)
            restored.locator("#descriptive table").first.wait_for()
            restored.on("dialog", lambda dialog: dialog.accept())
            restored.locator("#open-project").set_input_files({
                "name":"project.mediapls.json","mimeType":"application/json","buffer":project})
            restored.wait_for_function("/Proyecto abierto:/.test(document.querySelector('#project-status').textContent)")
            assert "no se han recalculado" in restored.locator("#project-status").text_content()
            assert restored.locator("#"+section).is_visible()
            with restored.expect_download() as again:
                restored.locator("#save-project-global").click()
            reopened = json.loads(Path(again.value.path()).read_bytes())
            assert reopened["analyses"] == baseline["analyses"]
            assert reopened["data"] == baseline["data"] and reopened["model"] == baseline["model"]
            assert reopened["settings"] == baseline["settings"]
            if analyzed:
                restored.locator('[data-tab="estimate"]').click()
                assert "PLS-PM local" in restored.locator("#results").text_content()
                restored.locator('[data-tab="nca"]').click()
                assert "Efecto" in restored.locator("#nca-results").text_content() or "Tamaño del efecto" in restored.locator("#nca-results").text_content()
            restored.locator('[data-tab="audit"]').click()
            assert restored.locator("#methods-heading").is_visible()
            assert restored.locator("#methods-download").is_enabled()
            if analyzed:
                ledger = restored.locator("#methods-results").text_content()
                assert "motor PLS-PM" in ledger and "implementación NCA" in ledger
                assert "Pyodide 0.27.7" in ledger and "NumPy" in ledger
                assert "Paquete seminr (R)" not in ledger
                assert "Paquete NCA (R)" not in ledger
            with restored.expect_download() as methods:
                restored.locator("#methods-download").click()
            method_text = Path(methods.value.path()).read_text()
            assert methods.value.suggested_filename == "mediaPLS-metodos.md"
            assert "Métodos: software y algoritmos" in method_text
            assert ("Pyodide 0.27.7" in method_text) == analyzed
            restored.locator('[data-tab="data"]').click()
            restored.locator("#open-project").set_input_files({"name":"resultados.json","mimeType":"application/json","buffer":b'{"results":[]}'})
            restored.locator("#alert-dialog").wait_for(state="visible")
            assert "archivo de proyecto" in restored.locator("#alert-body").text_content()
            fresh.close()
            print(f"PASS project roundtrip in fresh profile; saved analyses: {analyzed}")
        if width == 390:
            # Una conexión IndexedDB abierta sin Web Lock puede retrasar el
            # borrado. No debe bloquear la interfaz ni las exportaciones.
            blocker = page.context.new_page()
            blocker.goto(page.url)
            blocker.evaluate("""() => new Promise((resolve, reject) => {
                const path = '/mediaPLS-packages-webr-0.5.4-v1';
                const req = indexedDB.open(path, 21);
                req.onupgradeneeded = () => {
                    const files = req.result.createObjectStore('FILE_DATA');
                    const encode = new TextEncoder();
                    files.put({ contents: encode.encode('Package: NCA\\nVersion: 5.0.0\\n') }, path + '/NCA/DESCRIPTION');
                    files.put({ contents: encode.encode('Package: jsonlite\\nVersion: 2.0.0\\n') }, path + '/jsonlite/DESCRIPTION');
                    files.put({ contents: encode.encode('Package: NCA\\nVersion: 0.1\\n') }, path + '/corrupt/DESCRIPTION');
                };
                req.onsuccess = () => { window.cacheDb = req.result; resolve(); };
                req.onerror = () => reject(req.error);
            })""")
            page.locator('[data-tab="audit"]').click()
            page.locator('#clear-r-cache').locator('..').locator('summary').click()
            inventory = page.locator('#r-cache-inventory')
            page.wait_for_function('/NCA 5.0.0/.test(document.querySelector("#r-cache-inventory").textContent)')
            assert 'jsonlite 2.0.0' in inventory.text_content()
            assert 'corrupt' not in inventory.text_content()
            page.locator('#clear-r-cache').click()
            page.wait_for_function('/Borrado pendiente/.test(document.querySelector("#r-cache-status").textContent)')
            assert page.locator('#contract').is_enabled()
            with page.expect_download() as dl:
                page.locator('#contract').click()
            assert dl.value.suggested_filename.endswith(".json")
            blocker.close()
            page.wait_for_function('/Paquetes eliminados/.test(document.querySelector("#r-cache-status").textContent)')
            page.wait_for_function('/No hay paquetes guardados/.test(document.querySelector("#r-cache-inventory").textContent)')
            assert page.locator('#clear-r-cache').is_enabled()
            assert not errors, errors
            print("PASS: bloqueado por IndexedDB real, exportación disponible y borrado completado")
        context.close()
    browser.close()

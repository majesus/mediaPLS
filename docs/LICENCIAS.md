# Licencias, atribuciones y avisos

Este documento distingue lo **verificado** en esta revisión de lo que **no pudo verificarse**. Quien publique resultados o redistribuya el código debe comprobar cada licencia en su fuente.

## Licencia de mediaPLS

mediaPLS se distribuye bajo **licencia MIT**, © 2026 Manuel Jesús Sánchez Franco (archivo `LICENSE`), como mediaESS. La MIT cubre solo el código y los documentos originales; los motores incluidos son CC BY 4.0 y los paquetes de terceros conservan su licencia. Autoría, versión y licencia de cada componente: [NOTICE.md](../NOTICE.md). Antes de CRAN debe revisarse la compatibilidad con GPL de las dependencias y la política de propiedad intelectual de la institución del titular.

## Componentes incluidos en el repositorio

| Componente | Origen | Licencia | Estado |
|---|---|---|---|
| `assets/py/plspm_fallback.py` (PLS-PM 1.2.0) y `assets/py/nca_fallback.py` (NCA 1.0.0) | Skill `pls-sem-seminr` v2.4.0, de Manuel J. Sánchez-Franco / OpenAI | CC BY 4.0 (según la cabecera de la skill y el README) | Verificado en la skill. Copia sin modificar (SHA-256 idéntico al de `ENGINE_SHA256.txt`). CC BY 4.0 exige atribución, enlace a la licencia e indicar cambios |
| `assets/py/extras.py`, cambios de `bridge.py`, `app.js`, tests y documentos de esta auditoría | Nuevos, escritos con asistencia de IA (Claude) | MIT (la del repositorio) | Titular: Manuel Jesús Sánchez Franco, responsable de su revisión y publicación |
| Estilo visual | Inspirado en mediaESS (MIT, titular M. J. Sánchez-Franco) | MIT | Verificado |
| Datos de ejemplo (TAM) | Generados sintéticamente por la propia app | Sin datos de terceros | No son una investigación real |

La skill declara CC BY 4.0, una licencia no pensada para software y no aceptada como licencia de código por CRAN. Para publicar en CRAN habría que reescribir esos motores o conseguir que el titular los relicencie.

## Dependencias cargadas en tiempo de ejecución (no están en el repositorio)

| Dependencia | Uso | Licencia |
|---|---|---|
| Pyodide 0.27.7 | Motor Python en el navegador | MPL-2.0 (verificado en su repositorio) |
| WebR | R en el navegador | El repositorio de WebR indica que incluye R bajo GNU GPL v2 y v3 (verificado). La licencia propia de WebR no se verificó |
| SEMinR, NCA, cSEM, jsonlite (CRAN) | Estimación, NCA y multigrupo en WebR | Verificado en el campo `License` del `DESCRIPTION` de las versiones instaladas para la validación (2026-12-08): seminr 2.6.0 **GPL-3**, NCA 5.1.0 **GPL (≥ 3)**, cSEM 0.7.1 **GPL-3**. jsonlite **MIT + file LICENSE**. Son copyleft: no se redistribuye su código en este repositorio (WebR los descarga en el navegador del usuario). Una futura envoltura en R tendría que ser GPL-compatible |
| numpy, pandas, pyyaml | Motor local | **No verificado** (suelen ser BSD/MIT) |

Si algún paquete es GPL, redistribuirlo o enlazarlo en un producto empaquetado conlleva obligaciones de licencia que no se analizan aquí; cargarlos en el navegador del usuario desde su origen no es lo mismo que redistribuirlos.

## Avisos de integridad académica

- La aplicación es **experimental y no está validada para publicación científica**. Sus resultados no sustituyen una verificación con SEMinR, cSEM y NCA nativos en R, ni una revisión metodológica independiente.
- Los análisis añadidos (IPMA, CVPAT, mediación moderada, FIMIX-PLS, MICOM local) son **implementaciones propias sobre el motor local**: no son ejecuciones de SEMinR ni de cSEM. Se contrastaron numéricamente en R nativo con unos datos sintéticos (21 comparaciones, ver [validacion-r-nativo.md](validacion-r-nativo.md)); IPMA, BIPMA, CVPAT y FIMIX se contrastaron además con **seminrExtras** (32 comparaciones en total); **solo el índice de mediación moderada no tiene función equivalente** y se verificó por identidad algebraica y contra los coeficientes de seminr. La validación con un conjunto de datos no equivale a validez general ni a validación para publicación.
- La definición del benchmark IA de CVPAT sigue la de seminrExtras (media de entrenamiento de cada indicador) y **no se ha contrastado con el texto original** de Liengaard et al. (2021).
- Umbrales (cargas, fiabilidad, AVE, HTMT, VIF, R², f², d de NCA) son **guías**, no veredictos. El criterio de necesidad de NCA exige además argumento teórico.
- Ningún resultado establece causalidad. El ejemplo TAM es sintético.
- Las skills `pls-sem-seminr`, `nca-multiagent-study`, `score-nca` y `review-academic-nca-pls` se han usado como criterios de contraste; no se redistribuyen sus guías ni checklists. Esta app no ha sido evaluada con SCoRe ni PLS-Score.
- El código nuevo se redactó con asistencia de inteligencia artificial; el titular es responsable de revisarlo antes de publicarlo.

## Referencias metodológicas

Citadas de memoria, **sin contrastar con los textos originales en esta sesión**; verifique autoría, año y DOI antes de citarlas.

- Dul, J. (2016). Necessary Condition Analysis (NCA): Logic and methodology of "necessary but not sufficient" causality. *Organizational Research Methods*.
- Hahn, C., Johnson, M. D., Herrmann, A., & Huber, F. (2002). Capturing customer heterogeneity using a finite mixture PLS approach. *Schmalenbach Business Review*.
- Hair, J. F., Hult, G. T. M., Ringle, C. M., & Sarstedt, M. (2022). *A Primer on Partial Least Squares Structural Equation Modeling (PLS-SEM)* (3.ª ed.).
- Hayes, A. F. (2015). An index and test of linear moderated mediation. *Multivariate Behavioral Research*.
- Henseler, J., Ringle, C. M., & Sarstedt, M. (2015). A new criterion for assessing discriminant validity in variance-based structural equation modeling. *Journal of the Academy of Marketing Science*.
- Henseler, J., Ringle, C. M., & Sarstedt, M. (2016). Testing measurement invariance of composites using partial least squares. *International Marketing Review*.
- Liengaard, B. D., et al. (2021). Prediction: Coveted, yet forsaken? Introducing a cross-validated predictive ability test in partial least squares path modeling. *Decision Sciences*.
- Ringle, C. M., & Sarstedt, M. (2016). Gain more insight from your PLS-SEM results: The importance-performance map analysis. *Industrial Management & Data Systems*.
- Shmueli, G., et al. (2019). Predictive model assessment in PLS-SEM: Guidelines for using PLSpredict. *European Journal of Marketing*.

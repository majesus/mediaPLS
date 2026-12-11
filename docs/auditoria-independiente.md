# Respuesta a la auditoría independiente (2026-12-11)

Auditoría de solo lectura sobre el commit `5eab69b`, con ocho incidencias de resultados (PLS-01 a PLS-08) y una de cobertura (PLS-09). Cada incidencia se verificó de nuevo sobre ese commit antes de corregirla. Se distingue lo **reproducido** (ejecutado con el contraejemplo o por inyección de fallo) de lo **confirmado por lectura** del código. Los motores originales `nca_fallback.py` y `plspm_fallback.py` (CC BY 4.0) no se modifican: las correcciones están en `extras.py`, `bridge.py`, `advanced.R`, `robustness.R` y `app.js`.

## Resultado

| Id | Verificación | Corrección | Prueba de regresión |
|---|---|---|---|
| PLS-01 | Reproducido: *d* = 0,530 y 0,038 frente a 0,590 y 0,102 de NCA 5.1.0 (ejecutado en R nativo) | `extras._ce_fdh_effect` sustituye a `nca_fallback.effect_size_ce_fdh` en el módulo cargado: la franja entre el mínimo teórico de X y el menor X observado es zona vacía (`p_scope_ceiling`). Una sola geometría para el área, las permutaciones y la línea del gráfico (`bridge.necessity`) | `test_extras.py` (tres contraejemplos, incluido un único punto de techo, y la prueba de permutación); `validate_advanced.R` A7–A9 frente a NCA nativo |
| PLS-02 | Reproducido: Y = 80, 90 y 100 % devolvían «NN» con 0 casos; NCA devuelve NA | `extras._bottleneck_table` sustituye a `bottleneck_table`: NN, mínimo estimable y NA (sin recuento ni punto en el gráfico). Texto de las tablas en `app.js` | `test_extras.py`; A7b–A9b frente a NCA nativo |
| PLS-03 | Reproducido: 24 casos entre 6 y 7 con escala declarada 1–5 dan un desempeño IPMA de 137,9 y 136,8 (0–100) en el código auditado; `_scores100` no validaba la escala | `_check_scale`: error con indicador, rango observado y filas antes de IPMA, BIPMA, robustez, puntuaciones 0–100 y NCA teórico; sin recorte | `test_extras.py` (24 casos entre 6 y 7 con escala 1–5; cinco módulos) |
| PLS-04 | Reproducido por inyección de fallo: con 0 permutaciones válidas, paso 2 = verdadero | Paso 2 con tres estados: no aplicable (indicador único), evaluado y no evaluable (< 90 % de permutaciones válidas, mismo criterio que el multigrupo); recuentos por constructo | `test_extras.py` (0 y 8 de 10 válidas; indicador único); `test_dom.cjs` |
| PLS-05 | Reproducido por inyección de fallo en R: MGA con el ajuste observado A inadmisible devolvía p de Holm | `mediapls_fit_groups` bloquea el contraste si un ajuste observado es inadmisible con PLSc o no da coeficientes finitos; MICOM se conserva | `test_advanced.R` (falla con el código anterior); `test_dom.cjs` (informe) |
| PLS-06 | Reproducido por inyección de fallo en R: un error de `nca_outliers()` devolvía 0 atípicos y reutilizaba el *d* de partida (0,387) como comprobación sin atípicos | Tres estados (sin atípicos, con exclusión, no evaluable con motivo); la interfaz solo cuenta las comprobaciones ejecutadas | `test_advanced.R` (`assignInNamespace`); `test_dom.cjs` |
| PLS-07 | Confirmado por lectura (la tarjeta cortaba en « · ») | La tarjeta marca la evidencia mixta y cuenta los indicadores con Q²predict ≤ 0 (`Q2_no_positivo`) | `test_dom.cjs` (caso de la auditoría); `test_extras.py` |
| PLS-08 | Reproducido: empate exacto con t = +∞ y p bilateral = 0 | `_cvpat_paired_t`: sin variación de las diferencias, t y ambos p ausentes y fila «no evaluable» con lectura descriptiva | `test_extras.py` (empate inyectado, diferencias constantes nulas y no nulas); `test_dom.cjs` |
| PLS-09 | Reproducido en Chromium: `#open-measure` no es visible tras cargar el ejemplo | `test_ui.py` sigue el flujo real, espera 10 filas (9 indicadores y GRUPO sin asignar) y, con `ENGINE_TEST=python`, ejecuta el motor local en el navegador; nuevo paso en CI | Pasa en 390 y 1280 px en local; la ejecución de Pyodide solo puede comprobarse en CI (la CDN no es accesible desde el entorno de desarrollo) |

## Discrepancias y hallazgos adicionales

- **Potencia NCA (no recogida por la auditoría).** `extras.nca_power` usaba la misma función de área con alcance (0, 1), igual que `NCA::nca_power` (`scope = c(0, 1, 0, 1)`), y heredaba el sesgo de PLS-01. La corrección se aplica también a la potencia. Un contraste exploratorio con `nca_power` nativo da diferencias ≤ 0,075, compatibles con el error de Monte Carlo, pero no demuestra equivalencia (`docs/validacion-r-nativo.md`).
- **Tercer contraejemplo.** Con un único punto de techo (30, 50) y puntos (60, 40) y (90, 20), el motor local daba *d* = 0,500 y NCA 0,650.
- **PLS-05, estimación principal.** No se ha revisado en esta ronda cómo se presentan los avisos de inadmisibilidad de la estimación principal con PLSc; la corrección se limita a la puerta del multigrupo.
- **Criterio del 90 % en MICOM local.** Es el mismo que ya aplica el multigrupo con SEMinR; es un criterio propio, sin umbral publicado.

## Límites

Las inyecciones de fallo prueban el manejo de errores, no la frecuencia del problema con datos reales. No se ha ejecutado WebR ni Pyodide en este entorno; la ejecución del motor local en el navegador queda a cargo del nuevo paso de CI.

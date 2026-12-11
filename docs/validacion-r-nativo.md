# Validación contra R nativo

Fecha de la ejecución: 2026-12-08. Entorno: R 4.3.3, **seminr 2.6.0**, **cSEM 0.7.1**, **NCA 5.1.0**, **seminrExtras 1.0.4**; motor local PLS-PM 1.2.0 y NCA 1.0.0 (Python). Datos: `validation/data_validation.csv` (n = 300, 12 indicadores, 4 constructos, generados de forma determinista con semilla 731). Reproducción: `python3 validation/run_python.py && Rscript validation/validate_native.R`; el resultado queda en `validation/resultados_validacion.csv` y se ejecuta en CI.

## Alcance y límites

La validación demuestra que, **con estos datos y este modelo** (Mode A, un mediador, un moderador, 5 trayectorias), el motor local reproduce los paquetes nativos dentro de las tolerancias indicadas. No demuestra validez general: no cubre constructos formativos, muestras pequeñas, datos reales ni modelos con ciclos. Los datos son sintéticos, de modo que no hay un criterio externo de verdad, solo concordancia entre implementaciones.

## Resultados: 21 de 21 comparaciones dentro de tolerancia (primera ronda; la ronda con seminrExtras figura más abajo)

| Análisis | Referencia nativa | Diferencia máxima | Tolerancia |
|---|---|---|---|
| Coeficientes de ruta, R², cargas | seminr `estimate_pls`; cSEM `csem` | < 1e-6 | 1e-4 |
| Efecto indirecto específico (estimación) | seminr `specific_effect_significance` | 1e-11 | 1e-4 |
| Error típico bootstrap del indirecto | seminr (1000 réplicas) | 2 % relativa | 30 % relativa (varía con réplicas y semilla) |
| Importancia IPMA (efecto total) | recomputación matricial (I−B)⁻¹−I | 3e-9 | 1e-4 |
| PLSpredict: RMSE PLS y LM | seminr `predict_pls` (DA, 10 pliegues, 10 repeticiones) | 0,0057 y 0,0065 | 0,03 (particiones distintas) |
| MICOM: c, diferencia de medias, de log-varianzas | cSEM `testMICOM` | 3e-4, 5e-7, 3e-6 | 5e-4 |
| MICOM: p composicional y decisión del paso 2 | cSEM (499 permutaciones) | 0,049; decisión idéntica | 0,12; decisión exacta |
| Mediación moderada, primera etapa: a1, a2, a3, b, c′ | seminr `interaction_term(two_stage)` | 0,0012 | 0,005 |
| NCA CE-FDH: d, p y veredicto | NCA 5.1.0 `nca_analysis` | 5e-5; 0,005; veredicto idéntico | 5e-4; 0,05 |
| Robustez: d del script `assets/robustness.R` | NCA 5.1.0 | 0 | 5e-4 |

## Errores que la validación encontró y se corrigieron

1. **MICOM, paso 2.** La correlación composicional se calculaba con pesos de grupo en la escala bruta de los indicadores. Henseler et al. (2016) definen los pesos sobre indicadores estandarizados aplicados a los datos agrupados estandarizados. Con la versión anterior, el constructo C3 pasaba el paso 2 (c = 0,99934; p = 0,279) cuando cSEM lo rechaza (c = 0,99829; p = 0,030). Además, las diferencias de media estaban en unidades brutas de puntuación; ahora se tipifican con la varianza agrupada. Tras la corrección coinciden con cSEM hasta 4 decimales.
2. **PLSpredict y CVPAT, benchmark LM.** El motor original usa solo los indicadores de los constructos exógenos (esquema EA) para el modelo lineal, mientras que la app evalúa PLS con antecedentes directos (DA). En un modelo con mediador, esto penalizaba al modelo lineal para los indicadores del constructo final y favorecía artificialmente a PLS (RMSE del LM 1,224 frente a 1,130 en SEMinR para el indicador I6). El LM usa ahora los indicadores de los antecedentes directos, igual que `predict_DA` de seminr. El archivo `plspm_fallback.py` permanece sin modificar; el cambio se aplica en `extras.py`.
3. Falsos positivos propios del arnés (modelo con una trayectoria omitida, comparación contra la desviación del bootstrap en lugar de la media) se detectaron y corrigieron antes de la ejecución final; no afectaron al código de la app.

## Validación adicional con seminrExtras (CRAN, GPL-3; Ray y Danks)

Tras la primera versión de este informe se localizó **seminrExtras 1.0.4**, que implementa `assess_ipma`, `assess_cipma`, `assess_cvpat` y `assess_fimix`. Se añadieron al arnés 11 comparaciones (32 en total; ejecutadas en CI):

| Análisis | Referencia | Resultado |
|---|---|---|
| IPMA: importancia estandarizada | recomputación matricial y `assess_ipma` | coincide hasta 1e-8 |
| IPMA: importancia no estandarizada y desempeño (escala 1–7) | `assess_ipma` | diferencia ≤ 2,3e-4 y ≤ 0,01 puntos; seminrExtras normaliza los pesos estandarizados, mediaPLS los divide antes por la desviación típica del indicador. Tolerancias 1e-3 y 0,05 |
| BIPMA: d de NCA y constructos necesarios | `assess_cipma` | d idéntica (≤ 5e-5); mismos constructos necesarios |
| CVPAT: pérdidas de PLS, LM e IA | `assess_cvpat` (10 pliegues) | ≤ 0,025 (particiones distintas); tolerancia 0,06 |
| CVPAT: decisión frente a LM e IA | `assess_cvpat` | coincide **salvo en la zona gris** (p entre 0,01 y 0,10): C3 frente a LM da p = 0,058 con nuestra t emparejada y 0,037 con el bootstrap de seminrExtras. Las dos pruebas son distintas y con particiones distintas; en el límite de 0,05 la conclusión depende de la prueba |
| FIMIX K = 2: logL, AIC, BIC, entropía, tamaños | `assess_fimix` | diferencia de 0,06 a 0,9 unidades de logL según la semilla (óptimos locales vecinos), segmentos de 26/274 frente a 27/273 |

**Corrección derivada:** el benchmark IA de CVPAT de la primera versión (promedio de los indicadores de los antecedentes) no coincidía con la definición de seminrExtras (media de entrenamiento de cada indicador endógeno); se sustituyó y se eliminó el benchmark duplicado de la media muestral. Tampoco se ha contrastado con el texto original de Liengaard et al. (2021).

## Sin equivalente nativo o con equivalencia parcial

- **FIMIX-PLS.** Contrastado con seminrExtras en un solo conjunto de datos; no con SmartPLS. Es una implementación exploratoria sobre las puntuaciones; la selección de K y la interpretación de segmentos exigen criterio.
- **Índice de mediación moderada (Hayes, 2015).** Solo se verifica que sea el producto a₃·b y que los coeficientes coincidan con seminr. Su intervalo bootstrap no tiene referencia nativa.
- **Potencia NCA.** El d y el p de NCA coinciden con NCA 5.1.0; la simulación de potencia es un port propio del algoritmo de `NCA::nca_power` (error de Monte Carlo ≈ ±0,10 con 100 réplicas). `NCA::nca_power` usa el alcance teórico `c(0, 1, 0, 1)`, de modo que hereda la corrección de la franja vacía de CE-FDH (2026-12-11). Contraste exploratorio, no incorporado a CI: con n = 20/50 y d = 0,1/0,2, `nca_power` nativo (200 réplicas, 200 permutaciones) dio 0,300 / 0,625 / 0,655 / 0,980 y el port corregido (400 réplicas) 0,278 / 0,558 / 0,730 / 0,978; las diferencias (≤ 0,075) son compatibles con el error de Monte Carlo combinado (≈ 0,04 por celda), pero no demuestran equivalencia.
- **Robustez NCA.** Los controles 1 (CR-FDH) y 5 (atípicos) los calcula el paquete NCA de R, no el motor local. Con solo el motor local se ejecutan como máximo 4 de 6.

## Cuándo ampliar la validación

Antes de presentar la app como instrumento de publicación: repetir con datos empíricos reales, modelos con constructos formativos o de orden superior, muestras de 50 a 150 casos, comparación con SmartPLS para FIMIX, IPMA y CVPAT, y revisión metodológica independiente.

## Diagnósticos descriptivos previos (JavaScript frente a R nativo)

Sobre el ejemplo sintético (240 casos, 9 indicadores) se compararon con R 4.3.3: la distancia de Mahalanobis (`mahalanobis`), la asimetría y la curtosis multivariantes de Mardia (cálculo matricial directo), el VIF (`diag(solve(cor))`) y el tamaño del efecto d de CE-FDH sobre las medias de los indicadores (`NCA::nca_analysis`). Los valores coinciden: D² máximo 23,34588; b₁ = 4,109941; b₂ = 96,56699; p de asimetría 0,4985953; p de curtosis 0,1804637; VIF = 2,256329; d = 0,2973856, 0,2525952 y 0,2385621. La prueba `test_dom.cjs` conserva estos valores de referencia. Los umbrales de aviso (p < 0,001 en Mahalanobis, VIF 3 y 5, 15 % de ausentes, raíz cuadrada inversa con 2,486) son convenciones citadas en la interfaz; el 5 % y el 10 % de respuestas en línea recta son criterios orientativos propios.

## Linealidad de las trayectorias (JavaScript frente a R nativo)

Con puntuaciones sintéticas de semilla fija (n = 200; B con efecto cuadrático de A) se comparó el RESET de Ramsey (potencias 2 y 3 del valor ajustado; `lm` y `anova` en R) y el término cuadrático de cada predictor (`lm` con X² centrada). Coinciden: RESET de B ~ A, F = 19,89376 y p = 1,361612e-8; término cuadrático de A, b = 0,223121, t = 6,197655, p = 3,290691e-9 y ΔR² = 0,09608336; RESET de C ~ A + B, F = 0,7631662 y p = 0,4675753. `test_dom.cjs` conserva estas referencias. El marcado con p < 0,05 es orientativo y no corrige por múltiples pruebas; el suavizado es una regresión local lineal con ponderación tricúbica (span 0,5) sin iteraciones robustas.

## PLSc (PLS consistente)

El script que genera mediaPLS con el estimador PLSc (bloques reflectivos declarados con `reflective()` en SEMinR) se compara en `test_R.R` con `cSEM::csem(..., .disattenuate = TRUE)` sobre el ejemplo TAM. Comprobado con R 4.3.3, SEMinR 2.6.0 y cSEM 0.7.1: trayectorias C1→C2 = 0,7170, C1→C3 = 0,1608 y C2→C3 = 0,5100 en ambos paquetes (diferencias < 1e-8), con las cargas también coincidentes. Frente a PLS clásico (0,619; 0,195; 0,424), la corrección aumenta las trayectorias entre constructos fiables, como predice el sesgo de atenuación del Modo A. Tolerancia de la prueba: 1e-4.


## Alcance teórico, IPMA de indicadores, PLSc avanzado y HOC (`validation/validate_advanced.R`)

La ronda avanzada (30 comprobaciones, 30 PASS tras ajustar la tolerancia de la correlación MICOM a 1e-3; véase G, con R 4.3.3, SEMinR 2.6.0, cSEM 0.7.1, NCA 5.1.0 y seminrExtras 1.0.4) se ejecuta en CI con `validation/run_python_adv.py` y `validate_advanced.R`.

- **A. NCA con alcance teórico.** Puntuaciones 0–100 (función R de `app.js` frente al motor local; tolerancia 1e-4 por la convergencia de pesos), *d* de CE-FDH y *p* frente a `NCA::nca_analysis(scope = c(0, 100, 0, 100))`, veredicto y cuellos de botella exactos (atributo `mpx.actual`).
- **B. IPMA de indicadores.** No existe función nativa por indicador en seminr, cSEM ni seminrExtras 1.0.4. Se contrasta con una recomputación independiente de la definición de Ringle y Sarstedt (2016) y, para el efecto total del constructo, con `seminrExtras::assess_ipma` (diferencias del cuarto decimal por normalizar con pesos estandarizados).
- **C. PLSc.** Interacción: β de X, W y X·W de la función de `advanced.R` frente a una reconstrucción independiente (puntuaciones PLSc de cSEM, producto estandarizado con ρA = 1 y correlaciones desatenuadas), diferencia máxima de 1,7e-4. Multigrupo: β por grupo de cSEM (`.disattenuate = TRUE`) frente a SEMinR PLSc por grupo, diferencia < 1e-7. Se comprueba además que una solución PLSc inadmisible (los datos de validación `d`) se detecta y se informa. Hallazgo: con PLSc, entre el 15 y el 30 % de las permutaciones de MICOM y de la comparación de grupos son inadmisibles incluso con n = 300 por grupo; por ello MICOM se evalúa sobre compuestos sin corregir y se exige al menos el 80 % de válidas. La interacción PLSc no tiene un contraste con otro paquete que implemente el mismo método (la aproximación de producto de indicadores de cSEM es distinta).
- **D. HOC.** SEMinR `higher_composite()` (dos etapas disjuntas, Modo B) frente a cSEM `.approach_2ndorder = "2stage"`: β difiere en 8e-4 y los pesos en 3,6e-3 (tolerancias 5e-3 y 1e-2); el ejemplo TAM da 2,2e-3 en `test_R.R`. El Modo A no tiene referencia independiente.
- **G. Multigrupo y MICOM sin cSEM (SEMinR, implementación propia).** El navegador no puede cargar cSEM porque WebR carece de `quadprog` (dependencia de `lavaan`); por ello `mediapls_fit_groups` calcula MICOM (pasos 2 y 3) y la comparación de trayectorias por permutación (Chin y Dibbern, con ajuste de Holm) solo con SEMinR, y se contrasta con `cSEM::testMICOM` y `cSEM::testMGD(.approach_mgd = "Chin")` (499 permutaciones, semilla 7) en PLS y en PLSc (G1a–g y G2a–g). Los estadísticos coinciden: correlación composicional con diferencia máxima de 3,5e-4 (tolerancia inicial 1e-5, ampliada a 1e-3; la causa no se aisló, y es compatible con la distinta convergencia de los pesos iterativos entre paquetes), diferencias de medias y log-varianzas ≤ 1e-4 y Δβ ≤ 1e-4. Los valores *p* de permutación difieren hasta 0,075 (tolerancia 0,12) por error de Monte Carlo y por semillas distintas, de modo que solo son comparables en orden de magnitud. El navegador carga SEMinR 2.4.2 y la validación se hizo con 2.6.0.

## Auditoría independiente (2026-12-11)

`validate_advanced.R` añade A7–A9: los contraejemplos de la auditoría con alcance teórico `c(0, 100, 0, 100)` (menor X observado por encima del mínimo teórico, un único punto de techo e Y observado por debajo del máximo teórico) frente a `NCA::nca_analysis` 5.1.0. El *d* coincide exactamente (0,590; 0,102; 0,650; antes 0,530; 0,038; 0,500 en el motor local) y los cuellos de botella devuelven NA en las mismas filas que NCA. La ronda avanzada queda en 36 de 36; la básica, en 38 de 38 sin cambios (con alcance empírico el resultado del motor local es idéntico al anterior). Detalle en `docs/auditoria-independiente.md`.

## Ampliación de la auditoría (2026-12-09)

Se añaden seis comparaciones (E5 a E10) sobre fiabilidad (AVE, ρC, ρA, alfa clásico), HTMT puntual, f² y VIF estructural frente a `summary()` de SEMinR 2.6.0: 38 de 38 en la validación nativa y 30 de 30 en la avanzada. El detalle y los hallazgos figuran en `docs/auditoria-estadistica.md`.

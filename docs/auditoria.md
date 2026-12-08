# Informe de auditoría de mediaPLS

Documento histórico de la auditoría inicial. Las adaptaciones posteriores de los motores se describen en `NOTICE.md`.

## Hallazgo principal: mediaPLS no es (todavía) un paquete de R

El repositorio es una aplicación web estática (`index.html`, `app.js`, WebR y Pyodide). No contiene `DESCRIPTION`, `NAMESPACE`, `R/`, `man/`, `tests/testthat` ni viñetas, de modo que `R CMD check` no es aplicable. Se decidió, con el usuario, mantener la aplicación web y dejar la ruta a CRAN como fase posterior (ver «Pendientes para CRAN»). En este entorno no hay R instalado: el código R existente (SEMinR, cSEM, NCA en WebR) **no se ha podido ejecutar** en esta auditoría; solo se ejecutaron las pruebas de Python y de DOM.

## Inventario de funciones solicitadas

| Función | Estado previo | Estado tras este PR |
|---|---|---|
| MICOM (3 pasos) | Existía solo en WebR/cSEM (módulo multigrupo, bloqueaba la comparación si no había invariancia composicional) | Se añade una versión local en Python con pasos 2 y 3 por permutación, y mensajes de lectura. La de cSEM se conserva |
| PLSpredict | Función `plspredict` en la librería Python (RMSE, MAE, Q², benchmark LM), **sin conexión a la interfaz** | Expuesta; se añaden MAPE, benchmark de la media, ajuste dentro de muestra y valoración por constructo |
| Efectos indirectos específicos | Solo cadenas X→M→Y puntuales; IC únicamente para el total (SEMinR) | Todas las cadenas de cualquier longitud con error típico, t, p e IC percentil bootstrap, más el total indirecto |
| Mediación moderada | No existía (solo moderación simple en WebR) | Índice de Hayes (2015), efectos condicionales a −1/0/+1 DE, moderación en primera o segunda etapa |
| IPMA | No existía | Importancia (efecto total no estandarizado) × desempeño (0-100), cuadrante de prioridad y gráfico SVG |
| CVPAT | No existía | Pérdida cuadrática por caso, k-fold, t emparejada unilateral frente a IA (media de entrenamiento de cada indicador, como seminrExtras) y LM; global y por constructo |
| FIMIX-PLS | No existía | Mezcla finita de regresiones sobre las puntuaciones PLS-PM, K = 1…5, AIC, AIC3, AIC4, BIC, CAIC, HQ, EN, tamaños de segmento |

## Cambios de interfaz (estilo mediaESS)

- Todas las tablas de resultados marcan las celdas con ✓ (cumple), ▲ (revisar) o ✕ (no cumple), con color y símbolo para no depender solo del color. Umbrales: carga ≥ 0,708 (0,40 mínimo), α y ρc entre 0,70 y 0,95, AVE ≥ 0,50, HTMT < 0,85 (0,90), VIF < 3 (5), R² 0,25/0,50, f² 0,02/0,15, p < 0,05, |t| ≥ 1,96, IC sin el cero, Q²predict > 0, PLS − LM < 0, d de NCA ≥ 0,10, EN ≥ 0,50, segmento ≥ 5 %, MICOM con p > 0,05.
- Cada tabla va seguida de un bloque «En palabras sencillas» con el recuento de valores que cumplen y una explicación breve del criterio; los análisis nuevos añaden frases interpretativas propias.
- Nuevo panel «Análisis adicionales» en la pestaña Avanzados.

## Hallazgos y decisiones metodológicas

1. **Código R no verificable aquí.** Las reglas de marcado de tablas de SEMinR se basan en nombres de columna conocidos (`loading`, `AVE`, `VIF`, `p_value`, intervalos `2.5% CI`/`97.5% CI`); si SEMinR devuelve otros nombres, la celda simplemente no se marca. Deben comprobarse con una ejecución real de WebR.
2. **Fornell–Larcker y cargas cruzadas** no se marcan (requieren distinguir diagonal de fuera de diagonal).
3. **Benchmark IA de CVPAT.** Versión inicial: promedio de los indicadores de los antecedentes (interpretación propia). **Corregido** tras compararlo con `seminrExtras::assess_cvpat`, que define IA como la media de entrenamiento de cada indicador endógeno; se adoptó esa definición y se eliminó el benchmark duplicado de la media muestral. No se ha contrastado con el texto original de Liengaard et al. (2021).
4. **PLSpredict con varias repeticiones** promedia las predicciones por caso entre repeticiones (comportamiento de la función ya existente), lo que difiere de promediar errores; por defecto se usa 1 repetición.
5. **IPMA** admite ahora declarar la escala (mínimo y máximo teóricos); sin declararla usa el mínimo y máximo observados, lo que cambia el desempeño. Solo se calcula a nivel de constructo (sin IPMA de indicadores). El BIPMA equivale al `assess_cipma` de seminrExtras.
6. **Mediación moderada** usa puntuaciones de PLS-PM estandarizadas y el producto de puntuaciones como término de interacción (dos etapas simplificado). No es idéntico a `seminr::interaction_term(method = two_stage)` ni a PROCESS. Solo admite un mediador y un moderador.
7. **FIMIX-PLS** es la versión sobre puntuaciones de constructo (no reestima los pesos externos por segmento); es exploratorio y los criterios de información son orientativos. La inicialización es aleatoria con varios inicios y semilla fija.
8. Los análisis nuevos usan el **motor local** (Mode A, modelos recursivos). No admiten bloques formativos; un error explícito lo indica.
9. Las remuestras bootstrap alinean el signo de cada compuesto con el modelo base para evitar intervalos espurios por indeterminación de signo.
10. El README mencionaba como pendientes IPMA, mediación con IC y predicción fuera de muestra: actualizado.

## Conformidad con las skills `pls-sem-seminr` (v2.4.0) y `nca-multiagent-study` (v3.0)

Se leyeron `SKILL.md`, los módulos `references/` aplicables y la política del motor de contingencia. Los motores `plspm_fallback.py` (1.2.0) y `nca_fallback.py` (1.0.0) del repositorio son **idénticos byte a byte** a los de la skill (SHA-256 coincidente con `ENGINE_SHA256.txt`).

| Requisito de la skill | Estado en la app tras este PR |
|---|---|
| Etiquetar los resultados según el motor real; no atribuir resultados del fallback a SEMinR | Cumple; los análisis nuevos muestran un aviso: «no es una ejecución de SEMinR ni de cSEM» |
| No generar un motor ad hoc; el fallback solo cubre PLS-PM Mode A, PLSpredict y mediación X→M→Y | **Tensión declarada**: `extras.py` añade IPMA, CVPAT, mediación moderada, FIMIX y MICOM sobre el motor original sin modificarlo. La skill ordena detenerse y preparar SEMinR para moderación e invariancia; la app lo mantiene en WebR (SEMinR/cSEM) y ofrece lo local como complemento exploratorio y verificable |
| Umbrales como guías, no leyes; valor exacto visible | Cumple: se marca, no se bloquea; se muestra el valor completo |
| HTMT puntual no equivale a fallo de validez discriminante; contrastar con el IC bootstrap (no debe incluir 1) | **Corregido**: el HTMT puntual elevado ahora es «revisar» (señal limítrofe), y el IC de HTMT que incluye 1 es «no cumple» |
| No eliminar indicadores mecánicamente | **Corregido** el texto de ayuda de las cargas |
| Mediación: estimación, SE bootstrap, IC, y efecto directo y total | **Corregido**: los efectos indirectos específicos incluyen ahora directo y total |
| Tabla de hipótesis (β, SE, t, p, IC, evidencia «apoyada/insuficiente») | **Añadido** t y «evidencia» en el bootstrap local (sin signo esperado no se declara «apoyada») |
| PLSpredict: folds, repeticiones, semilla, esquema DA, predicciones por observación, benchmark LM y media con datos de entrenamiento | Cumple; se muestran configuración y se incluyen las predicciones por observación en la descarga |
| Registro de resultados trazable (`result_id, analysis, object, metric, value_raw, value_reported, source_file`) | **Añadido**: botón «Descargar registro CSV» (estimación, NCA y análisis adicionales) |
| NCA: d ≥ 0,10 **y** p < 0,05; etiquetas Dul (2016) | **Corregido**: veredicto cuantitativo explícito; el criterio teórico queda como paso aparte |
| NCA: tabla de cuellos de botella solo para condiciones no rechazadas (ítem 33 SCoRe) | **Corregido**: se omiten para las rechazadas |
| NCA: robustez (6 comprobaciones, ítem 36) | **Implementado** (análisis «Robustez NCA»): los 6 controles de SCoRe 36. Umbrales d y p, alcance teórico (si se declara la escala) y niveles del resultado 50/80/90 % se ejecutan en el motor local; el ceiling alternativo CE-FDH frente a CR-FDH y la exclusión de atípicos se ejecutan con el paquete NCA en WebR (`assets/robustness.R`). Sin R se avisa de que quedan 4 de 6 como máximo |
| NCA: preferir `ncapackage` frente a `nca_fallback.py` cuando no hay R | No aplicable en navegador (Pyodide); la app usa el paquete R `NCA` en WebR y, en su defecto, el motor local CE-FDH, que declara no ser el paquete R |
| NCA: power pre-estudio | **Implementado** (simulación al estilo `NCA::nca_power`, esquina 1, X e Y uniformes) |
| NCA: auditoría de transformaciones, inspección visual y de atípicos con ID, plan a priori inmutable | **No implementado** (los ID de atípicos solo se informan en el paso de R) |
| Contrato de análisis (`analysis_contract.yml`), entrevista, Method/Results, SCoRe, panel multiagente | **Fuera del alcance de una aplicación interactiva**; la app exporta ficha técnica y modelo en JSON pero no sustituye estos flujos |

## Contraste con la skill `review-academic-nca-pls` (v2.1)

Es una skill de revisión por pares multiagente (EIC, tres revisores y abogado del diablo) que delega en `academic-paper-reviewer-plssem` (PLS-Score, 48 ítems) y en el módulo AI-SCoRe de NCA (42 ítems). Está pensada para revisar manuscritos, no software; se usó su `references/statistical_reporting_standards.md` (banderas rojas de PLS-SEM, CVPAT, MICOM/MGA, NCA e IPMA) como lista de comprobación de lo que la app muestra. No se ha ejecutado el pipeline de revisión completo.

| Estándar de la skill | Estado |
|---|---|
| HTMT < 0,90 y su IC superior; ρA en [0,70; 0,95]; VIF estructural tabulado | Cumple (HTMT puntual «revisar»; IC con el 1 «no cumple») |
| Bootstrap: n.º de remuestras, bilateral, tipo de IC declarados | Declarado (percentil, bilateral); por defecto 1000 «preliminar»; la skill pide ≥ 5000 para entrega final |
| CVPAT: IA y LM, nivel global y por constructo, k-folds y repeticiones declarados; no sobreafirmar si LM p > 0,05 | Cumple; **añadido** aviso de que superar IA no equivale a validez predictiva fuerte |
| IPMA: efectos totales, desempeño 0-100, marco exploratorio | Cumple; **añadido** el aviso de herramienta exploratoria. **Añadido** el análisis BIPMA (Richter et al., 2020): importancia, desempeño, d, p, nivel requerido y % de casos por debajo |
| MICOM: pasos 1-3; paso 2 con c, media de permutación, cuantil y p; paso 3 con diferencias y p; «parcial» solo con paso 3 ejecutado | Cumple; **añadida** la media de permutación y el aviso de carácter exploratorio si falla el paso 3. El tipo de MGA (permutación, Chin–Dibbern) se declara |
| NCA: d con 2 decimales, p con 3 decimales, nunca «0,000», sin asteriscos, alcance declarado | **Corregido** el formato de d y p; ya cumplía sin asteriscos y con alcance |
| NCA: gráficos XY de todas las relaciones; cuellos de botella solo en condiciones no rechazadas | Cumple |
| NCA: robustez completa (ceiling alternativo, alcance, d, p, atípicos, objetivo) | Cumple los 6 controles; 2 exigen R (WebR o escritorio) |
| NCA: tres preguntas causales por condición; NCA no presentado como chequeo de robustez de PLS | La app presenta NCA como lógica distinta; **no recoge** las tres preguntas (solo un campo libre de hipótesis) |

### ¿Supera la app a las skills?

**Sí, en estos aspectos:** funciona sin instalar R ni Python; cubre IPMA, CVPAT, FIMIX-PLS, mediación moderada con IC y MICOM local, que el fallback de la skill excluye; marca visualmente cada tabla frente a umbrales y añade lectura sencilla para no técnicos; las skills no producen una interfaz.

**No, en estos otros:** las skills exigen contrato previo, auditoría anti-alucinación, manuscrito trazable y SCoRe de 42 ítems; la app no los reemplaza (robustez, power y verificación con R nativo están ahora cubiertos en la medida descrita en `validacion-r-nativo.md`) y no debe presentarse como validada para publicación. En NCA local solo hay CE-FDH. Afirmar «supera» sin esta distinción no sería correcto.

## Pruebas

- `test_extras.py` (nuevo, Python, sin R): función t frente a valor de referencia de SciPy, bootstrap de indirectos, IPMA, PLSpredict, CVPAT, mediación moderada en ambas etapas, FIMIX y MICOM (caso de invariancia y caso con constructo no invariante forzado).
- `test_dom.cjs` ampliado: reglas de umbral, lectura sencilla, panel y gráfico IPMA.
- Añadido a `.github/workflows/validate.yml`.
- Fase posterior: se instaló R 4.3.3 y se ejecutó la validación nativa (`validation/`); `test_R.R` y `test_advanced.R` siguen ejecutándose solo en CI.

## Pendientes para CRAN

1. Crear un paquete de R separado (`DESCRIPTION`, `NAMESPACE`, `R/`, `man/` con roxygen2, `tests/testthat`, viñetas) que envuelva `seminr` y `cSEM`; el valor añadido para CRAN estaría en IPMA, CVPAT, mediación moderada, FIMIX y MICOM con la salida interpretada. Hay una hoja de ruta análoga en `mediaESS/docs/paquete_R.md`.
2. Licencia: el motor local reutiliza PLS-PM 1.2.0 y NCA 1.0.0 bajo CC BY 4.0 (no es una licencia habitual de CRAN para código); habría que reescribirlo en R o elegir licencia compatible.
3. ~~Validar cada módulo nuevo contra R nativo~~ Hecho en parte: ver `docs/validacion-r-nativo.md`. Falta repetirlo con datos empíricos reales, modelos con constructos formativos y muestras pequeñas, y buscar un benchmark independiente para FIMIX, IPMA y CVPAT-IA.
4. Comprobar el comportamiento de WebR en navegadores móviles y con modelos grandes.
5. Decidir si el paquete se limita a Mode A/B de SEMinR o replica el motor local.

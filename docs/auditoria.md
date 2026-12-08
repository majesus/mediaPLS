# Informe de auditoría de mediaPLS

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
| CVPAT | No existía | Pérdida cuadrática por caso, k-fold, t emparejada unilateral frente a IA, LM y media muestral; global y por constructo |
| FIMIX-PLS | No existía | Mezcla finita de regresiones sobre las puntuaciones PLS-PM, K = 1…5, AIC, AIC3, AIC4, BIC, CAIC, HQ, EN, tamaños de segmento |

## Cambios de interfaz (estilo mediaESS)

- Todas las tablas de resultados marcan las celdas con ✓ (cumple), ▲ (revisar) o ✕ (no cumple), con color y símbolo para no depender solo del color. Umbrales: carga ≥ 0,708 (0,40 mínimo), α y ρc entre 0,70 y 0,95, AVE ≥ 0,50, HTMT < 0,85 (0,90), VIF < 3 (5), R² 0,25/0,50, f² 0,02/0,15, p < 0,05, |t| ≥ 1,96, IC sin el cero, Q²predict > 0, PLS − LM < 0, d de NCA ≥ 0,10, EN ≥ 0,50, segmento ≥ 5 %, MICOM con p > 0,05.
- Cada tabla va seguida de un bloque «En palabras sencillas» con el recuento de valores que cumplen y una explicación breve del criterio; los análisis nuevos añaden frases interpretativas propias.
- Nuevo panel «Análisis adicionales» en la pestaña Avanzados.

## Hallazgos y decisiones metodológicas

1. **Código R no verificable aquí.** Las reglas de marcado de tablas de SEMinR se basan en nombres de columna conocidos (`loading`, `AVE`, `VIF`, `p_value`, intervalos `2.5% CI`/`97.5% CI`); si SEMinR devuelve otros nombres, la celda simplemente no se marca. Deben comprobarse con una ejecución real de WebR.
2. **Fornell–Larcker y cargas cruzadas** no se marcan (requieren distinguir diagonal de fuera de diagonal).
3. **Benchmark IA de CVPAT.** Se implementa como el promedio de los indicadores de los antecedentes directos del constructo endógeno; la definición exacta de Liengaard et al. (2021) no pudo contrastarse con el texto original (la documentación de SmartPLS no la detalla). Se incluye además el benchmark de la media muestral. Debe validarse contra `cSEM`/SmartPLS.
4. **PLSpredict con varias repeticiones** promedia las predicciones por caso entre repeticiones (comportamiento de la función ya existente), lo que difiere de promediar errores; por defecto se usa 1 repetición.
5. **IPMA** toma el mínimo y máximo observados de cada indicador como extremos de la escala; si el rango teórico difiere, el desempeño cambia. Solo se calcula a nivel de constructo (sin IPMA de indicadores ni cIPMA).
6. **Mediación moderada** usa puntuaciones de PLS-PM estandarizadas y el producto de puntuaciones como término de interacción (dos etapas simplificado). No es idéntico a `seminr::interaction_term(method = two_stage)` ni a PROCESS. Solo admite un mediador y un moderador.
7. **FIMIX-PLS** es la versión sobre puntuaciones de constructo (no reestima los pesos externos por segmento); es exploratorio y los criterios de información son orientativos. La inicialización es aleatoria con varios inicios y semilla fija.
8. Los análisis nuevos usan el **motor local** (Mode A, modelos recursivos). No admiten bloques formativos; un error explícito lo indica.
9. Las remuestras bootstrap alinean el signo de cada compuesto con el modelo base para evitar intervalos espurios por indeterminación de signo.
10. El README mencionaba como pendientes IPMA, mediación con IC y predicción fuera de muestra: actualizado.

## Pruebas

- `test_extras.py` (nuevo, Python, sin R): función t frente a valor de referencia de SciPy, bootstrap de indirectos, IPMA, PLSpredict, CVPAT, mediación moderada en ambas etapas, FIMIX y MICOM (caso de invariancia y caso con constructo no invariante forzado).
- `test_dom.cjs` ampliado: reglas de umbral, lectura sencilla, panel y gráfico IPMA.
- Añadido a `.github/workflows/validate.yml`.
- **No ejecutado:** `test_R.R`, `test_advanced.R` y las comparaciones con SEMinR/cSEM/NCA nativos (sin R en el entorno).

## Pendientes para CRAN

1. Crear un paquete de R separado (`DESCRIPTION`, `NAMESPACE`, `R/`, `man/` con roxygen2, `tests/testthat`, viñetas) que envuelva `seminr` y `cSEM`; el valor añadido para CRAN estaría en IPMA, CVPAT, mediación moderada, FIMIX y MICOM con la salida interpretada. Hay una hoja de ruta análoga en `mediaESS/docs/paquete_R.md`.
2. Licencia: el motor local reutiliza PLS-PM 1.2.0 y NCA 1.0.0 bajo CC BY 4.0 (no es una licencia habitual de CRAN para código); habría que reescribirlo en R o elegir licencia compatible.
3. Validar cada módulo nuevo contra `seminr`, `cSEM` (`testCVPAT`, `testMICOM`), `plspm` y `NCA` en R nativo, con tolerancias documentadas.
4. Comprobar el comportamiento de WebR en navegadores móviles y con modelos grandes.
5. Decidir si el paquete se limita a Mode A/B de SEMinR o replica el motor local.

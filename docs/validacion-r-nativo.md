# Validación contra R nativo

Fecha de la ejecución: 2026-12-08. Entorno: R 4.3.3, **seminr 2.6.0**, **cSEM 0.7.1**, **NCA 5.1.0**; motor local PLS-PM 1.2.0 y NCA 1.0.0 (Python). Datos: `validation/data_validation.csv` (n = 300, 12 indicadores, 4 constructos, generados de forma determinista con semilla 731). Reproducción: `python3 validation/run_python.py && Rscript validation/validate_native.R`; el resultado queda en `validation/resultados_validacion.csv` y se ejecuta en CI.

## Alcance y límites

La validación demuestra que, **con estos datos y este modelo** (Mode A, un mediador, un moderador, 5 trayectorias), el motor local reproduce los paquetes nativos dentro de las tolerancias indicadas. No demuestra validez general: no cubre constructos formativos, muestras pequeñas, datos reales ni modelos con ciclos. Los datos son sintéticos, de modo que no hay un criterio externo de verdad, solo concordancia entre implementaciones.

## Resultados: 21 de 21 comparaciones dentro de tolerancia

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

## Sin equivalente nativo: no se declara validado

- **FIMIX-PLS.** Ni seminr ni cSEM lo implementan. Se prueba con recuperación por simulación (`test_extras.py`) y su salida es exploratoria. No se ha comparado con SmartPLS ni con el paquete `plspm` o `matrixpls`.
- **IPMA.** Solo se valida el componente de importancia (efectos totales). El desempeño 0-100 y la clasificación en cuadrantes siguen la definición de Ringle y Sarstedt (2016), sin referencia nativa.
- **CVPAT con el benchmark IA.** `cSEM::testCVPAT` compara dos modelos entre sí, no contra la media de los indicadores; el benchmark IA y el contraste con la prueba t emparejada no pudieron cotejarse con SmartPLS.
- **Índice de mediación moderada (Hayes, 2015).** Solo se verifica que sea el producto a₃·b y que los coeficientes coincidan con seminr. Su intervalo bootstrap no tiene referencia nativa.
- **Potencia NCA y BIPMA.** El d y el p de NCA coinciden con NCA 5.1.0; la simulación de potencia es un port propio del algoritmo de `NCA::nca_power` (error de Monte Carlo ≈ ±0,10 con 100 réplicas) y no se contrastó contra la función nativa.
- **Robustez NCA.** Los controles 1 (CR-FDH) y 5 (atípicos) los calcula el paquete NCA de R, no el motor local. Con solo el motor local se ejecutan como máximo 4 de 6.

## Cuándo ampliar la validación

Antes de presentar la app como instrumento de publicación: repetir con datos empíricos reales, modelos con constructos formativos o de orden superior, muestras de 50 a 150 casos, comparación con SmartPLS para FIMIX, IPMA y CVPAT, y revisión metodológica independiente.

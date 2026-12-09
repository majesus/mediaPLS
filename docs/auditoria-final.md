# Auditoría final previa al lanzamiento (2026-12-09)

Alcance: motor local (Python), código R que ejecuta SEMinR y NCA, interfaz (app.js), informes .md/.qmd, glosario y ayudas. Parte de `docs/auditoria-estadistica.md` (PR #27) y no repite sus comprobaciones. Se distingue lo **ejecutado** (la aplicación completa en jsdom con el motor Python real: estimación, NCA, los diez análisis adicionales e informe, con el ejemplo TAM; pruebas `test_dom.cjs`, `test_extras.py`, `test_python.py`) de lo **inferido** de la lectura del código. No se ha ejecutado WebR ni SEMinR en local: el camino SEMinR se comprueba con la integración continua (`test_R.R`, `test_advanced.R`, validaciones nativas).

## Errores corregidos

| Sev. | Hallazgo | Evidencia | Corrección |
|---|---|---|---|
| Alta | El informe .md/.qmd aplicaba las reglas generales a las tablas del diagnóstico previo y de linealidad: «Suficiente ✕» en el tamaño muestral, Mardia y RESET marcados al revés (p = 0,499 como «no cumple») y «Resultado ✕» en el NCA preliminar y en la linealidad | Ejecutado (informe del ejemplo TAM) | Esas tablas conservan sus propias marcas en el informe |
| Media | MICOM, paso 3: los intervalos de permutación se marcaban según contuvieran el cero, que es siempre el caso; el resumen decía «12 de 12 cumplen (IC sin el cero)» | Ejecutado | Se marca si la diferencia observada cae dentro del intervalo |
| Media | Puntuaciones 0–100 (IPMA, BIPMA, robustez NCA) sin escala declarada: con rangos observados distintos entre indicadores de un bloque, la puntuación no era transformación lineal de la puntuación PLS (r = 0,9966 en un caso de prueba), y la importancia y el *d* de BIPMA podían discrepar del NCA principal | Ejecutado | Peso no estandarizado × rango del indicador (r = 1); prueba en `test_extras.py`. Con escala declarada el resultado no cambia (validaciones nativas intactas) |
| Media | Recuentos con tres decimales: «Válidas 200,000» (se lee doscientos mil), «3,000 indicadores», «240,000 casos» | Ejecutado | Recuentos como enteros en pantalla e informe |
| Media | Lecturas contradictorias en una misma tabla: PLSpredict valoraba con RMSE pero marcaba también ΔMAE («11 de 12 cumplen»); CVPAT marcaba t, p bilateral y p unilateral; el bootstrap marcaba \|t\| ≥ 1,96 (normal) junto a p con t(B − 1), que pueden discrepar en el límite; el t del bootstrap de HTMT (contraste de HTMT = 0) salía como «cumple» | Ejecutado e inferido | Una sola prueba por fila; ΔRMSE en PLSpredict, p unilateral en CVPAT; intervalos contados una vez |
| Media | Con PLSc, NCA y la linealidad usan puntuaciones compuestas (`seminr::PLSc` conserva `construct_scores`) sin declararlo | Lectura del código de seminr | Nota en pantalla y en el informe |
| Baja | Coma y punto decimales mezclados («β = 0.619», «p = 0.000», «17.613 / 17.613») y p en notación exponencial («9,99e-4») | Ejecutado | Coma decimal y «< 0,001» |
| Baja | El NCA del paquete R no mostraba la magnitud de *d* y el alcance aparecía como «empirical» | Inferido | Magnitud calculada en la interfaz según Dul (2016); alcance traducido |
| Baja | Resultado de NCA por defecto = primer constructo (exógeno en el TAM) | Ejecutado | Por defecto, el constructo endógeno final |
| Baja | El informe citaba el criterio de Fornell y Larcker aunque el motor local no lo calcula | Ejecutado | Solo se cita cuando se calcula, como informativo |
| Baja | VIF del diagnóstico: los umbrales de indicadores formativos marcaban «no cumple» en bloques reflectivos, contra la propia nota | Inferido | Umbrales solo en bloques formativos; en reflectivos, VIF ≥ 5 «revisar» por redundancia |
| Baja | Cuadrantes del IPMA marcados como cumple/no cumple | Ejecutado | Sin marca: es una clasificación de gestión |
| Baja | MICOM local exigía 30 casos por grupo y el multigrupo 12 con aviso | Inferido | Mismo criterio que el multigrupo |
| Baja | Cabeceras sin traducir (alpha, boot_se, ci2.5, PLS_RMSE, p_one…), «scores» en un control y MICOM descrito como «escalar» | Ejecutado | Etiquetas en español y descripción correcta del paso 3 |

## Análisis duplicados

| Duplicado | Decisión |
|---|---|
| NCA: «Veredicto», «Tamaño del efecto y permutación» y «Sensibilidad» repetían *d* y *p* | Consolidado en una tabla (d, magnitud, p, veredicto) y una de sensibilidad sin cifras repetidas |
| Estimación con SEMinR: descriptivos y correlaciones de indicadores, y ausentes por indicador, que ya están en Datos › Descriptivo | Retirados de la estimación y del informe; siguen en el JSON exportado |
| «Mediación simple» (puntual) frente a Avanzados › Efectos indirectos específicos (bootstrap) | Justificado y renombrado «Efectos indirectos (estimación puntual)», con remisión al análisis con intervalos |
| MICOM local (Análisis adicionales) y MICOM del multigrupo (SEMinR) | Justificado: comprobación rápida sin R frente a comprobación previa a comparar trayectorias; mismo mínimo de casos y texto que explica la relación |
| Robustez NCA (Avanzados) frente a la sensibilidad del NCA principal | Justificado: la robustez añade alcance teórico, techo alternativo y atípicos; la sensibilidad remite a ella |
| IPMA dentro de BIPMA; NCA preliminar del diagnóstico | Justificados: BIPMA es IPMA + NCA por definición; el NCA preliminar usa medias de indicadores y se rotula como pista |

## Criterios aplicados en un commit separado, pendientes de aprobación

1. **Línea recta**: el criterio 5/10 % se aplica al conjunto de indicadores del modelo y, por constructo, se informa sin marca. Con tres ítems fiables, responder igual a los tres es coherente: el ejemplo TAM marcaba «no cumple» con un 15–21 % por constructo y un 0 % en el cuestionario completo.
2. **Valor p binario** (< 0,05 cumple; si no, no cumple). Antes, 0,05–0,10 era «revisar», incoherente con el intervalo de la misma fila, que solo admite cumple o no cumple.
3. **HTMT ≥ 0,90 no cumple** (0,85–0,90 revisar). Antes nunca se marcaba «no cumple», aunque por encima de 0,90 fallan los dos criterios de Henseler et al. (2015).

## Ayudas para no especialistas

Resumen en lenguaje claro al inicio de la estimación y del informe (calidad de la medida, sentido y solidez de cada relación, R² en palabras y cautelas de comunicación), lectura de β en la tabla de trayectorias, guía de lectura accesible bajo el título y en el pie (vocabulario mínimo, cómo contarlo sin distorsionarlo, comprobaciones antes de publicar) y glosario ampliado.

## Límites

No se ha ejecutado WebR. Las cifras de esta auditoría proceden del ejemplo TAM (simulado) y de un caso sintético para el reescalado 0–100; no se han citado cifras publicadas. Siguen pendientes, como en auditorías anteriores, la comparación con SmartPLS, datos empíricos y constructos formativos fuera de SEMinR. PLSpredict valora siempre con RMSE; Shmueli et al. (2019) recomiendan MAE cuando los errores de predicción son muy asimétricos, lo que la aplicación indica pero no decide.

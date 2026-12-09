# Auditoría estadística y de coherencia (2026-12-09)

Alcance: motor local (Python), módulos que usan SEMinR, coherencia entre decisiones del usuario y módulos, glosario e informe. Entorno: R 4.3.3 nativo con seminr 2.6.0, cSEM 0.7.1, NCA 5.1.0 y seminrExtras 1.0.4. **No se ha ejecutado WebR**: lo que ocurre dentro del navegador se infiere del código y de las pruebas jsdom.

## Qué se comprobó ejecutando

| Comprobación | Resultado |
|---|---|
| Conjunto de reputación corporativa (`seminr::corp_rep_data`, 344 filas; −99 declarado como perdido en 8 filas → 336 casos, flujo de la app comprobado en jsdom) con el motor local frente a `estimate_pls` | Rutas, R², ρC, AVE, HTMT y f² coinciden hasta 2e-15 |
| ρA del motor local (nuevo) frente a `summary()$reliability` | Coincide dentro de 1e-6 (diferencia de convergencia del algoritmo) con los datos sintéticos y con reputación corporativa |
| Bootstrap local (1000) frente a SEMinR (5000), mismas rutas | Errores típicos dentro del error de Monte Carlo (p. ej. 0,065 frente a 0,066; 0,042 frente a 0,042) |
| PLSc de SEMinR (`reflective()`, incluido el indicador único) frente a `cSEM::csem(.disattenuate = TRUE)` | Rutas y R² idénticos a 4 decimales |
| Mardia, Mahalanobis (JS) frente a la fórmula en R | Diferencia máxima 3e-13 |
| `t_cdf` y `p_two_sided` de `extras.py` frente a SciPy | 8e-13 |
| Arnés de validación completo | 38 de 38 (nativa) y 30 de 30 (avanzada); el CSV avanzado versionado contenía dos filas FAIL de una tolerancia antigua y se ha regenerado |

## Hallazgos corregidos

| Sev. | Hallazgo | Corrección |
|---|---|---|
| Alta | Con PLSc elegido, los análisis locales (IPMA, PLSpredict, CVPAT, indirectos, mediación moderada, FIMIX, BIPMA, robustez NCA, MICOM local) estimaban compuestos en silencio, y el JSON exportado y el informe seguían declarando PLSc | Aviso en pantalla, `estimator: "pls"` en el JSON exportado y frase en el informe |
| Media | Con el motor SEMinR la tabla «Cargas externas» (matriz indicador × constructo) no recibía marcas: el criterio ≥ 0,708 solo se aplicaba al motor local | Se marca la carga de cada indicador sobre su propio constructo reflectivo |
| Media | El motor local no informaba de ρA, que sí informa SEMinR | ρA de Dijkstra y Henseler (2015) en `bridge.py` |
| Baja | El p bootstrap local usaba la normal; SEMinR y los efectos indirectos locales usan t con B − 1 g. l. | Unificado con la t de Student |
| Baja | El alfa de SEMinR 2.6.0 es el estandarizado y el local el clásico (hasta 0,004 de diferencia) | Documentado en el glosario; comprobado en E7 |
| Baja | Título «Criterios de información · [object Object]» en pantalla e informe | Corregido |
| Baja | La leyenda de f² decía «≥ 0,02» pero marcaba «cumple» desde 0,15 | Leyenda coherente con el umbral aplicado |
| Baja | El glosario afirmaba que la interacción y el multigrupo estiman compuestos con PLSc, contra la sección 12 | Corregido |
| Baja | «Existe mediación» a partir del intervalo del indirecto, contra la advertencia del glosario | Redacción prudente |
| Baja | El informe no indicaba que los intervalos son percentil | Añadido |

## Decisiones de criterio que no se han aplicado

1. **R² y f² como cumple/no cumple.** Las referencias 0,25/0,50/0,75 y 0,02/0,15/0,35 son convenciones dependientes del campo, no criterios de aceptación. Marcar «✕ no cumple» un R² < 0,25 o un f² < 0,02 es evaluativo. Recomendación: mostrar la etiqueta de magnitud (débil, moderado, sustancial; pequeño, mediano, grande) sin ✕, y reservar las marcas para el modelo de medida y la inferencia.
2. **MICOM, paso 3.** Un p ≤ 0,05 en medias o varianzas se marca «no cumple», aunque la invariancia parcial (pasos 1 y 2) basta para comparar rutas. Recomendación: «revisar».
3. **Parámetros de FIMIX.** El motor local cuenta un intercepto por ecuación y segmento en AIC/BIC, lo que penaliza más que el recuento habitual de FIMIX-PLS. *Inferido, no ejecutado contra `assess_fimix`.* Recomendación: contrastar y, si difiere, alinear.
4. **Mínimo de 12 casos por grupo en multigrupo.** Es un límite de viabilidad, no de fiabilidad estadística. Recomendación: advertir por debajo de un umbral mayor (p. ej. 30 por grupo) sin bloquear.
5. **PLSpredict con empate.** Con exactamente la mitad de los indicadores mejores que el LM se etiqueta «bajo»; Shmueli et al. (2019) solo definen «mayoría» y «minoría».

## Límites de esta auditoría

No se validó formativo con un criterio externo distinto de SEMinR (el motor local no lo admite y la app delega en SEMinR), ni WebR, ni SmartPLS. Las comprobaciones de IPMA, CVPAT, FIMIX y mediación moderada siguen siendo las del informe `docs/validacion-r-nativo.md`.

# Respuesta a la auditoría posterior al PR #43 (12-12-2026)

Revisión sobre `main` en b191616. Todas las pruebas de regresión nuevas fallan sobre b191616 y pasan tras la corrección.

| Hallazgo | Corrección | Prueba |
|---|---|---|
| 01 · IPMA recomienda aumentar un antecedente con importancia negativa | `extras._ipma_classify` calcula las medias de referencia y las prioridades solo con importancias positivas. Una importancia negativa recibe «Relación inversa: sin recomendación. Revise el sentido de la escala»; una nula, «Sin asociación: sin recomendación». Lo mismo por indicador. En el gráfico esos puntos aparecen huecos y las líneas de referencia solo se trazan si existen. | `test_extras.py`: todas negativas y signos mixtos |
| 02 · MICOM con p = 0 | Los p de permutación usan (b + 1)/(B + 1) (Phipson y Smyth, 2010) en Python y en `advanced.R`. Con 500 permutaciones el mínimo es 1/501. La nota de la tabla lo documenta; puede diferir en el tercer decimal de paquetes que usan b/B. | `test_extras.py`: `perm_p` y p = 1/501 |
| 03 · MICOM interrumpido por varianzas nulas | El contraste de varianzas exige varianzas finitas y mayores que 1e-12 en ambos grupos. Si el observado no es evaluable, el paso 3 de varianzas queda «No evaluable» y el resto del MICOM se informa; las permutaciones indefinidas se cuentan y, si superan el 10 %, el contraste no se evalúa. Un indicador constante dentro de un grupo observado produce un aviso claro en lugar de un error de dominio. | `test_extras.py`: binario raro en ambos órdenes y grupo constante |
| 04 · El código de ausentes como categoría de grupo | `groupLevel` excluye vacíos, NA y el código de ausentes de las categorías de MGA y MICOM; se indica cuántos registros quedan sin grupo y la lista se rehace al cambiar el código. | `test_dom.cjs`: −99 fuera, 220 casos |
| 05 · Resultados retirados de la vista y conservados en el estado | Cambiar trayectoria, moderador, remuestras o grupos borra el resultado de la vista, del estado, del informe y del proyecto guardado. Interacción y multigrupo se retiran por separado. | `test_dom.cjs` |
| 06 · El lector CSV elimina registros con campos vacíos | Solo se descartan las líneas en blanco; una línea con separadores y campos vacíos es un registro y conserva su número de fila original. | `test_dom.cjs`: `a,b / 1,2 / , / 3,4` da 3 registros |
| 07 · Se pierden los ajustes al cambiar de análisis | Las opciones de cada análisis adicional se recuerdan al cambiar en el catálogo y se guardan en el proyecto (`extraMemory`). Cada resultado indica con qué opciones se calculó. | `test_dom.cjs`, `test_project.cjs` |
| 08 · Confirmación de MICOM con otros grupos | La casilla nombra las dos categorías y se desmarca al cambiarlas. | `test_dom.cjs` |
| 09 · Catálogo sin navegación con flechas | Tabulación itinerante (una sola parada) y flechas, Inicio y Fin según el patrón de grupo de opciones de WAI-ARIA; foco visible. | `test_dom.cjs` |

Validación contra R nativo tras los cambios: `validate_native.R` 38 PASS, 0 FAIL; `validate_advanced.R` 36 PASS, 0 FAIL (seminr 2.6.0, cSEM 0.7.1, NCA 5.1.0, seminrExtras 1.0.4).

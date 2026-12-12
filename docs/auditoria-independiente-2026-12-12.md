# Respuesta a la auditoría independiente del 12-12-2026

Revisión sobre `main` en 0eb54ef. Cada hallazgo se corrigió con una prueba de regresión.

| Hallazgo | Corrección | Prueba |
|---|---|---|
| 01 · Análisis adicionales sobre ajustes sin convergencia | `extras.fit_base` aplica el mismo control de convergencia que la estimación principal a IPMA, BIPMA, PLSpredict, CVPAT, indirectos, mediación moderada, FIMIX, MICOM (grupos y conjunto), robustez NCA, puntuaciones 0-100 y NCA con alcance teórico. Si falla, no se devuelve ninguna cifra. Las réplicas de bootstrap y permutación sin convergencia se descartan y se cuentan, como antes. | `test_extras.py`: caso 227 bloqueado en las nueve acciones |
| 02 · FIMIX: tabla y gráfico con denominadores distintos | La tabla muestra «Personas asignadas», «Personas asignadas (%)» y «Peso de la mezcla (%)». El gráfico, el «Segmento menor» y la alerta del 5 % usan las personas asignadas. La lectura explica la diferencia con π. | `test_extras.py` |
| 03 · Huella del proyecto | El proyecto guarda una huella SHA-256 de cabeceras y filas y otra de datos, modelo y ajustes de cálculo. Si no coinciden al abrir, se recuperan datos y modelo, se retiran los resultados y se avisa. Si cambiaron los datos, se anula la huella del CSV original. Los proyectos anteriores sin huella se abren con aviso. | `test_project.cjs`: celda, trayectoria y bootstrap modificados |
| 04 · Remuestras personalizadas | Se exige un entero entre 100 y 100 000 (paso 1) y se rechaza con mensaje el valor vacío o fuera de rango, sin redondeo silencioso. Cambiar el campo invalida los resultados; en Avanzados, cambiar una opción retira el resultado de la vista y del informe. | `test_dom.cjs` |
| 05 · Código de ausentes heredado | «Cargar y especificar TAM» vacía el código. La vista previa de un CSV muestra el código activo y cuántas filas afecta. | `test_dom.cjs`: 240 casos completos |
| 06 · K solicitado mayor que el máximo | El selector solo ofrece K ≤ máximo y se reinicia si baja el máximo; el motor rechaza K > máximo en lugar de sustituirlo. | `test_dom.cjs`, `test_extras.py` |
| 07 · Convergencia del EM | `_fimix_em` devuelve iteraciones, convergencia y diferencia final de log-verosimilitud. Solo compiten los inicios convergidos; los K sin ninguno quedan fuera de la elección. El límite pasa de 300 a 5000 iteraciones: con 300, en los datos de validación la solución elegida (27/273) no había convergido; con el nuevo límite converge en 335 iteraciones y mejora la log-verosimilitud (−710,18 frente a −710,75). | `test_extras.py` (límite de 2 iteraciones), `validate_native.R` FX2 |
| 08 · Empates de X en CE-FDH | Los puntos de techo se calculan agrupando por X y conservando el máximo Y (sustitución de `ncaf.ce_fdh_peers` en `extras.py`, sin tocar el motor original). | `test_extras.py`: tres puntos en ambos órdenes, d = 0,50 |
| 09 · Lectura de CVPAT | Si se supera a la media y no al modelo lineal: «El modelo predice mejor que usar la media de entrenamiento. Con estos datos no podemos concluir que mejore al modelo lineal». Un resultado no significativo ya no se presenta como equivalencia, y el aviso de peor predicción se aplica a ambos referentes. | `test_extras.py` |

Validación contra R nativo tras los cambios: `validate_native.R` 38 PASS, 0 FAIL; `validate_advanced.R` 36 PASS, 0 FAIL (seminr 2.6.0, cSEM 0.7.1, NCA 5.1.0, seminrExtras 1.0.4).

Sigue pendiente lo que la auditoría señala como no verificado aquí: sesiones con participantes, WebR y Pyodide completos en navegador real y un lector de pantalla.

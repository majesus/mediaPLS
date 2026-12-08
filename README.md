# mediaPLS

Consola experimental en español para construir y estimar modelos PLS de
compuestos Mode A / Mode B y realizar NCA, inspirada en mediaESS.

## Uso

Sirva esta carpeta mediante HTTP(S), por ejemplo `python -m http.server 8000`.
Abra index.html a través del servidor. GitHub Pages puede servir los mismos
archivos publicando la rama main y la raíz del repositorio.

El ejemplo TAM se carga por defecto y es **sintético**, no una investigación real:
reproduce la estructura del modelo de aceptación de tecnología de Davis (1989,
*MIS Quarterly, 13*(3), 319-340, doi:10.2307/249008) con datos simulados por
`demo()` (semilla fija). La columna `GRUPO` es una agrupación aleatoria
ilustrativa para probar MICOM y el análisis multigrupo. Seleccione datos,
especifique constructos y trayectorias en las matrices y estime el modelo.
El motor automático utiliza Pyodide para modelos reflectivos y WebR para
modelos con bloques formativos. No hay que instalar R ni Python.
No se envían los datos a un servidor de cálculo. El primer uso necesita
conexión a Internet y puede consumir mucha memoria. La disponibilidad de
binarios y las versiones se comprueban en ejecución. El motor local reutiliza
motores derivados de PLS-PM 1.2.0 y NCA 1.0.0 (CC BY 4.0, Manuel J. Sánchez-Franco / OpenAI),
identificados con el sufijo `+mediapls.1`. Las adaptaciones se recogen en `NOTICE.md`. No equivale a SEMinR ni al paquete R NCA. Mode B y CR-FDH
requieren WebR/los paquetes R o R de escritorio; no se simulan.

## Decisiones metodológicas

- R significa especificación reflectiva. Con el estimador «PLS-SEM clásico» se
  estima como compuesto en Modo A; con «PLSc» (Dijkstra y Henseler, 2015) se
  declara con `reflective()` y SEMinR aplica la corrección consistente para
  factores comunes (validado contra `cSEM::csem(.disattenuate = TRUE)` en
  `test_R.R`). PLSc solo está disponible con SEMinR; Interacción, multigrupo y
  el motor local siguen estimando compuestos. F significa compuesto Mode B; no se mezclan modos en
  un mismo bloque. Los indicadores no se asignan simultáneamente a varios
  constructos en esta versión.
- El modelo estructural es recursivo. No se eliminan indicadores de manera
  automática. No se imputan los valores ausentes. La exclusión de casos
  completos exige elección explícita y se registra.
- No se reportan alfa, AVE, fiabilidad o HTMT de bloques formativos.
- NCA utiliza los scores del mismo modelo PLS; requiere confirmación
  explícita de la revisión de medida. En WebR se usa el paquete R NCA
  (CE-FDH o CR-FDH); en el motor local, CE-FDH bivariante con permutaciones.
  CR-FDH se puede ejecutar sobre las puntuaciones del motor local sin
  volver a estimar el modelo. Si WebR falla, se pueden descargar las
  puntuaciones y el script para ejecutar el análisis en R de escritorio.
- El bootstrap local exige al menos 100 remuestras utilizables y el 90 % de las solicitadas. Informa los descartes y conserva las estimaciones puntuales si no alcanza ese mínimo. Los ajustes locales con colinealidad perfecta se detienen antes de presentar coeficientes estructurales.
- Las cifras se exportan con versiones, especificación, semilla y tamaño
  muestral. No se generan conclusiones causales ni certificados de calidad.

## Estado beta y validación pendiente

### Cobertura de salidas

| Bloque | SEMinR / NCA en R | PLS-PM / CE-FDH local |
|---|---|---|
| Estimación PLS | Trayectorias, R², efectos directos e indirectos, cargas, pesos, fiabilidad, AVE, HTMT, Fornell–Larcker, cargas cruzadas, VIF, f², descriptivos y criterios de información, según el modelo y la versión | Trayectorias, R², cargas, pesos, alfa, rhoC, AVE, HTMT puntual, VIF, f² y mediación puntual de dos pasos |
| Bootstrap | Trayectorias, cargas, pesos, HTMT reflectivo y efectos totales e indirectos, si la versión los devuelve | Intervalos percentiles de trayectorias |
| NCA | CE-FDH y CR-FDH, salida original de resumen, pruebas y cuellos de botella. Los gráficos toman la línea de techo y la tabla del objeto de NCA | CE-FDH, d, prueba de permutación y cuellos de botella. Los gráficos usan los puntos y umbrales de su propio motor |

La estimación local y SEMinR pueden diferir por el algoritmo, la orientación
de los compuestos y el protocolo de remuestreo. La prueba NCA local emplea
una corrección de recuento de permutaciones de tipo +1. Tampoco ofrece
diagnósticos nativos como precisión del valor p, exactitud del techo e
ineficiencias. El resumen original de NCA conserva esos valores cuando
la versión instalada los produce. Los gráficos de cuellos de botella
representan niveles discretos de la tabla para las condiciones que cumplen el criterio cuantitativo. Las decisiones usan d y p antes del redondeo. Las filas NN o sin umbral estimable quedan sin marca numérica.

La cobertura de mediaPLS incluye dos análisis en **Avanzados**. La moderación
usa dos etapas en SEMinR, bootstrap y tres pendientes simples (−1 DE, media
y +1 DE). El módulo multigrupo estima dos grupos en cSEM, aplica MICOM y,
si se establece invariancia composicional, contrasta las trayectorias por
permutación (Chin–Dibbern, p ajustada por Holm). Ambos se ejecutan en WebR y
requieren que el navegador pueda cargar sus paquetes. Los techos NCA adicionales quedan fuera de esta cobertura.

**Análisis adicionales** (motor local, modelos reflectivos): IPMA, PLSpredict,
CVPAT, efectos indirectos específicos con IC bootstrap, mediación moderada,
FIMIX-PLS y MICOM local (contrastados con seminr, cSEM, NCA y seminrExtras: `docs/validacion-r-nativo.md`). Todas las tablas marcan con ✓ ▲ ✕ los valores que
cumplen o incumplen los umbrales habituales e incluyen un bloque «En palabras
sencillas». Detalles, límites y pendientes en [docs/auditoria.md](docs/auditoria.md).

**Figuras e informe.** Con la estimación terminada, la aplicación dibuja con los
resultados calculados (nunca con datos de ejemplo) el diagrama estructural con β y R²,
las cargas, el HTMT y, según los análisis ejecutados, PLSpredict, MICOM, FIMIX e IPMA;
cada figura se descarga como SVG. El botón **Descargar informe (.md)** genera un borrador
con sección de métodos, diagrama estructural, todas las tablas (con ✓ ▲ ✕), figuras
incrustadas (SVG en base64), análisis adicionales, NCA, limitaciones y referencias.
Los pasajes **[COMPLETAR]** (procedencia de los datos, justificación teórica, tamaño
muestral) los debe redactar la persona autora; el informe nunca los inventa.
Referencias de API: [SEMinR](https://cran.r-project.org/package=seminr)
y [NCA](https://cran.r-project.org/package=NCA).

Esta versión no es una herramienta validada para publicación científica.
Se necesita contrastar resultados de ejecución WebR con SEMinR y NCA nativos
en R, probar múltiples especificaciones (incluyendo Mode B), bootstrap,
convergencia, límites numéricos y dispositivos móviles físicos.
El diseño metodológico sigue las dos guías aportadas por Manuel J.
Sánchez-Franco, sin redistribuir las guías de revisión ni sus checklists.

Pendientes: PLSc en el motor local y en Avanzados, rho_A/HTMT inferencial según versión de SEMinR, HOC, cIPMA,
IPMA de indicadores,
NCA con scope teórico, análisis de sensibilidad y gráfico exportable.
La auditoría inicial no equivale a PLS-Score o SCoRe.

## Licencias y avisos

mediaPLS se distribuye bajo **licencia MIT** (© 2026 Manuel Jesús Sánchez Franco; ver `LICENSE`), sin perjuicio de las licencias de terceros: autoría y licencia de cada motor, paquete y método en [NOTICE.md](NOTICE.md). Para citar el software, `CITATION.cff`. Los motores originales son CC BY 4.0 (atribución obligatoria). Pyodide es MPL-2.0; SEMinR (GPL-3), NCA (GPL ≥ 3) y cSEM (GPL-3) son GPL (verificado en su `DESCRIPTION`). Los análisis añadidos son implementaciones propias; se contrastaron con SEMinR, cSEM y NCA nativos en un conjunto de datos sintético (`docs/validacion-r-nativo.md`), con excepciones documentadas (FIMIX, IPMA, CVPAT-IA); no son una validación general. Detalle, atribuciones y referencias en [docs/LICENCIAS.md](docs/LICENCIAS.md).

## Hacia CRAN

La interfaz está desacoplada del motor. El siguiente paso es empaquetarla
como recursos en `inst/www/`, con funciones R que reciben la especificación
y devuelven un objeto estructurado, tests automatizados y una interfaz local
que no dependa de WebR. Antes de CRAN: licencia aprobada por el titular,
documentación Rd, ejemplos, CITATION, control de dependencias, tests y
`R CMD check --as-cran` en varios sistemas. No se declara aún apta para CRAN.

# mediaPLS

**mediaPLS** es una aplicación web en español para especificar, estimar y evaluar modelos de ecuaciones estructurales por mínimos cuadrados parciales (**PLS-SEM**) y para realizar **análisis de condiciones necesarias (NCA)**. Calcula íntegramente en el navegador, sin instalar R ni Python, y genera el código R, las tablas, las figuras y un borrador de informe para reproducir y documentar el análisis.

La aplicación está en fase beta. Sus resultados se han contrastado con SEMinR, cSEM, NCA y seminrExtras en conjuntos de datos sintéticos (véase [Validación](#validación)), pero no sustituyen una reestimación con R nativo ni una revisión metodológica independiente antes de publicar.

## Puesta en marcha

mediaPLS es un sitio estático: basta con servir la carpeta del repositorio por HTTP(S) y abrir `index.html` a través del servidor. Las páginas usan módulos de JavaScript, por lo que no funcionan abiertas directamente como archivo (`file://`).

```bash
git clone https://github.com/majesus/mediaPLS.git
cd mediaPLS
python -m http.server 8000
# abra http://localhost:8000 en el navegador
```

GitHub Pages puede publicar los mismos archivos desde la raíz de la rama `main`. El primer uso requiere conexión a Internet para descargar los entornos de cálculo y puede consumir bastante memoria, sobre todo en móviles.

## Flujo de trabajo

La interfaz se organiza en seis etapas consecutivas, con navegación al pie de cada una.

**01 · Datos.** Se carga por defecto un ejemplo didáctico basado en el modelo de aceptación de tecnología (TAM) de Davis (1989): facilidad de uso percibida, utilidad percibida e intención de uso, con 240 casos **simulados** en escala 1–7 y una columna `GRUPO` asignada al azar para ilustrar el análisis multigrupo. También se puede importar un CSV propio (separador coma, punto y coma o tabulador). Bajo los datos aparecen el panel **Descriptivo** (descriptivos, histogramas y correlaciones dentro de cada bloque) y el **Diagnóstico previo**: valores ausentes, tamaño muestral mínimo por el método de la raíz cuadrada inversa, respuestas en línea recta, casos atípicos multivariantes (Mahalanobis), normalidad multivariante (Mardia), VIF de los indicadores y un NCA preliminar.

**02 · Configuración del modelo.** Una matriz asigna cada indicador a un constructo y marca cada bloque como **R** (reflectivo) o **F** (formativo); una segunda matriz define las trayectorias. El diagrama del modelo estructural se actualiza al instante.

**03 · Estimación.** Se eligen la técnica de estimación, el tratamiento de valores ausentes, la semilla y el número de remuestras bootstrap. Los resultados cubren el modelo de medida, el modelo estructural, los efectos, el bootstrap y la linealidad de las trayectorias, con figuras y descargas.

**04 · NCA.** Análisis de condiciones necesarias sobre las puntuaciones del modelo estimado, con preguntas teóricas por condición, techo CE-FDH o CR-FDH y prueba de permutación.

**05 · Avanzados.** Interacción, análisis multigrupo y diez análisis adicionales.

**06 · Auditoría.** Ficha técnica del análisis (datos, especificación, motor, versiones, semilla) y exportación de la especificación en JSON.

## Técnicas y análisis disponibles

### Estimación PLS-SEM

El selector **Técnica de estimación** ofrece **PLS-SEM clásico**, que trata cada constructo como un compuesto (Modo A para los reflectivos y Modo B para los formativos), y **PLSc** (Dijkstra y Henseler, 2015), que estima los constructos reflectivos como factores comunes y mantiene los formativos como compuestos en Modo B. PLSc se aplica también a la interacción de dos etapas y a la comparación de trayectorias multigrupo. En la configuración del modelo pueden declararse **constructos de segundo orden** (dos etapas disjuntas, pesos de Modo A o B), solo con PLS clásico.

| Evaluación | Resultados |
|---|---|
| Modelo de medida | Cargas, pesos, alfa de Cronbach, ρC, ρA (SEMinR), AVE, HTMT, Fornell–Larcker, cargas cruzadas y VIF de los indicadores formativos. Los criterios de consistencia interna y validez discriminante solo se informan para bloques reflectivos |
| Modelo estructural | Coeficientes de trayectoria, R², f², VIF de los predictores, efectos totales e indirectos y criterios de información AIC y BIC (SEMinR) |
| Inferencia | Bootstrap con intervalos percentiles bilaterales al 95 % para trayectorias y, con SEMinR, para cargas, pesos, HTMT y efectos totales e indirectos |
| Linealidad | Prueba RESET (potencias 2 y 3), término cuadrático y dispersogramas para cada trayectoria |

### Análisis de condiciones necesarias (NCA)

NCA se aplica a las puntuaciones del modelo estimado tras confirmar la revisión de la medida. Ofrece las líneas de techo **CE-FDH** y **CR-FDH**, el tamaño del efecto *d* con alcance empírico o teórico (puntuaciones reescaladas de 0 a 100 con la escala declarada), la prueba de permutación (199 a 10 000 permutaciones), un veredicto cuantitativo de necesidad (d ≥ 0,10 y p < 0,05), una tabla de sensibilidad a umbrales alternativos, los diagnósticos del paquete NCA y los cuellos de botella, en tabla y en figura, de las condiciones con necesidad respaldada. La interfaz recoge, para cada condición, las tres preguntas teóricas que exige el criterio de necesidad (Dul, 2016).

### Análisis avanzados

La **interacción** se estima con SEMinR en dos etapas, con bootstrap y pendientes simples en −1 DE, la media y +1 DE del moderador. El **análisis multigrupo** compara dos grupos con SEMinR (sin cSEM ni dependencias adicionales en el navegador): aplica MICOM y, si se establece la invariancia composicional, contrasta las trayectorias por permutación con ajuste de Holm. Es una implementación propia contrastada con `cSEM::testMICOM` y `cSEM::testMGD`.

Los **análisis adicionales** se ejecutan con el motor local sobre modelos con bloques reflectivos:

| Grupo | Análisis |
|---|---|
| Predicción | PLSpredict (RMSE, MAE, MAPE, Q²predict y comparación con un modelo lineal) y CVPAT frente a la media de los indicadores y al modelo lineal |
| Mediación y moderación | Efectos indirectos específicos con intervalos bootstrap y mediación moderada con el índice de Hayes (2015) |
| Heterogeneidad | FIMIX-PLS exploratorio (hasta cinco segmentos) y MICOM |
| Gestión | IPMA por constructo y por indicador, y BIPMA (IPMA combinado con NCA; Richter et al., 2020) |
| NCA | Robustez (seis comprobaciones: umbral de *d*, umbral de *p*, nivel del resultado, alcance teórico, techo alternativo y casos atípicos) y potencia estadística por simulación |

### Lectura de resultados

Cada tabla marca sus celdas como **C** (cumple), **R** (revisar) o **NC** (no cumple) frente a umbrales orientativos de la literatura, con una columna «Criterio» que resume cada fila, y se acompaña de un bloque desplegable «En palabras sencillas». Las marcas resumen un criterio; no certifican la calidad del modelo. El [glosario](docs/glosario.md) define cada término, explica cómo leer tablas y figuras y detalla las decisiones metodológicas de la aplicación.

## Motores de cálculo

La técnica elegida determina el programa que realiza las cuentas; el ajuste avanzado permite forzarlo.

| Motor | Tecnología | Uso |
|---|---|---|
| Motor local | Python (numpy, pandas) en Pyodide 0.27.7 | PLS-SEM clásico con bloques reflectivos, NCA con CE-FDH y análisis adicionales. Arranca de inmediato |
| SEMinR | R en WebR 0.5.4 | Modelos con bloques formativos, PLSc, interacción y constructos de segundo orden |
| cSEM | Solo validación nativa | Referencia de contraste (no se carga en el navegador: WebR carece de `quadprog`, requerido por `lavaan`) |
| NCA (paquete R) | R en WebR | CR-FDH y dos comprobaciones de robustez |

El motor local reutiliza los motores PLS-PM 1.2.0 y NCA 1.0.0 (CC BY 4.0), con las adaptaciones descritas en [NOTICE.md](NOTICE.md); implementa algoritmos publicados, pero no es una ejecución de SEMinR, cSEM ni del paquete NCA. Cuando ambos motores son aplicables, las estimaciones coinciden dentro de las tolerancias documentadas; los protocolos de remuestreo y la orientación del signo de los compuestos pueden producir diferencias menores. Si WebR no puede cargar un paquete, la aplicación permite descargar las puntuaciones y el script para ejecutar el análisis en R de escritorio.

## Privacidad y ejecución en el navegador

Los datos se procesan en el propio navegador y no se envían a ningún servidor de cálculo. Las peticiones de red se limitan a descargar el entorno de ejecución: Pyodide desde jsDelivr, WebR y sus paquetes desde r-wasm.org, las tipografías desde Google Fonts y los scripts de la propia aplicación. Cerrar la pestaña descarta los datos cargados.

## Reproducibilidad

Cada análisis registra la fuente de datos y su huella SHA-256, el tamaño muestral, el tratamiento de ausentes, la técnica, el motor y su versión, la semilla y el número de remuestras o permutaciones. La aplicación no imputa valores, no elimina indicadores de forma automática y no genera conclusiones causales.

Desde la etapa de estimación se pueden descargar el **script R** equivalente (SEMinR), los **resultados en JSON**, un **registro CSV** con cada resultado trazable y el **informe** en Markdown (`.md`) o Quarto (`.qmd`). El informe incluye la sección de métodos, el diagrama estructural, todas las tablas con sus marcas, las figuras incrustadas, los análisis adicionales y NCA ejecutados, las limitaciones y las referencias de cada método. Los pasajes marcados **[COMPLETAR]** (procedencia de los datos, justificación teórica, justificación del tamaño muestral) debe redactarlos la persona investigadora. Cada figura se descarga además en SVG. Para un manuscrito se recomienda reestimar el modelo definitivo en R nativo con el script exportado.

## Validación

[docs/validacion-r-nativo.md](docs/validacion-r-nativo.md) recoge la comparación del motor local con R 4.3.3, seminr 2.6.0, cSEM 0.7.1, NCA 5.1.0 y seminrExtras 1.0.4 sobre un conjunto sintético de 300 casos: coeficientes, cargas, efectos indirectos, IPMA, BIPMA, PLSpredict, CVPAT, MICOM, mediación moderada, FIMIX, NCA y robustez, además de los diagnósticos descriptivos y de linealidad. El informe detalla las tolerancias, los casos de equivalencia parcial y los límites: la concordancia en un conjunto de datos no garantiza la equivalencia en cualquier modelo, y faltan pruebas con datos empíricos, constructos formativos, muestras pequeñas y SmartPLS como referencia.

Las pruebas automáticas (`test_dom.cjs`, `test_python.py`, `test_extras.py`, `test_R.R`, `test_advanced.R`) y la validación nativa se ejecutan en GitHub Actions en cada envío (`.github/workflows/validate.yml`).

## Limitaciones

Los constructos de orden superior (HOC) se estiman solo por el enfoque de dos etapas disjuntas de SEMinR, con pesos de Modo A o B; no admiten PLSc, el motor local, la interacción, el análisis multigrupo ni los análisis adicionales, y el NCA con alcance teórico no está disponible para ellos. PLSc requiere SEMinR (estimación principal y multigrupo); en la interacción el término producto se trata como compuesto (ρA = 1), por lo que subsiste un sesgo residual, y con PLSc se descartan las remuestras inadmisibles (se exige al menos el 80 % de remuestras válidas, criterio propio). El motor local y los análisis adicionales (IPMA, PLSpredict, CVPAT, FIMIX) estiman compuestos. Cada indicador pertenece a un único constructo y el modelo estructural debe ser recursivo. El IPMA por indicador no tiene función nativa en R de referencia: se contrasta con una recomputación independiente de la definición de Ringle y Sarstedt (2016). FIMIX-PLS es una implementación exploratoria sobre las puntuaciones de los constructos. El rendimiento de WebR con modelos grandes o en navegadores móviles depende del dispositivo.

## Documentación

| Documento | Contenido |
|---|---|
| [docs/glosario.md](docs/glosario.md) | Conceptos de PLS-SEM y NCA, lectura de resultados y decisiones de la aplicación |
| [docs/validacion-r-nativo.md](docs/validacion-r-nativo.md) | Contraste con R nativo, tolerancias y límites |
| [NOTICE.md](NOTICE.md) | Autoría y licencia de motores, paquetes y métodos |
| [docs/LICENCIAS.md](docs/LICENCIAS.md) | Licencias de terceros y referencias |

## Licencia

mediaPLS se distribuye bajo **licencia MIT** (© 2026 Manuel Jesús Sánchez Franco; véase [LICENSE](LICENSE)). Los motores locales PLS-PM y NCA se distribuyen bajo CC BY 4.0, con atribución obligatoria. Los paquetes que se cargan en el navegador conservan sus licencias: SEMinR y cSEM (GPL-3), NCA (GPL ≥ 3), jsonlite (MIT) y Pyodide (MPL-2.0); no se redistribuyen en este repositorio. El detalle figura en [NOTICE.md](NOTICE.md) y [docs/LICENCIAS.md](docs/LICENCIAS.md).

## Cómo citar

Si usa mediaPLS en una publicación, cite el software ([CITATION.cff](CITATION.cff)) y, además, los paquetes y los métodos empleados. El informe descargable incluye las referencias de los análisis ejecutados.

> Sánchez Franco, M. J. (2026). *mediaPLS: laboratorio web de PLS-SEM y NCA* [Software]. https://github.com/majesus/mediaPLS

## Referencias

Davis, F. D. (1989). Perceived usefulness, perceived ease of use, and user acceptance of information technology. *MIS Quarterly, 13*(3), 319–340. https://doi.org/10.2307/249008

Dijkstra, T. K., & Henseler, J. (2015). Consistent partial least squares path modeling. *MIS Quarterly, 39*(2), 297–316. https://doi.org/10.25300/MISQ/2015/39.2.02

Dul, J. (2016). Necessary condition analysis (NCA): Logic and methodology of "necessary but not sufficient" causality. *Organizational Research Methods, 19*(1), 10–52. https://doi.org/10.1177/1094428115584005

Hayes, A. F. (2015). An index and test of linear moderated mediation. *Multivariate Behavioral Research, 50*(1), 1–22. https://doi.org/10.1080/00273171.2014.962683

Richter, N. F., Schubring, S., Hauff, S., Ringle, C. M., & Sarstedt, M. (2020). When predictors of outcomes are necessary: Guidelines for the combined use of PLS-SEM and NCA. *Industrial Management & Data Systems, 120*(12), 2243–2267. https://doi.org/10.1108/IMDS-11-2019-0638

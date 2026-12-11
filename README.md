# mediaPLS

**mediaPLS** es una aplicación web en español para especificar, estimar y evaluar modelos de ecuaciones estructurales por mínimos cuadrados parciales (**PLS-SEM**) y para realizar **análisis de condiciones necesarias (NCA)**. Calcula íntegramente en el navegador, sin instalar R ni Python, y genera el código R, las tablas, las figuras y un borrador de informe para reproducir y documentar el análisis.

La aplicación está en fase beta. Sus resultados se han contrastado con SEMinR, cSEM, NCA y seminrExtras en conjuntos de datos sintéticos (véase [Validación](#validación)), pero no sustituyen una reestimación con R nativo ni una revisión metodológica independiente antes de publicar.

## Fundamentos académicos

mediaPLS no es una implementación original de PLS-SEM ni de NCA: es una interfaz web y un conjunto de comprobaciones que descansan sobre el trabajo de los autores de los paquetes y de los métodos que se enumeran a continuación. Quien use la aplicación en una publicación debe citarlos.

**Paquetes de R (se cargan en el navegador con WebR).** **SEMinR** (Ray, Danks y Calero Valdez) estima los modelos PLS-SEM y PLSc, el bootstrap, la interacción de dos etapas, los constructos de orden superior y, en esta aplicación, el análisis multigrupo; su guía de referencia es Hair, Hult, Ringle, Sarstedt, Danks y Ray (2021). El paquete **NCA** (Dul, autor; Buijs, mantenedor) calcula las líneas de techo, el tamaño del efecto *d*, la prueba de permutación y los cuellos de botella, según la metodología de Dul (2016) y las guías de Dul, Hauff y Bouncken (2023). **jsonlite** (Ooms) intercambia los resultados con la interfaz.

**Referencia de contraste (solo en la validación nativa).** **cSEM** (Rademaker y Schuberth), **seminrExtras** (Ray y Danks) y el propio **NCA** de R sirven para comprobar las implementaciones de mediaPLS en [docs/validacion-r-nativo.md](docs/validacion-r-nativo.md); no se cargan en el navegador.

**Motor local (Python con Pyodide).** El motor PLS-PM y el motor NCA locales proceden de la skill `pls-sem-seminr` de Manuel J. Sánchez-Franco (CC BY 4.0), y los análisis adicionales son implementaciones propias de procedimientos publicados.

**Métodos y sus autores.** PLS-SEM y criterios de evaluación: Hair, Hult, Ringle y Sarstedt (2022). PLSc: Dijkstra y Henseler (2015). HTMT: Henseler, Ringle y Sarstedt (2015). MICOM: Henseler, Ringle y Sarstedt (2016). Interacción en dos etapas: Henseler y Chin (2010); con PLSc, Becker, Ringle y Sarstedt (2018). Constructos de orden superior: Sarstedt, Hair, Cheah, Becker y Ringle (2019). PLSpredict: Shmueli et al. (2019). CVPAT: Liengaard et al. (2021). IPMA: Ringle y Sarstedt (2016). Mediación moderada: Hayes (2015). NCA combinado con PLS-SEM: Richter et al. (2020). NCA: Dul (2016).

El detalle de autoría, licencias y uso de cada componente figura en [NOTICE.md](NOTICE.md) y las referencias completas, al final de este documento. Que un método figure aquí no implica que mediaPLS reproduzca sin diferencias la implementación de sus autores: las equivalencias comprobadas y sus límites se documentan en la sección de validación.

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

**01 · Datos.** Se carga por defecto un ejemplo didáctico basado en el modelo de aceptación de tecnología (TAM) de Davis (1989): facilidad de uso percibida, utilidad percibida e intención de uso, con 240 casos **simulados** en escala 1–7 y una columna `GRUPO` asignada al azar para ilustrar el análisis multigrupo. También se puede importar un CSV propio (separador coma, punto y coma o tabulador). Si el archivo codifica los datos perdidos con un valor numérico, como −99 en SmartPLS y en el conjunto de reputación corporativa de Hair et al., declárelo en «Código de valor perdido»: la aplicación lo trata como ausente y avisa cuando detecta −99, −999, −9999 o −9 repetidos en columnas sin otros negativos. Sin esa declaración se interpreta como un valor real. Bajo los datos aparecen el panel **Descriptivo** (descriptivos, histogramas y correlaciones dentro de cada bloque) y el **Diagnóstico previo**: valores ausentes, tamaño muestral mínimo por el método de la raíz cuadrada inversa, respuestas en línea recta, casos atípicos multivariantes (Mahalanobis), normalidad multivariante (Mardia), VIF de los indicadores y un NCA preliminar.

**02 · Configuración del modelo.** Una matriz asigna cada indicador a un constructo y marca cada bloque como **R** (reflectivo) o **F** (formativo); una segunda matriz define las trayectorias. El diagrama del modelo estructural se actualiza al instante.

**03 · Estimación.** Se eligen la técnica de estimación, el tratamiento de valores ausentes, la semilla y el número de remuestras bootstrap. Los resultados cubren el modelo de medida, el modelo estructural, los efectos, el bootstrap y la linealidad de las trayectorias, con figuras y descargas.

**04 · NCA.** Análisis de condiciones necesarias sobre las puntuaciones del modelo estimado, con preguntas teóricas por condición, techo CE-FDH o CR-FDH y prueba de permutación.

**05 · Avanzados.** Interacción, análisis multigrupo y diez análisis adicionales.

**06 · Auditoría.** Ficha técnica del análisis (datos, especificación, motor, versiones, semilla) y exportación de la especificación en JSON.

## Técnicas y análisis disponibles

### Estimación PLS-SEM

El selector **Técnica de estimación** ofrece **PLS-SEM clásico**, que trata cada constructo como un compuesto (Modo A para los reflectivos y Modo B para los formativos), y **PLSc** (Dijkstra y Henseler, 2015), que estima los constructos reflectivos como factores comunes y mantiene los formativos como compuestos en Modo B. PLSc se aplica también a la interacción de dos etapas y a la comparación de trayectorias multigrupo. Una solución PLSc inadmisible (ρA fuera de (0, 1] o cargas estandarizadas mayores que 1) se trata de forma distinta en cada flujo: en la estimación principal se muestra un aviso rojo y no se marca ningún criterio como cumplido, pero el ajuste no se bloquea para etapas posteriores, de modo que debe revisarse antes de interpretar o publicar; en la interacción se advierte; en el multigrupo bloquea la comparación de trayectorias. El detalle figura en la sección 12 del [glosario](docs/glosario.md). En la configuración del modelo pueden declararse **constructos de segundo orden** (dos etapas disjuntas, pesos de Modo A o B), solo con PLS clásico.

| Evaluación | Resultados |
|---|---|
| Modelo de medida | Cargas, pesos, alfa de Cronbach, ρC, ρA, AVE, HTMT, Fornell–Larcker, cargas cruzadas y VIF de los indicadores formativos. Los criterios de consistencia interna y validez discriminante solo se informan para bloques reflectivos |
| Modelo estructural | Coeficientes de trayectoria, R², f², VIF de los predictores, efectos totales e indirectos y criterios de información AIC y BIC (SEMinR) |
| Inferencia | Bootstrap con intervalos percentiles bilaterales al 95 % para trayectorias y, con SEMinR, para cargas, pesos, HTMT y efectos totales e indirectos. En el HTMT, el criterio inferencial es que el límite superior del intervalo quede por debajo de 1 |
| Linealidad | Prueba RESET (potencias 2 y 3), término cuadrático y dispersogramas para cada trayectoria |

### Análisis de condiciones necesarias (NCA)

NCA se aplica a las puntuaciones del modelo estimado tras confirmar la revisión de la medida. Ofrece las líneas de techo **CE-FDH** y **CR-FDH**, el tamaño del efecto *d* con alcance empírico o teórico (puntuaciones reescaladas de 0 a 100 con la escala declarada), la prueba de permutación (199 a 10 000 permutaciones), un veredicto cuantitativo de necesidad (d ≥ 0,10 y p < 0,05), una tabla de sensibilidad a umbrales alternativos, los diagnósticos del paquete NCA y los cuellos de botella, en tabla y en figura, de las condiciones con necesidad respaldada. Cada nivel del resultado se informa como NN (no exige mínimo dentro del alcance), con el mínimo estimado o como NA (ningún caso alcanza ese nivel: el mínimo no puede estimarse). Con alcance teórico, el motor local rechaza los indicadores con valores fuera de la escala declarada, sin recortarlos. La interfaz recoge, para cada condición, las tres preguntas teóricas que exige el criterio de necesidad (Dul, 2016).

### Análisis avanzados

La **interacción** se estima con SEMinR en dos etapas, con bootstrap y pendientes simples en −1 DE, la media y +1 DE del moderador. El **análisis multigrupo** compara dos grupos con SEMinR (sin cSEM ni dependencias adicionales en el navegador). Solo contrasta las trayectorias por permutación, con ajuste de Holm, si el paso 2 de MICOM se establece en todos los constructos de varios indicadores con al menos el 90 % de permutaciones válidas, si los ajustes observados de ambos grupos son admisibles y finitos y si son válidas al menos el 80 % (PLSc) o el 90 % (PLS clásico) de las permutaciones de trayectorias; estos porcentajes son criterios operativos de la aplicación. La tabla exporta el valor *p* ajustado por Holm, no el *p* de permutación sin ajustar. Es una implementación propia contrastada con `cSEM::testMICOM` y `cSEM::testMGD`.

Los **análisis adicionales** se ejecutan con el motor local sobre modelos con bloques reflectivos:

| Grupo | Análisis |
|---|---|
| Predicción | PLSpredict (RMSE, MAE, MAPE; Q²predict frente a la media de entrenamiento y RMSE frente a un modelo lineal, valorados por separado) y CVPAT frente a la media de los indicadores y al modelo lineal, con contraste «no evaluable» si las diferencias de pérdida no varían entre casos |
| Mediación y moderación | Efectos indirectos específicos con intervalos bootstrap y mediación moderada con el índice de Hayes (2015) |
| Heterogeneidad | FIMIX-PLS exploratorio (hasta cinco segmentos) y MICOM local (paso 2 «no aplicable» con un indicador y «no evaluable» con menos del 90 % de permutaciones válidas) |
| Gestión | IPMA por constructo y por indicador, y BIPMA (IPMA combinado con NCA; Richter et al., 2020) |
| NCA | Robustez (seis comprobaciones: umbral de *d*, umbral de *p*, nivel del resultado, alcance teórico, techo alternativo y casos atípicos; la de atípicos puede resultar «no evaluable») y potencia estadística por simulación (port propio de `NCA::nca_power`, contrastado solo de forma exploratoria) |

### Lectura de resultados

Cada tabla marca sus celdas como **C** (cumple), **R** (revisar) o **NC** (no cumple) frente a umbrales orientativos de la literatura, con una columna «Criterio» que resume cada fila, y se acompaña de un bloque desplegable «En palabras sencillas». Las marcas resumen un criterio; no certifican la calidad del modelo. El [glosario](docs/glosario.md) define cada término, explica cómo leer tablas y figuras y detalla las decisiones metodológicas de la aplicación. La estimación y el informe empiezan con un **Resumen en lenguaje claro**, y la **guía de lectura** (enlace bajo el título y en el pie) reúne el vocabulario mínimo y pautas para comunicar los resultados sin distorsionarlos, pensadas también para periodistas y lectores sin formación estadística.

## Motores de cálculo

La técnica elegida determina el programa que realiza las cuentas; el ajuste avanzado permite forzarlo.

| Motor | Tecnología | Uso |
|---|---|---|
| Motor local | Python (numpy, pandas) en Pyodide 0.27.7 | PLS-SEM clásico con bloques reflectivos, NCA con CE-FDH y análisis adicionales. Se ejecuta en el navegador; la primera carga descarga el motor |
| SEMinR | R en WebR 0.5.4 | Modelos con bloques formativos, PLSc, interacción y constructos de segundo orden |
| cSEM | Solo validación nativa | Referencia de contraste (no se carga en el navegador: WebR carece de `quadprog`, requerido por `lavaan`) |
| NCA (paquete R) | R en WebR | CR-FDH y dos comprobaciones de robustez |

El motor local reutiliza los motores PLS-PM 1.2.0 y NCA 1.0.0 (CC BY 4.0), con las adaptaciones descritas en [NOTICE.md](NOTICE.md); implementa algoritmos publicados, pero no es una ejecución de SEMinR, cSEM ni del paquete NCA. Cuando ambos motores son aplicables, en los conjuntos de la validación las estimaciones coincidieron dentro de las tolerancias documentadas, con casos de equivalencia parcial que el informe de validación detalla; los protocolos de remuestreo y la orientación del signo de los compuestos pueden producir diferencias. Si WebR no puede cargar un paquete, la aplicación permite descargar las puntuaciones y el script para ejecutar el análisis en R de escritorio.

## Privacidad y ejecución en el navegador

Los datos se procesan en el propio navegador y no se envían a ningún servidor de cálculo. Las peticiones de red se limitan a descargar el entorno de ejecución: Pyodide desde jsDelivr, WebR y sus paquetes desde r-wasm.org, las tipografías desde Google Fonts y los scripts de la propia aplicación. Cerrar la pestaña descarta los datos cargados.

**Biblioteca de WebR entre visitas.** En un navegador compatible, la primera ejecución descarga los paquetes de R según se necesiten y guarda únicamente su biblioteca WebR (IndexedDB, separada por versión del motor). Al volver en el mismo navegador y perfil, se reutilizan los paquetes instalados; R y la sesión de análisis se vuelven a iniciar. No se guardan datos, modelos, puntuaciones ni resultados. No se utiliza la biblioteca de R o RStudio del equipo. Si el almacenamiento no está disponible, falla o está ocupado por otra pestaña de mediaPLS, se mantiene la instalación temporal sin bloquear el cálculo. En **Reproducibilidad → Paquetes de R en este navegador** se pueden consultar los paquetes y sus versiones guardadas en el perfil y limpiar esa biblioteca. El CE-FDH del motor local (Python) no instala el paquete NCA de R; si después se activa la robustez completa con R, esa puede ser la primera ejecución que lo necesite. Reutilizar la instalación no evita las nuevas permutaciones de robustez. El navegador también puede eliminarla al borrar datos del sitio o al cerrar un perfil privado.


## Reproducibilidad

Cada análisis registra la fuente de datos y su huella SHA-256, el tamaño muestral, el tratamiento de ausentes, la técnica, el motor y su versión, la semilla y el número de remuestras o permutaciones. La aplicación no imputa valores, no elimina indicadores de forma automática y no genera conclusiones causales.

Desde la etapa de estimación se pueden descargar el **script R** para reestimar el modelo principal con SEMinR, los **resultados en JSON**, un **registro CSV** con cada resultado trazable y el **informe** en Markdown (`.md`) o Quarto (`.qmd`). El informe incluye la sección de métodos, el diagrama estructural, todas las tablas con sus marcas, las figuras incrustadas, los análisis adicionales y NCA ejecutados, las limitaciones y las referencias de cada método. Los pasajes marcados **[COMPLETAR]** (procedencia de los datos, justificación teórica, justificación del tamaño muestral) debe redactarlos la persona investigadora. Cada figura se descarga además en SVG. El script reestima la especificación principal (con el bootstrap solicitado); no reproduce el motor local ni vuelve a ejecutar NCA ni los análisis avanzados o adicionales. Consulte el [informe de validación](docs/validacion-r-nativo.md) para saber qué resultados se contrastaron y bajo qué tolerancias. Para un manuscrito se recomienda reestimar el modelo definitivo en R nativo con el script exportado.

## Validación

[docs/validacion-r-nativo.md](docs/validacion-r-nativo.md) recoge la comparación del motor local con R 4.3.3, seminr 2.6.0, cSEM 0.7.1, NCA 5.1.0 y seminrExtras 1.0.4 sobre un conjunto sintético de 300 casos: coeficientes, cargas, efectos indirectos, IPMA, BIPMA, PLSpredict, CVPAT, MICOM, mediación moderada, FIMIX, NCA y robustez, además de los diagnósticos descriptivos y de linealidad. El informe detalla las tolerancias, los casos de equivalencia parcial y los límites: la concordancia en un conjunto de datos no garantiza la equivalencia en cualquier modelo, y faltan pruebas con datos empíricos, constructos formativos, muestras pequeñas y SmartPLS como referencia.

Las pruebas automáticas (`test_dom.cjs`, `test_python.py`, `test_extras.py`, `test_R.R`, `test_advanced.R`), la validación nativa y una prueba de interfaz en Chromium (`test_ui.py`), que recorre el flujo real y ejecuta el motor local con Pyodide en el navegador, se ejecutan en GitHub Actions en cada envío (`.github/workflows/validate.yml`). Esa prueba comprueba que el motor funciona en el navegador; no valida por sí sola los métodos.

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

Abra **06 · Auditoría → Métodos y citas**. La ficha relaciona el último resultado
conservado de cada análisis con su algoritmo, su configuración de cálculo y el
software que realmente lo produjo. Las versiones proceden de la ejecución, no
del selector, de la lista de paquetes instalados ni de los paquetes usados
para contrastar la aplicación. Por ejemplo, una NCA–CE-FDH local y las
comprobaciones de robustez que sí ejecuta el paquete NCA de R se atribuyen por
separado. cSEM y seminrExtras no se citan como autores del cálculo por el hecho
de haber servido de referencia de validación.

**Descargar Métodos y citas (.md)** genera la ficha con las referencias
deduplicadas. El informe general incorpora la misma atribución y el JSON de
resultados la incluye en `provenance`. Al reabrir un proyecto no se recalculan
los resultados ni se sustituyen las versiones guardadas por las actuales. Los
proyectos anteriores pueden no contener todos los datos de versión. Complete
el diseño, el muestreo y las decisiones metodológicas antes de publicar.

Si usa mediaPLS en una publicación, cite el software ([CITATION.cff](CITATION.cff)) y, además, los paquetes y los métodos empleados. El informe descargable incluye las referencias de los análisis ejecutados.

> Sánchez Franco, M. J. (2026). *mediaPLS: laboratorio web de PLS-SEM y NCA* [Software]. https://github.com/majesus/mediaPLS

## Referencias

Becker, J.-M., Ringle, C. M., & Sarstedt, M. (2018). Estimating moderating effects in PLS-SEM and PLSc-SEM: Interaction term generation × data treatment. *Journal of Applied Structural Equation Modeling, 2*(2), 1–21. https://doi.org/10.47263/jasem.2(2)01

Davis, F. D. (1989). Perceived usefulness, perceived ease of use, and user acceptance of information technology. *MIS Quarterly, 13*(3), 319–340. https://doi.org/10.2307/249008

Dijkstra, T. K., & Henseler, J. (2015). Consistent partial least squares path modeling. *MIS Quarterly, 39*(2), 297–316. https://doi.org/10.25300/MISQ/2015/39.2.02

Dul, J. (2016). Necessary condition analysis (NCA): Logic and methodology of "necessary but not sufficient" causality. *Organizational Research Methods, 19*(1), 10–52. https://doi.org/10.1177/1094428115584005

Dul, J., Hauff, S., & Bouncken, R. B. (2023). Necessary condition analysis (NCA): Review of research topics and guidelines for good practice. *Review of Managerial Science*. https://doi.org/10.1007/s11846-023-00628-x

Hair, J. F., Hult, G. T. M., Ringle, C. M., & Sarstedt, M. (2022). *A primer on partial least squares structural equation modeling (PLS-SEM)* (3.ª ed.). Sage.

Hair, J. F., Hult, G. T. M., Ringle, C. M., Sarstedt, M., Danks, N. P., & Ray, S. (2021). *Partial least squares structural equation modeling (PLS-SEM) using R: A workbook*. Springer. https://doi.org/10.1007/978-3-030-80519-7

Hayes, A. F. (2015). An index and test of linear moderated mediation. *Multivariate Behavioral Research, 50*(1), 1–22. https://doi.org/10.1080/00273171.2014.962683

Henseler, J., & Chin, W. W. (2010). A comparison of approaches for the analysis of interaction effects between latent variables using partial least squares path modeling. *Structural Equation Modeling, 17*(1), 82–109. https://doi.org/10.1080/10705510903439003

Henseler, J., Ringle, C. M., & Sarstedt, M. (2015). A new criterion for assessing discriminant validity in variance-based structural equation modeling. *Journal of the Academy of Marketing Science, 43*(1), 115–135. https://doi.org/10.1007/s11747-014-0403-8

Henseler, J., Ringle, C. M., & Sarstedt, M. (2016). Testing measurement invariance of composites using partial least squares. *International Marketing Review, 33*(3), 405–431. https://doi.org/10.1108/IMR-09-2014-0304

Liengaard, B. D., Sharma, P. N., Hult, G. T. M., Jensen, M. B., Sarstedt, M., Hair, J. F., & Ringle, C. M. (2021). Prediction: Coveted, yet forsaken? Introducing a cross-validated predictive ability test in partial least squares path modeling. *Decision Sciences, 52*(2), 362–392. https://doi.org/10.1111/deci.12445

Richter, N. F., Schubring, S., Hauff, S., Ringle, C. M., & Sarstedt, M. (2020). When predictors of outcomes are necessary: Guidelines for the combined use of PLS-SEM and NCA. *Industrial Management & Data Systems, 120*(12), 2243–2267. https://doi.org/10.1108/IMDS-11-2019-0638

Ringle, C. M., & Sarstedt, M. (2016). Gain more insight from your PLS-SEM results: The importance-performance map analysis. *Industrial Management & Data Systems, 116*(9), 1865–1886. https://doi.org/10.1108/IMDS-10-2015-0449

Sarstedt, M., Hair, J. F., Cheah, J.-H., Becker, J.-M., & Ringle, C. M. (2019). How to specify, estimate, and validate higher-order constructs in PLS-SEM. *Australasian Marketing Journal, 27*(3), 197–211. https://doi.org/10.1016/j.ausmj.2019.05.003

Shmueli, G., Sarstedt, M., Hair, J. F., Cheah, J.-H., Ting, H., Vaithilingam, S., & Ringle, C. M. (2019). Predictive model assessment in PLS-SEM: Guidelines for using PLSpredict. *European Journal of Marketing, 53*(11), 2322–2347. https://doi.org/10.1108/EJM-02-2019-0189

**Software.** Cite los paquetes con la versión empleada (`citation("paquete")` en R). Ray, S., Danks, N. P., & Calero Valdez, A. (2021). *seminr: Building and estimating structural equation models* [Paquete de R]. https://doi.org/10.2139/ssrn.3900621 (https://CRAN.R-project.org/package=seminr). Dul, J., & Buijs, G. (2026). *NCA: Necessary condition analysis* (versión 5.1.0) [Paquete de R]. https://doi.org/10.32614/CRAN.package.NCA; la obra de referencia del paquete es Dul, J. (2027), *Necessary condition analysis (NCA): Principles and application*, Chapman & Hall/CRC Press. Solo en la validación: Rademaker, M. E., & Schuberth, F. (2026). *cSEM: Composite-based structural equation modeling* (versión 0.7.1) [Paquete de R]. https://doi.org/10.32614/CRAN.package.cSEM; Ray, S., & Danks, N. P. (2026). *seminrExtras: Conduct additional modeling and analysis for 'seminr'* (versión 1.0.4) [Paquete de R]. https://doi.org/10.32614/CRAN.package.seminrExtras. Los años, versiones y DOI de NCA, cSEM y seminrExtras proceden de sus fichas de CRAN; el de seminr es el artículo que cita su ficha, no un DOI de CRAN.

### Guardar y abrir un proyecto

Pulse **Guardar proyecto**, la casilla negra al final del menú de etapas, para descargar un `.mediapls.json`; está disponible en las seis etapas, de modo que puede guardar desde NCA o Avanzados sin volver a Datos. En cualquier otra visita, elija **Abrir proyecto** en **01 · Datos → Proyecto local** y seleccione ese archivo; la consola vuelve a la etapa en la que se guardó. Se recuperan los datos importados, el modelo, la configuración, y los últimos resultados disponibles de la estimación principal, NCA, interacción, multigrupo y cada análisis adicional. No se vuelven a ejecutar los motores al abrir el archivo. Para ver los resultados de distintos análisis adicionales, cambie de módulo sin pulsar «Calcular».

El archivo contiene los datos sin cifrar. Guárdelo en un lugar adecuado y no lo comparta si incluye información confidencial. La aplicación no lo sube a un servidor ni guarda proyectos automáticamente. El proyecto no empaqueta R, las bibliotecas, ni los scripts de los análisis avanzados: si necesita esos scripts, descárguelos al terminar su cálculo. Los botones **Resultados JSON**, **Registro CSV** y **Exportar especificación JSON** siguen siendo exportaciones distintas y no abren un proyecto. La primera versión admite archivos de hasta 50 MiB, 1.000 columnas, 250.000 filas y 2.500.000 celdas; se comprueban los mismos límites antes de guardar y al abrir.

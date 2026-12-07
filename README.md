# mediaPLS

Consola experimental en español para construir y estimar modelos PLS de
compuestos Mode A / Mode B y realizar NCA, inspirada en mediaESS.

## Uso

Sirva esta carpeta mediante HTTP(S), por ejemplo `python -m http.server 8000`.
Abra index.html a través del servidor. GitHub Pages puede servir los mismos
archivos publicando la rama main y la raíz del repositorio.

El ejemplo TAM es **sintético**, no una investigación real. Seleccione datos,
especifique constructos y trayectorias, documente la teoría y ejecute en R.
En un equipo sin R, WebR descarga R y los paquetes WebAssembly en el navegador.
No se envían los datos a un servidor de cálculo. El primer uso necesita
conexión a Internet y puede consumir mucha memoria. La disponibilidad de
binarios y las versiones se comprueban en ejecución. Si falta un paquete,
la aplicación no sustituye sus resultados por otro estimador: descargue el
script y el CSV preparado para ejecutarlos en R de escritorio.

## Decisiones metodológicas

- R significa especificación reflectiva estimada como compuesto Mode A, no
  un factor común PLSc. F significa compuesto Mode B; no se mezclan modos en
  un mismo bloque. Los indicadores no se asignan simultáneamente a varios
  constructos en esta versión.
- El modelo estructural es recursivo. No se eliminan indicadores de manera
  automática. No se imputan los valores ausentes. La exclusión de casos
  completos exige elección explícita y se registra.
- No se reportan alfa, AVE, fiabilidad o HTMT de bloques formativos.
- NCA utiliza los scores del mismo modelo PLS; requiere confirmación
  explícita de la revisión de medida e hipótesis independiente. Se usa el
  paquete R NCA, con CE-FDH o CR-FDH, scope empírico y permutaciones.
- Las cifras se exportan con versiones, especificación, semilla y tamaño
  muestral. No se generan conclusiones causales ni certificados de calidad.

## Estado beta y validación pendiente

Esta versión no es una herramienta validada para publicación científica.
Se necesita contrastar resultados de ejecución WebR con SEMinR y NCA nativos
en R, probar múltiples especificaciones (incluyendo Mode B), bootstrap,
convergencia, límites numéricos y dispositivos móviles físicos.
El diseño metodológico sigue las dos guías aportadas por Manuel J.
Sánchez-Franco, sin redistribuir las guías de revisión ni sus checklists.

Pendientes: PLSc, rho_A/HTMT inferencial según versión de SEMinR, predicción
fuera de muestra, mediación con IC, moderación, MGA/MICOM, HOC, IPMA/cIPMA,
NCA con scope teórico, análisis de sensibilidad y gráfico exportable.
La auditoría inicial no equivale a PLS-Score o SCoRe.

## Hacia CRAN

La interfaz está desacoplada del motor. El siguiente paso es empaquetarla
como recursos en `inst/www/`, con funciones R que reciben la especificación
y devuelven un objeto estructurado, tests automatizados y una interfaz local
que no dependa de WebR. Antes de CRAN: licencia aprobada por el titular,
documentación Rd, ejemplos, CITATION, control de dependencias, tests y
`R CMD check --as-cran` en varios sistemas. No se declara aún apta para CRAN.

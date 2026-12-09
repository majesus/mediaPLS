# Atribuciones, autoría y licencias de terceros

mediaPLS es © 2026 Manuel Jesús Sánchez Franco y se distribuye bajo licencia MIT (ver `LICENSE`). Este documento declara de forma explícita qué se ha reutilizado, quién es su autor, bajo qué licencia y qué es obra propia. Las licencias y los autores de los paquetes de R se leyeron en el campo `License` y `Authors@R` de su `DESCRIPTION` (versiones indicadas); el resto, de la fuente indicada. **Verifique cada dato en su fuente antes de citarlo en una publicación.**

## 1. Código incluido en este repositorio

| Componente | Autoría y licencia |
|---|---|
| `assets/py/plspm_fallback.py` (PLS-PM 1.2.0) y `assets/py/nca_fallback.py` (NCA 1.0.0) | Skill `pls-sem-seminr` v2.4.0, de Manuel J. Sánchez-Franco, desarrollada con asistencia de OpenAI según su cabecera. **CC BY 4.0**: se conserva la atribución. Adaptaciones de mediaPLS (`+mediapls.1`): control de rango y remuestreo con alineación y recuento en PLS-PM, y conservación de la precisión de d y p en NCA. Implementan algoritmos publicados (véase la sección 3); no son una ejecución de SEMinR, cSEM ni del paquete NCA. |
| `assets/py/extras.py`, `assets/py/bridge.py`, `assets/robustness.R`, `app.js`, `index.html`, pruebas, `validation/` y `docs/` | Obra de mediaPLS (MIT). Escrita con asistencia de IA (Claude, Anthropic) bajo la dirección y revisión del titular; el titular es responsable de su publicación. |
| `assets/css/consola.css` y estilo visual | Compartido con **mediaESS** (MIT, © 2026 Manuel J. Sánchez-Franco). |

## 2. Paquetes y software de terceros (no incluidos; se cargan en el navegador o se usan en la validación)

| Software | Autoría (según su `DESCRIPTION` o repositorio) | Licencia | Uso |
|---|---|---|---|
| **seminr** 2.6.0 | Soumya Ray, Nicholas Patrick Danks, André Calero Valdez (autores); colaboradores: Juan Manuel Velasquez Estrada, James Uanhoro, Johannes Nakayama, Lilian Koyan, Laura Burbach, Arturo Heynar Cano Bejar, Susanne Adler | GPL-3 | Estimación PLS-SEM en WebR y validación nativa |
| **seminrExtras** 1.0.4 | Soumya Ray, Nicholas Patrick Danks | GPL-3 | Solo en la validación nativa (IPMA, cIPMA, CVPAT, FIMIX); no se redistribuye |
| **cSEM** 0.7.1 | Manuel E. Rademaker, Florian Schuberth (autores); colaboradores: Tamara Schamberger, Michael Klesel, Huu Phuc Nguyen, Theo K. Dijkstra, Jörg Henseler, Gloria Pietropolli, Kjell S. Slupphaug, Jason J. Berger | GPL-3 | Referencia de contraste del multigrupo y MICOM en la validación nativa (no se carga en el navegador) |
| **NCA** 5.1.0 | Jan Dul (autor), Govert Buijs (mantenedor) | GPL (≥ 3) | Análisis de condiciones necesarias en WebR; validación nativa |
| **jsonlite** 1.8.8 | Jeroen Ooms; Duncan Temple Lang; Lloyd Hilaiel (titular de derechos) | MIT + file LICENSE | Intercambio de resultados en WebR |
| **Pyodide** 0.27.7 | Colaboradores del proyecto Pyodide | MPL-2.0 | Motor Python en el navegador |
| **WebR** | Proyecto WebR (ver su repositorio); incluye R bajo GNU GPL v2 y v3 | Ver su repositorio | R en el navegador |
| **numpy** | NumPy Developers (T. E. Oliphant et al.) | BSD-3-Clause (según su repositorio; no verificado aquí) | Cálculo numérico del motor local |
| **pandas** | The Pandas Development Team | BSD-3-Clause | Datos del motor local |

Los paquetes GPL no se redistribuyen en este repositorio: WebR los descarga en el navegador de quien usa la aplicación. Una futura envoltura publicada en CRAN que dependa de ellos deberá ser compatible con GPL.

## 3. Métodos implementados (autoría intelectual de los algoritmos)

Las implementaciones propias reproducen procedimientos publicados; la autoría de los métodos corresponde a sus autores, que deben citarse al usar cada análisis (el informe .md incluye las referencias de los análisis ejecutados):

- PLS-SEM y criterios de evaluación: Hair, Hult, Ringle y Sarstedt (2022); HTMT: Henseler, Ringle y Sarstedt (2015); Fornell y Larcker (1981).
- PLSpredict: Shmueli et al. (2019). CVPAT: Liengaard et al. (2021).
- MICOM: Henseler, Ringle y Sarstedt (2016). Mediación moderada: Hayes (2015); interacción en dos etapas: Henseler y Chin (2010).
- IPMA: Ringle y Sarstedt (2016). BIPMA: Richter et al. (2020). NCA: Dul (2016).
- FIMIX-PLS: implementación propia exploratoria inspirada en Becker et al. (2013); no es una réplica de la implementación de SmartPLS.

## 4. Declaración de integridad

- Las implementaciones propias se contrastaron con SEMinR, cSEM y NCA nativos sobre un conjunto de datos sintético (`docs/validacion-r-nativo.md`); eso no equivale a validación para publicación.
- Ningún componente de terceros se presenta como obra propia, y ninguna cifra de ejemplo se presenta como resultado real.

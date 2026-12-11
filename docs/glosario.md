# Glosario de mediaPLS: PLS-SEM y análisis de condiciones necesarias

Este glosario define los conceptos que aparecen en las pantallas, tablas, figuras e informes de mediaPLS y explica cómo deben leerse. Cada entrada combina la definición metodológica con una nota **En mediaPLS** cuando la aplicación adopta una decisión concreta (técnica, umbral, motor de cálculo o forma de presentación).

Los ejemplos numéricos son **hipotéticos** y solo ilustran la lectura de un coeficiente. Los umbrales son referencias orientativas de la literatura, no pruebas automáticas de calidad: la teoría, el diseño de la investigación y la calidad de la medida deben justificar cualquier conclusión. Ninguna cifra que produce la aplicación establece por sí sola causalidad.

## 1. Conceptos de partida

### Constructo, indicador, bloque y puntuación

Un **constructo** representa una idea teórica que no se observa directamente, como la utilidad percibida de una tecnología. Un **indicador** es una variable observada que la mide, por ejemplo la respuesta a un ítem de cuestionario. El conjunto de indicadores asignados a un constructo forma su **bloque**. El algoritmo combina los indicadores de cada bloque para obtener una **puntuación** por caso; esa puntuación es una estimación operacional y no equivale al valor verdadero de una variable latente.

El **modelo de medida** describe la relación entre indicadores y constructos; el **modelo estructural**, las relaciones hipotetizadas entre constructos. Una flecha del diagrama expresa una hipótesis de dirección, no una prueba de causalidad.

**En mediaPLS:** cada indicador pertenece a un único constructo y el modelo estructural debe ser recursivo (sin ciclos). La aplicación rechaza los constructos aislados y exige al menos dos indicadores en los bloques formativos.

### Factor común, compuesto, reflectivo y formativo

En una especificación **reflectiva de factor común**, los indicadores se interpretan como manifestaciones intercambiables de un concepto subyacente, y su covarianza se atribuye a ese factor. En una especificación **formativa** o de **compuesto**, los indicadores contribuyen a definir el constructo y pueden representar facetas distintas que no tienen por qué correlacionar entre sí. La elección se fundamenta en la teoría y en el contenido de los ítems, nunca en qué alternativa produce mejores estadísticos.

**Modo A** y **Modo B** son esquemas de estimación de los pesos externos: en Modo A los pesos derivan de correlaciones simples entre cada indicador y el constructo adyacente; en Modo B, de una regresión múltiple del constructo sobre sus indicadores. No son sinónimos universales de «reflectivo» y «formativo»: un compuesto puede estimarse en Modo A, y un factor común requiere una corrección adicional (PLSc) para que sus estimaciones sean consistentes.

**En mediaPLS:** la matriz de medida marca cada bloque como **R** (reflectivo) o **F** (formativo), sin mezclar modos dentro de un bloque. Con la técnica «PLS-SEM clásico», los bloques R se estiman como compuestos en Modo A y los bloques F como compuestos en Modo B. La aplicación no informa de alfa, fiabilidad compuesta, AVE ni HTMT para bloques formativos.

### PLS-SEM y PLSc

**PLS-SEM** (modelización de ecuaciones estructurales por mínimos cuadrados parciales) estima iterativamente pesos, puntuaciones y coeficientes de modelos basados en compuestos (Hair et al., 2022). Resulta útil en modelos complejos y con orientación predictiva, pero no garantiza resultados fiables con cualquier tamaño muestral, distribución o especificación.

**PLSc** (PLS consistente) corrige las estimaciones del Modo A cuando los constructos reflectivos se conciben como factores comunes: sin esa corrección, las cargas tienden a sobrestimarse y las trayectorias entre factores a infraestimarse (Dijkstra & Henseler, 2015). PLSc no elimina errores de especificación ni compensa datos inadecuados, y la dirección de la diferencia entre PLS y PLSc en un coeficiente concreto no está garantizada de antemano.

**En mediaPLS:** el selector **Técnica de estimación** ofrece «PLS-SEM clásico» y «PLSc». Con PLSc, el script R declara los bloques R con `reflective()` de SEMinR y mantiene los bloques F como compuestos en Modo B. La implementación se contrastó con `cSEM::csem(.disattenuate = TRUE)` en las pruebas del repositorio (`test_R.R`). PLSc se calcula siempre con SEMinR: en la estimación principal, en la interacción de dos etapas y en la comparación de trayectorias multigrupo. El motor local y los análisis adicionales (IPMA, PLSpredict, CVPAT, efectos indirectos específicos, mediación moderada, FIMIX, BIPMA, robustez de NCA y MICOM local) estiman siempre compuestos en Modo A; si se ha elegido PLSc, cada uno de ellos lo advierte en pantalla, en el JSON exportado y en el informe. El tratamiento de las soluciones PLSc inadmisibles, distinto en la estimación principal, la interacción y el multigrupo, se describe en la sección 12.

## 2. Datos y diagnósticos previos

### Valores ausentes, exclusión e imputación

La **exclusión de casos incompletos** reduce el tamaño muestral y puede sesgar las estimaciones si la ausencia no es completamente aleatoria; la **imputación** descansa a su vez en supuestos que deben declararse. Ningún tratamiento es superior en todas las situaciones.

**En mediaPLS:** el selector **Tratamiento de datos** permite rechazar el análisis si hay valores ausentes o excluir los casos incompletos en los indicadores utilizados. La aplicación no imputa valores, y la decisión queda registrada en la ficha técnica.

### Semilla y reproducibilidad

La **semilla** fija la secuencia pseudoaleatoria de las operaciones con azar (bootstrap, permutaciones, particiones de validación cruzada, inicios de FIMIX). Con la misma semilla, los mismos datos y las mismas versiones, el resultado se repite; un cambio de versión, de motor o de plataforma puede impedir la coincidencia exacta.

**En mediaPLS:** la semilla se declara en la etapa de estimación y se transmite a los análisis posteriores, al script R y a la ficha técnica.

### Descriptivos y diagnóstico previo

Antes de estimar conviene revisar escalas, codificaciones invertidas, casos duplicados y valores fuera de rango. Una variable de identificación numérica no es un indicador.

La **asimetría** y la **curtosis** describen la forma de la distribución de cada indicador; un porcentaje elevado de respuestas en un **extremo** de la escala reduce la variabilidad disponible. La **distancia de Mahalanobis** identifica casos multivariantes atípicos respecto al centroide de los indicadores, y los coeficientes de **Mardia** contrastan la asimetría y la curtosis multivariantes (Mardia, 1970). PLS-SEM no exige normalidad para estimar, pero la no normalidad acusada afecta a la precisión de algunos contrastes y merece declararse.

Las **respuestas en línea recta** (*straightlining*) son casos que asignan el mismo valor a todos los ítems de un constructo; son especialmente sospechosas cuando el bloque contiene ítems invertidos.

El **método de la raíz cuadrada inversa** estima la muestra mínima para detectar un coeficiente de trayectoria de magnitud dada con un 5 % de significación y un 80 % de potencia: n ≥ (2,486 / |p_mín|)², donde p_mín es el coeficiente más pequeño que se desea detectar (Kock & Hadaya, 2018).

**En mediaPLS:** el panel **Descriptivo**, bajo Datos, muestra la tabla de descriptivos, histogramas por constructo y correlaciones dentro de cada bloque. El **Diagnóstico previo** añade ausentes, tamaño muestral por la raíz cuadrada inversa, línea recta, Mahalanobis (p < 0,001), Mardia, VIF de los indicadores y un NCA preliminar con CE-FDH sobre las medias de los indicadores. Los umbrales de aviso propios de la aplicación (|asimetría| 1 y 2; |curtosis| 3 y 7; respuestas en un extremo 15 % y 30 %; correlación entre ítems |r| ≥ 0,90; línea recta 5 % y 10 %) carecen de un respaldo canónico y se declaran como orientativos en cada bloque. El criterio de línea recta se aplica al conjunto de indicadores del modelo; por constructo se informa sin marca, porque en bloques de pocos ítems muy fiables dar el mismo valor a todos es una respuesta coherente y frecuente.

## 3. Modelo de medida

### Cargas y pesos

La **carga** expresa la relación entre un indicador y su constructo. En un modelo reflectivo estandarizado, su cuadrado aproxima la proporción de varianza del indicador asociada al constructo: una carga de 0,70 corresponde a 0,49. Cargas de **0,708** o superiores suelen considerarse adecuadas (Hair et al., 2022). Una carga baja invita a revisar redacción, codificación y cobertura conceptual; eliminar indicadores solo para superar un umbral puede deteriorar la validez de contenido.

El **peso externo** es el coeficiente con que un indicador entra en la puntuación del compuesto. En bloques formativos, un peso pequeño o no significativo no implica que la faceta sea irrelevante: deben valorarse a la vez la carga, la colinealidad y el contenido.

**En mediaPLS:** la aplicación nunca elimina indicadores de forma automática.

### Consistencia interna: alfa, ρC y ρA

El **alfa de Cronbach**, la **fiabilidad compuesta ρC** y el coeficiente **ρA** estiman la fiabilidad bajo supuestos distintos. Alfa presupone cargas iguales; ρC las pondera según las cargas estimadas; ρA, propuesto por Dijkstra y Henseler (2015), suele situarse entre ambos (Hair et al., 2022), aunque esa ordenación no está garantizada en todas las muestras. Valores entre 0,70 y 0,95 suelen tomarse como referencia; valores muy altos pueden indicar redundancia entre ítems. Ningún coeficiente de fiabilidad demuestra validez.

**En mediaPLS:** ambos motores informan de alfa, ρC, ρA y AVE para los bloques reflectivos de varios indicadores. Dos matices: el alfa de SEMinR 2.6.0 es el estandarizado (a partir de la correlación media entre ítems), mientras que el motor local calcula el alfa clásico con covarianzas, por lo que pueden diferir en el tercer decimal; y ρA se calcula, en ambos, con la definición de Dijkstra y Henseler (2015).

### AVE y validez discriminante

La **varianza media extraída (AVE)** promedia el cuadrado de las cargas de un bloque reflectivo. El valor 0,50 es la referencia habitual de validez convergente, no una frontera que convierta una medida en válida o inválida.

La **validez discriminante** examina si constructos teóricamente distintos son distinguibles empíricamente. El **HTMT** compara las correlaciones entre indicadores de constructos diferentes con las correlaciones dentro de cada constructo; se usan como referencia 0,85 o 0,90 para el valor puntual, y el contraste inferencial examina si el **límite superior** del intervalo bootstrap queda por debajo de 1 (Henseler et al., 2015). La formulación «el intervalo no incluye el 1» es insuficiente: un intervalo situado entero por encima de 1, como [1,02; 1,10], tampoco incluye el 1 y no respalda la validez discriminante. El criterio de **Fornell–Larcker** (Fornell & Larcker, 1981) y las **cargas cruzadas** son comprobaciones complementarias; Henseler et al. (2015) documentan, mediante simulación, que ambas detectan mal la falta de validez discriminante.

**En mediaPLS:** un HTMT puntual entre 0,85 y 0,90 se marca como «revisar» (aceptable solo para constructos conceptualmente muy próximos), uno igual o superior a 0,90 como «no cumple». En el bootstrap de HTMT se marca el límite superior del intervalo percentil al 95 %: «cumple» si es menor que 1 y «no cumple» si es igual o mayor que 1. Son dos criterios distintos: el umbral puntual (0,85/0,90) es una referencia orientativa sobre la estimación, y el límite superior del intervalo incorpora su incertidumbre; un HTMT puntual de 0,88 puede tener un límite superior menor que 1 y seguir marcado como «revisar». El intervalo de HTMT solo se calcula con SEMinR; el motor local informa del HTMT puntual. Fornell–Larcker y las cargas cruzadas se muestran sin marca.

### VIF y colinealidad

El **factor de inflación de la varianza (VIF)** indica cuánto aumenta la varianza de un coeficiente por la asociación lineal de un predictor con los demás predictores de la misma ecuación. Se aplica a los indicadores de un bloque formativo y a los predictores de cada constructo endógeno, que responden a preguntas distintas. Los umbrales de 3 y 5 son orientativos (Hair et al., 2022). La colinealidad elevada vuelve inestables los coeficientes; la colinealidad perfecta impide identificarlos.

**En mediaPLS:** el motor local detiene el cálculo ante colinealidad perfecta antes de presentar coeficientes estructurales. En el **Diagnóstico previo**, el VIF entre indicadores de un mismo bloque se marca con los umbrales 3 y 5 solo en los bloques formativos, donde la colinealidad distorsiona los pesos; en los bloques reflectivos la correlación alta entre indicadores es lo esperable y un VIF ≥ 5 se señala únicamente como posible redundancia de contenido («revisar»), nunca como incumplimiento.

## 4. Modelo estructural

### Coeficientes de trayectoria, R² y f²

Un **coeficiente de trayectoria** (β) describe la relación estimada entre dos constructos, condicionada por los demás predictores de la misma ecuación. Estandarizado en una regresión múltiple, puede superar ±1 si hay colinealidad. Su magnitud carece de un significado universal de «fuerte» o «débil» al margen de la disciplina, el diseño y la precisión de la estimación.

**Ejemplo hipotético:** β = 0,30 de confianza sobre intención, con las demás variables constantes, expresa una asociación positiva en la escala del modelo; no prueba que aumentar la confianza cause ese incremento.

**R²** expresa la proporción de varianza de un constructo endógeno explicada en la muestra. Las referencias 0,25, 0,50 y 0,75 son convenciones dependientes del campo; un R² alto no acredita causalidad ni buena predicción fuera de la muestra.

**f²** mide el cambio relativo en R² al omitir un predictor: f² = (R²_completo − R²_reducido) / (1 − R²_completo). Los valores 0,02, 0,15 y 0,35 son referencias generales de efecto pequeño, mediano y grande.

### Efectos directos, indirectos y totales

El **efecto directo** corresponde a una trayectoria especificada. El **efecto indirecto** recorre una cadena a través de uno o más mediadores; en una cadena lineal es el producto de sus tramos. El **efecto total** suma el directo y todos los indirectos entre dos constructos.

**En mediaPLS:** la estimación muestra los efectos indirectos como estimación puntual (motor local: cadenas de dos tramos; SEMinR: efectos indirectos totales y su bootstrap). Para valorar una mediación con intervalos bootstrap de cada cadena se usa Avanzados › Efectos indirectos específicos.

**Ejemplo hipotético:** diseño → confianza = 0,40 y confianza → intención = 0,50 implican un efecto indirecto de 0,20. Su incertidumbre se evalúa con un intervalo bootstrap. Un indirecto significativo junto a un directo no significativo no demuestra «mediación completa» ni la ausencia de efecto directo, y no acredita causalidad sin un diseño adecuado.

### Criterios de información: AIC y BIC

**AIC** y **BIC** ponderan el ajuste y la complejidad de un modelo; un valor menor indica un mejor compromiso entre ambos. Solo son comparables entre modelos estimados sobre los mismos datos, con el mismo constructo endógeno y la misma fórmula. Sharma et al. (2019) estudian su uso para elegir entre modelos PLS alternativos.

**En mediaPLS:** los criterios de información del modelo estructural proceden de SEMinR, que los calcula para cada constructo endógeno a partir de la suma de cuadrados de los residuos de su ecuación: AIC = n·ln(SCE/n) + 2(k + 1) y BIC = n·ln(SCE/n) + (k + 1)·ln(n), con k antecedentes. El motor local no los informa. Los criterios de FIMIX-PLS (sección 8) se refieren a la verosimilitud de la mezcla y no son comparables con estos.

### Linealidad de las trayectorias

PLS-SEM estima relaciones lineales. La **prueba RESET** de Ramsey (1969) añade potencias de los valores ajustados a la ecuación y contrasta si mejoran el ajuste; un **término cuadrático** significativo del predictor sugiere curvatura. Un resultado significativo indica que la especificación lineal puede ser insuficiente, no qué forma funcional es la correcta.

**En mediaPLS:** tras la estimación, el bloque «Linealidad de las trayectorias» aplica RESET con potencias 2 y 3 y el término cuadrático a cada trayectoria, usando las puntuaciones del modelo, y dibuja los dispersogramas. El criterio p < 0,05 es orientativo y no corrige por comparaciones múltiples. NCA no presupone linealidad.

## 5. Incertidumbre e inferencia

### Bootstrap e intervalos de confianza

El **bootstrap** reestima el modelo en muestras extraídas con reemplazo de los datos observados y usa la distribución resultante para cuantificar la incertidumbre. El **intervalo percentil** bilateral al 95 % toma los cuantiles 2,5 y 97,5 de esa distribución; otros métodos de intervalo no son intercambiables con él.

En un contraste bilateral, un intervalo que excluye el cero equivale a rechazar la hipótesis nula de efecto nulo al nivel elegido; un intervalo que lo incluye no demuestra que el efecto sea cero. Con pocas observaciones o remuestras que no convergen, los intervalos pierden fiabilidad. Deben informarse las remuestras solicitadas y válidas, la semilla y el método del intervalo.

**En mediaPLS:** las opciones van de 200 remuestras (prueba) a 5000 (publicación) y 10 000, con valor personalizado entre 100 y 100 000. El motor local exige al menos max(100, ⌈0,9·B⌉) remuestras válidas de las B solicitadas; si no se alcanza, informa de los descartes y conserva las estimaciones puntuales. Las remuestras alinean el signo de cada compuesto con el del modelo original para evitar intervalos espurios por indeterminación del signo. SEMinR remuestrea además cargas, pesos, HTMT y efectos totales e indirectos.

## 6. Predicción fuera de la muestra

### PLSpredict

**PLSpredict** divide la muestra en *k* pliegues, estima el modelo con los pliegues de entrenamiento y predice los indicadores endógenos del pliegue reservado (Shmueli et al., 2019). Los errores se resumen con **RMSE**, **MAE** y **MAPE**; menor error indica mejor desempeño bajo esa métrica. PLSpredict usa dos referentes que responden a preguntas distintas. **Q²predict** compara el error de PLS con el de predecir mediante la **media de entrenamiento**: un valor positivo indica que el modelo supera a esa referencia ingenua, que es un requisito mínimo. La comparación del **RMSE** (o del MAE) con un **modelo lineal (LM)** que usa los mismos predictores valora el poder predictivo: que PLS tenga menor error que el LM en todos, la mayoría, la minoría o ninguno de los indicadores se interpreta como poder alto, medio, bajo o nulo (Shmueli et al., 2019). Superar al LM no compensa un Q²predict ≤ 0: si algunos indicadores no superan a la media, la evidencia es mixta y debe informarse indicador por indicador. El resultado depende de la partición y de la población; no garantiza el rendimiento en otro mercado o periodo.

**En mediaPLS:** PLSpredict emplea el esquema de antecedentes directos, con el LM construido sobre los indicadores de los antecedentes directos de cada constructo, como `predict_DA` de SEMinR. La valoración por constructo cuenta los indicadores con RMSE de PLS menor que el del LM y, por separado, los indicadores con Q²predict ≤ 0; si los hay, la valoración lo añade y la lectura describe la evidencia como mixta. Con exactamente la mitad de indicadores favorables frente al LM se declara empate («entre bajo y medio»), porque Shmueli et al. (2019) solo definen mayoría y minoría. Se informan la configuración, los errores por indicador y las predicciones por caso en la descarga.

### CVPAT

**CVPAT** contrasta formalmente si la pérdida predictiva de PLS es menor que la de una referencia, mediante validación cruzada y una prueba sobre las diferencias de pérdida por caso (Liengaard et al., 2021). Las referencias habituales son la media de entrenamiento de cada indicador (IA) y el modelo lineal (LM). Superar a IA es un requisito mínimo; la evidencia de poder predictivo exige además superar a LM. Antes de interpretar el signo de una diferencia, compruebe cómo define la resta la tabla.

**En mediaPLS:** se usa la pérdida cuadrática media por caso, con igual peso para cada indicador endógeno en el cálculo global, y una prueba *t* emparejada unilateral frente a IA y frente a LM, global y por constructo. Si las diferencias de pérdida entre PLS y la referencia son constantes en todos los casos (incluido el empate exacto), su desviación típica es nula y la *t* no está definida: la fila se declara **no evaluable**, sin *t* ni *p*, y la lectura informa solo de la diferencia descriptiva (pérdidas idénticas, o pérdida de PLS menor o mayor en la misma cuantía en todos los casos). Ni un contraste no significativo ni uno no evaluable demuestran que PLS y la referencia predigan igual. seminrExtras emplea un contraste bootstrap; en la validación, C3 frente a LM dio *p* = 0,058 con la *t* emparejada y 0,037 con seminrExtras, con pruebas y particiones distintas, de modo que la discrepancia no puede atribuirse solo a una de las dos causas y, cerca del umbral de 0,05, la conclusión depende de la prueba (véase `docs/validacion-r-nativo.md`).

## 7. Mediación y moderación

### Efectos indirectos específicos

Un modelo con varios mediadores contiene varias cadenas indirectas. Los **efectos indirectos específicos** descomponen el efecto indirecto total en cada cadena, con su error típico e intervalo bootstrap, lo que permite identificar qué ruta sostiene la mediación (Hair et al., 2022).

**En mediaPLS:** el análisis enumera todas las cadenas de cualquier longitud y, para cada una, informa del efecto indirecto, el directo y el total, con error típico, *t*, *p* e intervalo percentil.

### Interacción y pendientes simples

Una **interacción** permite que la relación entre X e Y dependa del nivel de un moderador M. En la ecuación Y = b₁X + b₂M + b₃X·M, la pendiente condicional de X es b₁ + b₃·M. Las **pendientes simples** muestran esa relación para valores bajos, medios y altos de M. Líneas no paralelas en el gráfico indican una interacción estimada en la muestra, no necesariamente una moderación estadísticamente sustentada: la conclusión requiere el intervalo del coeficiente b₃.

El enfoque **en dos etapas** estima primero las puntuaciones de los constructos y construye después el término de interacción con ellas (Henseler & Chin, 2010). No elimina toda colinealidad ni garantiza mayor potencia.

**En mediaPLS:** la interacción (Avanzados) se estima con SEMinR en dos etapas, con bootstrap y pendientes en −1 DE, la media y +1 DE del moderador.

### Mediación moderada

La **mediación moderada** examina si un efecto indirecto cambia según el nivel de un moderador. El **índice de mediación moderada** es el producto del coeficiente de interacción del tramo moderado por el coeficiente del otro tramo; si su intervalo bootstrap excluye el cero, el efecto indirecto difiere según el moderador (Hayes, 2015).

**En mediaPLS:** el análisis admite un mediador y un moderador en la primera o la segunda etapa, usa puntuaciones estandarizadas del motor local y el producto de puntuaciones como término de interacción, e informa de los efectos condicionales en −1, 0 y +1 DE. No equivale exactamente a `seminr::interaction_term(method = two_stage)` ni a PROCESS; los coeficientes se contrastaron con SEMinR, pero el intervalo del índice carece de referencia nativa.

## 8. Comparación entre grupos y heterogeneidad

### MICOM

**MICOM** evalúa la invariancia de medida de los compuestos en tres pasos: invariancia configural (misma especificación y tratamiento de datos), invariancia composicional (la correlación *c* entre las puntuaciones obtenidas con los pesos de cada grupo no difiere significativamente de 1, contrastada por permutación) e igualdad de medias y varianzas de los compuestos (Henseler et al., 2016). Los pasos 1 y 2 establecen la **invariancia parcial**, que habilita comparar coeficientes entre grupos solo para los constructos en los que se ha establecido; el paso 3 añade la **invariancia completa**, que permite agrupar los datos. No rechazar la hipótesis nula no prueba igualdad exacta, y la invariancia de medida no sustituye el diagnóstico de cada ajuste por grupo (convergencia, admisibilidad, coeficientes finitos).

**En mediaPLS (MICOM local, Avanzados › análisis adicionales):** el paso 2 de cada constructo tiene tres estados. Con un **indicador único** es «no aplicable», porque la invariancia composicional se cumple por definición; con varios indicadores se evalúa si al menos el 90 % de las permutaciones solicitadas dan una reestimación válida para ese constructo; si no se alcanza ese 90 % (criterio operativo de la aplicación), el paso 2 es **no evaluable** y nunca se lee como superado. La lectura enumera los constructos no evaluables o no superados y desaconseja comparar trayectorias con ellos.

### Análisis multigrupo (MGA) y ajuste de Holm

El **análisis multigrupo** contrasta directamente la diferencia de un parámetro entre grupos. Que un coeficiente sea significativo en un grupo y no en otro no demuestra que difieran. La **prueba de permutación** reasigna los casos a los grupos para generar la distribución de referencia bajo la hipótesis de igualdad. El **ajuste de Holm** controla la tasa de error de familia en el conjunto declarado de contrastes (Holm, 1979); deben informarse los valores *p* originales y ajustados.

**En mediaPLS:** el análisis multigrupo (Avanzados) estima dos grupos con SEMinR (implementación propia, contrastada con `cSEM::testMICOM` y `testMGD`; el navegador no carga cSEM porque WebR carece de `quadprog`) y exige tres condiciones antes de contrastar trayectorias. La primera es el **MICOM previo** sobre los compuestos: el paso 2 se da por establecido solo si al menos el 90 % de las permutaciones dan una correlación composicional válida y todos los constructos de varios indicadores lo superan (*p* > 0,05); si falla cualquiera de las dos cosas, no se contrastan trayectorias. La segunda son **ajustes observados admisibles**: si el ajuste de alguno de los dos grupos es una solución PLSc inadmisible o da coeficientes no finitos, la comparación se bloquea y se indica el motivo, aunque MICOM se cumpla. La tercera es un número suficiente de **permutaciones de trayectorias válidas**: al menos el 80 % con PLSc (se descartan las inadmisibles) y el 90 % con PLS clásico; ambos porcentajes son criterios operativos de la aplicación, sin umbral publicado.

La tabla de trayectorias informa de β en cada grupo, su diferencia y el **valor *p* ajustado por Holm** (columna «p ajustada (Holm)»); el *p* de permutación sin ajustar no se exporta en esa tabla. Existe además un MICOM local entre los análisis adicionales (motor local, compuestos en Modo A), contrastado con `cSEM::testMICOM`. En el ejemplo TAM, la columna GRUPO es aleatoria: cualquier diferencia significativa es un error de tipo I.

### FIMIX-PLS

**FIMIX-PLS** busca heterogeneidad no observada suponiendo que la muestra procede de una mezcla de segmentos latentes con coeficientes estructurales distintos (Becker et al., 2013). El número de segmentos se elige combinando criterios de información (AIC, AIC3, AIC4, BIC, CAIC, HQ), la **entropía normalizada** (EN; valores ≥ 0,50 suelen indicar segmentos separables), el tamaño de los segmentos y su interpretación sustantiva. Los criterios pueden apuntar a soluciones distintas, y los segmentos resultantes son una hipótesis que requiere variables explicativas para confirmarse.

**En mediaPLS:** la implementación es propia, exploratoria y opera sobre las puntuaciones del motor local sin reestimar los pesos por segmento; usa varios inicios aleatorios con semilla fija, considera hasta cinco segmentos y marca en rojo los segmentos con menos del 5 % de los casos. No replica la implementación de SmartPLS.

## 9. Mapas de importancia y desempeño

### IPMA

El **IPMA** cruza, para un constructo objetivo, la **importancia** de cada antecedente (su efecto total no estandarizado) con su **desempeño** (la media de sus puntuaciones reescaladas de 0 a 100) (Ringle & Sarstedt, 2016). Un constructo de importancia alta y desempeño bajo es candidato a prioridad de gestión; el gráfico no demuestra que intervenir sobre él produzca el efecto estimado. El reescalado depende de los límites de la escala: con los mínimos y máximos observados, el desempeño cambia respecto al que se obtiene con los límites teóricos.

**En mediaPLS:** el IPMA se calcula a nivel de constructo y de indicador (peso no estandarizado reescalado × efecto total del constructo; Ringle y Sarstedt, 2016), con la escala teórica declarada o, en su defecto, con los límites observados; la ficha técnica indica cuál se usó. Los pesos se aplican a los indicadores ya reescalados de 0 a 100 (peso no estandarizado × rango del indicador, normalizado a suma 1), de modo que la puntuación 0–100 es una transformación afín creciente de la puntuación PLS del motor local también cuando los rangos observados difieren entre indicadores. Por eso el *d* de NCA calculado con ella coincide con el del NCA principal solo si ambos usan las mismas puntuaciones y los mismos casos, el mismo techo (CE-FDH) y un alcance compatible: con alcance empírico en los dos, la transformación afín no altera *d*; con alcance teórico en uno y empírico en el otro, los alcances son rectángulos distintos y *d* cambia. **Ejemplo verificado con el motor local:** con X = (20, 50, 80) e Y = (30, 60, 70) y CE-FDH, *d* = 0,625 con alcance empírico y 0,590 con alcance teórico 0–100; en este último, los niveles de Y del 80 % y el 90 % del alcance no tienen ningún caso observado y el cuello de botella devuelve NA. Los cuadrantes (prioridad de mejora, mantener, etc.) son una clasificación de gestión y no llevan marca de cumple o no cumple.

### BIPMA (IPMA combinado con NCA)

El **BIPMA** combina el IPMA con el análisis de condiciones necesarias, siguiendo la propuesta de Richter et al. (2020): para cada antecedente añade el tamaño del efecto *d* de NCA, su *p* de permutación, el nivel mínimo de la condición que exige un nivel objetivo del resultado y el porcentaje de casos que no lo alcanzan. Distingue así entre factores que elevan el resultado en promedio y factores cuya ausencia lo bloquea. Es una herramienta exploratoria de priorización.

**En mediaPLS:** NCA se aplica con CE-FDH sobre las puntuaciones reescaladas de 0 a 100 y alcance empírico; la necesidad cuantitativa se considera respaldada con d ≥ 0,10 y p < 0,05. Las puntuaciones proceden siempre del motor local (compuestos en Modo A), por lo que, si la estimación principal usó PLSc o SEMinR con otra especificación, el *d* del BIPMA no tiene por qué coincidir con el del NCA principal. En la validación con datos sintéticos, el *d* y los constructos necesarios coincidieron con `assess_cipma` de seminrExtras (diferencia ≤ 5e-5 en *d*); esa concordancia se limita a lo contrastado y no acredita que ambas implementaciones sean equivalentes en cualquier modelo.

## 10. Análisis de condiciones necesarias (NCA)

### Lógica de la necesidad

El **análisis de condiciones necesarias** identifica condiciones sin las cuales un nivel dado del resultado no se alcanza (Dul, 2016). Una condición necesaria es un requisito, no una garantía: su presencia no asegura el resultado. NCA no estima un efecto promedio como PLS-SEM, sino la existencia de una zona vacía de casos en la combinación «condición baja, resultado alto». Esa zona vacía es evidencia que debe interpretarse junto con la teoría, el diseño, la medida y la robustez; no prueba por sí sola necesidad universal ni causalidad.

La necesidad se afirma en **tipo** (la condición es necesaria) y en **grado** (qué nivel de la condición exige cada nivel del resultado) (Vis & Dul, 2018).

**Ejemplo hipotético:** si no se observan usuarios con utilidad percibida muy baja e intención de uso muy alta, la utilidad podría ser una condición necesaria para una intención alta en esa población. Ello no implica que una utilidad alta asegure la intención.

**En mediaPLS:** antes de calcular, la aplicación plantea tres preguntas teóricas por condición: por qué la condición habilita el resultado, por qué su ausencia lo impide y por qué esa ausencia no puede compensarse con otras condiciones. Sin esa argumentación, *d* y *p* no bastan para afirmar necesidad.

### Datos para NCA

NCA puede aplicarse a variables observadas o a puntuaciones de constructos debidamente justificadas; como método no requiere estimar antes un modelo PLS.

**En mediaPLS:** el NCA principal trabaja sobre las puntuaciones del modelo PLS ya estimado y exige confirmar la revisión de la medida, del sentido de las escalas y de los posibles casos atípicos. El diagnóstico previo incluye además un NCA preliminar con CE-FDH sobre las medias de los indicadores.

### Líneas de techo: CE-FDH y CR-FDH

En el diagrama con la condición X en abscisas y el resultado Y en ordenadas, la **línea de techo** separa la zona con casos de la zona vacía, normalmente en la esquina superior izquierda. **CE-FDH** (*ceiling envelopment – free disposal hull*) traza un techo escalonado que envuelve todos los casos y resulta apropiado para datos discretos o con pocos niveles. **CR-FDH** (*ceiling regression*) ajusta una recta a los vértices de ese escalón, de modo que algunos casos pueden quedar por encima; resulta apropiado para datos continuos (Dul, 2016). La elección afecta a los resultados y debe justificarse.

La **exactitud** del techo es el porcentaje de casos situados en o por debajo de la línea. Por construcción, CE-FDH tiene una exactitud del 100 %; la de CR-FDH depende de los datos.

**En mediaPLS:** el motor local implementa CE-FDH para la orientación habitual (X baja restringe Y alta). CR-FDH se calcula con el paquete R NCA en el navegador a partir de las puntuaciones ya estimadas, sin reestimar el modelo. Las figuras representan la nube de casos, la línea de techo y la zona vacía sombreada de cada condición.

### Tamaño del efecto *d* y alcance

El **tamaño del efecto *d*** es el cociente entre el área de la zona vacía y el área del **alcance** (*scope*), el rectángulo definido por los límites de X e Y. Dul (2016) propone como referencia 0 < d < 0,10 pequeño, 0,10 ≤ d < 0,30 mediano, 0,30 ≤ d < 0,50 grande y d ≥ 0,50 muy grande. El alcance puede ser **empírico** (mínimos y máximos observados) o **teórico** (límites de la escala); cambiarlo modifica *d*.

**En mediaPLS:** el NCA principal ofrece ambos alcances. Con el alcance teórico se declara la escala de los indicadores (1–5, 1–7, 1–10 o 0–100); las puntuaciones se reescalan a 0–100, el alcance es (0, 100, 0, 100) y se valida contra `NCA::nca_analysis(..., scope = ...)`. Entre el límite inferior del alcance y el menor X observado no hay casos, de modo que esa franja cuenta como zona vacía, como en el paquete NCA. El motor local rechaza la escala declarada si algún indicador tiene valores fuera de ella e indica los indicadores y las filas afectadas; no recorta valores. La misma comprobación se aplica al IPMA, al BIPMA y a la robustez de NCA cuando se declara la escala. No es aplicable si un constructo tiene pesos negativos ni con constructos de segundo orden. El análisis de robustez evalúa además el alcance teórico como comprobación.

### Prueba de permutación

La **prueba de permutación** de NCA compara el *d* observado con la distribución de *d* obtenida al reordenar aleatoriamente los valores de la condición, lo que rompe cualquier relación entre X e Y (Dul et al., 2020). Un *p* pequeño indica que el *d* observado difícilmente se debe al azar en variables no relacionadas; no confirma que la condición sea causal. El valor *p* simulado tiene error de Monte Carlo, que disminuye con el número de permutaciones.

**En mediaPLS:** se ofrecen 199, 1000, 5000 o 10 000 permutaciones. La necesidad cuantitativa se considera respaldada con **d ≥ 0,10 y p < 0,05**, umbrales que deben fijarse antes de ver los resultados. El motor local calcula *p* como (recuento + 1) / (permutaciones + 1), lo que impide valores *p* simulados iguales a cero. Una sola tabla reúne *d*, su magnitud según Dul (2016), *p* y el veredicto, con la misma presentación para el motor local y para el paquete R; la tabla «Sensibilidad de los umbrales» muestra solo si el veredicto cambia con d ≥ 0,10 y p < 0,01 o con d ≥ 0,20 y p < 0,05, sin repetir las cifras.

### Cuellos de botella

La **tabla de cuellos de botella** traduce la línea de techo en el nivel mínimo de la condición que exige cada nivel del resultado. Los porcentajes se refieren al rango del alcance y no son probabilidades ni porcentajes absolutos de la escala. En el paquete R NCA, **NN** (*not necessary*) indica que ese nivel del resultado no exige un mínimo de la condición, y **NA** (*not available*) que el valor calculado cae fuera del rango observado; la presentación concreta depende de la opción `cutoff`.

**Ejemplo hipotético:** «45 % de X para el 80 % de Y» es un umbral estimado dentro del alcance y del techo elegidos, no una garantía de alcanzar el resultado.

**En mediaPLS:** los cuellos de botella (tabla y figura) solo se muestran para condiciones con necesidad cuantitativa respaldada; para las demás, la aplicación indica que se han omitido. Con CE-FDH en el motor local, cada nivel del resultado tiene uno de tres estados, como en NCA 5.1.0. **NN** indica que, dentro del alcance, ese nivel no exige un mínimo adicional de la condición (el mínimo coincide con el límite inferior de X). Un **valor numérico** es el mínimo estimado de la condición, acompañado del número y el porcentaje de casos que quedan por debajo. **NA** indica que ningún caso observado alcanza ese nivel del resultado: el mínimo no puede estimarse, no equivale a NN y no se informa cuántos casos quedan por debajo. NA es frecuente con alcance teórico cuando el máximo observado de Y queda por debajo del máximo de la escala. Con el paquete R NCA (CR-FDH), la tabla conserva la etiqueta que devuelve el paquete en la columna de estado.

### Robustez de NCA

Una conclusión de necesidad es frágil si solo se sostiene con una configuración. Las **comprobaciones de robustez** repiten el análisis cambiando el umbral de *d*, el umbral de *p*, el nivel objetivo del resultado, el alcance (teórico frente a empírico), la línea de techo (CE-FDH frente a CR-FDH) y la inclusión de casos atípicos, y comparan el veredicto con el de partida.

**En mediaPLS:** el análisis «Robustez NCA» ejecuta las seis comprobaciones. El motor local cubre los umbrales alternativos (d = 0,20; p = 0,01), los niveles del resultado al 50, 80 y 90 % y, si se declara la escala, el alcance teórico; el techo alternativo y la exclusión de atípicos requieren el paquete R NCA (`assets/robustness.R`). Sin R se ejecutan como máximo cuatro de las seis. La comprobación de atípicos (`NCA::nca_outliers` con CE-FDH) termina en uno de tres estados: **ejecutada sin atípicos**, **ejecutada con exclusión** (se repite el análisis sin los casos señalados) o **no evaluable**, cuando la detección falla o no devuelve una tabla. Un fallo no equivale a ausencia de atípicos ni cuenta como robustez confirmada: el veredicto de esa comprobación queda vacío y se conserva el motivo.

### Potencia de NCA

La **potencia** es la probabilidad de detectar una condición necesaria de un tamaño dado con una muestra dada. Se estima por simulación y sirve para planificar la muestra antes de recoger datos.

**En mediaPLS:** el análisis «Potencia estadística NCA» simula datos con la esquina habitual y X e Y uniformes, siguiendo el algoritmo de `NCA::nca_power`; no usa los datos cargados. Es un port propio, con un error de Monte Carlo de ±0,10 aproximadamente con 100 réplicas. Se contrastó con la función nativa solo de forma exploratoria, en cuatro combinaciones de tamaño muestral y efecto y fuera de la integración continua: las diferencias fueron compatibles con el error de Monte Carlo, pero no demuestran equivalencia (véase `docs/validacion-r-nativo.md`).

## 11. Lectura de tablas, figuras e informes

### Marcas de criterio

Una marca visual resume si un valor cumple un criterio orientativo; no sustituye el juicio metodológico.

**En mediaPLS:** las celdas de resultados llevan un relleno tenue y las marcas **C** (cumple), **R** (revisar) y **NC** (no cumple); la columna «Criterio» resume cada fila con su peor marca. El informe descargable usa los símbolos ✓, ▲ y ✕. Cada tabla incluye un bloque desplegable «En palabras sencillas» con la explicación del criterio y el recuento de valores que lo cumplen. **R² y f² no llevan marca**: sus referencias (0,25/0,50/0,75 y 0,02/0,15/0,35) son convenciones dependientes del campo y se resumen solo como etiquetas de magnitud. En MICOM, un p ≤ 0,05 en el paso 3 (medias y varianzas) se marca «revisar», porque la invariancia parcial basta para comparar trayectorias; en el paso 2 se marca «no cumple». Los intervalos del paso 3 son intervalos de permutación bajo igualdad y siempre rodean al cero: se marca si la diferencia observada cae dentro (cumple) o fuera (revisar), no si el intervalo contiene el cero. El análisis multigrupo avisa, sin bloquearse, cuando el grupo más pequeño tiene menos de 30 casos.

Cada fila se juzga con una sola prueba: si la tabla trae un valor *p*, el |t| ≥ 1,96 no se marca (el *p* usa la *t* de Student con B − 1 grados de libertad y ambos criterios pueden discrepar en el límite); el *t* del bootstrap de HTMT no se marca porque contrasta HTMT = 0, que no interesa. En CVPAT decide el *p* unilateral; en PLSpredict, la diferencia de RMSE, que es la métrica de la valoración (el MAE se muestra como contexto). Un intervalo se cuenta una vez por fila en los resúmenes. Las tablas del Diagnóstico previo conservan en el informe sus propias marcas; no se les aplican las reglas generales (en Mardia o en RESET, un *p* grande es lo deseable). Los valores *p* inferiores a 0,001 se escriben «< 0,001».

### Figuras

Antes de interpretar una figura, compruebe qué representa cada eje, la escala, los intervalos y la técnica de cálculo. La orientación del signo de un compuesto puede depender de convenciones del algoritmo; al comparar motores conviene alinear signos y especificaciones.

**En mediaPLS:** las figuras se dibujan siempre con los resultados calculados: diagrama estructural con β y R², cargas, HTMT, linealidad, PLSpredict, MICOM, FIMIX, IPMA y BIPMA, líneas de techo y cuellos de botella de NCA. Cada figura se descarga en SVG.

### Motores de cálculo

**En mediaPLS:** la técnica de estimación determina el programa de cálculo cuando el ajuste avanzado está en «Automático». El **motor local** (Python ejecutado con Pyodide) estima PLS-SEM clásico con bloques reflectivos y NCA con CE-FDH. **SEMinR** (R ejecutado con WebR) se usa cuando hay bloques formativos o se elige PLSc. El análisis multigrupo también usa SEMinR; **cSEM** solo se emplea como referencia en la validación nativa. El **paquete R NCA** se usa, en CR-FDH y en dos comprobaciones de robustez. Cuando ambos motores son aplicables, en los conjuntos sintéticos de la validación las estimaciones coincidieron dentro de las tolerancias documentadas en `docs/validacion-r-nativo.md`, que distinguen coincidencias numéricas, tolerancias amplias por remuestreo o particiones distintas y casos de equivalencia parcial; los algoritmos de remuestreo y la orientación de los compuestos pueden producir diferencias. La concordancia en un conjunto de datos sintético no garantiza la equivalencia en cualquier modelo.

### Exportaciones y ficha técnica

**En mediaPLS:** la etapa de estimación permite descargar el **script R**, los **resultados en JSON**, el **informe** en Markdown (.md) o Quarto (.qmd) y un **registro CSV** trazable de cada resultado. El informe incluye la sección de métodos, las tablas con marcas, las figuras incrustadas y las referencias de los análisis ejecutados; los pasajes **[COMPLETAR]** (procedencia de los datos, justificación teórica, tamaño muestral) debe redactarlos la persona investigadora. El script R reestima con SEMinR la **especificación principal** (modelo de medida y estructural, bootstrap si se solicitó y diagnósticos de la estimación) a partir de los datos preparados; no ejecuta el motor local de Python ni vuelve a ejecutar NCA, la interacción, el multigrupo ni los análisis adicionales, y no es un duplicado exacto de lo calculado en el navegador: si la estimación usó el motor local, el script la reestima con otro programa, y la versión de SEMinR del navegador puede diferir de la de escritorio. Qué resultados se contrastaron entre motores, y con qué tolerancias, figura en `docs/validacion-r-nativo.md`. La etapa **Auditoría** muestra la ficha técnica y permite exportar la especificación del modelo en JSON. Un archivo exportado no es reproducible si no se conservan los datos, las versiones y la semilla.

### Resumen en lenguaje claro y guía de lectura

La estimación comienza con un **Resumen en lenguaje claro** que traduce los resultados principales: si la medida supera los criterios, el sentido de cada relación y si su intervalo bootstrap excluye el cero, el R² en palabras y las cautelas de comunicación. El mismo resumen abre el informe descargable. La **guía de lectura** (enlace bajo el título y en el pie) reúne el vocabulario mínimo y pautas para comunicar resultados sin distorsionarlos.

Para comunicar resultados de un modelo PLS-SEM o de un NCA conviene distinguir **asociación** de **causalidad** (las flechas del modelo son hipótesis; solo el diseño permite hablar de causas), **significación** de **importancia** (un efecto distinto de cero puede ser pequeño), **ausencia de evidencia** de **evidencia de ausencia** (un resultado no significativo no prueba que la relación no exista) y **necesario** de **suficiente**. R² describe la muestra analizada, no un porcentaje de personas, y los resultados solo se extienden a la población de la que procede la muestra.

## 12. Alcance y límites de los análisis avanzados

Los **constructos de orden superior** (HOC) se estiman únicamente mediante **dos etapas disjuntas** con `higher_composite()` de SEMinR (Sarstedt et al., 2019): en la primera etapa se obtienen las puntuaciones de las dimensiones y en la segunda se forma el HOC como compuesto de esas puntuaciones, con pesos de Modo A (correlación) o de Modo B (regresión). SEMinR 2.6.0 no ofrece indicadores repetidos. Las dimensiones no pueden tener trayectorias propias: al añadir el HOC, las que tuvieran pasan automáticamente a él (y se restauran si se elimina), y el grafo lo dibuja con flechas discontinuas desde sus dimensiones. La referencia cruzada con cSEM (`.approach_2ndorder = "2stage"`) solo es posible en Modo B y difiere en el tercer decimal porque cSEM añade una relación entre dimensiones en la primera etapa; el Modo A carece de referencia independiente. Los HOC no están disponibles con PLSc, con el motor local, en interacción, multigrupo ni en los análisis adicionales, y el NCA con alcance teórico no los admite.

**PLSc** está disponible en la estimación principal (SEMinR), en la interacción de dos etapas (el término producto se trata como compuesto con ρA = 1; Becker et al., 2018) y en la comparación de trayectorias multigrupo (SEMinR con `reflective()`, contrastado con `cSEM` `.disattenuate = TRUE`); MICOM se evalúa sobre los compuestos sin corregir porque se define para compuestos y sus permutaciones con PLSc resultaron inadmisibles con frecuencia. Con PLSc se descartan las remuestras o permutaciones inadmisibles y se exige al menos el 80 % de válidas (criterio propio de la aplicación, sin umbral publicado).

Una **solución PLSc inadmisible** (ρA fuera de (0, 1], cargas estandarizadas superiores a 1 o aviso de inadmisibilidad de SEMinR) no debe interpretarse ni informarse como estimación del modelo de factores comunes. La aplicación la trata de forma distinta en cada flujo. En la **estimación principal**, un aviso rojo nombra los indicadores, las cargas y los ρA afectados; ningún criterio se marca como cumplido en pantalla ni en el informe, el resumen en lenguaje claro remite al aviso y el JSON y el script R incluyen el diagnóstico (`admissibility`). Las cifras siguen visibles para diagnosticar el problema, y la aplicación no impide usar ese ajuste en etapas posteriores, como el NCA sobre sus puntuaciones: revise la especificación antes de interpretar o publicar nada derivado de él. En la **interacción**, la solución observada inadmisible se advierte en la lectura y las remuestras inadmisibles se descartan. En el **multigrupo**, un ajuste observado inadmisible o con coeficientes no finitos en cualquiera de los grupos bloquea la comparación de trayectorias (sección 8). El motor local y los análisis adicionales (IPMA, PLSpredict, CVPAT, FIMIX) estiman compuestos.

## Referencias

Becker, J.-M., Ringle, C. M., & Sarstedt, M. (2018). Estimating moderating effects in PLS-SEM and PLSc-SEM: Interaction term generation*data treatment. *Journal of Applied Structural Equation Modeling, 2*(2), 1–21. https://doi.org/10.47263/jasem.2(2)01

Becker, J.-M., Rai, A., Ringle, C. M., & Völckner, F. (2013). Discovering unobserved heterogeneity in structural equation models to avert validity threats. *MIS Quarterly, 37*(3), 665–694. https://doi.org/10.25300/MISQ/2013/37.3.01

Dijkstra, T. K., & Henseler, J. (2015). Consistent partial least squares path modeling. *MIS Quarterly, 39*(2), 297–316. https://doi.org/10.25300/MISQ/2015/39.2.02

Dul, J. (2016). Necessary condition analysis (NCA): Logic and methodology of "necessary but not sufficient" causality. *Organizational Research Methods, 19*(1), 10–52. https://doi.org/10.1177/1094428115584005

Dul, J., van der Laan, E., & Kuik, R. (2020). A statistical significance test for necessary condition analysis. *Organizational Research Methods, 23*(2), 385–395. https://doi.org/10.1177/1094428118795272

Fornell, C., & Larcker, D. F. (1981). Evaluating structural equation models with unobservable variables and measurement error. *Journal of Marketing Research, 18*(1), 39–50. https://doi.org/10.2307/3151312

Hair, J. F., Hult, G. T. M., Ringle, C. M., & Sarstedt, M. (2022). *A primer on partial least squares structural equation modeling (PLS-SEM)* (3.ª ed.). Sage.

Hayes, A. F. (2015). An index and test of linear moderated mediation. *Multivariate Behavioral Research, 50*(1), 1–22. https://doi.org/10.1080/00273171.2014.962683

Henseler, J., & Chin, W. W. (2010). A comparison of approaches for the analysis of interaction effects between latent variables using partial least squares path modeling. *Structural Equation Modeling, 17*(1), 82–109. https://doi.org/10.1080/10705510903439003

Henseler, J., Ringle, C. M., & Sarstedt, M. (2015). A new criterion for assessing discriminant validity in variance-based structural equation modeling. *Journal of the Academy of Marketing Science, 43*(1), 115–135. https://doi.org/10.1007/s11747-014-0403-8

Henseler, J., Ringle, C. M., & Sarstedt, M. (2016). Testing measurement invariance of composites using partial least squares. *International Marketing Review, 33*(3), 405–431. https://doi.org/10.1108/IMR-09-2014-0304

Holm, S. (1979). A simple sequentially rejective multiple test procedure. *Scandinavian Journal of Statistics, 6*(2), 65–70.

Kock, N., & Hadaya, P. (2018). Minimum sample size estimation in PLS-SEM: The inverse square root and gamma-exponential methods. *Information Systems Journal, 28*(1), 227–261. https://doi.org/10.1111/isj.12131

Liengaard, B. D., Sharma, P. N., Hult, G. T. M., Jensen, M. B., Sarstedt, M., Hair, J. F., & Ringle, C. M. (2021). Prediction: Coveted, yet forsaken? Introducing a cross-validated predictive ability test in partial least squares path modeling. *Decision Sciences, 52*(2), 362–392. https://doi.org/10.1111/deci.12445

Mardia, K. V. (1970). Measures of multivariate skewness and kurtosis with applications. *Biometrika, 57*(3), 519–530. https://doi.org/10.1093/biomet/57.3.519

Ramsey, J. B. (1969). Tests for specification errors in classical linear least-squares regression analysis. *Journal of the Royal Statistical Society: Series B (Methodological), 31*(2), 350–371. https://doi.org/10.1111/j.2517-6161.1969.tb00796.x

Richter, N. F., Schubring, S., Hauff, S., Ringle, C. M., & Sarstedt, M. (2020). When predictors of outcomes are necessary: Guidelines for the combined use of PLS-SEM and NCA. *Industrial Management & Data Systems, 120*(12), 2243–2267. https://doi.org/10.1108/IMDS-11-2019-0638

Ringle, C. M., & Sarstedt, M. (2016). Gain more insight from your PLS-SEM results: The importance-performance map analysis. *Industrial Management & Data Systems, 116*(9), 1865–1886. https://doi.org/10.1108/IMDS-10-2015-0449

Sarstedt, M., Hair, J. F., Cheah, J.-H., Becker, J.-M., & Ringle, C. M. (2019). How to specify, estimate, and validate higher-order constructs in PLS-SEM. *Australasian Marketing Journal, 27*(3), 197–211. https://doi.org/10.1016/j.ausmj.2019.05.003

Sharma, P. N., Sarstedt, M., Shmueli, G., Kim, K. H., & Thiele, K. O. (2019). PLS-based model selection: The role of alternative explanations in information systems research. *Journal of the Association for Information Systems, 20*(4), 346–397. https://doi.org/10.17705/1jais.00538

Shmueli, G., Sarstedt, M., Hair, J. F., Cheah, J.-H., Ting, H., Vaithilingam, S., & Ringle, C. M. (2019). Predictive model assessment in PLS-SEM: Guidelines for using PLSpredict. *European Journal of Marketing, 53*(11), 2322–2347. https://doi.org/10.1108/EJM-02-2019-0189

Vis, B., & Dul, J. (2018). Analyzing relationships of necessity not just in kind but also in degree: Complementing fsQCA with NCA. *Sociological Methods & Research, 47*(4), 872–899. https://doi.org/10.1177/0049124115626179

### Software

Dul, J., & Buijs, G. (2026). *NCA: Necessary condition analysis* (versión 5.1.0) [Paquete de R]. CRAN. https://cran.r-project.org/package=NCA

Ray, S., Danks, N. P., & Calero Valdez, A. (2026). *seminr: Building and estimating structural equation models* (versión 2.6.0) [Paquete de R]. CRAN. https://cran.r-project.org/package=seminr

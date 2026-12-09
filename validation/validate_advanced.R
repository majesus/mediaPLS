# Compara python_results_adv.json (motor local de mediaPLS) y el código R que genera app.js con SEMinR, cSEM, NCA y seminrExtras nativos.
# Uso:  python3 validation/run_python_adv.py && Rscript validation/validate_advanced.R
suppressMessages({library(seminr); library(cSEM); library(NCA); library(jsonlite); library(seminrExtras)})
args <- commandArgs(FALSE)
here <- tryCatch(dirname(normalizePath(sub("--file=", "", grep("--file=", args, value = TRUE)[1]))), error = function(e) ".")
P <- fromJSON(file.path(here, "python_results_adv.json"), simplifyVector = TRUE)
d <- read.csv(file.path(here, "data_validation.csv"))
app_js <- paste(readLines(file.path(here, "..", "app.js"), warn = FALSE, encoding = "UTF-8"), collapse = "\n")
## Extrae de app.js, sin reescribirlo, un bloque R entre dos delimitadores
app_block <- function(start, end) {
  s <- regexpr(start, app_js, fixed = TRUE); stopifnot(s > 0)
  rest <- substr(app_js, s + nchar(start), nchar(app_js))
  e <- regexpr(end, rest, fixed = TRUE); stopifnot(e > 0)
  substr(rest, 1, e - 1)
}
rows <- list()
chk <- function(id, what, py, nat, tol, kind = "abs", note = "") {
  py <- as.numeric(py); nat <- as.numeric(nat)
  diff <- if (kind == "rel") abs(py - nat) / pmax(abs(nat), 1e-9) else abs(py - nat)
  ok <- length(diff) > 0 && all(is.finite(diff)) && max(diff) <= tol
  rows[[length(rows) + 1]] <<- data.frame(id = id, quantity = what, max_diff = if (length(diff)) signif(max(diff), 3) else NA,
    tolerance = tol, kind = kind, result = if (ok) "PASS" else "FAIL", note = note, stringsAsFactors = FALSE)
}
mm <- constructs(composite("C1", c("I0","I1","I2"), weights = mode_A), composite("C2", c("I3","I4","I5"), weights = mode_A),
                 composite("C3", c("I6","I7","I8"), weights = mode_A), composite("C4", c("I9","I10","I11"), weights = mode_A))
sm <- relationships(paths(from = c("C1","C4"), to = "C2"), paths(from = c("C2","C1"), to = "C3"), paths(from = "C4", to = "C3"))
fit <- estimate_pls(d, mm, sm)

## A. NCA principal con alcance teórico (puntuaciones 0-100 con la escala declarada 1-7)
eval(parse(text = app_block("const SCORES100_R=`", "`;")))
sc_r <- mediapls_scores100(fit, 1, 7)
sc_p <- as.data.frame(P$scores100$scores)
chk("A1", "puntuaciones 0-100 (función R de app.js) vs motor local", as.matrix(sc_r[, c("C1","C2","C3","C4")]), as.matrix(sc_p[, c("C1","C2","C3","C4")]), 1e-4,
    note = "Diferencia de convergencia de los pesos entre motores (escala 0-100).")
nr <- nca_analysis(sc_r, c("C1","C2","C4"), "C3", ceilings = "ce_fdh", scope = c(0, 100, 0, 100), test.rep = P$nca_theo$perms_used,
                   bottleneck.x = "percentage.range", bottleneck.y = "percentage.range", steps = 10)
ef <- P$nca_theo$effects
dn <- sapply(ef$condition, function(c) nr$summaries[[c]]$params["Effect size", "ce_fdh"])
pn <- sapply(ef$condition, function(c) nr$tests[[c]]$ce_fdh$p_value)
chk("A2", "NCA alcance teórico: d CE-FDH vs NCA nativo (scope = c(0,100,0,100))", ef$d, as.numeric(dn), 5e-4)
chk("A3", "NCA alcance teórico: p de permutación vs NCA nativo", ef$p_value, pn, 0.05, note = "Prueba de permutación; tolerancia 0,05 por el error Monte Carlo.")
chk("A4", "NCA alcance teórico: veredicto (d>=0,10 y p<0,05) coincide con NCA nativo", as.integer(ef$d >= .10 & ef$p_value < .05), as.integer(dn >= .10 & pn < .05), 0)
bt <- nr$bottlenecks$ce_fdh
bd <- do.call(rbind, lapply(ef$condition, function(cn) {
  b <- as.data.frame(P$nca_theo$bottlenecks[[cn]])
  nat <- as.numeric(attr(bt[[cn]], "mpx.actual"))[match(round(b$outcome_level_pct, 6), round(as.numeric(bt[[1]]), 6))]
  data.frame(condition = cn, y = b$outcome_level_pct, py = suppressWarnings(as.numeric(b$required_condition_actual)), nat = nat)
}))
okb <- is.finite(bd$py) & is.finite(bd$nat)
chk("A5", sprintf("NCA alcance teórico: cuellos de botella (valor exacto de X) vs NCA nativo (%d celdas numéricas)", sum(okb)), bd$py[okb], bd$nat[okb], 1e-4)
chk("A6", "NCA alcance teórico: celdas NN coinciden (misma ausencia de umbral)", as.integer(is.finite(bd$py)), as.integer(is.finite(bd$nat)), 0)

## B. IPMA de indicadores (Ringle y Sarstedt, 2016, paso 5). No hay función nativa a nivel de indicador en seminr, cSEM ni seminrExtras 1.0.4:
## se contrasta con la definición del artículo recalculada de forma independiente en R, y el efecto total del constructo con seminrExtras::assess_ipma.
ind <- P$ipma$indicators
ipn <- assess_ipma(fit, "C3", scale_min = 1, scale_max = 7)
w_std <- fit$outer_weights
ref <- do.call(rbind, lapply(seq_len(nrow(ind)), function(k) {
  cn <- ind$construct[k]; items <- fit$mmMatrix[fit$mmMatrix[, "construct"] == cn, "measurement"]
  rw <- w_std[items, cn] / sapply(items, function(i) sd(d[[i]]))
  wn <- rw / sum(rw); it <- ind$indicator[k]
  data.frame(w = wn[it], perf = (mean(d[[it]]) - 1) / 6 * 100, imp = as.numeric(ipn$importance_unstd[cn]) * wn[it])
}))
chk("B1", "IPMA de indicadores: peso reescalado (suma 1) vs recálculo independiente en R", ind$weight_rescaled, ref$w, 1e-6)
chk("B2", "IPMA de indicadores: desempeño (media reescalada 0-100) vs recálculo en R", ind$performance, ref$perf, 1e-9)
chk("B3", "IPMA de indicadores: importancia vs peso reescalado × efecto total no estandarizado de seminrExtras::assess_ipma", ind$importance, ref$imp, 5e-4,
    note = "El efecto total de seminrExtras difiere en el 4.º decimal del de mediaPLS (normaliza pesos estandarizados).")
sums <- tapply(ind$importance, ind$construct, sum)
chk("B4", "IPMA de indicadores: la suma de importancias de un bloque es la importancia del constructo", sums, P$ipma$ipma$importance[match(names(sums), P$ipma$ipma$construct)], 1e-12)

## C. PLSc en interacción (dos etapas, SEMinR) y multigrupo (cSEM .disattenuate = TRUE).
## Datos simulados reproducibles (factores comunes con interacción verdadera) porque d (validación) produce soluciones PLSc inadmisibles.
set.seed(11); n <- 600
xs <- rnorm(n); ws <- rnorm(n); ys <- as.numeric(scale(.4 * xs + .2 * ws + .25 * xs * ws + rnorm(n, sd = .8)))
mk <- function(l, lo) sapply(seq_along(lo), function(k) lo[k] * l + rnorm(n, sd = sqrt(1 - lo[k]^2)))
S <- data.frame(mk(xs, c(.8, .75, .7)), mk(ws, c(.8, .7, .75)), mk(ys, c(.8, .8, .7)))
names(S) <- paste0("I", 0:8); S$GROUP <- rep(1:2, length.out = n)
mod_src <- readLines(file.path(here, "..", "assets", "advanced.R"), warn = FALSE, encoding = "UTF-8")
eval(parse(text = mod_src))
mmr <- constructs(reflective("X", c("I0","I1","I2")), reflective("W", c("I3","I4","I5")), reflective("Y", c("I6","I7","I8")),
                  interaction_term(iv = "X", moderator = "W", method = two_stage))
smr <- relationships(paths(from = "X", to = "Y"), paths(from = "W", to = "Y"), paths(from = "X*W", to = "Y"))
mres <- suppressMessages(mediapls_fit_moderation(S[, 1:9], mmr, smr, "X", "W", "Y", 100, 1, plsc = TRUE))
## Referencia independiente: puntuaciones de la 1.ª etapa de cSEM (PLSc), producto estandarizado (ρA = 1) y regresión sobre correlaciones desatenuadas.
c1 <- csem(S[, 1:9], "X =~ I0+I1+I2\nW =~ I3+I4+I5\nY =~ I6+I7+I8\nY ~ X + W", .disattenuate = TRUE,
           .PLS_modes = list(X = "modeA", W = "modeA", Y = "modeA"), .PLS_weight_scheme_inner = "path", .tolerance = 1e-7, .iter_max = 300)
Sc <- as.data.frame(getConstructScores(c1)$Construct_scores); Sc$XW <- as.numeric(scale(Sc$X * Sc$W))
rel <- c(c1$Estimates$Reliabilities[c("X","W")], XW = 1, c1$Estimates$Reliabilities["Y"])
Rm <- cor(Sc[, c("X","W","XW","Y")]); Rc <- Rm / sqrt(outer(rel, rel)); diag(Rc) <- 1
bref <- solve(Rc[1:3, 1:3], Rc[1:3, 4])
sl <- mres$slopes; ln <- mres$lines
bw <- ln$y[ln$moderator == 1 & ln$x == 0]
chk("C1", "PLSc interacción (SEMinR dos etapas, función de advanced.R): β de X, W y X*W vs recálculo independiente con cSEM",
    c(sl$slope[sl$moderator == 0], bw, mres$beta), bref, 1e-3,
    note = "Referencia: puntuaciones PLSc de cSEM, producto estandarizado con ρA = 1 y correlaciones desatenuadas; difiere en ≤ 2e-4 por convergencia entre motores.")
chk("C2", "PLSc interacción: solución admisible y estimador declarado", as.numeric(isTRUE(mres$admissible) && mres$estimator == "plsc"), 1, 0)
dres <- suppressMessages(mediapls_fit_moderation(d, constructs(reflective("C1", c("I0","I1","I2")), reflective("C2", c("I3","I4","I5")), reflective("C4", c("I9","I10","I11")),
  interaction_term(iv = "C1", moderator = "C2", method = two_stage)), relationships(paths(from = c("C1","C2","C1*C2"), to = "C4")), "C1", "C2", "C4", 40, 1, plsc = TRUE))
chk("C3", "PLSc interacción: la solución inadmisible de los datos de validación se detecta (admissible = FALSE) y se informa", as.numeric(!dres$admissible && length(dres$warnings) > 0), 1, 0)
gm <- "X =~ I0 + I1 + I2\nW =~ I3 + I4 + I5\nY =~ I6 + I7 + I8\nY ~ X + W"
gres <- mediapls_fit_groups(S, gm, "Y ~ X\nY ~ W", list(X = "modeA", W = "modeA", Y = "modeA"), 199, 1, plsc = TRUE)
gs <- split(S[, 1:9], S$GROUP)
mmg <- constructs(reflective("X", c("I0","I1","I2")), reflective("W", c("I3","I4","I5")), reflective("Y", c("I6","I7","I8")))
smg <- relationships(paths(from = c("X","W"), to = "Y"))
fa <- estimate_pls(gs[[1]], mmg, smg); fb <- estimate_pls(gs[[2]], mmg, smg)
ord <- gres$mga$path
ref_a <- sapply(ord, function(pp) { e <- trimws(strsplit(pp, "~", fixed = TRUE)[[1]]); fa$path_coef[e[2], e[1]] })
ref_b <- sapply(ord, function(pp) { e <- trimws(strsplit(pp, "~", fixed = TRUE)[[1]]); fb$path_coef[e[2], e[1]] })
chk("C4", "PLSc multigrupo (cSEM .disattenuate = TRUE): β del grupo A vs SEMinR PLSc por grupo", gres$mga$beta_a, ref_a, 1e-4)
chk("C5", "PLSc multigrupo (cSEM .disattenuate = TRUE): β del grupo B vs SEMinR PLSc por grupo", gres$mga$beta_b, ref_b, 1e-4)
chk("C7", "PLSc multigrupo: MICOM con compuestos sin corregir (invariancia composicional evaluada) y comparación disponible", as.numeric(isTRUE(gres$compositional) && !is.null(gres$mga)), 1, 0)
chk("C6", "PLSc multigrupo: estimador declarado", as.numeric(gres$estimator == "plsc"), 1, 0)

## D. Constructos de segundo orden (HOC): SEMinR higher_composite (dos etapas disjuntas) frente a cSEM .approach_2ndorder = "2stage".
## cSEM estima los compuestos de orden superior en Modo B por defecto y no admite fijar el Modo A del HOC en dos etapas, de modo que la referencia
## cruzada es el Modo B; el Modo A solo se comprueba contra la definición de SEMinR (sin referencia independiente).
set.seed(5); nh <- 500
hh <- rnorm(nh); la <- .7 * hh + rnorm(nh, sd = sqrt(1 - .49)); lb <- .75 * hh + rnorm(nh, sd = sqrt(1 - .5625)); ly <- .5 * hh + rnorm(nh, sd = .85)
mkh <- function(l, lo) sapply(seq_along(lo), function(k) lo[k] * l + rnorm(nh, sd = sqrt(1 - lo[k]^2)))
H <- data.frame(mkh(la, c(.8,.75,.7)), mkh(lb, c(.8,.7,.75)), mkh(ly, c(.8,.8,.7))); names(H) <- c("a1","a2","a3","b1","b2","b3","y1","y2","y3")
mmh <- constructs(composite("A", c("a1","a2","a3")), composite("B", c("b1","b2","b3")), composite("Y", c("y1","y2","y3")),
                  higher_composite("H", c("A","B"), weights = regression_weights))
fh <- estimate_pls(H, mmh, relationships(paths(from = "H", to = "Y")))
ch <- csem(H, "A <~ a1+a2+a3\nB <~ b1+b2+b3\nY <~ y1+y2+y3\nH <~ A+B\nY ~ H", .approach_2ndorder = "2stage",
           .PLS_modes = list(A = "modeA", B = "modeA", Y = "modeA"), .PLS_weight_scheme_inner = "path", .tolerance = 1e-7, .iter_max = 300)
pch <- ch$Second_stage$Estimates$Path_estimates
chk("D1", "HOC (Modo B, dos etapas): β H → Y de SEMinR vs cSEM 2stage", fh$path_coef["H", "Y"], pch[grep("^Y", rownames(pch)), "H"], 5e-3,
    note = "Difieren en el 4.º decimal: cSEM añade una relación entre dimensiones en la 1.ª etapa.")
chk("D2", "HOC (Modo B): pesos de las dimensiones sobre H, SEMinR vs cSEM", fh$outer_weights[c("A","B"), "H"], ch$Second_stage$Estimates$Weight_estimates["H", c("A","B")], 1e-2)
chk("D3", "HOC: la 1.ª etapa de SEMinR (puntuaciones de las dimensiones) equivale a estimar el modelo con las dimensiones como predictores",
    as.numeric(fh$first_stage_model$path_coef[c("A","B"), "Y"]),
    as.numeric(estimate_pls(H, constructs(composite("A", c("a1","a2","a3")), composite("B", c("b1","b2","b3")), composite("Y", c("y1","y2","y3"))),
                            relationships(paths(from = c("A","B"), to = "Y")))$path_coef[c("A","B"), "Y"]), 1e-9)

res <- do.call(rbind, rows)
print(res[, c("id","quantity","max_diff","tolerance","result")], row.names = FALSE, right = FALSE)
write.csv(res, file.path(here, "resultados_validacion_avanzada.csv"), row.names = FALSE)
cat(sprintf("\n%d PASS, %d FAIL\n", sum(res$result == "PASS"), sum(res$result == "FAIL")))
cat("Versiones:", paste(c("seminr","cSEM","NCA","seminrExtras"), sapply(c("seminr","cSEM","NCA","seminrExtras"), function(p) as.character(packageVersion(p))), collapse = ", "), "\n")
quit(status = if (any(res$result == "FAIL")) 1 else 0)

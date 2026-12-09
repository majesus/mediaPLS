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

res <- do.call(rbind, rows)
print(res[, c("id","quantity","max_diff","tolerance","result")], row.names = FALSE, right = FALSE)
write.csv(res, file.path(here, "resultados_validacion_avanzada.csv"), row.names = FALSE)
cat(sprintf("\n%d PASS, %d FAIL\n", sum(res$result == "PASS"), sum(res$result == "FAIL")))
cat("Versiones:", paste(c("seminr","cSEM","NCA","seminrExtras"), sapply(c("seminr","cSEM","NCA","seminrExtras"), function(p) as.character(packageVersion(p))), collapse = ", "), "\n")
quit(status = if (any(res$result == "FAIL")) 1 else 0)

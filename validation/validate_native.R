# Compara python_results.json (motor local de mediaPLS) con SEMinR, cSEM y NCA nativos.
# Uso:  python3 validation/run_python.py && Rscript validation/validate_native.R
suppressMessages({library(seminr); library(cSEM); library(NCA); library(jsonlite); library(seminrExtras)})
args <- commandArgs(FALSE)
here <- tryCatch(dirname(normalizePath(sub("--file=", "", grep("--file=", args, value = TRUE)[1]))), error = function(e) ".")
P <- fromJSON(file.path(here, "python_results.json"), simplifyVector = TRUE)
d <- read.csv(file.path(here, "data_validation.csv"))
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
sm <- relationships(paths(from = c("C1","C4"), to = "C2"), paths(from = c("C2","C1","C4"), to = "C3"))
fit <- estimate_pls(d, mm, sm)
csem_model <- "C1 <~ I0 + I1 + I2\nC2 <~ I3 + I4 + I5\nC3 <~ I6 + I7 + I8\nC4 <~ I9 + I10 + I11\nC2 ~ C1 + C4\nC3 ~ C2 + C1 + C4"
cres <- csem(d, csem_model, .PLS_modes = "modeA", .disattenuate = FALSE)

## 1. Estimación
pe <- P$estimate$paths
chk("E1", "coeficientes de ruta vs SEMinR", pe$beta, mapply(function(f, t) fit$path_coef[f, t], pe$from, pe$to), 1e-4)
cp <- cres$Estimates$Path_estimates
chk("E2", "coeficientes de ruta vs cSEM", pe$beta, mapply(function(f, t) cp[t, f], pe$from, pe$to), 1e-4)
pr2 <- P$estimate$r2
chk("E3", "R2 vs SEMinR", pr2$R2, fit$rSquared["Rsq", pr2$construct], 1e-4)
pl <- P$estimate$loadings
chk("E4", "cargas externas vs SEMinR", pl$loading, mapply(function(c, i) fit$outer_loadings[i, c], pl$construct, pl$indicator), 1e-4)

## 1b. Fiabilidad, validez discriminante, f² y VIF (comparación con summary() de SEMinR)
sx <- summary(fit)
rl <- P$estimate$reliability
chk("E5", "AVE y fiabilidad compuesta ρC vs SEMinR", c(rl$AVE, rl$rhoC), c(sx$reliability[rl$construct, "AVE"], sx$reliability[rl$construct, "rhoC"]), 1e-6)
chk("E6", "ρA (Dijkstra y Henseler, 2015) vs SEMinR", rl$rhoA, sx$reliability[rl$construct, "rhoA"], 1e-6)
alpha_raw <- sapply(rl$construct, function(cn) { X <- as.matrix(d[, fit$mmMatrix[fit$mmMatrix[, "construct"] == cn, "measurement"]]); k <- ncol(X); k / (k - 1) * (1 - sum(apply(X, 2, var)) / var(rowSums(X))) })
chk("E7", "alfa de Cronbach clásico (covarianzas) frente a su definición en R", rl$alpha, alpha_raw, 1e-10,
    note = "SEMinR 2.6.0 informa el alfa estandarizado; difiere del clásico en el 3.er decimal, por lo que no se compara con summary().")
hm <- as.matrix(P$estimate$HTMT[, -1]); rownames(hm) <- P$estimate$HTMT$construct
chk("E8", "HTMT puntual vs SEMinR", hm["C1", "C2"], sx$validity$htmt["C2", "C1"], 1e-8)
f2l <- P$estimate$f2
chk("E9", "f² vs SEMinR", f2l$f2, mapply(function(f, t) sx$fSquare[f, t], f2l$from, f2l$to), 1e-8)
vl <- P$estimate$inner_VIF
chk("E10", "VIF estructural vs SEMinR", vl$VIF, mapply(function(o, p) sx$vif_antecedents[[o]][p], vl$outcome, vl$predictor), 1e-8)

## 2. Efecto indirecto específico (bootstrap) y efecto total
ind <- P$indirect$effects
boot <- bootstrap_model(fit, nboot = 1000, cores = 1, seed = 123)
ie <- specific_effect_significance(boot, from = "C1", through = "C2", to = "C3")
chk("I1", "efecto indirecto C1→C2→C3 (estimación puntual) vs SEMinR", ind$beta[1], ie[1], 1e-4)
chk("I2", "error típico bootstrap del indirecto vs SEMinR", ind$boot_se[1], ie[3], 0.30, "rel",
    "Depende del número de réplicas y de la semilla; tolerancia relativa del 30 %.")

## 3. IPMA: sin equivalente nativo; recomputación independiente del efecto total
B <- t(fit$path_coef); tot <- solve(diag(nrow(B)) - B) - diag(nrow(B))   # tot[destino, origen]
ip <- P$ipma$ipma
chk("IP1", "importancia IPMA (efecto total) vs (I-B)^-1 - I", ip$importance_std, sapply(ip$construct, function(c) tot["C3", c]), 1e-4,
    note = "SEMinR y cSEM no implementan IPMA; solo se valida el componente de importancia.")

## 4. PLSpredict
set.seed(1)
pp <- summary(predict_pls(fit, technique = predict_DA, noFolds = 10, reps = 10))
pm <- P$predict$metrics
chk("PR1", "RMSE fuera de muestra (PLS) vs SEMinR", pm$PLS_RMSE, pp$PLS_out_of_sample["RMSE", pm$indicator], 0.03,
    note = "Particiones y semillas distintas; tolerancia 0,03.")
chk("PR2", "RMSE fuera de muestra (LM) vs SEMinR", pm$LM_RMSE, pp$LM_out_of_sample["RMSE", pm$indicator], 0.03)
chk("PR3", "decisión PLS<LM por indicador coincide con SEMinR",
    as.integer(pm$PLS_RMSE < pm$LM_RMSE), as.integer(pp$PLS_out_of_sample["RMSE", pm$indicator] < pp$LM_out_of_sample["RMSE", pm$indicator]), 0)

## 5. MICOM vs cSEM
dg <- d; dg$GROUP <- rep(c("A","B"), length.out = nrow(d))
resg <- csem(dg, csem_model, .PLS_modes = "modeA", .disattenuate = FALSE, .id = "GROUP")
mt <- testMICOM(resg, .R = 499, .seed = 1, .verbose = FALSE)
mc <- P$micom$micom; cn <- mc$construct
chk("M1", "MICOM paso 2: correlación compuesta c vs cSEM", mc$c_corr, mt$Step2$Test_statistic$A_B[cn], 5e-4)
chk("M2", "MICOM paso 3: diferencia de medias vs cSEM", mc$dif_media, mt$Step3$Mean$Test_statistic$A_B[cn], 5e-4)
chk("M3", "MICOM paso 3: diferencia de log-varianzas vs cSEM", mc$dif_logvar, mt$Step3$Var$Test_statistic$A_B[cn], 5e-4)
chk("M4", "MICOM: p composicional (permutaciones) vs cSEM", mc$p_composicional, mt$Step2$P_value$none$`1_2`[cn], 0.12,
    note = "Dependen de la semilla y de las 499 permutaciones; tolerancia 0,12.")
chk("M5", "MICOM: decisión del paso 2 (p>0,05) coincide con cSEM", as.integer(mc$paso2), as.integer(mt$Step2$P_value$none$`1_2`[cn] > 0.05), 0)

## 6. Mediación moderada (primera etapa) vs interacción en dos etapas de SEMinR
mm2 <- constructs(composite("C1", c("I0","I1","I2"), weights = mode_A), composite("C2", c("I3","I4","I5"), weights = mode_A),
                  composite("C3", c("I6","I7","I8"), weights = mode_A), composite("C4", c("I9","I10","I11"), weights = mode_A),
                  interaction_term(iv = "C1", moderator = "C4", method = two_stage))
sm2 <- relationships(paths(from = c("C1","C4","C1*C4"), to = "C2"), paths(from = c("C2","C1","C4"), to = "C3"))
f2 <- estimate_pls(d, mm2, sm2)
cf <- setNames(P$modmed_first$coefficients$beta, P$modmed_first$coefficients$coefficient)
chk("MM1", "coeficientes a1, a2, a3, b, c' (1.ª etapa) vs SEMinR dos etapas",
    cf[c("a1","a2","a3","b","c")], c(f2$path_coef["C1","C2"], f2$path_coef["C4","C2"], f2$path_coef["C1*C4","C2"], f2$path_coef["C2","C3"], f2$path_coef["C1","C3"]), 5e-3)
chk("MM2", "índice de mediación moderada = a3·b (identidad algebraica)", P$modmed_first$index$estimate, cf["a3"] * cf["b"], 5e-4,
    note = "El índice de Hayes (2015) no existe como función en SEMinR ni cSEM; se verifica el producto.")

## 7. NCA nativo sobre las puntuaciones 0-100 de la app
sc <- read.csv(file.path(here, "scores100.csv"))
nr <- nca_analysis(sc, c("C1","C2","C4"), "C3", ceilings = "ce_fdh", test.rep = 2000)
rb <- P$ncarob$robustness
dn <- sapply(rb$construct, function(c) nr$summaries[[c]]$params["Effect size", "ce_fdh"])
pn <- sapply(rb$construct, function(c) nr$tests[[c]]$ce_fdh$p_value)
chk("N1", "NCA CE-FDH: tamaño del efecto d vs NCA nativo", rb$d, as.numeric(dn), 5e-4)
chk("N2", "NCA CE-FDH: p-valor de permutación vs NCA nativo", rb$p_value, pn, 0.05, note = "Prueba de permutación; tolerancia 0,05 por el error Monte Carlo.")
chk("N3", "veredicto (d>=0,10 y p<0,05) coincide con NCA nativo", as.integer(rb$veredicto_base), as.integer(dn >= 0.10 & pn < 0.05), 0)

## 8. Robustez NCA: ejecución del script R de la app (assets/robustness.R)
src <- file.path(here, "..", "assets", "robustness.R")
if (file.exists(src)) {
  source(src)
  rr <- mediapls_nca_robustness(sc, "C3", c("C1","C2","C4"), perms = 500, seed = 1)
  rrr <- do.call(rbind, lapply(rr$rows, function(r) data.frame(construct = r$construct, d_ce_fdh = r$d_ce_fdh)))
  chk("R1", "robustness.R: d CE-FDH coincide con NCA nativo", rrr$d_ce_fdh[match(rb$construct, rrr$construct)], as.numeric(dn), 5e-4)
}


## 9. seminrExtras (CRAN, GPL-3; Ray y Danks): IPMA, cIPMA, CVPAT y FIMIX
ipn <- assess_ipma(fit, "C3", scale_min = 1, scale_max = 7)
ip <- P$ipma$ipma
chk("X1", "IPMA: importancia no estandarizada vs seminrExtras::assess_ipma", ip$importance, ipn$importance_unstd[ip$construct], 1e-3,
    note = "Difiere en el 4.º decimal: seminrExtras normaliza los pesos estandarizados; mediaPLS los divide antes por la desviación típica del indicador.")
chk("X2", "IPMA: desempeño 0-100 vs seminrExtras::assess_ipma", ip$performance, ipn$performance[ip$construct], 0.05)
cip <- assess_cipma(fit, "C3", scale_min = 1, scale_max = 7, nca_test.rep = 500, seed = 1)
bp <- P$bipma$bipma
dn2 <- cip$nca$effect_sizes[bp$construct, "ce_fdh"]
chk("X3", "BIPMA: d de NCA (CE-FDH) vs seminrExtras::assess_cipma", bp$d, as.numeric(dn2), 5e-3,
    note = "Puntuaciones 0-100 con la escala 1-7 declarada en ambos.")
chk("X4", "BIPMA: constructos con necesidad respaldada coinciden con cIPMA", as.integer(bp$necesidad == "Respaldada"),
    as.integer(bp$construct %in% cip$nca$necessary_predictors), 0)
cvx <- assess_cvpat(fit, nboot = 1000, seed = 1, noFolds = 10, reps = 1)
cvp <- P$cvpat$cvpat
for (b in list(list(lab = "Modelo lineal (LM)", tab = cvx$CVPAT_compare_LM, col = "LM Loss", id = "CV1"),
               list(lab = "Media de indicadores (IA)", tab = cvx$CVPAT_compare_IA, col = "IA Loss", id = "CV2"))) {
  r <- cvp[cvp$benchmark == b$lab & cvp$construct %in% rownames(b$tab), ]
  chk(b$id, paste0("CVPAT: pérdida de PLS y del benchmark ", b$lab, " vs seminrExtras (10 pliegues)"),
      c(r$loss_PLS, r$loss_benchmark), c(b$tab[r$construct, "PLS Loss"], b$tab[r$construct, b$col]), 0.06,
      note = "Particiones distintas; tolerancia 0,06 en pérdida cuadrática media.")
  pn <- b$tab[r$construct, "Boot P Value"]; gray <- (r$p_value >= .01 & r$p_value <= .10) | (pn >= .01 & pn <= .10)
  chk(paste0(b$id, "b"), paste0("CVPAT: decisión (PLS mejor, p<0,05) frente a ", b$lab, " coincide con seminrExtras, salvo zona gris"),
      as.integer(r$p_value < .05 & r$diferencia < 0)[!gray], as.integer(pn < .05 & b$tab[r$construct, "Diff"] < 0)[!gray], 0,
      note = paste0("Nuestro contraste es una t emparejada; el de seminrExtras, un bootstrap, con particiones distintas. Se excluyen de la comparación los casos con p entre 0,01 y 0,10 en alguno (",
                    sum(gray), " de ", length(gray), "): ahí la decisión depende del contraste y no es comparable. Constructos excluidos: ", paste(r$construct[gray], collapse = ", "), "."))
}
fxn <- assess_fimix(fit, K = 2, nstart = 10, seed = 1)
fxc <- P$fimix$criteria; fx2 <- fxc[fxc$K == 2, ]
chk("FX1", "FIMIX K=2: logL, AIC y BIC vs seminrExtras::assess_fimix", c(fx2$logL, fx2$AIC, fx2$BIC),
    c(fxn$info_criteria["lnL"], fxn$info_criteria["AIC"], fxn$info_criteria["BIC"]), 1.5,
    note = "Ambos son EM con inicios aleatorios sobre las puntuaciones PLS; convergen a óptimos locales vecinos y la diferencia depende de la semilla (0,06 a 0,9 unidades de log-verosimilitud en las pruebas). Tolerancia 1,5.")
chk("FX2", "FIMIX K=2: tamaño de los segmentos (ordenado) vs seminrExtras", sort(P$fimix$segments$n), sort(as.numeric(fxn$segment_sizes)), 3)
chk("FX3", "FIMIX K=2: entropía normalizada vs seminrExtras", fx2$EN, fxn$info_criteria["EN"], 0.02)

res <- do.call(rbind, rows)
print(res[, c("id","quantity","max_diff","tolerance","result")], row.names = FALSE, right = FALSE)
write.csv(res, file.path(here, "resultados_validacion.csv"), row.names = FALSE)
cat(sprintf("\n%d PASS, %d FAIL\n", sum(res$result == "PASS"), sum(res$result == "FAIL")))
cat("Versiones:", paste(c("seminr","cSEM","NCA","seminrExtras"), sapply(c("seminr","cSEM","NCA","seminrExtras"), function(p) as.character(packageVersion(p))), collapse = ", "), "\n")
quit(status = if (any(res$result == "FAIL")) 1 else 0)

# NCA robustness checks that need the R package NCA (SCoRe item 36): alternative ceiling line and with/without outliers.
# Input: a data frame with the 0-100 construct scores used by the local engine. Output: a list for jsonlite.
mediapls_nca_robustness <- function(data, outcome, conditions, perms, seed, progress = NULL) {
  verdict <- function(d, p) isTRUE(d >= 0.10 && p < 0.05)
  quiet <- function(expr) { out <- NULL; utils::capture.output(out <- suppressMessages(suppressWarnings(expr))); out }
  total <- length(conditions)
  rows <- lapply(seq_along(conditions), function(i) {
    cn <- conditions[[i]]
    report <- function(stage, done = i - 1L) {
      if (is.function(progress)) progress(stage, done, total)
    }
    finish <- function() report("Robustez NCA en R · condiciones procesadas", i)
    report(paste0("CE-FDH y CR-FDH en la condición ", i, "/", total,
                  " (", perms, " permutaciones solicitadas)"))
    set.seed(seed)
    both <- quiet(NCA::nca_analysis(data, cn, outcome, ceilings = c("ce_fdh", "cr_fdh"), test.rep = perms))
    pick <- function(ceiling, param) as.numeric(NCA::nca_extract(both, cn, ceiling, param))
    d_ce <- pick("ce_fdh", "Effect size"); p_ce <- pick("ce_fdh", "p-value")
    d_cr <- pick("cr_fdh", "Effect size"); p_cr <- pick("cr_fdh", "p-value")
    out <- list(construct = cn, d_ce_fdh = d_ce, p_ce_fdh = p_ce, d_cr_fdh = d_cr, p_cr_fdh = p_cr,
                c1_ceiling_alternativo = verdict(d_cr, p_cr), veredicto_ce_fdh = verdict(d_ce, p_ce))
    # Tres estados (auditoría 2026-12-11, PLS-06): «sin atípicos» (nca_outliers devuelve NULL), «con exclusión» y «fallo».
    # Un fallo de la detección no se confunde con la ausencia de atípicos: c5 queda sin evaluar (NA) y se conserva el motivo.
    report(paste0("Buscando casos atípicos en la condición ", i, "/", total))
    o <- tryCatch(list(ok = TRUE, v = suppressMessages(NCA::nca_outliers(data, cn, outcome, ceiling = "ce_fdh"))),
                  error = function(e) list(ok = FALSE, msg = conditionMessage(e)))
    if (o$ok && (isFALSE(o$v) || (!is.null(o$v) && !is.data.frame(o$v))))
      o <- list(ok = FALSE, msg = "nca_outliers no devolvió una tabla de atípicos")
    if (!o$ok) {
      out$atipicos_estado <- "No evaluable (fallo de la detección)"; out$atipicos_error <- o$msg
      out$n_atipicos <- NA_integer_; out$d_sin_atipicos <- NA_real_; out$p_sin_atipicos <- NA_real_
      out$c5_sin_atipicos <- NA; out$ids_atipicos <- ""
      finish()
      return(out)
    }
    o <- o$v
    ids <- if (is.null(o)) character(0) else as.character(o$outliers[o$ceiling == "X"])
    out$n_atipicos <- length(ids)
    out$atipicos_estado <- if (length(ids) > 0) "Ejecutado con exclusión" else "Ejecutado sin atípicos"
    if (length(ids) > 0) {
      report(paste0("Repitiendo CE-FDH sin atípicos · condición ", i, "/", total))
      keep <- !(rownames(data) %in% ids)
      set.seed(seed)
      m2 <- quiet(NCA::nca_analysis(data[keep, c(cn, outcome)], cn, outcome, ceilings = "ce_fdh", test.rep = perms))
      d2 <- as.numeric(NCA::nca_extract(m2, cn, "ce_fdh", "Effect size")); p2 <- as.numeric(NCA::nca_extract(m2, cn, "ce_fdh", "p-value"))
      out$d_sin_atipicos <- d2; out$p_sin_atipicos <- p2; out$c5_sin_atipicos <- verdict(d2, p2)
      out$ids_atipicos <- paste(ids, collapse = " ")
    } else {
      out$d_sin_atipicos <- d_ce; out$p_sin_atipicos <- p_ce; out$c5_sin_atipicos <- verdict(d_ce, p_ce)
      out$ids_atipicos <- ""
    }
    finish()
    out
  })
  list(version = as.character(utils::packageVersion("NCA")), R=R.version.string, rows = rows, perms = perms, seed = seed)
}

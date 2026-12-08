# NCA robustness checks that need the R package NCA (SCoRe item 36): alternative ceiling line and with/without outliers.
# Input: a data frame with the 0-100 construct scores used by the local engine. Output: a list for jsonlite.
mediapls_nca_robustness <- function(data, outcome, conditions, perms, seed) {
  verdict <- function(d, p) isTRUE(d >= 0.10 && p < 0.05)
  quiet <- function(expr) { out <- NULL; utils::capture.output(out <- suppressMessages(suppressWarnings(expr))); out }
  rows <- lapply(conditions, function(cn) {
    set.seed(seed)
    both <- quiet(NCA::nca_analysis(data, cn, outcome, ceilings = c("ce_fdh", "cr_fdh"), test.rep = perms))
    pick <- function(ceiling, param) as.numeric(NCA::nca_extract(both, cn, ceiling, param))
    d_ce <- pick("ce_fdh", "Effect size"); p_ce <- pick("ce_fdh", "p-value")
    d_cr <- pick("cr_fdh", "Effect size"); p_cr <- pick("cr_fdh", "p-value")
    out <- list(construct = cn, d_ce_fdh = d_ce, p_ce_fdh = p_ce, d_cr_fdh = d_cr, p_cr_fdh = p_cr,
                c1_ceiling_alternativo = verdict(d_cr, p_cr), veredicto_ce_fdh = verdict(d_ce, p_ce))
    o <- tryCatch(suppressMessages(NCA::nca_outliers(data, cn, outcome, ceiling = "ce_fdh")), error = function(e) NULL)
    ids <- if (is.null(o)) character(0) else as.character(o$outliers[o$ceiling == "X"])
    out$n_atipicos <- length(ids)
    if (length(ids) > 0) {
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
    out
  })
  list(version = as.character(utils::packageVersion("NCA")), rows = rows, perms = perms, seed = seed)
}

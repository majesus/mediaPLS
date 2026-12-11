source("assets/advanced.R")
suppressPackageStartupMessages(library(seminr))

# Recover a positive interaction and reproduce the three conditional slopes.
set.seed(202611)
n <- 400
x <- rnorm(n)
w <- rnorm(n)
y <- .45*x + .25*w + .55*x*w + rnorm(n,sd=.55)
items <- function(s) lapply(1:3,function(i) s+rnorm(n,sd=.3))
d <- as.data.frame(setNames(c(items(x),items(w),items(y)),paste0("I",1:9)))
mm <- constructs(composite("X",c("I1","I2","I3")),composite("W",c("I4","I5","I6")),
  composite("Y",c("I7","I8","I9")),interaction_term("X","W",method=two_stage))
sm <- relationships(paths(c("X","W","X*W"),"Y"))
moderation <- mediapls_fit_moderation(d,mm,sm,"X","W","Y",200,21)
stopifnot(moderation$beta>.3, moderation$ci[1]>0, nrow(moderation$lines)==9,
          all(diff(moderation$slopes$slope)>0),
          isTRUE(all.equal(diff(moderation$slopes$slope),rep(moderation$beta,2))))
print(moderation$slopes)
serial <- mediapls_fit_moderation(d,mm,sm,"X","W","Y",30,21,serial=TRUE)
stopifnot(serial$usable>=27,serial$ci[1]>0,nrow(serial$bootstrap)==3)

# Single-item composites ensure the measurement definition is identical.
set.seed(42)
group <- rep(c(1,2),each=200)
x <- rnorm(400)
y <- ifelse(group==1,.15,.8)*x+rnorm(400,sd=.5)
data <- data.frame(I1=x,I2=y,GROUP=group)
mmg <- constructs(composite("X","I1"),composite("Y","I2"))
smg <- relationships(paths("X","Y"))
fit <- mediapls_fit_groups(data,mmg,smg,list(c("X","Y")),199,123)
stopifnot(fit$configural,fit$compositional,fit$n_a==200,fit$n_b==200,
          fit$mga$beta_b>fit$mga$beta_a,abs(fit$mga$delta)>.25,fit$mga$p_holm<.05)
print(fit$micom)
print(fit$mga)

# Auditoría 2026-12-11, PLS-05: con PLSc, un ajuste OBSERVADO inadmisible bloquea la comparación de trayectorias aunque MICOM
# se cumpla. Inyección de fallo: la captura del ajuste observado del grupo A (2.ª llamada: conjunto, A, B, permutaciones) se marca
# como inadmisible; las permutaciones siguen siendo válidas.
orig_capture <- mediapls_capture
n_cap <- 0
mediapls_capture <- function(expr) { n_cap <<- n_cap + 1; out <- orig_capture(expr); if (n_cap == 2) out$inadmissible <- TRUE; out }
blocked <- mediapls_fit_groups(data,mmg,smg,list(c("X","Y")),199,123,plsc=TRUE)
mediapls_capture <- orig_capture
stopifnot(blocked$compositional, is.null(blocked$mga), grepl("inadmisible en el grupo A", blocked$mga_blocked),
          isFALSE(blocked$observed_admissible$a), isTRUE(blocked$observed_admissible$b), blocked$mga_valid == 199)
unblocked <- mediapls_fit_groups(data,mmg,smg,list(c("X","Y")),199,123,plsc=TRUE)
stopifnot(is.null(unblocked$mga_blocked), nrow(unblocked$mga) == 1)

# PLS-06: un fallo de NCA::nca_outliers no se convierte en «0 atípicos»; queda «no evaluable» con su motivo.
if (requireNamespace("NCA", quietly = TRUE)) {
  source("assets/robustness.R")
  set.seed(9); xr <- runif(60, 0, 100); yr <- pmin(runif(60, 0, 100), xr + 20)
  dr <- data.frame(C1 = xr, C3 = yr)
  reference <- mediapls_nca_robustness(dr, "C3", "C1", 20, 1)
  stages <- list()
  progress <- function(stage, done, total) {
    stages[[length(stages) + 1L]] <<- list(stage = stage, done = done, total = total)
  }
  tracked <- mediapls_nca_robustness(dr, "C3", "C1", 20, 1, progress = progress)
  stopifnot(identical(reference, tracked),
            grepl("CE-FDH y CR-FDH", stages[[1]]$stage, fixed = TRUE),
            stages[[1]]$done == 0L,
            all(vapply(stages, function(e) e$total == 1L, logical(1))),
            tail(stages, 1L)[[1]]$done == 1L)
  ok <- tracked$rows[[1]]
  stopifnot(ok$atipicos_estado %in% c("Ejecutado sin atípicos", "Ejecutado con exclusión"), is.logical(ok$c5_sin_atipicos), !is.na(ok$c5_sin_atipicos))
  orig_out <- NCA::nca_outliers
  assignInNamespace("nca_outliers", function(...) stop("fallo inyectado"), "NCA")
  bad <- tryCatch(mediapls_nca_robustness(dr, "C3", "C1", 20, 1)$rows[[1]], finally = assignInNamespace("nca_outliers", orig_out, "NCA"))
  stopifnot(grepl("^No evaluable", bad$atipicos_estado), bad$atipicos_error == "fallo inyectado", is.na(bad$n_atipicos),
            is.na(bad$c5_sin_atipicos), is.na(bad$d_sin_atipicos), is.logical(bad$c1_ceiling_alternativo))
  message("PASS: NCA robustness distinguishes outlier-detection failure from no outliers")
}
message("PASS: SEMinR moderation, simple slopes, SEMinR MICOM and direct MGA (observed PLSc inadmissibility blocks MGA)")

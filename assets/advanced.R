# Analyses run on their own data/model objects, independently of estimation and NCA.
# Older SEMinR builds start a socket cluster even with cores=1. WebR needs
# in-process resampling. Every replicate still uses SEMinR's full two-stage fit.
mediapls_progress <- function(stage, done=NULL, total=NULL) invisible(NULL)

# Captura los avisos de una expresion. SEMinR 2.6.0 avisa cuando una solucion PLSc es
# inadmisible (rho_A fuera de (0,1] o carga estandarizada > 1).
mediapls_capture <- function(expr) {
  w <- character()
  value <- withCallingHandlers(expr, warning=function(e) {
    w <<- c(w, conditionMessage(e)); invokeRestart("muffleWarning") })
  # SEMinR < 2.6.0 no avisa: la inadmisibilidad tambien se detecta por cargas estandarizadas > 1 (sin el seudoindicador del termino de interaccion, que no es un indicador).
  loads <- tryCatch({ L <- value$outer_loadings; abs(unlist(L[!grepl("_intxn$", rownames(L)), , drop=FALSE])) }, error=function(e) numeric())
  list(value=value, warnings=unique(w),
       inadmissible=any(grepl("inadmissible", w, ignore.case=TRUE)) || any(is.finite(loads) & loads > 1 + 1e-8))
}

mediapls_serial_moderation <- function(data, mm, sm, reference, x, w, y, reps, seed, plsc=FALSE) {
  term <- paste(x,w,sep="*")
  ids <- c(x,w,term)
  set.seed(seed)
  one <- function(i) {
    value <- tryCatch({
      sampled <- data[sample.int(nrow(data),replace=TRUE),,drop=FALSE]
      cap <- mediapls_capture(suppressMessages(seminr::estimate_pls(sampled,measurement_model=mm,structural_model=sm)))
      if(plsc && cap$inadmissible) stop("Solucion PLSc inadmisible")
      fit <- cap$value
      orientation <- vapply(c(x,w,y),function(id) {
        a <- reference$outer_loadings[,id]
        b <- fit$outer_loadings[rownames(reference$outer_loadings),id]
        s <- sum(a*b,na.rm=TRUE)
        if(!is.finite(s)||abs(s)<1e-8) stop("Orientación indeterminada")
        sign(s)
      },numeric(1))
      unname(fit$path_coef[ids,y]*orientation[y]*c(orientation[c(x,w)],orientation[x]*orientation[w]))
    },error=function(e) rep(NA_real_,3))
    if(i %% max(1L,ceiling(reps/20)) == 0L || i==reps)
      mediapls_progress("Bootstrap de la interacción", i, reps)
    value
  }
  matrix(vapply(seq_len(reps),one,numeric(3)),nrow=3,dimnames=list(ids,NULL))
}

mediapls_fit_moderation <- function(data, mm, sm, x, w, y, reps, seed,
  serial=utils::packageVersion("seminr")<"2.6.0", plsc=FALSE) {
  term <- paste(x, w, sep="*")
  mediapls_progress("Ajustando el modelo de interacción con SEMinR")
  cap <- mediapls_capture(seminr::estimate_pls(data, measurement_model=mm, structural_model=sm))
  model <- cap$value
  ids <- c(x, w, term)
  beta <- model$path_coef[ids, y]
  if (!all(is.finite(beta))) stop("Coeficientes de moderación no estimables.")
  if(serial) {
    mediapls_progress("Bootstrap de la interacción", 0L, reps)
    sampled <- mediapls_serial_moderation(data,mm,sm,model,x,w,y,reps,seed,plsc)
    estimates <- NULL
  } else {
    mediapls_progress(paste("Bootstrap de la interacción ·",reps,"remuestras"))
    set.seed(seed)
    # Con PLSc, si casi todas las remuestras son inadmisibles SEMinR no devuelve estadisticos.
    got <- tryCatch({
      boot <- suppressMessages(seminr::bootstrap_model(model, nboot=reps, cores=1, seed=seed))
      est <- summary(boot, alpha=.05)$bootstrapped_paths
      list(sampled=matrix(boot$boot_paths[ids,y,,drop=FALSE],nrow=3,dimnames=list(ids,NULL)),
           estimates=data.frame(path=rownames(est),est,check.names=FALSE,row.names=NULL))
    }, error=function(e) NULL)
    if(is.null(got)) {
      if(!plsc) stop("El bootstrap de la interaccion no pudo estimarse.")
      sampled <- matrix(NA_real_,nrow=3,ncol=reps,dimnames=list(ids,NULL)); estimates <- NULL
    } else {sampled <- got$sampled; estimates <- got$estimates}
  }
  mediapls_progress("Calculando pendientes simples e intervalos")
  # Match SEMinR's slope_analysis convention for the standardized two-stage terms.
  levels <- c(-1, 0, 1)
  slopes <- data.frame(moderator=levels, slope=unname(beta[x]+beta[term]*levels))
  lines <- do.call(rbind, lapply(levels, function(m) {
    px <- c(-1, 0, 1)
    data.frame(moderator=m, x=px, y=unname(beta[w]*m+(beta[x]+beta[term]*m)*px))
  }))
  keep <- colSums(is.finite(sampled))==length(ids)
  usable <- sum(keep)
  interaction_ci <- c(NA_real_,NA_real_)
  if (usable>=ceiling(if(plsc) .8*reps else .9*reps)) {
    product <- sampled[term,keep]
    interaction_ci <- unname(quantile(product,c(.025,.975)))
    intervals <- vapply(levels,function(m)
      quantile(sampled[x,keep]+m*product,c(.025,.975),names=FALSE), numeric(2))
    slopes$lower <- intervals[1,]
    slopes$upper <- intervals[2,]
    if(serial) {
      bounds <- apply(sampled[,keep,drop=FALSE],1,quantile,probs=c(.025,.975),names=FALSE)
      estimates <- data.frame(path=paste(ids,"->",y),beta=unname(beta),lower=bounds[1,],upper=bounds[2,])
    }
  }
  list(version=as.character(utils::packageVersion("seminr")), R=R.version.string, term=term,
    n=nrow(data), reps=reps, usable=usable, seed=seed, beta=unname(beta[term]),
    ci=interaction_ci, slopes=slopes, lines=lines,
    estimator=if(plsc) "plsc" else "pls", admissible=!(plsc && cap$inadmissible), warnings=cap$warnings,
    bootstrap_method=if(serial) "Remuestreo secuencial con reestimación en SEMinR" else "bootstrap_model de SEMinR",
    bootstrap=estimates)
}

# Multigrupo con SEMinR (sin cSEM ni lavaan, que no estan completos en WebR).
# MICOM (Henseler et al., 2016): pasos 2 y 3 sobre compuestos; comparacion de trayectorias por permutacion
# (Chin y Dibbern, 2010; estadistico = diferencia de coeficientes, p = (#|perm| >= |obs| + 1) / (validas + 1)) con ajuste de Holm.
# Con PLSc solo la comparacion de trayectorias usa la estimacion corregida; MICOM usa los pesos (identicos en PLS y PLSc).
mediapls_fit_groups <- function(data, mm, sm, edges, reps, seed, plsc=FALSE) {
  g <- data$GROUP; X <- data[setdiff(names(data), "GROUP")]
  if (any(table(g) < 12)) stop("Se necesitan al menos 12 casos completos por grupo para ejecutar este módulo.")
  if (any(vapply(split(X, g), function(d) any(vapply(d, function(v) length(unique(v)) < 2, logical(1))), logical(1))))
    stop("Hay un indicador constante en al menos un grupo.")
  est <- function(d) mediapls_capture(suppressMessages(seminr::estimate_pls(d, measurement_model=mm, structural_model=sm)))
  mediapls_progress("Ajustando el modelo por grupos")
  pooled <- est(X)$value
  mmM <- pooled$mmMatrix
  cons <- unique(mmM[, "construct"])
  inds <- lapply(cons, function(c) mmM[mmM[, "construct"] == c, "measurement"]); names(inds) <- cons
  multi <- cons[vapply(inds, length, integer(1)) > 1]
  wp <- lapply(cons, function(c) pooled$outer_weights[inds[[c]], c]); names(wp) <- cons
  Z <- lapply(cons, function(c) scale(as.matrix(X[, inds[[c]], drop=FALSE]))); names(Z) <- cons
  # Signo: cada grupo se orienta como el ajuste conjunto (la indeterminacion de signo no debe afectar a las comparaciones).
  fit_group <- function(rows) {
    cap <- est(X[rows, , drop=FALSE]); f <- cap$value
    s <- vapply(cons, function(c) { w <- f$outer_weights[inds[[c]], c]; v <- sum(w * wp[[c]]); if (is.finite(v) && v != 0) sign(v) else 1 }, numeric(1))
    list(w=lapply(cons, function(c) f$outer_weights[inds[[c]], c] * s[[c]]) |> stats::setNames(cons),
         beta=vapply(edges, function(e) f$path_coef[e[1], e[2]] * s[[e[1]]] * s[[e[2]]], numeric(1)) |> stats::setNames(NULL),
         bad=plsc && cap$inadmissible, warnings=cap$warnings)
  }
  micom_stat <- function(ga, gb) vapply(multi, function(c) suppressWarnings(stats::cor(Z[[c]] %*% ga$w[[c]], Z[[c]] %*% gb$w[[c]])), numeric(1))
  ia <- g == 1; ib <- g == 2
  obs <- list(a=fit_group(ia), b=fit_group(ib))
  c_obs <- micom_stat(obs$a, obs$b)
  set.seed(seed)
  # Pasos 2 y comparacion de trayectorias comparten las permutaciones (cada una reestima ambos grupos).
  c_perm <- matrix(NA_real_, nrow=length(multi), ncol=reps, dimnames=list(multi, NULL))
  d_perm <- matrix(NA_real_, nrow=length(edges), ncol=reps)
  ok_path <- logical(reps); ok_micom <- logical(reps)
  step <- max(1L, ceiling(reps / 20))
  for (r in seq_len(reps)) {
    sh <- sample(g)
    res <- tryCatch({ a <- fit_group(sh == 1); b <- fit_group(sh == 2); list(a=a, b=b) }, error=function(e) NULL)
    if (!is.null(res)) {
      cm <- micom_stat(res$a, res$b)
      if (all(is.finite(cm))) { c_perm[, r] <- cm; ok_micom[r] <- TRUE }
      dd <- res$a$beta - res$b$beta
      if (all(is.finite(dd)) && !res$a$bad && !res$b$bad) { d_perm[, r] <- dd; ok_path[r] <- TRUE }
    }
    if (r %% step == 0 || r == reps) mediapls_progress("Permutaciones de MICOM y de trayectorias", r, reps)
  }
  # p de permutación (b + 1)/(B + 1) con B permutaciones válidas (Phipson y Smyth, 2010): nunca 0 (auditoría post-PR #43, 02).
  perm_p <- function(b, B) if (B > 0) (b + 1) / (B + 1) else NA_real_
  p2 <- vapply(multi, function(c) perm_p(sum(c_perm[c, ok_micom] <= c_obs[[c]]), sum(ok_micom)), numeric(1))
  # Paso 3: medias y varianzas de las puntuaciones del ajuste conjunto (varianza unitaria en la muestra conjunta).
  sc <- lapply(cons, function(c) { v <- as.numeric(Z[[c]] %*% wp[[c]]); (v - mean(v)) / stats::sd(v) }); names(sc) <- cons
  # Hallazgo 03: el log del cociente solo se define con ambas varianzas positivas y finitas; en otro caso NA (no 0 ni ±Inf).
  lv <- function(va, vb) if (is.finite(va) && is.finite(vb) && va > 1e-12 && vb > 1e-12) log(va / vb) else NA_real_  # varianza conjunta = 1
  mv <- function(lbl) vapply(cons, function(c) c(stats::setNames(mean(sc[[c]][lbl == 1]) - mean(sc[[c]][lbl == 2]), "m"),
    v=lv(stats::var(sc[[c]][lbl == 1]), stats::var(sc[[c]][lbl == 2]))), numeric(2))
  o3 <- mv(g)
  m3 <- array(NA_real_, c(2, length(cons), reps))
  for (r in seq_len(reps)) m3[, , r] <- mv(sample(g))
  p3 <- function(k) vapply(seq_along(cons), function(j) {
    x <- m3[k, j, ]; ok <- is.finite(x)
    # Observado indefinido o menos del 90 % de permutaciones definidas: contraste no evaluable (NA), nunca «superado».
    if (!is.finite(o3[k, j]) || sum(ok) < ceiling(.9 * reps)) return(NA_real_)
    perm_p(sum(abs(x[ok]) >= abs(o3[k, j])), sum(ok))
  }, numeric(1))
  var_valid <- vapply(seq_along(cons), function(j) sum(is.finite(m3[2, j, ])), numeric(1))
  micom <- data.frame(construct=cons, correlation=NA_real_, p_compositional=NA_real_, dif_media=o3[1, ], p_mean=p3(1), dif_logvar=o3[2, ], p_variance=p3(2),
    perm_varianza_validas=var_valid, row.names=NULL)
  micom$correlation[match(multi, cons)] <- unname(c_obs); micom$p_compositional[match(multi, cons)] <- unname(p2)
  valid2 <- sum(ok_micom)
  passed <- valid2 >= ceiling(.9 * reps) && all(is.finite(p2) & p2 >= .05)
  full <- passed && all(is.finite(micom$p_mean) & micom$p_mean >= .05) && all(is.finite(micom$p_variance) & micom$p_variance >= .05)
  result <- list(version=as.character(utils::packageVersion("seminr")), R=R.version.string, reps=reps, seed=seed, n_a=sum(ia), n_b=sum(ib),
    estimator=if (plsc) "plsc" else "pls", configural=TRUE, compositional=passed, full=full, valid=valid2, micom=micom,
    observed_admissible=list(a=!isTRUE(obs$a$bad), b=!isTRUE(obs$b$bad)), observed_warnings=unique(c(obs$a$warnings, obs$b$warnings)))
  if (passed) {
    valid <- sum(ok_path); result$mga_valid <- valid
    # Auditoría 2026-12-11 (PLS-05): los ajustes OBSERVADOS deben ser admisibles y dar coeficientes finitos; si no, no hay
    # contraste de trayectorias (la invariancia composicional no vuelve admisible el coeficiente observado). MICOM se conserva.
    bad_obs <- c(if (isTRUE(obs$a$bad)) "A", if (isTRUE(obs$b$bad)) "B")
    nonfinite <- c(if (!all(is.finite(obs$a$beta))) "A", if (!all(is.finite(obs$b$beta))) "B")
    if (length(bad_obs) || length(nonfinite)) {
      result$mga_blocked <- paste0("Comparación de trayectorias bloqueada: ",
        paste(c(if (length(bad_obs)) paste0("solución PLSc inadmisible en el grupo ", paste(bad_obs, collapse = " y ")),
                if (length(nonfinite)) paste0("coeficientes no finitos en el grupo ", paste(nonfinite, collapse = " y "))), collapse = "; "), ".")
    } else if (valid >= ceiling(if (plsc) .8 * reps else .9 * reps)) {
      dobs <- obs$a$beta - obs$b$beta
      pv <- vapply(seq_along(edges), function(k) (sum(abs(d_perm[k, ok_path]) >= abs(dobs[k])) + 1) / (valid + 1), numeric(1))
      result$mga <- data.frame(path=vapply(edges, function(e) paste(e[2], "~", e[1]), ""), beta_a=obs$a$beta, beta_b=obs$b$beta,
        delta=dobs, p_holm=stats::p.adjust(pv, "holm"))
    }
  }
  result
}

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
  list(version=as.character(utils::packageVersion("seminr")), term=term,
    n=nrow(data), reps=reps, usable=usable, seed=seed, beta=unname(beta[term]),
    ci=interaction_ci, slopes=slopes, lines=lines,
    estimator=if(plsc) "plsc" else "pls", admissible=!(plsc && cap$inadmissible), warnings=cap$warnings,
    bootstrap_method=if(serial) "Remuestreo secuencial con reestimación en SEMinR" else "bootstrap_model de SEMinR",
    bootstrap=estimates)
}

mediapls_fit_groups <- function(data, model, structural, modes, reps, seed, plsc=FALSE) {
  groups <- split(data[setdiff(names(data),"GROUP")],factor(data$GROUP,levels=c(1,2),labels=c("A","B")))
  if (any(lengths(lapply(groups,rownames))<12)) stop("Se necesitan al menos 12 casos completos por grupo para ejecutar este módulo.")
  for (g in groups) {
    if (any(vapply(g,function(v) length(unique(v))<2,logical(1)))) stop("Hay un indicador constante en al menos un grupo.")
  }
  mediapls_progress("Ajustando el modelo por grupos")
  estimate <- function(disattenuate) cSEM::csem(.data=groups, .model=model, .approach_weights="PLS-PM",
    .PLS_modes=modes, .PLS_weight_scheme_inner="path", .disattenuate=disattenuate,
    .iter_max=300, .tolerance=1e-7)
  # MICOM (Henseler et al., 2016) se define sobre compuestos: se evalua siempre con las
  # puntuaciones PLS sin correccion. Con PLSc solo la comparacion de trayectorias usa la
  # estimacion corregida. (Con PLSc las permutaciones de MICOM resultaron inadmisibles
  # con frecuencia y su descarte selectivo sesga el valor p.)
  fit_micom <- estimate(FALSE)
  fit <- if (plsc) estimate(TRUE) else fit_micom
  if (!all(unlist(cSEM::verify(fit))==0)) stop(if(plsc) "El ajuste PLSc de al menos un grupo es inadmisible (fiabilidad compuesta rho_A fuera de (0, 1], cargas > 1 o matriz no definida positiva); no se compara." else "El ajuste de al menos un grupo presenta una solución inadmisible.")
  mediapls_progress(paste("Evaluando invariancia MICOM ·",reps,"permutaciones"))
  invariance <- cSEM::testMICOM(fit_micom,.R=reps,.seed=seed,
    .approach_p_adjust="none",.handle_inadmissibles="drop",.verbose=FALSE)
  one <- function(x) if (length(x)==1) x[[1]] else stop("Resultado de grupos inesperado.")
  extract <- function(p) one(p[["none"]])
  p2 <- extract(invariance$Step2$P_value)
  ids <- names(modes)
  groups_table <- data.frame(construct=ids, correlation=unname(one(invariance$Step2$Test_statistic)[ids]),
    p_compositional=unname(p2[ids]), p_mean=unname(extract(invariance$Step3$Mean$P_value)[ids]),
    p_variance=unname(extract(invariance$Step3$Var$P_value)[ids]))
  enough <- length(invariance$Step2$Bootstrap_values)>=ceiling(.9*reps)
  passed <- enough && all(is.finite(p2[ids]) & p2[ids]>.05)
  full <- passed && all(is.finite(groups_table$p_mean) & groups_table$p_mean>.05 &
    is.finite(groups_table$p_variance) & groups_table$p_variance>.05)
  result <- list(version=as.character(utils::packageVersion("cSEM")), reps=reps,seed=seed,
    n_a=nrow(groups$A),n_b=nrow(groups$B), estimator=if(plsc) "plsc" else "pls", configural=TRUE, compositional=passed,
    full=full, valid=length(invariance$Step2$Bootstrap_values), micom=groups_table)
  if (passed) {
    mediapls_progress(paste("Comparando trayectorias ·",reps,"permutaciones"))
    comparison <- cSEM::testMGD(fit,.approach_mgd="Chin",.parameters_to_compare=structural,
      .approach_p_adjust="holm",.R_permutation=reps,.seed=seed,
      .handle_inadmissibles="drop",.eval_plan="sequential",.verbose=FALSE)
    p <- one(comparison$Chin$P_value$holm)
    delta <- one(comparison$Chin$Test_statistic)
    null <- one(comparison$Information$Information_permutation$Permutation_values$Chin)
    result$mga_valid <- ncol(null)
    if (result$mga_valid>=ceiling(if(plsc) .8*reps else .9*reps)) {
      terms <- names(delta)
      ends <- strsplit(terms,"~",fixed=TRUE)
      coefficient <- function(group, edge) {
        matrix <- fit[[group]]$Estimates$Path_estimates
        matrix[trimws(edge[1]),trimws(edge[2])]
      }
      result$mga <- data.frame(path=terms,
        beta_a=vapply(ends,function(edge) coefficient("A",edge),numeric(1)),
        beta_b=vapply(ends,function(edge) coefficient("B",edge),numeric(1)),
        delta=unname(delta), p_holm=unname(p[terms]))
    }
  }
  result
}

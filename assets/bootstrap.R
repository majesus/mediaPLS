# SEMinR 2.4.2 creates a socket cluster even with cores=1. Use the same
# replicate function and summary in one process when running in WebR.
mediapls_browser_bootstrap <- function(seminr_model, nboot, cores, seed) {
  bootstrap <- seminr::bootstrap_model
  source <- paste(deparse(body(bootstrap)), collapse=" ")
  if (!grepl("parallel::parSapply", source, fixed=TRUE))
    stop("Esta versión de SEMinR no admite el adaptador de bootstrap del navegador.")

  serial_apply <- function(cl, X, FUN, ...) {
    total <- length(X)
    step <- max(1L, ceiling(total/20))
    report <- function(done) {
      # The package captures standard output around parSapply.
      cat("@@mediaPLS:Bootstrap del modelo|",done,"|",total,"\n",sep="",file=stderr())
      flush.console()
    }
    report(0L)
    results <- lapply(seq_along(X), function(i) {
      result <- suppressMessages(FUN(X[[i]], ...))
      if (i %% step == 0L || i == total) report(i)
      result
    })
    do.call(cbind, results)
  }
  serial <- list(makeCluster=function(...) TRUE, clusterExport=function(...) invisible(NULL),
                 parSapply=serial_apply, stopCluster=function(...) invisible(NULL))
  scope <- new.env(parent=environment(bootstrap))
  scope[["::"]] <- function(pkg, name) {
    package <- as.character(substitute(pkg))
    symbol <- as.character(substitute(name))
    if (package=="parallel") {
      if (is.null(serial[[symbol]])) stop(paste("Operación de bootstrap desconocida",symbol))
      return(serial[[symbol]])
    }
    getExportedValue(package, symbol)
  }
  environment(bootstrap) <- scope
  fit <- bootstrap(seminr_model=seminr_model,nboot=nboot,cores=cores,seed=seed)
  if (!inherits(fit,"boot_seminr_model")) stop("SEMinR no pudo completar el bootstrap del modelo.")
  fit
}

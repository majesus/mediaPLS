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
message("PASS: SEMinR moderation, simple slopes, SEMinR MICOM and direct MGA")

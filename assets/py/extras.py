"""Additional analyses for mediaPLS: IPMA, PLSpredict, specific indirect effects,
moderated mediation, CVPAT, FIMIX-PLS and MICOM.

Every function takes a pandas DataFrame, a ``plspm_fallback.ModelSpec`` and returns
JSON-serialisable records plus a ``lectura`` list of plain-language messages (Spanish).
Only reflective (Mode A) and single-item constructs are supported, as in the local engine.
"""
import math
import numpy as np
import pandas as pd
import plspm_fallback as pls

# ---------------------------------------------------------------- statistics helpers

def _betacf(a, b, x):
    tiny = 1e-300
    qab, qap, qam = a + b, a + 1.0, a - 1.0
    c, d = 1.0, 1.0 - qab * x / qap
    d = 1.0 / (d if abs(d) > tiny else tiny)
    h = d
    for m in range(1, 300):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d; d = d if abs(d) > tiny else tiny
        c = 1.0 + aa / c; c = c if abs(c) > tiny else tiny
        d = 1.0 / d; h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d; d = d if abs(d) > tiny else tiny
        c = 1.0 + aa / c; c = c if abs(c) > tiny else tiny
        d = 1.0 / d; delta = d * c; h *= delta
        if abs(delta - 1.0) < 1e-12:
            break
    return h


def _betainc(a, b, x):
    if x <= 0: return 0.0
    if x >= 1: return 1.0
    lbeta = math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b)
    front = math.exp(lbeta + a * math.log(x) + b * math.log1p(-x))
    if x < (a + 1.0) / (a + b + 2.0):
        return front * _betacf(a, b, x) / a
    return 1.0 - front * _betacf(b, a, 1.0 - x) / b


def t_cdf(t, df):
    """Student t cumulative distribution function."""
    x = df / (df + t * t)
    tail = 0.5 * _betainc(df / 2.0, 0.5, x)
    return 1.0 - tail if t > 0 else tail


def p_two_sided(t, df):
    return float(2 * (1 - t_cdf(abs(t), df))) if math.isfinite(t) else 0.0


def _sig(lo, hi):
    return bool(lo > 0 or hi < 0)

# ---------------------------------------------------------------- bootstrap core

def _es(x, d=3):
    """Number with Spanish decimal comma for the plain-language texts (lectura)."""
    try:
        x = float(x)
    except (TypeError, ValueError):
        return str(x)
    return f"{x:.{d}f}".replace(".", ",") if math.isfinite(x) else "—"


def _ep(p):
    """p value for the plain-language texts: '< 0,001' below 0.001, three decimals otherwise."""
    try:
        p = float(p)
    except (TypeError, ValueError):
        return str(p)
    return "< 0,001" if math.isfinite(p) and p < .001 else ("= " + _es(p, 3))


def fit_base(data, spec, what="El ajuste PLS-PM de base"):
    """Ajuste PLS-PM con control de convergencia (auditoría 2026-12-12, hallazgo 01). Ningún análisis adicional se calcula
    sobre puntuaciones de un ajuste que agotó sus iteraciones: se detiene con el mismo criterio que la estimación principal."""
    fit = pls.fit_plspm(data, spec)
    info = fit["engine"]
    if not info["converged"]:
        raise ValueError(f"{what} no ha convergido tras {info['iterations']} iteraciones (tolerancia {info['tol']}). "
                         "No se calculan tablas, gráficos ni lecturas sobre sus puntuaciones. Revise los indicadores y vuelva al modelo.")
    return fit


def boot_fits(data, spec, nboot, seed, progress=None):
    """Bootstrap path coefficients with sign alignment of every composite to the base fit."""
    rng = np.random.default_rng(seed)
    base = fit_base(data, spec)
    n = len(data)
    out = []
    for b in range(nboot):
        if progress and b % max(1, nboot // 10) == 0:
            progress(f"Bootstrap · {b}/{nboot}")
        sample = data.iloc[rng.integers(0, n, size=n)].reset_index(drop=True)
        try:
            fit = pls.fit_plspm(sample, spec)
            if fit["engine"]["converged"]:
                paths = pls.aligned_paths(fit, base)
                if all(math.isfinite(value) for value in paths.values()):
                    out.append(paths)
        except (ValueError, RuntimeError, np.linalg.LinAlgError):
            continue
    return base, out


def all_paths(spec, x, y):
    """All directed paths x -> ... -> y of length >= 1 as lists of constructs."""
    nxt = {}
    for a, b in spec.paths:
        nxt.setdefault(a, []).append(b)
    found = []
    def walk(node, trail):
        if node == y:
            found.append(trail); return
        for m in nxt.get(node, []):
            if m not in trail:
                walk(m, trail + [m])
    walk(x, [x])
    return found


def _path_value(pc, trail):
    v = 1.0
    for a, b in zip(trail, trail[1:]):
        v *= pc.get(f"{a}->{b}", 0.0)
    return v

# ---------------------------------------------------------------- specific indirect effects

def specific_indirect(data, spec, nboot, seed, progress=None):
    base, fits = boot_fits(data, spec, nboot, seed, progress)
    minimum = pls.minimum_bootstrap_draws(nboot)
    if len(fits) < minimum:
        raise ValueError(f"Remuestras bootstrap válidas insuficientes: {len(fits)} de {nboot} ({minimum} requeridas).")
    names = list(spec.constructs)
    rows, totals = [], []
    for x in names:
        for y in names:
            if x == y: continue
            trails = [t for t in all_paths(spec, x, y) if len(t) >= 3]
            if not trails: continue
            for trail in trails + [None]:
                if trail is None:
                    if len(trails) < 2: continue
                    est = sum(_path_value(base["path_coefficients"], t) for t in trails)
                    draws = np.array([sum(_path_value(f, t) for t in trails) for f in fits])
                    label = "Total indirecto"
                else:
                    est = _path_value(base["path_coefficients"], trail)
                    draws = np.array([_path_value(f, trail) for f in fits])
                    label = " → ".join(trail)
                se = float(draws.std(ddof=1))
                tval = est / se if se > 0 else float("inf")
                lo, hi = (float(v) for v in np.quantile(draws, [.025, .975]))
                direct = base["path_coefficients"].get(f"{x}->{y}", 0.0)
                tot_ind = sum(_path_value(base["path_coefficients"], t) for t in trails)
                row = {"from": x, "to": y, "path": label, "beta": float(est), "direct": float(direct),
                       "total_effect": float(direct + tot_ind), "boot_se": se,
                       "t": float(tval), "p_value": p_two_sided(tval, len(fits) - 1),
                       "ci2.5": lo, "ci97.5": hi, "significativo": _sig(lo, hi)}
                (totals if trail is None else rows).append(row)
    lectura = []
    if not rows:
        lectura.append("El modelo no contiene cadenas de mediación (X → M → Y). Añada una trayectoria que conecte un constructo con otro a través de un mediador.")
    for r in rows + totals:
        nm = r["path"]
        if r["significativo"]:
            lectura.append(f"{nm}: el efecto indirecto ({_es(r['beta'])}) es distinto de cero: su intervalo de confianza al 95 % ({_es(r['ci2.5'])}; {_es(r['ci97.5'])}) no incluye el cero: hay evidencia de un efecto indirecto; el tipo de mediación depende además del efecto directo.")
        else:
            lectura.append(f"{nm}: el efecto indirecto ({_es(r['beta'])}) no se distingue de cero; el intervalo ({_es(r['ci2.5'])}; {_es(r['ci97.5'])}) incluye el cero.")
    return {"effects": rows + totals, "n_boot_valid": len(fits), "lectura": lectura[:12]}

# ---------------------------------------------------------------- IPMA

def _check_scale(data, spec, scale):
    """Declared indicator scale (min, max) must contain every observed value. No clipping: an incompatible scale stops the
    analysis before any 0-100 transformation (IPMA, BIPMA, theoretical NCA scope, robustness)."""
    lo, hi = float(scale[0]), float(scale[1])
    if not (math.isfinite(lo) and math.isfinite(hi)) or lo >= hi:
        raise ValueError("Escala declarada no válida: el mínimo (%g) debe ser menor que el máximo (%g)." % (lo, hi))
    problems, seen = [], set()
    for cfg in spec.constructs.values():
        for ind in cfg["indicators"]:
            if ind in seen:
                continue
            seen.add(ind)
            v = data[ind].astype(float).to_numpy()
            bad = np.where((v < lo - 1e-9) | (v > hi + 1e-9))[0]
            if len(bad):
                rows = ", ".join(str(int(i) + 1) for i in bad[:8]) + (" …" if len(bad) > 8 else "")
                problems.append("%s (rango observado %g a %g; %d fila(s) fuera de la escala: %s)" % (ind, np.nanmin(v), np.nanmax(v), len(bad), rows))
    if problems:
        raise ValueError("La escala declarada (%g a %g) no es compatible con los datos; no se recortan valores. Corrija la escala o los datos: " % (lo, hi)
                         + "; ".join(problems) + ". Las filas se cuentan en los datos analizados, tras excluir casos incompletos.")


def _scores100(data, spec, fit, scale=None):
    """Construct scores on a 0-100 scale (Ringle & Sarstedt, 2016): unstandardised weights rescaled to sum 1,
    indicators rescaled with the observed range or, if given, the declared scale (min, max)."""
    if scale is not None:
        _check_scale(data, spec, scale)
    out, neg = {}, []
    for c, cfg in spec.constructs.items():
        inds = cfg["indicators"]
        raw_w = np.array([fit["weights"][c][i] / fit["indicator_sds"][inds[i]] for i in range(len(inds))])
        if (raw_w < 0).any() and len(inds) > 1:
            neg.append(c)
        X = data[inds].astype(float).to_numpy()
        if scale is not None:
            lo, hi = np.full(X.shape[1], float(scale[0])), np.full(X.shape[1], float(scale[1]))
        else:
            lo, hi = X.min(axis=0), X.max(axis=0)
        span = np.where(hi > lo, hi - lo, 1.0)
        # Weights of the 0-100 rescaled indicators: raw weight x range (Ringle & Sarstedt, 2016). With a common declared
        # scale the range is a constant and cancels out; with observed ranges that differ between indicators, omitting it
        # makes the 0-100 score a non-linear-equivalent of the PLS score (importance and NCA d would then disagree).
        w = raw_w * span
        w = w / w.sum() if w.sum() != 0 else w
        out[c] = ((X - lo) / span * 100) @ w
    return out, neg


def _ipma_indicators(data, spec, fit, rows, scale=None):
    """IPMA at indicator level (Ringle & Sarstedt, 2016, step 5): importance = unstandardised outer weight rescaled to sum 1
    within the block x unstandardised total effect of the construct on the target; performance = mean of the indicator rescaled 0-100."""
    if scale is not None:
        _check_scale(data, spec, scale)
    out, skipped = [], []
    for r in rows:
        c = r["construct"]; inds = spec.constructs[c]["indicators"]
        raw_w = np.array([fit["weights"][c][i] / fit["indicator_sds"][inds[i]] for i in range(len(inds))])
        if (raw_w < 0).any() and len(inds) > 1:
            skipped.append(c); continue
        X = data[inds].astype(float).to_numpy()
        lo, hi = ((np.full(X.shape[1], float(scale[0])), np.full(X.shape[1], float(scale[1]))) if scale is not None
                  else (X.min(axis=0), X.max(axis=0)))
        span = np.where(hi > lo, hi - lo, 1.0)
        w = raw_w * span  # weight of the 0-100 rescaled indicator (see _scores100)
        w = w / w.sum() if w.sum() != 0 else w
        perf = (((X - lo) / span * 100).mean(axis=0))
        for k, ind in enumerate(inds):
            out.append({"construct": c, "indicator": ind, "weight_rescaled": float(w[k]),
                        "importance": float(r["importance"] * w[k]), "performance": float(perf[k])})
    return out, skipped


INVERSE_LABEL = "Relación inversa: sin recomendación. Revise el sentido de la escala"
NULL_LABEL = "Sin asociación: sin recomendación"


def _ipma_classify(rows, key):
    """Prioridades IPMA solo entre importancias positivas; inversas y nulas se etiquetan sin recomendación."""
    pos = [r for r in rows if math.isfinite(r[key]) and r[key] > 0]
    for r in rows:
        v = r[key]
        if not math.isfinite(v) or v == 0:
            r["prioridad"] = NULL_LABEL
        elif v < 0:
            r["prioridad"] = INVERSE_LABEL
    if not pos:
        return float("nan"), float("nan")
    mi = float(np.mean([r[key] for r in pos])); mp = float(np.mean([r["performance"] for r in pos]))
    for r in pos:
        hi_imp, low_perf = r[key] >= mi, r["performance"] < mp
        r["prioridad"] = ("Prioridad de mejora" if hi_imp and low_perf else "Mantener" if hi_imp else
                          "Posible exceso de esfuerzo" if not low_perf else "Baja prioridad")
    return mi, mp


def ipma(data, spec, target, nboot=0, seed=1, scale=None):
    fit = fit_base(data, spec)
    if target not in spec.constructs:
        raise ValueError("Constructo objetivo desconocido.")
    names = list(spec.constructs)
    def total(pc, x):
        return sum(_path_value(pc, t) for t in all_paths(spec, x, target))
    scores100, wlog = _scores100(data, spec, fit, scale)
    affected = [c for c in [target, *_antecedents(spec, target)] if c in wlog or
                not np.all((scores100[c]>=-1e-9) & (scores100[c]<=100+1e-9))]
    if affected:
        raise ValueError("Desempeño no interpretable en "+", ".join(affected)+". Revise pesos negativos, orientación y escala antes de asignar prioridades.")
    perf = {c: float(v.mean()) for c, v in scores100.items()}
    pc = fit["path_coefficients"]
    rows = []
    for c in names:
        if c == target: continue
        te = total(pc, c)
        if te == 0 and not all_paths(spec, c, target): continue
        sd_x, sd_y = scores100[c].std(ddof=1), scores100[target].std(ddof=1)
        rows.append({"construct": c, "importance_std": float(te),
                     "importance": float(te * sd_y / sd_x) if sd_x > 0 else float("nan"),
                     "performance": perf[c]})
    if not rows:
        raise ValueError("Ningún constructo tiene efecto sobre el constructo objetivo.")
    # Auditoría post-PR #43, hallazgo 01: una importancia superior a la media puede ser negativa. Solo los antecedentes con
    # efecto total positivo entran en la matriz de prioridades (y en sus medias de referencia); los demás conservan su signo
    # en la tabla y no reciben recomendación de gestión.
    mi, mp = _ipma_classify(rows, "importance")
    indicators, skipped = _ipma_indicators(data, spec, fit, rows, scale)
    lectura = []
    pr = [r["construct"] for r in rows if r["prioridad"] == "Prioridad de mejora"]
    lectura.append("El IPMA es una herramienta exploratoria de gestión: sus conclusiones no son inferencia confirmatoria ni sustituyen al modelo estructural.")
    lectura.append("Importancia: cuánto cambia el resultado cuando el constructo sube una unidad. Desempeño: nivel medio del constructo en una escala 0-100.")
    lectura.append(("Conviene priorizar: " + ", ".join(pr) + " (importancia positiva superior a la media de las importancias positivas y desempeño inferior a la media).") if pr
                   else "Ningún constructo combina importancia positiva superior a la media y desempeño inferior a la media.")
    inv = [r["construct"] for r in rows if r["prioridad"] == INVERSE_LABEL]
    if inv:
        lectura.append("Relación inversa en " + ", ".join(inv) + ": en el modelo, más desempeño se asocia con menos resultado. No se emite recomendación: revise el sentido de la escala y si interesa aumentar o reducir el objetivo. La asociación no prueba que intervenir produzca ese cambio.")
    if wlog:
        lectura.append("Atención: " + ", ".join(wlog) + " tiene pesos negativos; el desempeño no es interpretable de forma estricta.")
    if indicators:
        mii, mpi = _ipma_classify(indicators, "importance")
        top = [r["indicator"] for r in indicators if r["prioridad"] == "Prioridad de mejora"]
        lectura.append("A nivel de indicador (Ringle y Sarstedt, 2016), la importancia de cada indicador es el peso externo no estandarizado reescalado (suma 1 en cada bloque) por el efecto total no estandarizado de su constructo; su desempeño es la media del indicador reescalada de 0 a 100. "
                       + (("Indicadores con importancia positiva superior a la media y desempeño inferior: " + ", ".join(top) + ".") if top
                          else "Ningún indicador combina importancia superior a la media y desempeño inferior a la media."))
    if skipped:
        lectura.append("Sin IPMA de indicadores para " + ", ".join(skipped) + ": tienen pesos negativos y su importancia por indicador no es interpretable.")
    return {"target": target, "ipma": rows, "mean_importance": mi, "mean_performance": mp,
            "indicators": indicators, "mean_importance_indicators": (mii if indicators else None),
            "mean_performance_indicators": (mpi if indicators else None), "indicators_skipped": skipped,
            "performance_target": perf[target], "lectura": lectura,
            "nota": ("Escala declarada de los indicadores: %g a %g." % (scale[0], scale[1])) if scale is not None else "Escala de cada indicador tomada del mínimo y máximo observados; declare el rango teórico de la escala para un desempeño comparable."}

# ---------------------------------------------------------------- PLSpredict + CVPAT

def _lm_da(train, test, spec):
    """LM benchmark with the direct-antecedent (DA) scheme: each endogenous indicator is regressed on the indicators of the
    constructs that point directly at its construct (same scheme as seminr::predict_DA and cSEM's 'direct' approach).
    The original engine uses only the exogenous constructs (EA scheme); a native validation against SEMinR showed that
    this mixes schemes when PLS is evaluated with DA."""
    out = pd.DataFrame(index=test.index)
    for c in pls._endogenous_constructs(spec):
        ants = [a for a, b in spec.paths if b == c]
        x_items = [i for a in ants for i in spec.constructs[a]["indicators"]]
        Xtr = np.column_stack([np.ones(len(train)), train[x_items].astype(float).to_numpy()])
        Xte = np.column_stack([np.ones(len(test)), test[x_items].astype(float).to_numpy()])
        for it in spec.constructs[c]["indicators"]:
            beta, *_ = np.linalg.lstsq(Xtr, train[it].astype(float).to_numpy(), rcond=None)
            out[it] = Xte @ beta
    return out


class _use_lm_da:
    """Context manager: pls._linear_benchmark_predictions -> _lm_da while it runs; restores the original (unmodified) engine."""
    def __enter__(self):
        self._orig = pls._linear_benchmark_predictions
        pls._linear_benchmark_predictions = _lm_da
    def __exit__(self, *exc):
        pls._linear_benchmark_predictions = self._orig
        return False


def plspredict_full(data, spec, folds=10, repetitions=1, seed=20260712):
    with _use_lm_da():
        res = pls.plspredict(data, spec, folds=folds, repetitions=repetitions, seed=seed)
    met, pred = res["metrics"].copy(), res["predictions"]
    fit = fit_base(data, spec)
    insample = pls.predict_endogenous_indicators(data, fit, spec)
    rows, ins = [], []
    for _, m in met.iterrows():
        it = m["indicator"]
        a = pred[f"actual_{it}"].to_numpy(); p = pred[f"PLS_pred_{it}"].to_numpy()
        l = pred[f"LM_pred_{it}"].to_numpy(); mn = pred[f"mean_pred_{it}"].to_numpy()
        nz = a != 0
        mape = lambda q: float(np.mean(np.abs((a[nz] - q[nz]) / a[nz])) * 100) if nz.any() else float("nan")
        r = m.to_dict()
        r.update({"mape_n": int(nz.sum()), "mape_zeros": int((~nz).sum()), "MEAN_RMSE": float(np.sqrt(np.mean((a - mn) ** 2))),
                  "PLS_MAPE": mape(p), "LM_MAPE": mape(l)})
        rows.append(r)
        e = a - insample[it].to_numpy()
        ins.append({"indicator": it, "RMSE_in": float(np.sqrt(np.mean(e ** 2))), "MAE_in": float(np.mean(np.abs(e))),
                    "RMSE_out": r["PLS_RMSE"], "MAE_out": r["PLS_MAE"]})
    cons = []
    for c in pls._endogenous_constructs(spec):
        its = spec.constructs[c]["indicators"]
        sub = [r for r in rows if r["indicator"] in its]
        k = sum(r["PLS_RMSE"] < r["LM_RMSE"] for r in sub)
        # Shmueli et al. (2019) solo definen «mayoría» y «minoría»: con exactamente la mitad se declara el empate.
        verdict = ("Poder predictivo alto" if k == len(sub) else "Poder predictivo medio" if k > len(sub) / 2
                   else "Poder predictivo entre bajo y medio (empate)" if k * 2 == len(sub)
                   else "Poder predictivo bajo" if k > 0 else "Sin poder predictivo frente al modelo lineal")
        q2neg = sum(r["Q2_predict"] <= 0 for r in sub)
        if q2neg: verdict = "Sin poder predictivo (Q² ≤ 0 en algún indicador)" if q2neg == len(sub) else verdict + " · Q² ≤ 0 en algún indicador"
        # Dos referentes por separado (auditoría 2026-12-11, PLS-07): la media de entrenamiento (Q²predict) y el modelo lineal (RMSE).
        cons.append({"construct": c, "indicadores": len(sub), "PLS_mejor_que_LM": k, "Q2_no_positivo": int(q2neg), "valoracion": verdict})
    lectura = ["Q²predict mayor que 0 indica que el modelo predice mejor que usar simplemente la media. Un RMSE de PLS menor que el del modelo lineal indica buena capacidad predictiva fuera de muestra."]
    for c in cons:
        lectura.append(f"{c['construct']}: PLS supera al modelo lineal en {c['PLS_mejor_que_LM']} de {c['indicadores']} indicadores → {c['valoracion']}.")
        if 0 < c["Q2_no_positivo"] < c["indicadores"]:
            lectura.append(f"{c['construct']}: evidencia mixta: {c['Q2_no_positivo']} de {c['indicadores']} indicadores no superan a la media de entrenamiento (Q²predict ≤ 0), aunque se comparen bien con el modelo lineal.")
    lectura.append(f"Configuración: {folds} pliegues, {repetitions} repetición(es), semilla {seed}, esquema de antecedentes directos (DA); la media y el modelo lineal se calculan solo con los datos de entrenamiento.")
    lectura.append("Las métricas principales evalúan la predicción media por persona. El error agregado incluye cada predicción de cada repetición. MAPE omite ceros y requiere una escala de razón.")
    return {"metrics": rows, "fold_log": res["fold_log"].to_dict(orient="records"),
            "pooled": res["pooled"], "by_rep": res["by_rep"], "insample": ins, "constructs": cons, "folds": folds,
            "repetitions": repetitions, "seed": seed, "esquema": "DA",
            "predictions": pred.round(6).to_dict(orient="records"), "lectura": lectura}


def _cvpat_paired_t(d, scale=1.0):
    """Paired t of the CVPAT loss differences (H0 for p_one: the PLS loss is not smaller). Without variation of the differences
    (exact tie or constant difference) the t statistic is undefined (audit 2026-12-11, PLS-08): t and both p are NaN and the
    row is flagged as not evaluable, instead of t = ±inf with a two-sided p of 0."""
    d = np.asarray(d, dtype=float); n = len(d)
    sd = float(d.std(ddof=1)) if n > 1 else float("nan")
    if not (math.isfinite(sd) and sd > 1e-12 * scale):
        return float("nan"), float("nan"), float("nan"), False
    t = float(d.mean() / (sd / math.sqrt(n)))
    return t, float(t_cdf(t, n - 1)), p_two_sided(t, n - 1), True


def cvpat(data, spec, folds=10, seed=20260712):
    rng = np.random.default_rng(seed)
    n = len(data)
    fold_log = []
    fit_base(data, spec)
    fold = pls._make_folds(n, folds, rng)
    endo = pls._endogenous_constructs(spec)
    items = {c: spec.constructs[c]["indicators"] for c in endo}
    loss = {m: {c: np.zeros(n) for c in endo} for m in ("PLS", "IA", "LM")}
    for k in range(folds):
        te, tr = np.where(fold == k)[0], np.where(fold != k)[0]
        train, test = data.iloc[tr], data.iloc[te]
        fit = pls.checked_fold(train, spec, 1, k+1)
        fold_log.append(dict(fold=k+1, repetition=1, **fit["engine"]))
        pp = pls.predict_endogenous_indicators(test, fit, spec)
        lp = _lm_da(train, test, spec)
        for c in endo:
            for it in items[c]:
                y = test[it].astype(float).to_numpy()
                loss["PLS"][c][te] += (y - pp[it].to_numpy()) ** 2 / len(items[c])
                loss["LM"][c][te] += (y - lp[it].to_numpy()) ** 2 / len(items[c])
                loss["IA"][c][te] += (y - train[it].astype(float).mean()) ** 2 / len(items[c])
    rows = []
    groups = [(c, [c]) for c in endo] + [("Global", endo)]
    for name, cs in groups:
        weights = [len(items[c]) for c in cs]
        total = {method: np.average([loss[method][c] for c in cs], axis=0, weights=weights)
                 for method in loss}
        for bench, label in (("IA", "Media de indicadores (IA)"), ("LM", "Modelo lineal (LM)")):
            d = total["PLS"] - total[bench]
            t, p_one, p_two, ok = _cvpat_paired_t(d, max(1.0, float(np.abs(total["PLS"]).mean()), float(np.abs(total[bench]).mean())))
            rows.append({"construct": name, "benchmark": label, "loss_PLS": float(total["PLS"].mean()),
                         "loss_benchmark": float(total[bench].mean()), "diferencia": float(d.mean()),
                         "t": t, "p_one": p_one, "p_value": p_two, "n": n, "evaluable": ok})
    lectura = ["CVPAT compara el error de predicción de su modelo con el de un método sencillo. Una diferencia negativa y significativa significa que su modelo predice mejor."]
    for r in rows:
        if not r["evaluable"]:
            dif = r["diferencia"]
            lectura.append(f"{r['construct']} frente a {r['benchmark']}: contraste no evaluable: las diferencias de pérdida no varían entre casos, de modo que la t no está definida. "
                           + ("Las pérdidas son idénticas en todos los casos: no hay diferencia predictiva." if abs(dif) <= 1e-12 * max(1.0, abs(r["loss_PLS"]))
                              else f"Descriptivamente, la pérdida de PLS es {'menor' if dif < 0 else 'mayor'} en la misma cuantía en todos los casos ({_es(dif)})."))
        elif r["p_one"] < .05:
            lectura.append(f"{r['construct']} frente a {r['benchmark']}: el modelo PLS predice significativamente mejor (p {_ep(r['p_one'])}).")
        elif r["p_value"] < .05 and r["diferencia"] > 0:
            # Hallazgo 09: el aviso de peor predicción se aplica a ambos referentes, no solo al modelo lineal.
            lectura.append(f"{r['construct']} frente a {r['benchmark']}: el modelo PLS predice significativamente peor (p bilateral {_ep(r['p_value'])}); revise la especificación.")
        else:
            lectura.append(f"{r['construct']} frente a {r['benchmark']}: sin ventaja predictiva demostrada (p {_ep(r['p_one'])}). Un contraste no significativo no demuestra que ambos predigan igual.")
    ia_ok = {r["construct"] for r in rows if r["benchmark"].startswith("Media de indicadores") and r["evaluable"] and r["p_one"] < .05}
    lm_ok = {r["construct"] for r in rows if r["benchmark"].startswith("Modelo lineal") and r["evaluable"] and r["p_one"] < .05}
    for c in [r["construct"] for r in rows if r["benchmark"].startswith("Media de indicadores")]:
        if c in ia_ok and c not in lm_ok:
            lectura.append(f"{c}: el modelo predice mejor que usar la media de entrenamiento. Con estos datos no podemos concluir que mejore al modelo lineal.")
        elif c in ia_ok and c in lm_ok:
            lectura.append(f"{c}: el modelo predice mejor que la media de entrenamiento y que el modelo lineal.")
    return {"cvpat": rows, "fold_log": fold_log, "folds": folds, "repeticiones": 1, "lectura": lectura[:20],
            "nota": "Validación cruzada con 1 repetición. La pérdida global da el mismo peso a cada indicador endógeno. p_one: contraste unilateral de la t emparejada (H0: la pérdida de PLS no es menor). IA: media de entrenamiento de cada indicador endógeno (definición de seminrExtras::assess_cvpat; no se ha contrastado con el texto original de Liengaard et al., 2021)."}

# ---------------------------------------------------------------- moderated mediation

def _modmed_terms(spec, x, m, y, w, stage):
    if (x, m) not in spec.paths or (m, y) not in spec.paths:
        raise ValueError("El modelo debe incluir las trayectorias X → M y M → Y.")
    response = m if stage == "first" else y
    terms = {target: [(source,) for source, dest in spec.paths if dest == target] for target in (m, y)}
    if (w,) not in terms[response]:
        if all_paths(spec, response, w):
            raise ValueError("El efecto principal del moderador introduciría un ciclo.")
        terms[response].append((w,))
    terms[response].append((x if stage == "first" else m, w))
    return terms


def _modmed_coefs(scores, terms, x, m, y, w, stage):
    equations = {}
    for target, predictors in terms.items():
        columns = [np.prod([scores[c] for c in term], axis=0) for term in predictors]
        design = np.column_stack([np.ones(len(scores[target])), *columns])
        beta, _, rank, _ = np.linalg.lstsq(design, scores[target], rcond=None)
        if rank < design.shape[1]:
            raise ValueError(f"Colinealidad perfecta en la ecuación de {target}.")
        equations[target] = dict(zip(predictors, beta[1:]))
    a, b = equations[m], equations[y]
    if stage == "first":
        core = {"a1": a[(x,)], "a2": a[(w,)], "a3": a[(x,w)], "b": b[(m,)]}
    else:
        core = {"a": a[(x,)], "b1": b[(m,)], "b2": b[(w,)], "b3": b[(m,w)]}
    if (x,) in b:
        core["c"] = b[(x,)]
    return core, equations


def _modmed_effects(co, stage):
    lv = (-1.0, 0.0, 1.0)
    if stage == "first":
        cond = [(co["a1"] + co["a3"] * v) * co["b"] for v in lv]
        return co["a3"] * co["b"], cond
    cond = [co["a"] * (co["b1"] + co["b3"] * v) for v in lv]
    return co["a"] * co["b3"], cond


def moderated_mediation(data, spec, x, m, y, w, stage, nboot, seed, progress=None):
    if len({x, m, y, w}) != 4:
        raise ValueError("X, M, Y y el moderador deben ser constructos distintos.")
    if stage not in ("first", "second"):
        raise ValueError("Etapa de moderación desconocida.")
    terms = _modmed_terms(spec, x, m, y, w, stage)
    rng = np.random.default_rng(seed)
    n = len(data)
    base = fit_base(data, spec)

    def coefs(fit, ref=None):
        if not fit["engine"]["converged"]:
            raise ValueError("El modelo no ha convergido.")
        signs = pls.score_alignment(fit, ref) if ref is not None else dict.fromkeys(fit["scores"], 1)
        scores = {c: np.asarray(v) * signs[c] for c, v in fit["scores"].items()}
        return _modmed_coefs(scores, terms, x, m, y, w, stage)

    co, equations = coefs(base)
    idx0, cond0 = _modmed_effects(co, stage)
    draws_i, draws_c = [], []
    for b in range(nboot):
        if progress and b % max(1, nboot // 10) == 0:
            progress(f"Bootstrap · {b}/{nboot}")
        sample = data.iloc[rng.integers(0, n, size=n)].reset_index(drop=True)
        try:
            coefficients, _ = coefs(pls.fit_plspm(sample, spec), base)
            i2, cd2 = _modmed_effects(coefficients, stage)
            if math.isfinite(i2) and all(math.isfinite(v) for v in cd2):
                draws_i.append(i2)
                draws_c.append(cd2)
        except (ValueError, RuntimeError, np.linalg.LinAlgError):
            continue
    minimum = pls.minimum_bootstrap_draws(nboot)
    if len(draws_i) < minimum:
        raise ValueError(f"Remuestras bootstrap válidas insuficientes: {len(draws_i)} de {nboot} ({minimum} requeridas).")
    di, dc = np.array(draws_i), np.array(draws_c)
    def summ(est, d):
        se = float(d.std(ddof=1)); t = est / se if se > 0 else float("inf")
        lo, hi = (float(v) for v in np.quantile(d, [.025, .975]))
        return {"estimate": float(est), "boot_se": se, "t": float(t), "p_value": p_two_sided(t, len(d) - 1),
                "ci2.5": lo, "ci97.5": hi, "significativo": _sig(lo, hi)}
    index = {"effect": "Índice de mediación moderada (Hayes, 2015)", **summ(idx0, di)}
    names = ["Bajo (−1 DE)", "Medio (media)", "Alto (+1 DE)"]
    conditional = [{"effect": f"Efecto indirecto condicional · {nm}", "moderator": lv, **summ(cond0[k], dc[:, k])}
                   for k, (nm, lv) in enumerate(zip(names, (-1, 0, 1)))]
    paths = [{"coefficient": k, "beta": float(v)} for k, v in co.items()]
    equation_rows = [{"outcome": target, "predictor": " × ".join(term), "beta": float(value)}
                     for target, coefficients in equations.items() for term, value in coefficients.items()]
    lectura = []
    if index["significativo"]:
        lectura.append(f"El efecto indirecto de {x} sobre {y} a través de {m} depende de {w}: el índice ({_es(index['estimate'])}) tiene un intervalo ({_es(index['ci2.5'])}; {_es(index['ci97.5'])}) que no incluye el cero.")
    else:
        lectura.append(f"No hay evidencia de que el efecto indirecto cambie con {w}: el intervalo del índice ({_es(index['ci2.5'])}; {_es(index['ci97.5'])}) incluye el cero.")
    lectura.append("Los efectos condicionales muestran la fuerza de la mediación cuando el moderador es bajo, medio o alto; los que tienen intervalo sin cero son significativos.")
    return {"index": [index], "conditional": conditional, "coefficients": paths, "stage": stage,
            "n_boot_valid": len(di), "lectura": lectura, "equations": equation_rows,
            "nota": "Regresiones sobre puntuaciones estandarizadas con los antecedentes del grafo. En el tramo moderado se incluyen el efecto principal del moderador y el producto de las puntuaciones. Moderador en −1, 0 y +1 DE."}

# ---------------------------------------------------------------- FIMIX-PLS

def _fimix_em(Y, X, K, rng, iters=5000, tol=1e-7):
    """Finite mixture of regressions (one or several equations) on construct scores.
    Y: list of target vectors, X: list of design matrices (with intercept).
    Devuelve también si el EM alcanzó la tolerancia o agotó las iteraciones (auditoría 2026-12-12, hallazgo 07)."""
    n = len(Y[0])
    R = rng.dirichlet(np.ones(K), size=n)
    prev = -np.inf
    converged, delta, it = False, float("nan"), 0
    for it in range(1, iters + 1):
        pi = R.mean(axis=0).clip(1e-6)
        pi = pi / pi.sum()
        logp = np.zeros((n, K)); params = []
        for k in range(K):
            wk = R[:, k].clip(1e-10)
            pk = []
            for y, Xd in zip(Y, X):
                W = Xd * wk[:, None]
                b = np.linalg.solve(Xd.T @ W + 1e-8 * np.eye(Xd.shape[1]), W.T @ y)
                res = y - Xd @ b
                s2 = max(float((wk * res ** 2).sum() / wk.sum()), 1e-8)
                logp[:, k] += -0.5 * (np.log(2 * np.pi * s2) + res ** 2 / s2)
                pk.append((b, s2))
            params.append(pk)
        a = logp + np.log(pi)
        mx = a.max(axis=1, keepdims=True)
        ll_i = mx[:, 0] + np.log(np.exp(a - mx).sum(axis=1))
        R = np.exp(a - ll_i[:, None])
        ll = float(ll_i.sum())
        delta = abs(ll - prev) if math.isfinite(prev) else float("inf")
        if delta < tol * (1 + abs(ll)):
            converged = True
            break
        prev = ll
    if not math.isfinite(ll):
        raise np.linalg.LinAlgError("log-verosimilitud no finita")
    return ll, R, pi, params, {"iterations": it, "converged": converged, "delta_logL": float(delta), "max_iter": iters, "tol": tol}


def fimix(data, spec, kmax=4, starts=10, seed=1, kselect=None, progress=None, max_iter=5000):
    kmax = int(kmax)
    if kselect is not None and kselect != "":
        kselect = int(kselect)
        # Hallazgo 06: la solución pedida no se sustituye en silencio por otra.
        if not 1 <= kselect <= kmax:
            raise ValueError(f"La solución solicitada (K = {kselect}) supera el máximo de segmentos ({kmax}). Elija K ≤ {kmax} o amplíe el máximo.")
    else:
        kselect = None
    base = fit_base(data, spec)
    sc = {c: np.asarray(v, dtype=float) for c, v in base["scores"].items()}
    endo = pls._endogenous_constructs(spec)
    preds = {d: [s for s, t in spec.paths if t == d] for d in endo}
    Y = [sc[d] for d in endo]
    X = [np.column_stack([np.ones(len(data))] + [sc[p] for p in preds[d]]) for d in endo]
    n = len(data); rng = np.random.default_rng(seed)
    npar_eq = sum(len(preds[d]) + 2 for d in endo)
    sols, rows = {}, []
    nan = float("nan")
    for K in range(1, kmax + 1):
        if progress: progress(f"FIMIX-PLS · {K} segmentos")
        best, tried, valid = None, starts if K > 1 else 1, 0
        for _ in range(tried):
            try:
                r = _fimix_em(Y, X, K, rng, iters=max_iter)
            except np.linalg.LinAlgError:
                continue
            # Solo compiten por la máxima verosimilitud los inicios que alcanzaron la tolerancia.
            if not r[4]["converged"]:
                continue
            valid += 1
            if best is None or r[0] > best[0]: best = r
        npar = K * npar_eq + (K - 1)
        if best is None:
            rows.append({"K": K, "logL": nan, "AIC": nan, "AIC3": nan, "AIC4": nan, "BIC": nan, "CAIC": nan, "HQ": nan,
                         "EN": nan, "tamano_min_pct": nan, "inicios": tried, "inicios_convergidos": 0,
                         "iteraciones": None, "convergencia": "No evaluable: ningún inicio alcanzó la tolerancia"})
            continue
        ll, R, pi, params, info = best
        en = 1 - (-(R * np.log(R.clip(1e-300))).sum()) / (n * np.log(K)) if K > 1 else 1.0
        seg = R.argmax(axis=1)
        rows.append({"K": K, "logL": ll, "AIC": -2 * ll + 2 * npar, "AIC3": -2 * ll + 3 * npar,
                     "AIC4": -2 * ll + 4 * npar, "BIC": -2 * ll + npar * math.log(n),
                     "CAIC": -2 * ll + npar * (math.log(n) + 1), "HQ": -2 * ll + 2 * npar * math.log(math.log(n)),
                     "EN": float(en) if K > 1 else nan,
                     # Mismo denominador que el gráfico y la tabla de segmentos: personas asignadas (hallazgo 02).
                     "tamano_min_pct": float(100 * min((seg == k).sum() for k in range(K)) / n),
                     "inicios": tried, "inicios_convergidos": valid, "iteraciones": info["iterations"],
                     "convergencia": "Sí"})
        sols[K] = (R, pi, params, info)
    ok = [r for r in rows if r["K"] in sols]
    if not ok:
        raise ValueError("FIMIX-PLS no evaluable: el algoritmo EM no alcanzó la tolerancia con ningún número de segmentos.")
    bic_k = min(ok, key=lambda r: r["BIC"])["K"]
    aic3_k = min(ok, key=lambda r: r["AIC3"])["K"]
    if kselect is not None and kselect not in sols:
        raise ValueError(f"La solución solicitada (K = {kselect}) no es evaluable: ningún inicio del EM alcanzó la tolerancia.")
    best_k = bic_k if kselect is None else kselect
    R, pi, params, info = sols[best_k]
    seg = R.argmax(axis=1)
    seg_rows, paths = [], []
    for k in range(best_k):
        nk = int((seg == k).sum())
        seg_rows.append({"segmento": k + 1, "n": nk, "asignados_pct": float(100 * nk / n),
                         "peso_mezcla_pct": float(100 * pi[k])})
        for d, (b, s2) in zip(endo, params[k]):
            for p, v in zip(preds[d], b[1:]):
                paths.append({"segmento": k + 1, "from": p, "to": d, "beta": float(v)})
    lectura = ["FIMIX-PLS busca grupos ocultos de personas con relaciones distintas entre los constructos. Es exploratorio: sirve para sugerir segmentos, no para confirmarlos."]
    lectura.append(f"El número de segmentos con menor BIC es {bic_k}; con menor AIC3, {aic3_k}. Cuando los criterios discrepan, prefiera la solución con segmentos interpretables.")
    if kselect is not None:
        lectura.append(f"Se muestra la solución fijada por usted (K = {kselect}), no la elegida automáticamente.")
    skipped = [r["K"] for r in rows if r["K"] not in sols]
    if skipped:
        lectura.append("Sin convergencia del EM con K = " + ", ".join(map(str, skipped)) + ": esas soluciones quedan fuera de la elección.")
    if best_k > 1:
        en = rows[best_k - 1]["EN"]
        lectura.append("Entropía normalizada (EN) = %s: %s" % (_es(en, 2), "segmentos bien separados (≥ 0,50)." if en >= .5 else "segmentos poco separados (< 0,50); la solución es poco fiable."))
        big = max(seg_rows, key=lambda s: s["n"])
        lectura.append(f"{big['n']} de {n} personas tienen el segmento {big['segmento']} como opción más probable. "
                       "«Personas asignadas» cuenta a cada persona en su segmento más probable; «Peso de la mezcla» es la proporción estimada por el modelo, que conserva la incertidumbre de pertenencia. Ambas responden a preguntas distintas y pueden ordenar los segmentos de forma diferente.")
        if min(s["asignados_pct"] for s in seg_rows) < 5:
            lectura.append("Hay un segmento con menos del 5 % de las personas asignadas: probablemente espurio.")
    else:
        lectura.append("Con un único segmento no se detecta heterogeneidad no observada.")
    return {"criteria": rows, "selected_k": best_k, "requested_k": kselect, "bic_k": bic_k, "segments": seg_rows, "paths": paths,
            "assignment": [int(v) + 1 for v in seg], "lectura": lectura, "em": info,
            "nota": f"Mezcla finita de regresiones sobre las puntuaciones de PLS-PM (con intercepto y varianza por segmento); se conserva el mejor de los inicios aleatorios que alcanzaron la tolerancia ({info['tol']:g}, máximo {info['max_iter']} iteraciones). El 5 % de alerta se calcula sobre las personas asignadas."}

# ---------------------------------------------------------------- MICOM

def _weights_std(fit, spec):
    """Outer weights of a group fit, defined on its standardised indicators."""
    return {c: np.asarray(fit["weights"][c], dtype=float) for c in spec.constructs}


def perm_p(extreme, valid):
    """p de permutación con la observación incluida (Phipson y Smyth, 2010): (b + 1) / (B + 1). Nunca 0 con permutaciones
    aleatorias. b = permutaciones tan extremas o más que la observada (empates incluidos), B = permutaciones válidas."""
    return (int(extreme) + 1) / (int(valid) + 1)


def micom(data, spec, groups, perms, seed, progress=None):
    groups = np.asarray(groups)
    levels = sorted(set(groups.tolist()))
    if len(levels) != 2:
        raise ValueError("MICOM requiere exactamente dos grupos.")
    rng = np.random.default_rng(seed)
    ia, ib = groups == levels[0], groups == levels[1]
    multi = [c for c, cfg in spec.constructs.items() if len(cfg["indicators"]) > 1]
    names = list(spec.constructs)
    # Henseler et al. (2016): group weights (defined on standardised indicators) applied to the pooled, standardised data.
    zpool = {}
    for c in names:
        X = data[spec.constructs[c]["indicators"]].astype(float).to_numpy()
        zpool[c] = (X - X.mean(axis=0)) / X.std(axis=0, ddof=1)
    def comp(mask_a, mask_b):
        if not multi:   # sin bloques de varios indicadores el paso 2 no se aplica: no hace falta reestimar por grupo
            return {}
        fa = fit_base(data[mask_a].reset_index(drop=True), spec, "El ajuste del grupo A")
        fb = fit_base(data[mask_b].reset_index(drop=True), spec, "El ajuste del grupo B")
        wa, wb = _weights_std(fa, spec), _weights_std(fb, spec)
        out = {}
        for c in multi:
            Z = zpool[c]
            out[c] = float(np.corrcoef(Z @ wa[c], Z @ wb[c])[0, 1])
        return out
    try:
        obs = comp(ia, ib)
    except ValueError as exc:
        if "Zero-variance" in str(exc):
            const = [i for i in sorted({i for c in multi for i in spec.constructs[c]["indicators"]})
                     if data.loc[ia, i].nunique() < 2 or data.loc[ib, i].nunique() < 2]
            raise ValueError("MICOM no evaluable: " + (", ".join(const) or "algún indicador") + " no varía dentro de uno de los grupos observados, de modo que el modelo no puede estimarse por grupo.") from None
        raise
    perm_c = {c: [] for c in multi}
    for p in range(perms):
        if progress and p % max(1, perms // 10) == 0:
            progress(f"MICOM · permutación {p}/{perms}")
        sh = rng.permutation(groups)
        try:
            r = comp(sh == levels[0], sh == levels[1])
            for c in multi: perm_c[c].append(r[c])
        except Exception:
            continue
    pooled = fit_base(data, spec, "El ajuste conjunto de MICOM")
    wp = _weights_std(pooled, spec)
    scores = {c: zpool[c] @ wp[c] for c in names}
    scores = {c: (v - v.mean()) / v.std(ddof=1) for c, v in scores.items()}   # unit variance in the pooled sample (Henseler et al., 2016)
    def mv(mask):
        return {c: (float(scores[c][mask].mean()), float(scores[c][mask].var(ddof=1))) for c in names}
    ma, mb = mv(ia), mv(ib)
    rows = []
    mean_d = {c: ma[c][0] - mb[c][0] for c in names}
    # Hallazgo 03 (post-PR #43): el log del cociente de varianzas solo está definido con ambas varianzas positivas y finitas.
    # Se comprueba en los grupos observados y en cada permutación; las permutaciones indefinidas se cuentan y se informan.
    def logvar(va, vb):
        # Las puntuaciones tienen varianza 1 en la muestra conjunta: una varianza de grupo ≤ 1e-12 es nula salvo error de redondeo.
        return math.log(va / vb) if (math.isfinite(va) and math.isfinite(vb) and va > 1e-12 and vb > 1e-12) else None
    var_d = {c: logvar(ma[c][1], mb[c][1]) for c in names}
    pm = {c: [] for c in names}; pv = {c: [] for c in names}; pv_bad = {c: 0 for c in names}
    for _ in range(perms):
        sh = rng.permutation(groups)
        a, b = sh == levels[0], sh == levels[1]
        for c in names:
            pm[c].append(scores[c][a].mean() - scores[c][b].mean())
            lv = logvar(float(scores[c][a].var(ddof=1)), float(scores[c][b].var(ddof=1)))
            if lv is None:
                pv_bad[c] += 1
            else:
                pv[c].append(lv)
    # Paso 2 con tres estados: «no aplicable» (indicador único: la invariancia composicional se cumple por definición),
    # evaluado, y «no evaluable» cuando las reestimaciones permutadas válidas no llegan al 90 % de las solicitadas (mismo
    # criterio que el multigrupo con SEMinR, assets/advanced.R). Sin evidencia suficiente no se da el visto bueno.
    min_valid = math.ceil(.9 * perms)
    for c in names:
        r = {"construct": c}
        if c not in multi:
            r.update({"c_corr": float("nan"), "c_perm_media": float("nan"), "c_q05": float("nan"), "p_composicional": float("nan"),
                      "paso2": True, "paso2_estado": "No aplicable (indicador único)",
                      "perm_solicitadas": perms, "perm_validas": None, "perm_descartadas": None})
        elif perms > 0 and len(perm_c[c]) >= min_valid:
            pcs = np.array(perm_c[c])
            q = float(np.quantile(pcs, .05))
            p2 = perm_p((pcs <= obs[c]).sum(), len(pcs))
            r.update({"c_corr": obs[c], "c_perm_media": float(pcs.mean()), "c_q05": q, "p_composicional": p2,
                      "paso2": bool(p2 >= .05), "paso2_estado": "Evaluado",
                      "perm_solicitadas": perms, "perm_validas": len(pcs), "perm_descartadas": perms - len(pcs)})
        else:
            r.update({"c_corr": obs[c], "c_perm_media": float("nan"), "c_q05": float("nan"), "p_composicional": float("nan"),
                      "paso2": None, "paso2_estado": "No evaluable (%d de %d permutaciones válidas; se exige el 90 %%)" % (len(perm_c[c]), perms),
                      "perm_solicitadas": perms, "perm_validas": len(perm_c[c]), "perm_descartadas": perms - len(perm_c[c])})
        nan = float("nan")
        if perms > 0:
            lo, hi = np.quantile(pm[c], [.025, .975])
            pmean = perm_p((np.abs(pm[c]) >= abs(mean_d[c])).sum(), len(pm[c]))
        else:
            lo = hi = pmean = nan
        r.update({"dif_media": float(mean_d[c]), "media_ic_inf": float(lo), "media_ic_sup": float(hi), "p_media": pmean,
                  "paso3_media": None if perms == 0 else bool(pmean >= .05),
                  "perm_varianza_validas": len(pv[c]), "perm_varianza_indefinidas": pv_bad[c]})
        if var_d[c] is None:
            r.update({"dif_logvar": nan, "var_ic_inf": nan, "var_ic_sup": nan, "p_varianza": nan, "paso3_var": None,
                      "paso3_var_estado": "No evaluable: varianza nula en algún grupo observado"})
        elif perms == 0 or len(pv[c]) < min_valid:
            r.update({"dif_logvar": float(var_d[c]), "var_ic_inf": nan, "var_ic_sup": nan, "p_varianza": nan, "paso3_var": None,
                      "paso3_var_estado": "No evaluable (%d de %d permutaciones con ambas varianzas positivas; se exige el 90 %%)" % (len(pv[c]), perms)})
        else:
            vlo, vhi = np.quantile(pv[c], [.025, .975])
            pvar = perm_p((np.abs(pv[c]) >= abs(var_d[c])).sum(), len(pv[c]))
            r.update({"dif_logvar": float(var_d[c]), "var_ic_inf": float(vlo), "var_ic_sup": float(vhi), "p_varianza": pvar,
                      "paso3_var": bool(pvar >= .05),
                      "paso3_var_estado": "Evaluado" + (" (%d permutaciones con varianza nula excluidas)" % pv_bad[c] if pv_bad[c] else "")})
        step3_unknown = r["paso3_media"] is None or r["paso3_var"] is None
        r["resultado"] = ("No evaluable" if r["paso2"] is None else
                          "Sin invariancia composicional" if not r["paso2"] else
                          "Invariancia parcial (paso 3 no evaluable)" if step3_unknown else
                          "Invariancia total" if r["paso3_media"] and r["paso3_var"] else "Invariancia parcial")
        rows.append(r)
    lectura = ["MICOM comprueba que el instrumento mide lo mismo en los dos grupos antes de comparar sus resultados."]
    lectura.append("Paso 1 (configural): se cumple por diseño si ambos grupos usan los mismos indicadores, el mismo tratamiento de los datos y el mismo algoritmo.")
    bad = [r["construct"] for r in rows if r["paso2"] is False]
    unk = [r for r in rows if r["paso2"] is None]
    if unk:
        lectura.append("Paso 2 no evaluable en: " + ", ".join(f"{r['construct']} ({r['perm_validas']} de {perms} permutaciones válidas)" for r in unk)
                       + ". Sin permutaciones válidas suficientes no hay evidencia de invariancia composicional: no compare trayectorias entre grupos con estos constructos.")
    if bad:
        lectura.append("Paso 2 no superado en: " + ", ".join(bad) + ". No compare trayectorias entre grupos con estos constructos.")
    elif not unk:
        lectura.append("Paso 2 superado en todos los constructos: se puede comparar trayectorias entre grupos (invariancia parcial).")
    v_unk = [r["construct"] for r in rows if r["paso2"] and r["paso3_var"] is None]
    if v_unk:
        lectura.append("Paso 3 de varianzas no evaluable en " + ", ".join(v_unk) + " (varianza nula en algún grupo o en demasiadas permutaciones): no puede afirmarse la invariancia total de esos constructos.")
    if any(r["paso2"] and r["paso3_media"] is not None and r["paso3_var"] is not None and not (r["paso3_media"] and r["paso3_var"]) for r in rows):
        lectura.append("Paso 3 no superado en algún constructo: la invariancia es solo parcial. Compare trayectorias, pero no medias ni datos agrupados, y trate las diferencias entre grupos como exploratorias salvo que el contraste formal las confirme.")
    if all(r["resultado"] == "Invariancia total" for r in rows):
        lectura.append("Paso 3 superado: también se pueden comparar medias y agrupar los datos (invariancia total).")
    return {"micom": rows, "groups": [str(l) for l in levels], "n_a": int(ia.sum()), "n_b": int(ib.sum()),
            "permutations": perms, "evaluable": not unk, "lectura": lectura,
            "nota": "Se rechaza con p < 0,05 (valor sin redondear). p de permutación = (b + 1)/(B + 1) con b permutaciones tan extremas o más que la observada (empates incluidos; cola inferior en el paso 2, ambas colas absolutas en el paso 3) y B permutaciones válidas (Phipson y Smyth, 2010); por eso nunca es 0 y puede diferir ligeramente de la proporción bruta que usan otros paquetes. Los intervalos son referencias de permutación. El paso 3 usa las ponderaciones del modelo conjunto."}


# ---------------------------------------------------------------- NCA: BIPMA, robustness and power
import nca_fallback as ncaf

# Corrections to the supplied NCA engine (nca_fallback.py is an original, CC BY 4.0, and is not edited). The two functions
# below replace ncaf.effect_size_ce_fdh and ncaf.bottleneck_table in the loaded module, so that run_nca, its permutation
# test, the main NCA (bridge.necessity), BIPMA, the robustness checks and the power simulation share one geometry.

def _ce_fdh_effect(x, y, bounds):
    """CE-FDH d = C/S as in NCA 5.1.0 (p_ce_ceiling + p_scope_ceiling). Between the lower bound of the condition and the
    lowest observed X no case exists, so that whole strip is empty (ceiling at the lower bound of the outcome); the original
    engine extended the first peer leftwards and under-estimated C with a theoretical scope. With the empirical scope the
    first peer lies on the lower bound and the result is identical to the original."""
    if np.any(x < bounds.x_min - 1e-9) or np.any(x > bounds.x_max + 1e-9) or np.any(y < bounds.y_min - 1e-9) or np.any(y > bounds.y_max + 1e-9):
        raise ValueError("Hay puntuaciones fuera del alcance declarado: no se calcula la zona de techo.")
    peers = _ce_fdh_peers(x, y)
    peers = [p for p in peers if bounds.x_min <= p[0] <= bounds.x_max]
    if not peers:
        raise ValueError("No peers within the declared scope bounds.")
    scope_area = (bounds.x_max - bounds.x_min) * (bounds.y_max - bounds.y_min)
    if scope_area <= 0:
        raise ValueError("Degenerate scope: zero width or height.")
    zone = (peers[0][0] - bounds.x_min) * (bounds.y_max - bounds.y_min)
    for i, (px, py) in enumerate(peers):
        nx = peers[i + 1][0] if i + 1 < len(peers) else bounds.x_max
        zone += (nx - px) * (bounds.y_max - py)
    return float(zone / scope_area), float(zone), float(scope_area), peers


NCA_NA = "NA"


def _bottleneck_table(peers, x_all, bounds, steps):
    """Bottleneck table with three states (NCA 5.1.0, p_bottleneck_fdh and p_edge_cases): "NN" when no minimum is required
    (the required X lies on the lower bound of the condition), a number when the minimum can be estimated, and "NA" when no
    observed case reaches that outcome level (no peer above it): the minimum cannot be estimated, which is not the same as
    NN. An NA row carries no count of cases below the minimum."""
    rows, n = [], len(x_all)
    for lvl in np.linspace(0, 100, steps + 1):
        y_threshold = bounds.y_min + (lvl / 100.0) * (bounds.y_max - bounds.y_min)
        required_x = next((px for px, py in peers if py >= y_threshold - 1e-12), None)
        base = {"outcome_level_pct": round(float(lvl), 3)}
        if required_x is None:
            rows.append({**base, "required_condition_pct": NCA_NA, "required_condition_actual": NCA_NA,
                         "pct_cases_below": None, "n_cases_below": None})
        elif required_x <= bounds.x_min + 1e-12:
            rows.append({**base, "required_condition_pct": "NN", "required_condition_actual": "NN",
                         "pct_cases_below": 0.0, "n_cases_below": 0})
        else:
            x_range = bounds.x_max - bounds.x_min
            below = int(np.sum(x_all < required_x))
            rows.append({**base, "required_condition_pct": round(float(0.0 if x_range == 0 else (required_x - bounds.x_min) / x_range * 100.0), 3),
                         "required_condition_actual": round(float(required_x), 6),
                         "pct_cases_below": round(100.0 * below / n, 3), "n_cases_below": below})
    out = pd.DataFrame(rows)
    out["n_cases_below"] = pd.Series([r["n_cases_below"] for r in rows], dtype=object)  # counts stay integers next to None
    return out


def _ce_fdh_peers(x, y):
    """CE-FDH peers independent of row order (auditoría 2026-12-12, hallazgo 08): with ties in X, only the largest Y of each X
    can define a step. Sorting by X and, within X, by descending Y removes the zero-width steps that the original function
    produced when a lower point with the same X came first."""
    x = np.asarray(x, dtype=float); y = np.asarray(y, dtype=float)
    order = np.lexsort((-y, x))
    peers, running_max, last_x = [], -np.inf, None
    for xi, yi in zip(x[order], y[order]):
        if xi == last_x:
            continue
        last_x = xi
        if yi > running_max:
            peers.append((float(xi), float(yi)))
            running_max = yi
    return peers


ncaf.ce_fdh_peers = _ce_fdh_peers
ncaf.effect_size_ce_fdh = _ce_fdh_effect
ncaf.bottleneck_table = _bottleneck_table


def _antecedents(spec, target):
    return [c for c in spec.constructs if c != target and all_paths(spec, c, target)]


def _nca_rows(scores, outcome, conditions, perms, seed, scope="empirical", bounds=None):
    df = pd.DataFrame(scores)
    res = ncaf.run_nca(df, outcome, conditions, scope, bounds or {}, perms, seed, 10)
    return {r["condition"]: r for r in res["effect_sizes"].to_dict(orient="records")}, res["bottlenecks"]


def bipma(data, spec, target, perms, seed, outcome_level=80, scale=None):
    """Combined IPMA + NCA (Richter et al., 2020): importance, performance and necessity in kind and in degree."""
    base = ipma(data, spec, target, scale=scale)
    fit = fit_base(data, spec)
    sc, _ = _scores100(data, spec, fit, scale)
    conds = [r["construct"] for r in base["ipma"]]
    eff, bott = _nca_rows(sc, target, conds, perms, seed)
    lvl = float(round(outcome_level / 10.0) * 10)
    rows = []
    for r in base["ipma"]:
        c = r["construct"]; e = eff[c]
        row = [b for b in bott[c].to_dict(orient="records") if abs(b["outcome_level_pct"] - lvl) < 1e-9][0]
        supported = bool(e["d"] >= .10 and e["p_value"] < .05)
        rows.append({**r, "d": e["d"], "p_value": e["p_value"], "necesidad": "Respaldada" if supported else "No respaldada",
                     "nivel_requerido_pct": row["required_condition_pct"] if supported else None,
                     "casos_bajo_pct": row["pct_cases_below"] if supported else None})
    lectura = list(base["lectura"][:2])
    both = [r["construct"] for r in rows if r["necesidad"] == "Respaldada" and r["prioridad"] == "Prioridad de mejora"]
    nec_only = [r["construct"] for r in rows if r["necesidad"] == "Respaldada"]
    lectura.append("La importancia (PLS) mide cuánto aporta un constructo en promedio; la necesidad (NCA) mide si su ausencia impide alcanzar niveles altos del resultado. Son lógicas distintas y complementarias: ninguna sustituye a la otra.")
    if nec_only:
        lectura.append("Con necesidad cuantitativa respaldada (d ≥ 0,10 y p < 0,05): " + ", ".join(nec_only) + ". Falta el argumento teórico en cada caso.")
    else:
        lectura.append("Ningún constructo cumple el criterio cuantitativo de necesidad (d ≥ 0,10 y p < 0,05).")
    if both:
        lectura.append("Prioridad máxima (importante, necesario y con desempeño bajo): " + ", ".join(both) + ".")
    return {"target": target, "bipma": rows, "mean_importance": base["mean_importance"],
            "mean_performance": base["mean_performance"], "outcome_level": lvl, "permutations": perms, "seed": seed,
            "ipma": base["ipma"], "lectura": lectura,
            "nota": f"Necesidad: CE-FDH sobre puntuaciones 0-100, alcance empírico (mínimos y máximos observados de las puntuaciones), nivel objetivo del resultado = {lvl:.0f} % de su rango, {perms} permutaciones, semilla {seed}."}


def nca_robustness(data, spec, outcome, perms, seed, scale=None):
    """SCoRe item 36: local part of the six robustness checks (the other two need R: alternative ceiling and outliers)."""
    fit = fit_base(data, spec)
    sc, _ = _scores100(data, spec, fit, scale)
    conds = _antecedents(spec, outcome)
    if not conds:
        raise ValueError("Ningún constructo precede al resultado elegido.")
    base, bott = _nca_rows(sc, outcome, conds, perms, seed)
    verdict = lambda d, p, dt=.10, pt=.05: bool(d >= dt and p < pt)
    theo = None
    if scale is not None:
        b = {c: {"min": 0.0, "max": 100.0} for c in sc}
        theo, _ = _nca_rows(sc, outcome, conds, perms, seed, "theoretical", b)
    rows, summary = [], []
    for c in conds:
        e = base[c]; v0 = verdict(e["d"], e["p_value"])
        r = {"construct": c, "d": e["d"], "p_value": e["p_value"], "veredicto_base": v0}
        r["c2_alcance_teorico"] = (None if theo is None else verdict(theo[c]["d"], theo[c]["p_value"]))
        r["c2_d_teorico"] = None if theo is None else theo[c]["d"]
        r["c3_d_alternativo_0_20"] = verdict(e["d"], e["p_value"], dt=.20)
        r["c4_p_alternativo_0_01"] = verdict(e["d"], e["p_value"], pt=.01)
        levels = {b["outcome_level_pct"]: b for b in bott[c].to_dict(orient="records")}
        r["c6_nivel_requerido_50_80_90"] = " / ".join(_es(levels[l]["required_condition_pct"], 1) if isinstance(levels[l]["required_condition_pct"], (int, float)) else str(levels[l]["required_condition_pct"]) for l in (50.0, 80.0, 90.0))
        executed = [r["c3_d_alternativo_0_20"], r["c4_p_alternativo_0_01"]] + ([] if theo is None else [r["c2_alcance_teorico"]])
        r["coherente_con_base"] = all(x == v0 for x in executed)
        rows.append(r)
    n_exec = 2 + (0 if theo is None else 1) + 1
    lectura = [f"Se ejecutaron {n_exec} de las 6 comprobaciones de robustez en el motor local (umbral de d, umbral de p, niveles objetivo del resultado" + ("" if theo is None else ", alcance teórico") + "). Faltan " + ("el alcance teórico (declare el rango de la escala), " if theo is None else "") + "el ceiling alternativo (CE-FDH frente a CR-FDH) y el análisis con y sin atípicos, que requieren R."]
    for r in rows:
        if r["veredicto_base"]:
            lectura.append(f"{r['construct']}: la necesidad cuantitativa " + ("se mantiene" if r["coherente_con_base"] else "es frágil: cambia con algún umbral o alcance alternativo") + ".")
        else:
            lectura.append(f"{r['construct']}: no se respalda la necesidad en la base; " + ("sigue sin respaldarse" if r["coherente_con_base"] else "algún criterio alternativo la respaldaría, pero eso no justifica ajustar los umbrales después de ver los datos") + ".")
    scores_csv = pd.DataFrame({k: v for k, v in sc.items() if k == outcome or k in conds}).round(8).to_csv(index=False)
    return {"outcome": outcome, "robustness": rows, "executed_local": n_exec, "required": 6, "scale_declared": scale is not None,
            "permutations": perms, "seed": seed, "scores_csv": scores_csv, "lectura": lectura,
            "nota": "Los umbrales alternativos (d ≥ 0,20; p < 0,01) se fijaron antes del análisis. Los umbrales base no deben cambiarse tras ver los resultados."}


def _p_intercept_1_4(slope, effect):
    b = 1 - effect - slope / 2
    if b >= 0 and b + slope <= 1: return b
    b = 1 - math.sqrt(2 * effect * slope)
    if b >= 0 and b + slope >= 1: return b
    b = 0.5 - effect * slope
    if b < 0 and b + slope >= 1: return b
    return math.sqrt(2 * (1 - effect) * slope) - slope


def _nca_random(n, intercept, slope, rng):
    """Uniform X and Y in the feasible area under the ceiling line (corner 1), as NCA::nca_random."""
    xs, ys = [], []
    while len(xs) < n:
        x, y = rng.random(2 * n), rng.random(2 * n)
        ok = y < np.minimum(1.0, intercept + slope * x)
        xs.extend(x[ok].tolist()); ys.extend(y[ok].tolist())
    return np.array(xs[:n]), np.array(ys[:n])


def nca_power(sizes, effects, slope, p_threshold, rep, test_rep, seed, progress=None):
    """Simulation-based power of the CE-FDH permutation test (port of NCA::nca_power, corner 1, uniform X and Y)."""
    rng = np.random.default_rng(seed)
    b = {"X": {"min": 0.0, "max": 1.0}, "Y": {"min": 0.0, "max": 1.0}}
    rows = []
    for n in sizes:
        for eff in effects:
            if not 0 < eff < 1:
                raise ValueError("El tamaño del efecto debe estar entre 0 y 1.")
            icpt = _p_intercept_1_4(slope, eff)
            hits = 0
            for r in range(rep):
                if progress and r % max(1, rep // 5) == 0:
                    progress(f"Potencia · n = {n}, d = {eff} · {r}/{rep}")
                x, y = _nca_random(n, icpt, slope, rng)
                bd = ncaf.Bounds(0.0, 1.0, 0.0, 1.0)
                d_obs, *_ = ncaf.effect_size_ce_fdh(x, y, bd)
                cnt = 0
                for _ in range(test_rep):
                    d_p, *_ = ncaf.effect_size_ce_fdh(x[rng.permutation(n)], y, bd)
                    cnt += d_p >= d_obs
                hits += ((cnt + 1) / (test_rep + 1)) <= p_threshold
            rows.append({"n": int(n), "d_objetivo": float(eff), "potencia": hits / rep, "adecuada": hits / rep >= .80})
    lectura = ["La potencia es la probabilidad de detectar una condición necesaria que realmente existe con ese tamaño del efecto y esa muestra; se considera adecuada a partir de 0,80.",
               "Úsela antes del estudio, con un tamaño del efecto objetivo justificado. Calculada con el efecto observado (a posteriori) solo informa para estudios futuros y no justifica el tamaño de la muestra actual."]
    ok = [r for r in rows if r["adecuada"]]
    lectura.append(("Combinaciones con potencia ≥ 0,80: " + "; ".join(f"n = {r['n']}, d = {_es(r['d_objetivo'], 2)}" for r in ok) + ".") if ok
                   else "Ninguna combinación alcanza potencia 0,80: aumente la muestra o apunte a un efecto mayor.")
    return {"power": rows, "rep": rep, "test_rep": test_rep, "slope": slope, "p_threshold": p_threshold, "seed": seed,
            "lectura": lectura, "nota": f"Simulación con {rep} réplicas y {test_rep} permutaciones por prueba; X e Y uniformes, línea de techo con pendiente {slope}, alcance (0, 1). Error de Monte Carlo aproximado ±{_es(1.96*math.sqrt(.25/rep), 2)}."}

"""Smoke and reference tests for the additional local analyses (no R required)."""
import json
import math
import sys
from pathlib import Path
import numpy as np
import pandas as pd
sys.path.insert(0, str(Path(__file__).parent / "assets" / "py"))
import bridge
import extras

assert math.isclose(extras.t_cdf(2.0, 10), 0.9633059826, abs_tol=1e-8)   # reference: scipy.stats.t.cdf(2, 10)
assert math.isclose(extras.p_two_sided(2.228138852, 10), 0.05, abs_tol=1e-6)

rng = np.random.default_rng(731)
n = 300
f, w = rng.normal(size=n), rng.normal(size=n)
v = .6 * f + .8 * rng.normal(size=n)
y = .45 * v + .3 * f + .2 * v * w + .8 * rng.normal(size=n)
cols = {}
for name, x in (("FAC", f), ("UTI", v), ("INT", y), ("MOD", w)):
    for j in range(3):
        cols[f"I{len(cols)}"] = np.clip(np.round(4 + x + .65 * rng.normal(size=n)), 1, 7)
df = pd.DataFrame(cols)
cfg = {"seed": 7, "constructs": [{"id": f"C{k+1}", "type": "R", "items": [3*k, 3*k+1, 3*k+2]} for k in range(4)],
       "paths": [["C1", "C2"], ["C2", "C3"], ["C1", "C3"], ["C4", "C3"], ["C4", "C2"]]}

def call(action, data=df, **options):
    payload = {"action": action, "csv": data.to_csv(index=False), "contract": cfg, "options": options}
    return json.loads(bridge.dispatch(json.dumps(payload)))

def call_power(**options):
    options.setdefault("slope", 1); options.setdefault("p", .05); options.setdefault("seed", 5)
    return json.loads(bridge.dispatch(json.dumps({"action": "power", "options": options})))

spec_obj = bridge.build({"action": "x", "csv": df.to_csv(index=False), "contract": cfg, "options": {}})[1]

r = call("indirect", reps=200)
main = next(e for e in r["effects"] if e["path"] == "C1 → C2 → C3")
assert abs(main["total_effect"]-(main["direct"]+main["beta"]))<1e-9 and main["significativo"] and main["ci2.5"] < main["beta"] < main["ci97.5"] and main["p_value"] < .001
assert math.isclose(main["t"], main["beta"] / main["boot_se"], rel_tol=1e-9)

r = call("ipma", target="C3")
assert {e["construct"] for e in r["ipma"]} == {"C1", "C2", "C4"}
assert all(0 <= e["performance"] <= 100 for e in r["ipma"])
# IPMA de indicadores (Ringle y Sarstedt, 2016): la importancia de los indicadores de un bloque suma la del constructo y los pesos reescalados suman 1.
for e in r["ipma"]:
    block = [x for x in r["indicators"] if x["construct"] == e["construct"]]
    assert math.isclose(sum(x["importance"] for x in block), e["importance"], rel_tol=1e-12)
    assert math.isclose(sum(x["weight_rescaled"] for x in block), 1.0, rel_tol=1e-12)
    assert all(0 <= x["performance"] <= 100 for x in block)
assert r["indicators_skipped"] == [] and r["mean_importance_indicators"] is not None

r = call("predict", folds=5)
assert r["esquema"] == "DA" and len(r["predictions"]) == n
assert len(r["metrics"]) == 6 and all(m["PLS_MAPE"] > 0 for m in r["metrics"]) and len(r["insample"]) == 6

r = call("cvpat", folds=5)
glob = [e for e in r["cvpat"] if e["construct"] == "Global"]
assert len(glob) == 2 and all(0 <= e["p_one"] <= 1 for e in glob)

blocks = {**spec_obj.constructs, "C2": {"type": "single_item", "indicators": ["I3"]}}
unequal = extras.pls.ModelSpec(blocks, spec_obj.paths, {})
summaries = pd.DataFrame(extras.cvpat(df, unequal, 5, 7)["cvpat"])
for _, rows in summaries.groupby("benchmark"):
    rows = rows.set_index("construct")
    for key in ("loss_PLS", "loss_benchmark", "diferencia"):
        assert math.isclose(rows.loc["Global", key], (rows.loc["C2", key] + 3*rows.loc["C3", key])/4)
    assert not math.isclose(rows.loc["Global", "loss_PLS"], rows.loc[["C2", "C3"], "loss_PLS"].mean())

r = call("modmed", x="C1", m="C2", y="C3", w="C4", stage="first", reps=150)
assert r["n_boot_valid"] > 100 and len(r["conditional"]) == 3
# Under a first-stage-null data-generating process the index must be small.
assert abs(r["index"][0]["estimate"]) < .1
assert {(row["predictor"], row["outcome"]) for row in r["equations"]} >= {("C4", "C3"), ("C1 × C4", "C2")}
without_direct = extras.pls.ModelSpec(spec_obj.constructs, [edge for edge in spec_obj.paths if edge != ("C1", "C3")], {})
terms = extras._modmed_terms(without_direct, "C1", "C2", "C3", "C4", "second")
assert terms["C2"] == [("C1",), ("C4",)]
assert ("C1",) not in terms["C3"]
r2 = call("modmed", x="C1", m="C2", y="C3", w="C4", stage="second", reps=150)
assert r2["index"][0]["estimate"] > 0           # second-stage moderation was simulated (v*w -> y)

r = call("fimix", kmax=3, starts=4)
assert [c["K"] for c in r["criteria"]] == [1, 2, 3] and r["selected_k"] in (1, 2, 3)
assert sum(s["n"] for s in r["segments"]) == n

# MICOM: composite with different loadings per group must fail step 2; identical groups must pass.
grp = np.arange(n) % 2
same = df.copy(); same["GROUP"] = grp
r = call("micom", same, perms=60)
# Reference values from cSEM 0.7.1 testMICOM on the same data and split (validation/validate_native.R, rows M1-M3).
ref = {"C1": (0.9999814, -0.02469, 0.1144), "C2": (0.9996579, -0.12834, -0.0304), "C3": (0.9982913, -0.09667, -0.1771), "C4": (0.9718974, -0.00036, 0.2248)}
for e in r["micom"]:
    c, dm, dv = ref[e["construct"]]
    assert abs(e["c_corr"] - c) < 5e-4 and abs(e["dif_media"] - dm) < 5e-4 and abs(e["dif_logvar"] - dv) < 5e-4, e
assert [e["paso2"] for e in r["micom"]] == [True, True, False, True]   # C3 fails step 2 in cSEM too (p = 0.030)
broken = df.copy()
broken.loc[grp == 1, ["I0", "I1", "I2"]] = rng.normal(4, 1.5, size=(int((grp == 1).sum()), 3)).round().clip(1, 7)
broken.loc[grp == 1, "I0"] = 8 - broken.loc[grp == 1, "I0"]
broken["GROUP"] = grp
r = call("micom", broken, perms=60)
assert not next(e for e in r["micom"] if e["construct"] == "C1")["paso2"]

# LM benchmark uses direct antecedents (DA), as seminr::predict_DA; the mediator's indicators must enter the model for C3
tr, te = df.iloc[:200], df.iloc[200:]
lm = extras._lm_da(tr, te, spec_obj)
assert set(lm.columns) == {"I3","I4","I5","I6","I7","I8"}
Xda = np.column_stack([np.ones(200), tr[["I3","I4","I5","I0","I1","I2","I9","I10","I11"]].astype(float).to_numpy()])
b, *_ = np.linalg.lstsq(Xda, tr["I6"].astype(float).to_numpy(), rcond=None)
Xte = np.column_stack([np.ones(len(te)), te[["I3","I4","I5","I0","I1","I2","I9","I10","I11"]].astype(float).to_numpy()])
assert np.allclose(lm["I6"].to_numpy(), Xte @ b)

# BIPMA: importance/performance joined with NCA; necessity only when d >= 0.10 and p < 0.05
r = call("bipma", target="C3", perms=100, level=80)
assert {x["construct"] for x in r["bipma"]} == {"C1", "C2", "C4"}
for x in r["bipma"]:
    assert (x["necesidad"] == "Respaldada") == (x["d"] >= .10 and x["p_value"] < .05)
    assert (x["nivel_requerido_pct"] is None) == (x["necesidad"] != "Respaldada")
assert math.isclose(next(x for x in r["bipma"] if x["construct"] == "C1")["d"], 0.2174, abs_tol=0.00005)   # equals NCA 5.1.0 CE-FDH on the 0-100 scores

# NCA robustness: 3 local checks, 6 required, scale declaration adds the theoretical-scope check
r = call("ncarob", outcome="C3", perms=100)
assert r["required"] == 6 and r["executed_local"] == 3 and not r["scale_declared"]
r2 = call("ncarob", outcome="C3", perms=100, scale_min=1, scale_max=7)
assert r2["executed_local"] == 4 and r2["scale_declared"]
assert all(x["c2_alcance_teorico"] is not None for x in r2["robustness"])

# NCA power: monotone in n and in d; no result without enough replications is called adequate
rp = call_power(sizes=[30, 150], effects=[0.2, 0.5], rep=60, test_rep=60)
pw = {(x["n"], x["d_objetivo"]): x["potencia"] for x in rp["power"]}
assert pw[(150, 0.5)] >= pw[(30, 0.5)] and pw[(150, 0.5)] >= pw[(150, 0.2)] and pw[(150, 0.5)] > .8
assert all(x["adecuada"] == (x["potencia"] >= .8) for x in rp["power"])
# CVPAT: IA is the training mean of each indicator (seminrExtras definition); no duplicate "Media muestral" benchmark
rc = call("cvpat", folds=5)
assert {x["benchmark"] for x in rc["cvpat"]} == {"Media de indicadores (IA)", "Modelo lineal (LM)"}
# IPMA with a declared scale: performance moves when the declared range is wider than the observed one
r1 = call("ipma", target="C3"); r2 = call("ipma", target="C3", scale_min=0, scale_max=10)
assert r2["ipma"][0]["performance"] != r1["ipma"][0]["performance"] and "0 a 10" in r2["nota"]

# 0-100 scores must be an exact linear transform of the PLS scores, also when the observed ranges of the indicators of a
# block differ (no declared scale); otherwise IPMA importance and the NCA d of BIPMA/robustness disagree with the main NCA.
import plspm_fallback as _pls
d2 = df.copy(); d2["I0"] = d2["I0"].clip(lower=3)
spec2 = _pls.ModelSpec({f"C{k+1}": {"type": "reflective", "indicators": [f"I{3*k+j}" for j in range(3)]} for k in range(4)},
                       [tuple(p) for p in cfg["paths"]], {})
fit2 = _pls.fit_plspm(d2, spec2)
sc2, _ = extras._scores100(d2, spec2, fit2)
for c in sc2:
    assert np.corrcoef(sc2[c], fit2["scores"][c])[0, 1] > 1 - 1e-10, c

# ---------------------------------------------------------------- Regresiones de la auditoría independiente (2026-12-11)
import nca_fallback as _ncaf
B100 = _ncaf.Bounds(0.0, 100.0, 0.0, 100.0)
# PLS-01: CE-FDH con alcance teórico = NCA 5.1.0 (p_ce_ceiling + p_scope_ceiling). Valores de referencia calculados con
# esas rutinas: 5900/10000 y 1020/10000; un único punto de techo con Y por debajo del máximo teórico: 6500/10000.
for pts, ref in (([(20, 30), (50, 60), (80, 70)], .59), ([(8, 80), (10, 98), (90, 98)], .102), ([(30, 50), (60, 40), (90, 20)], .65)):
    xx, yy = np.array([p[0] for p in pts], float), np.array([p[1] for p in pts], float)
    assert math.isclose(_ncaf.effect_size_ce_fdh(xx, yy, B100)[0], ref, abs_tol=1e-12), (pts, ref)
    # Con alcance empírico el resultado no cambia respecto del motor original (el primer punto del techo está en el mínimo).
    eb = _ncaf._empirical_bounds(xx, yy)
    assert eb.x_min == min(p[0] for p in pts)
# La prueba de permutación usa la misma geometría que d (misma secuencia aleatoria que permutation_pvalue).
rng_t = np.random.default_rng(3); xt = rng_t.uniform(20, 90, 25); yt = np.minimum(rng_t.uniform(10, 95, 25), xt + 10)
dt = pd.DataFrame({"X": xt, "Y": yt}); bfile = {"X": {"min": 0, "max": 100}, "Y": {"min": 0, "max": 100}}
res_t = _ncaf.run_nca(dt, "Y", ["X"], "theoretical", bfile, 199, 11, 10)["effect_sizes"].iloc[0]
d_t = extras._ce_fdh_effect(xt, yt, B100)[0]; rr = np.random.default_rng(11)
cnt = sum(extras._ce_fdh_effect(xt[rr.permutation(25)], yt, B100)[0] >= d_t for _ in range(199))
assert math.isclose(res_t["d"], d_t) and math.isclose(res_t["p_value"], (cnt + 1) / 200)
# Puntuaciones fuera del alcance declarado: no se calcula la zona de techo.
try:
    extras._ce_fdh_effect(np.array([-5., 50.]), np.array([10., 60.]), B100); raise AssertionError("debió fallar")
except ValueError:
    pass
# PLS-02: tres estados en los cuellos de botella. Y = 80, 90 y 100 no están soportados por ningún caso: NA sin recuento.
xx, yy = np.array([20., 50., 80.]), np.array([30., 60., 70.])
bt = _ncaf.bottleneck_table(_ncaf.effect_size_ce_fdh(xx, yy, B100)[3], xx, B100, 10).to_dict(orient="records")
by = {r["outcome_level_pct"]: r for r in bt}
assert all(by[l]["required_condition_pct"] == "NA" and by[l]["n_cases_below"] is None for l in (80.0, 90.0, 100.0))
assert by[70.0]["required_condition_actual"] == 80.0 and by[70.0]["n_cases_below"] == 2
assert by[0.0]["required_condition_actual"] == 20.0 and by[0.0]["n_cases_below"] == 0
bt0 = _ncaf.bottleneck_table([(0.0, 40.0), (50.0, 70.0)], np.array([0., 50.]), B100, 10).to_dict(orient="records")
assert bt0[0]["required_condition_pct"] == "NN" and bt0[4]["required_condition_pct"] == "NN" and bt0[5]["required_condition_pct"] == 50.0
# Gráfico del NCA principal con alcance teórico: la línea empieza en el mínimo teórico (misma geometría que el área).
pn = json.loads(bridge.dispatch(json.dumps({"action": "nca", "csv": df.to_csv(index=False), "contract": cfg, "scale": [1, 7],
                                            "outcome": "C3", "conditions": ["C1"], "ceiling": "ce_fdh", "perms": 20, "seed": 3})))
assert pn["plots"]["C1"]["ceiling"][0][0] == 0.0
# PLS-03: una escala declarada incompatible con los datos se rechaza antes de transformar (sin recortar), en todos los módulos.
for action, extra_opts in (("ipma", {"target": "C3"}), ("bipma", {"target": "C3", "perms": 20}), ("ncarob", {"outcome": "C3", "perms": 20}), ("scores100", {})):
    try:
        call(action, scale_min=1, scale_max=5, **extra_opts); raise AssertionError(action)
    except ValueError as e:
        assert "no es compatible" in str(e) and "I0 (rango observado 1 a 7" in str(e), (action, str(e))
try:
    bridge.dispatch(json.dumps({"action": "nca", "csv": df.to_csv(index=False), "contract": cfg, "scale": [1, 5],
                                "outcome": "C3", "conditions": ["C1"], "ceiling": "ce_fdh", "perms": 20, "seed": 3})); raise AssertionError("nca")
except ValueError as e:
    assert "no es compatible" in str(e)
d67 = pd.DataFrame({f"I{j}": np.random.default_rng(j).integers(6, 8, 24) for j in range(12)})
try:
    extras._check_scale(d67, spec_obj, (1, 5)); raise AssertionError("escala 1-5 con datos 6-7")
except ValueError as e:
    assert "rango observado 6 a 7; 24 fila(s)" in str(e)
for bad_scale in ((5, 5), (7, 1)):
    try:
        extras._check_scale(df, spec_obj, bad_scale); raise AssertionError(bad_scale)
    except ValueError:
        pass
# PLS-04: MICOM local sin permutaciones válidas no da el visto bueno. Inyección de fallo: fallan todas las reestimaciones
# permutadas (una permutación fallida consume una llamada: la del grupo A), mientras que los ajustes observados y el conjunto siguen siendo válidos.
_orig_fit = extras.pls.fit_plspm
for fail_upto, expect in ((None, None), (2 + 10, "none"), (4, "few")):
    calls = {"n": 0}
    def _flaky(*a, **k):
        calls["n"] += 1
        if fail_upto is not None and 3 <= calls["n"] <= fail_upto:
            raise RuntimeError("fallo inyectado")
        return _orig_fit(*a, **k)
    extras.pls.fit_plspm = _flaky
    try:
        rm = call("micom", same, perms=10)
    finally:
        extras.pls.fit_plspm = _orig_fit
    if expect is None:
        assert rm["evaluable"] and all(e["perm_validas"] == 10 and e["paso2_estado"] == "Evaluado" for e in rm["micom"])
        continue
    valid = 0 if expect == "none" else 8
    assert not rm["evaluable"], expect
    for e in rm["micom"]:
        assert e["paso2"] is None and e["resultado"] == "No evaluable" and e["perm_validas"] == valid and e["perm_descartadas"] == 10 - valid, e
    assert any("no evaluable" in t for t in rm["lectura"]) and not any(t.startswith("Paso 2 superado") for t in rm["lectura"])
# Indicador único: «no aplicable», no «no evaluable».
cfg1 = {**cfg, "constructs": cfg["constructs"][:3] + [{"id": "C4", "type": "R", "items": [9]}]}
rm1 = json.loads(bridge.dispatch(json.dumps({"action": "micom", "csv": same.to_csv(index=False), "contract": cfg1, "options": {"perms": 20}})))
c4 = next(e for e in rm1["micom"] if e["construct"] == "C4")
assert c4["paso2"] is True and c4["paso2_estado"].startswith("No aplicable") and c4["perm_validas"] is None
# PLS-08: CVPAT con un empate exacto (el LM devuelve exactamente las predicciones de PLS): t y ambos p ausentes en las filas
# frente al LM, nunca p bilateral = 0; las filas frente a la media siguen evaluándose.
_orig_lm = extras._lm_da
def _lm_equal(train, test, spec):
    return extras.pls.predict_endogenous_indicators(test, extras.pls.fit_plspm(train, spec), spec)
extras._lm_da = _lm_equal
try:
    rcv = call("cvpat", folds=5)
finally:
    extras._lm_da = _orig_lm
lm_rows = [x for x in rcv["cvpat"] if x["benchmark"].startswith("Modelo lineal")]
assert lm_rows and all(x["evaluable"] is False and x["t"] is None and x["p_one"] is None and x["p_value"] is None and x["diferencia"] == 0 for x in lm_rows), lm_rows
assert all(x["evaluable"] is True and x["p_value"] is not None for x in rcv["cvpat"] if x["benchmark"].startswith("Media")), rcv["cvpat"]
assert any("no evaluable" in t and "idénticas" in t for t in rcv["lectura"])
# Diferencias constantes nulas y no nulas: no evaluables; con variación, la t emparejada habitual.
for dd in (np.zeros(30), np.full(30, .3), np.full(30, -.3)):
    t_, p1_, p2_, ok_ = extras._cvpat_paired_t(dd)
    assert not ok_ and all(math.isnan(v) for v in (t_, p1_, p2_))
t_, p1_, p2_, ok_ = extras._cvpat_paired_t(np.array([-.2, -.1, -.3, 0., -.25]))
assert ok_ and t_ < 0 and p1_ < .05 and math.isclose(p2_, 2 * p1_, rel_tol=1e-9)
# PLS-07: con un Q²predict ≤ 0 en algún indicador la valoración lo declara y se cuenta por constructo.
rp7 = call("predict", folds=5)
for c in rp7["constructs"]:
    q2n = sum(m["Q2_predict"] <= 0 for m in rp7["metrics"] if m["indicator"] in spec_obj.constructs[c["construct"]]["indicators"])
    assert c["Q2_no_positivo"] == q2n and (("Q² ≤ 0" in c["valoracion"]) == (q2n > 0))
assert extras._es(0.1234) == "0,123" and extras._ep(0.0004) == "< 0,001" and extras._ep(0.05) == "= 0,050"
print("PASS: IPMA, PLSpredict, CVPAT, indirect effects, moderated mediation, FIMIX-PLS, MICOM, BIPMA, NCA robustness and power")

# Ningún pliegue sin convergencia puede alimentar los indicadores publicados.
from unittest.mock import patch
for action in ("predict", "cvpat"):
    with patch.object(bridge.pls, "fit_plspm", return_value={
        "engine": dict(converged=False, iterations=1000, tol=1e-7)
    }):
        try:
            call(action, folds=5)
        except ValueError as exc:
            assert "pliegue 1 sin convergencia" in str(exc) or "no ha convergido" in str(exc), str(exc)
        else:
            raise AssertionError(action + " aceptó un pliegue no convergente")
print("PASS: bloqueo de predicciones no convergentes")

# Auditoría 2026-12-12 · 01: ningún análisis adicional se calcula sobre un ajuste base sin convergencia (caso 227).
x227 = np.random.default_rng(227).integers(1, 8, (30, 9))
df227 = pd.DataFrame(x227, columns=[f"I{i}" for i in range(9)])
cfg227 = dict(seed=20260712, bootstrap=0, constructs=[dict(id=f"C{i+1}", type="R", items=list(range(3*i, 3*i+3))) for i in range(3)],
              paths=[["C1", "C2"], ["C1", "C3"], ["C2", "C3"]])
opts227 = dict(kmax=3, starts=4, outcome="C3", perms=50, target="C3", folds=5, scale_min=1, scale_max=7, reps=50)
for action in ("estimate", "fimix", "ncarob", "ipma", "bipma", "cvpat", "predict", "scores100", "indirect"):
    try:
        bridge.dispatch(json.dumps(dict(action=action, csv=df227.to_csv(index=False), contract=cfg227, options=opts227)))
    except ValueError as exc:
        assert "converg" in str(exc), (action, str(exc))
    else:
        raise AssertionError(action + " devolvió resultados sobre un ajuste sin convergencia")
print("PASS: análisis adicionales bloqueados sin convergencia del ajuste base (caso 227)")

# 02, 06 y 07: FIMIX con denominadores coherentes, K solicitado ≤ máximo y convergencia del EM registrada.
rf = call("fimix", kmax=3, starts=4, k=2)
nn = sum(s["n"] for s in rf["segments"])
assert rf["selected_k"] == 2 and rf["requested_k"] == 2
for s in rf["segments"]:
    assert math.isclose(s["asignados_pct"], 100 * s["n"] / nn) and 0 < s["peso_mezcla_pct"] < 100
assert math.isclose(rf["criteria"][1]["tamano_min_pct"], min(s["asignados_pct"] for s in rf["segments"]))
assert rf["em"]["converged"] and all(r["convergencia"] == "Sí" for r in rf["criteria"])
try:
    call("fimix", kmax=3, starts=4, k=5)
except ValueError as exc:
    assert "supera el máximo" in str(exc)
else:
    raise AssertionError("FIMIX sustituyó en silencio K = 5 por otra solución")
data_f, spec_f, _, _ = bridge.build(dict(csv=df.to_csv(index=False), contract=cfg))
rf1 = extras.fimix(data_f, spec_f, kmax=3, starts=3, seed=1, max_iter=2)
assert all(r["convergencia"] != "Sí" for r in rf1["criteria"] if r["K"] > 1) and rf1["selected_k"] == 1
print("PASS: FIMIX coherente (asignados frente a peso de la mezcla), K ≤ máximo y EM con convergencia registrada")

# 08: CE-FDH independiente del orden de las filas con empates en X.
import nca_fallback as ncaf_t
for X, Y in [((0, 0, 1, 2), (0, 1, 2, 3)), ((0, 0, 1, 2), (1, 0, 2, 3))]:
    xx, yy = np.array(X, float), np.array(Y, float)
    assert ncaf_t.ce_fdh_peers(xx, yy) == [(0.0, 1.0), (1.0, 2.0), (2.0, 3.0)]
    assert math.isclose(ncaf_t.effect_size_ce_fdh(xx, yy, ncaf_t.Bounds(0, 2, 0, 3))[0], 0.5)
print("PASS: CE-FDH sin escalones de anchura cero con empates en X")

# 09: CVPAT separa «mejor que la media» de «mejor que el modelo lineal» y no presenta la no significación como equivalencia.
rc = call("cvpat", folds=5)
txt = " ".join(rc["lectura"])
assert "no debe afirmarse capacidad predictiva" not in txt
ia = {r["construct"] for r in rc["cvpat"] if r["benchmark"].startswith("Media") and r["evaluable"] and r["p_one"] < .05}
lm = {r["construct"] for r in rc["cvpat"] if r["benchmark"].startswith("Modelo lineal") and r["evaluable"] and r["p_one"] < .05}
for c in ia - lm:
    assert f"{c}: el modelo predice mejor que usar la media de entrenamiento. Con estos datos no podemos concluir que mejore al modelo lineal." in rc["lectura"]
print("PASS: lectura de CVPAT frente a la media y al modelo lineal")

# ---------------------------------------------------------------- Auditoría posterior al PR #43 (fallan en b191616)
rng01 = np.random.default_rng(42)
a01 = rng01.uniform(1, 3, 100); b01 = rng01.uniform(4, 6, 100)
d01 = pd.DataFrame(dict(I0=a01, I1=b01, I2=7 - .2 * a01 - .7 * b01 + rng01.normal(0, .15, 100)))
s01 = bridge.pls.ModelSpec({f"C{i+1}": {"type": "single_item", "indicators": [f"I{i}"]} for i in range(3)}, [("C1", "C3"), ("C2", "C3")], {})
# 01: con importancias negativas no hay recomendación de gestión; el signo se conserva.
r01 = extras.ipma(d01, s01, "C3", scale=(1, 7))
assert all(r["importance"] < 0 and r["prioridad"] == extras.INVERSE_LABEL for r in r01["ipma"]), r01["ipma"]
assert not any("Prioridad de mejora" == r["prioridad"] for r in r01["ipma"])
# Signos mixtos: el antecedente inverso queda fuera y no altera la referencia de los positivos.
rows_mix = [{"importance": .5, "performance": 40}, {"importance": .2, "performance": 70}, {"importance": -.9, "performance": 10}, {"importance": 0.0, "performance": 50}]
mi_mix, mp_mix = extras._ipma_classify(rows_mix, "importance")
assert math.isclose(mi_mix, .35) and math.isclose(mp_mix, 55)
assert [r["prioridad"] for r in rows_mix] == ["Prioridad de mejora", "Posible exceso de esfuerzo", extras.INVERSE_LABEL, extras.NULL_LABEL]
# El ejemplo positivo conserva su comportamiento.
assert all(r["prioridad"] in ("Prioridad de mejora", "Mantener", "Posible exceso de esfuerzo", "Baja prioridad") for r in call("ipma", target="C3")["ipma"] if r["importance"] > 0)
print("PASS: IPMA sin recomendaciones con importancia negativa o nula")

# 02: p de permutación (b + 1)/(B + 1).
assert math.isclose(extras.perm_p(0, 199), 1 / 200) and math.isclose(extras.perm_p(9, 199), .05) and math.isclose(extras.perm_p(199, 199), 1.0)
g02 = np.repeat(["A", "B"], 50)
d02 = d01.copy(); d02["I0"] = np.arange(100)
m02 = extras.micom(d02, s01, g02, 500, 7)["micom"][0]
assert m02["p_media"] > 0 and math.isclose(m02["p_media"], 1 / 501), m02["p_media"]
print("PASS: MICOM sin p = 0 con permutaciones aleatorias")

# 03: una variable binaria rara no interrumpe MICOM; el paso 3 de varianzas queda no evaluable, nunca «total».
d03 = d01.copy(); d03["I0"] = 0.0; d03.loc[[0, 50], "I0"] = 1.0
for g03 in (g02, g02[::-1].copy()):
    r03 = extras.micom(d03, s01, g03, 500, 7)
    c1 = r03["micom"][0]
    assert c1["paso3_var"] is None and c1["resultado"] != "Invariancia total" and "no evaluable" in c1["resultado"], c1
    assert all(r["paso2"] is not None for r in r03["micom"])
d03b = d01.copy(); d03b["I0"] = 0.0; d03b.loc[[0, 1], "I0"] = 1.0   # un grupo observado constante
c1b = extras.micom(d03b, s01, g02, 200, 7)["micom"][0]
assert c1b["paso3_var"] is None and c1b["paso3_var_estado"].startswith("No evaluable: varianza nula")
print("PASS: MICOM con varianzas nulas: contraste no evaluable sin interrumpir el análisis")

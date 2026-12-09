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
assert extras._es(0.1234) == "0,123" and extras._ep(0.0004) == "< 0,001" and extras._ep(0.05) == "= 0,050"
print("PASS: IPMA, PLSpredict, CVPAT, indirect effects, moderated mediation, FIMIX-PLS, MICOM, BIPMA, NCA robustness and power")

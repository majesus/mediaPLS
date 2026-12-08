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

r = call("indirect", reps=200)
main = next(e for e in r["effects"] if e["path"] == "C1 → C2 → C3")
assert abs(main["total_effect"]-(main["direct"]+main["beta"]))<1e-9 and main["significativo"] and main["ci2.5"] < main["beta"] < main["ci97.5"] and main["p_value"] < .001
assert math.isclose(main["t"], main["beta"] / main["boot_se"], rel_tol=1e-9)

r = call("ipma", target="C3")
assert {e["construct"] for e in r["ipma"]} == {"C1", "C2", "C4"}
assert all(0 <= e["performance"] <= 100 for e in r["ipma"])

r = call("predict", folds=5)
assert r["esquema"] == "DA" and len(r["predictions"]) == n
assert len(r["metrics"]) == 6 and all(m["PLS_MAPE"] > 0 for m in r["metrics"]) and len(r["insample"]) == 6

r = call("cvpat", folds=5)
glob = [e for e in r["cvpat"] if e["construct"] == "Global"]
assert len(glob) == 3 and all(0 <= e["p_one"] <= 1 for e in glob)

r = call("modmed", x="C1", m="C2", y="C3", w="C4", stage="first", reps=150)
assert r["n_boot_valid"] > 100 and len(r["conditional"]) == 3
# Under a first-stage-null data-generating process the index must be small.
assert abs(r["index"][0]["estimate"]) < .1
r2 = call("modmed", x="C1", m="C2", y="C3", w="C4", stage="second", reps=150)
assert r2["index"][0]["estimate"] > 0           # second-stage moderation was simulated (v*w -> y)

r = call("fimix", kmax=3, starts=4)
assert [c["K"] for c in r["criteria"]] == [1, 2, 3] and r["selected_k"] in (1, 2, 3)
assert sum(s["n"] for s in r["segments"]) == n

# MICOM: composite with different loadings per group must fail step 2; identical groups must pass.
grp = np.arange(n) % 2
same = df.copy(); same["GROUP"] = grp
r = call("micom", same, perms=60)
assert all(e["paso2"] for e in r["micom"]), r["micom"]
broken = df.copy()
broken.loc[grp == 1, ["I0", "I1", "I2"]] = rng.normal(4, 1.5, size=(int((grp == 1).sum()), 3)).round().clip(1, 7)
broken.loc[grp == 1, "I0"] = 8 - broken.loc[grp == 1, "I0"]
broken["GROUP"] = grp
r = call("micom", broken, perms=60)
assert not next(e for e in r["micom"] if e["construct"] == "C1")["paso2"]
print("PASS: IPMA, PLSpredict, CVPAT, indirect effects, moderated mediation, FIMIX-PLS and MICOM")

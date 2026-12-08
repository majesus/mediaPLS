"""Runs the mediaPLS local analyses on validation/data_validation.csv and writes python_results.json.
validate_native.R reads that file and compares every quantity against SEMinR, cSEM and NCA in native R."""
import json
import sys
import time
from pathlib import Path
import numpy as np
import pandas as pd
here = Path(__file__).parent
sys.path.insert(0, str(here.parent / "assets" / "py"))
import bridge
import extras
import nca_fallback as ncaf
import plspm_fallback as pls

SEED = 20260712
df = pd.read_csv(here / "data_validation.csv")
df.columns = ["I" + str(i) for i in range(12)]
cfg = {"seed": SEED, "bootstrap": 0, "constructs": [{"id": f"C{k+1}", "type": "R", "items": [3*k, 3*k+1, 3*k+2]} for k in range(4)],
       "paths": [["C1", "C2"], ["C2", "C3"], ["C1", "C3"], ["C4", "C3"], ["C4", "C2"]]}
quick = "--quick" in sys.argv


def call(action, data=df, **options):
    t = time.time()
    payload = {"action": action, "csv": data.to_csv(index=False), "contract": cfg, "options": options}
    out = json.loads(bridge.dispatch(json.dumps(payload)))
    print(f"  {action}: {time.time() - t:.1f} s", flush=True)
    return out

R = {"seed": SEED}
R["estimate"] = call("estimate")
R["indirect"] = call("indirect", reps=300 if quick else 2000)
R["predict"] = call("predict", folds=10, repetitions=1)
R["cvpat"] = call("cvpat", folds=10)
grp = df.copy(); grp["GROUP"] = ["A", "B"] * (len(df) // 2)
payload = {"action": "micom", "csv": grp.to_csv(index=False), "contract": cfg, "options": {"perms": 199 if quick else 499}}
R["micom"] = json.loads(bridge.dispatch(json.dumps(payload)))
R["ipma"] = call("ipma", target="C3", scale_min=1, scale_max=7)
R["modmed_first"] = call("modmed", x="C1", m="C2", y="C3", w="C4", stage="first", reps=200 if quick else 1000)
R["modmed_second"] = call("modmed", x="C1", m="C2", y="C3", w="C4", stage="second", reps=200 if quick else 1000)
R["fimix"] = call("fimix", kmax=3, starts=10, k=2)
R["bipma"] = call("bipma", target="C3", perms=500 if quick else 1000, level=80, scale_min=1, scale_max=7)
# NCA on the 0-100 scores the app uses for BIPMA and robustness
rob = call("ncarob", outcome="C3", perms=500 if quick else 1000)
R["ncarob"] = {k: v for k, v in rob.items() if k != "scores_csv"}
(here / "scores100.csv").write_text(rob["scores_csv"])
R["power"] = call("power", sizes=[30], effects=[0.20], slope=1, p=0.05, rep=100, test_rep=100, seed=SEED)
(here / "python_results.json").write_text(json.dumps(R))
print("python_results.json written")

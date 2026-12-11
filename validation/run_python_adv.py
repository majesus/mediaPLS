"""Ejecuta con el motor local de mediaPLS las funciones avanzadas sobre validation/data_validation.csv
y escribe python_results_adv.json. validate_advanced.R las compara con SEMinR, cSEM, NCA y seminrExtras nativos."""
import json
import sys
import time
from pathlib import Path
import pandas as pd
here = Path(__file__).parent
sys.path.insert(0, str(here.parent / "assets" / "py"))
import bridge

SEED = 20260712
quick = "--quick" in sys.argv
df = pd.read_csv(here / "data_validation.csv")
df.columns = ["I" + str(i) for i in range(12)]
cfg = {"seed": SEED, "bootstrap": 0, "constructs": [{"id": f"C{k+1}", "type": "R", "items": [3*k, 3*k+1, 3*k+2]} for k in range(4)],
       "paths": [["C1", "C2"], ["C2", "C3"], ["C1", "C3"], ["C4", "C3"], ["C4", "C2"]]}
R = {"seed": SEED}


def call(action, payload_extra=None, data=df, contract=cfg, **options):
    t = time.time()
    payload = {"action": action, "csv": data.to_csv(index=False), "contract": contract, "options": options}
    payload.update(payload_extra or {})
    out = json.loads(bridge.dispatch(json.dumps(payload)))
    print(f"  {action}: {time.time() - t:.1f} s", flush=True)
    return out

# A. NCA principal con alcance teórico
perms = 500 if quick else 2000
R["nca_theo"] = call("nca", {"scale": [1, 7], "outcome": "C3", "conditions": ["C1", "C2", "C4"], "ceiling": "ce_fdh", "perms": perms, "seed": SEED})
R["nca_theo"]["perms_used"] = perms
R["scores100"] = call("scores100", scale_min=1, scale_max=7)

R["ipma"] = call("ipma", target="C3", scale_min=1, scale_max=7)

# A7-A9. Contraejemplos de la auditoría independiente (2026-12-11): alcance teórico 0-100 con el menor X observado por encima
# del mínimo teórico, un único punto de techo y niveles del resultado que ningún caso alcanza (NA, no NN).
import numpy as np
import extras
import nca_fallback as ncaf
B100 = ncaf.Bounds(0.0, 100.0, 0.0, 100.0)
cases = [[(20, 30), (50, 60), (80, 70)], [(8, 80), (10, 98), (90, 98)], [(30, 50), (60, 40), (90, 20)]]
R["nca_audit"] = []
for pts in cases:
    x = np.array([p[0] for p in pts], float); y = np.array([p[1] for p in pts], float)
    dd, _, _, peers = ncaf.effect_size_ce_fdh(x, y, B100)
    bt = ncaf.bottleneck_table(peers, x, B100, 10)
    R["nca_audit"].append({"x": x.tolist(), "y": y.tolist(), "d": dd, "levels": bt["outcome_level_pct"].tolist(),
                           "required": [None if v == "NA" else (-1 if v == "NN" else v) for v in bt["required_condition_actual"]]})

(here / "python_results_adv.json").write_text(json.dumps(R))
print("python_results_adv.json written")

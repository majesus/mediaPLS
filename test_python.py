import json
import math
import os
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent/"assets"/"py"))
import bridge
import numpy as np
import pandas as pd

workdir=Path(os.getenv("MEDIAPLS_TEST_DIR","/tmp/mediapls-test"))
payload=json.loads((workdir/"payload.json").read_text())
result=json.loads(bridge.dispatch(json.dumps(payload)))
assert len(result["paths"])==3 and len(result["boot_paths"])==3
assert math.isclose(result["paths"][0]["beta"],0.6188449937760199,abs_tol=1e-8)
assert len(result["scores"]["C3"])==240
# Auditoría: ρA local (Dijkstra y Henseler) y p bootstrap con t de Student (B − 1 g. l., convención de SEMinR)
assert all(0<r["rhoA"]<=1.0 for r in result["reliability"])
import extras
for b in result["boot_paths"]:
    assert math.isclose(b["p_two"],extras.p_two_sided(b["t"],result["boot_metadata"]["nboot"]-1),abs_tol=1e-12)
nca=json.loads(bridge.dispatch(json.dumps({"action":"nca","scores":result["scores"],"outcome":"C3",
    "conditions":["C1","C2"],"ceiling":"ce_fdh","perms":1000,"seed":20260712})))
assert len(nca["effects"])==2 and len(nca["bottlenecks"]["C1"])==11
assert math.isclose(nca["effects"][0]["d"],0.2514,abs_tol=1e-4)
for condition, plot in nca["plots"].items():
    assert len(plot["points"])==240 and len(plot["scope"])==4
    ymin,ymax=plot["scope"][2:]
    xmin,xmax=plot["scope"][:2]
    area=sum((x1-x0)*(ymax-y0) for (x0,y0),(x1,_) in zip(plot["ceiling"],plot["ceiling"][1:]))
    effect=next(row["d"] for row in nca["effects"] if row["condition"]==condition)
    assert math.isclose(area/((xmax-xmin)*(ymax-ymin)),effect,abs_tol=0.00005)
# Alcance teórico: puntuaciones 0-100 con la escala declarada; el alcance de X e Y es el rectángulo 0-100.
theo=json.loads(bridge.dispatch(json.dumps({"action":"nca","csv":payload["csv"],"contract":payload["contract"],"scale":[1,7],
    "outcome":"C3","conditions":["C1","C2"],"ceiling":"ce_fdh","perms":200,"seed":20260712})))
assert theo["scope_kind"]=="theoretical" and theo["scale"]==[1.0,7.0] and len(theo["effects"])==2
for condition, plot in theo["plots"].items():
    assert plot["scope"]==[0.0,100.0,0.0,100.0]
    assert all(0<=x<=100 and 0<=y<=100 for x,y in plot["points"])
    area=sum((x1-x0)*(100-y0) for (x0,y0),(x1,_) in zip(plot["ceiling"],plot["ceiling"][1:]))
    effect=next(row["d"] for row in theo["effects"] if row["condition"]==condition)
    assert math.isclose(area/(100*100),effect,abs_tol=0.00005)
    assert all(row["scope"]=="theoretical" for row in theo["effects"])
s100=json.loads(bridge.dispatch(json.dumps({"action":"scores100","csv":payload["csv"],"contract":payload["contract"],"options":{"scale_min":1,"scale_max":7}})))
assert s100["negative_weights"]==[] and all(0<=v<=100 for vals in s100["scores"].values() for v in vals)
(workdir/"python_reference.json").write_text(json.dumps({
    "paths":result["paths"],"r2":result["r2"],"scores":result["scores"],"nca":nca["effects"]
}))
# Audit regressions: rare indicator, exact collinearity and unrounded NCA decisions.
rare = pd.DataFrame({"I0": [0]*11+[1], "I1": range(12)})
model = {"paths": [["C1", "C2"]], "seed": 731, "bootstrap": 200,
         "constructs": [{"id": f"C{i+1}", "type": "R", "items": [i]} for i in range(2)]}
rare_fit = json.loads(bridge.dispatch(json.dumps({"action": "estimate", "csv": rare.to_csv(index=False), "contract": model})))
assert rare_fit["boot_metadata"] == {"nboot":129, "nboot_requested":200, "nboot_converged":129,
                                     "nboot_dropped":71, "nboot_minimum":180}
row = rare_fit["boot_paths"][0]
assert row["ci2.5"] is None and row["p_two"] is None and row["evidencia"] == "Remuestras válidas insuficientes"
assert math.isfinite(row["beta"])

singular = pd.DataFrame({"I0": range(20), "I1": range(20), "I2": np.arange(20)+np.sin(np.arange(20))*4})
model["constructs"].append({"id":"C3", "type":"R", "items":[2]})
model["paths"] = [["C1", "C3"], ["C2", "C3"]]
try:
    bridge.estimate({"csv": singular.to_csv(index=False), "contract": model}, lambda _: None)
except ValueError as exc:
    assert "Colinealidad perfecta en la ecuación de C3" in str(exc)
else:
    raise AssertionError("Collinearity should block the fit")

aligned = bridge.pls.aligned_paths({"weights":{"C1":[-1], "C2":[1]}, "path_coefficients":{"C1->C2":-.6}},
                                   {"weights":{"C1":[1], "C2":[1]}})
assert aligned == {"C1->C2": .6}

boundary = json.loads(bridge.dispatch(json.dumps({"action":"nca", "scores":{"C1":[0]*25+[.09996]*25+[1]*25,
                                                                              "C2":[0]*25+[1]*50},
    "outcome":"C2", "conditions":["C1"], "ceiling":"ce_fdh", "perms":1000, "seed":731})))["effects"][0]
assert math.isclose(boundary["d"], .09996) and boundary["d"] < .1 and boundary["p_value"] < .05
print("PASS: PLS-PM, bootstrap and NCA CE-FDH without R")

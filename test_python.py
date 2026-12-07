import json
import math
import os
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent/"assets"/"py"))
import bridge

payload=json.loads((Path(os.getenv("MEDIAPLS_TEST_DIR","/tmp/mediapls-test"))/"payload.json").read_text())
result=json.loads(bridge.dispatch(json.dumps(payload)))
assert len(result["paths"])==3 and len(result["boot_paths"])==3
assert math.isclose(result["paths"][0]["beta"],0.6188449937760199,abs_tol=1e-8)
assert len(result["scores"]["C3"])==240
nca=json.loads(bridge.dispatch(json.dumps({"action":"nca","scores":result["scores"],"outcome":"C3",
    "conditions":["C1","C2"],"ceiling":"ce_fdh","perms":1000,"seed":20260712})))
assert len(nca["effects"])==2 and len(nca["bottlenecks"]["C1"])==11
assert math.isclose(nca["effects"][0]["d"],0.2514,abs_tol=1e-4)
print("PASS: PLS-PM, bootstrap and NCA CE-FDH without R")

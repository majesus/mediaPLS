"""Adapt the supplied, versioned fallback engines to the console's JSON interface."""
import io
import json
import math
import pandas as pd
import plspm_fallback as pls
import nca_fallback as nca
import extras

def records(df):
    return df.to_dict(orient="records")

def estimate(payload, progress):
    progress("Preparando los datos")
    data=pd.read_csv(io.StringIO(payload["csv"]))
    cfg=payload["contract"]
    if any(c["type"]!="R" for c in cfg["constructs"]):
        raise ValueError("El motor PLS-PM local no admite bloques formativos (Mode B).")
    spec=pls.ModelSpec(
        {c["id"]: {"type":"single_item" if len(c["items"])==1 else "reflective",
                   "indicators":["I"+str(i) for i in c["items"]]} for c in cfg["constructs"]},
        [tuple(p) for p in cfg["paths"]], {})
    progress("Ajustando el modelo PLS-PM")
    fit=pls.fit_plspm(data,spec)
    if not fit["engine"]["converged"]:
        raise ValueError("El modelo no ha convergido.")
    progress("Calculando diagnósticos del modelo")
    quality=pls.measurement_quality(data,spec,fit)
    quality=quality[quality["construct"].isin([k for k,v in spec.constructs.items() if v["type"]=="reflective"])]
    htmt=pls.htmt_matrix(data,spec).rename_axis("construct").reset_index()
    result={
        "version":fit["engine"]["version"],"engine":"PLS-PM local (Python)",
        "R":"No es una ejecución de SEMinR; validación cruzada requerida",
        "paths":[{"from":a,"to":b,"beta":fit["path_coefficients"][a+"->"+b]} for a,b in spec.paths],
        "r2":[{"construct":k,"R2":v} for k,v in fit["r2"].items()],
        "loadings":[{"construct":c,"indicator":i,"loading":v} for c,items in fit["loadings"].items() for i,v in items.items()],
        "reliability":records(quality),"HTMT":records(htmt),
        "weights":[{"construct":c,"indicator":i,"weight":float(v)} for c,vals in fit["weights"].items() for i,v in zip(spec.constructs[c]["indicators"],vals)],
        "inner_VIF":records(pls.inner_vif(fit,spec)),
        "f2":records(pls.effect_sizes_f2(data,spec,fit)),
        "indirect":records(pls.indirect_effects(fit,None,spec)),
        "scores":{k:v.tolist() for k,v in fit["scores"].items()},
        "engineMetadata":fit["engine"]
    }
    if cfg["bootstrap"]:
        progress(f"Bootstrap · {cfg['bootstrap']} remuestras")
        boot=pls.bootstrap_paths(data,spec,cfg["bootstrap"],cfg["seed"],base=fit,progress=progress)
        result["boot_metadata"]=boot.attrs
        enough=boot.attrs["nboot"]>=boot.attrs["nboot_minimum"]
        boot["evidencia"]=[("Efecto distinto de cero" if lo>0 or hi<0 else "Evidencia insuficiente")
                           if enough else "Remuestras válidas insuficientes"
                           for lo,hi in zip(boot["ci2.5"],boot["ci97.5"])]
        result["boot_paths"]=records(boot)
    progress("Preparando las tablas")
    return result

def necessity(payload, progress):
    if payload["ceiling"]!="ce_fdh":
        raise ValueError("El motor NCA local solo admite CE-FDH.")
    data=pd.DataFrame(payload["scores"])
    progress("Calculando NCA local · CE-FDH")
    result=nca.run_nca(data,payload["outcome"],payload["conditions"],"empirical",{},payload["perms"],payload["seed"],10)
    progress("Preparando el gráfico y los cuellos de botella")
    plots = {}
    y = data[payload["outcome"]].to_numpy(dtype=float)
    for condition in payload["conditions"]:
        x = data[condition].to_numpy(dtype=float)
        bounds = nca._empirical_bounds(x, y)
        _, _, _, peers = nca.effect_size_ce_fdh(x, y, bounds)
        ceiling = [peers[0]]
        for px, py in peers[1:]:
            ceiling.extend(((px, ceiling[-1][1]), (px, py)))
        ceiling.append((bounds.x_max, ceiling[-1][1]))
        plots[condition] = {
            "points": list(zip(x.tolist(), y.tolist())),
            "ceiling": ceiling,
            "scope": [bounds.x_min, bounds.x_max, bounds.y_min, bounds.y_max],
        }
    return {"version":result["engine"]["version"],"engineMetadata":result["engine"],
            "effects":records(result["effect_sizes"]),
            "bottlenecks":{k:records(v) for k,v in result["bottlenecks"].items()},
            "plots":plots}

def build(payload):
    data=pd.read_csv(io.StringIO(payload["csv"]))
    cfg=payload["contract"]
    if any(c["type"]!="R" for c in cfg["constructs"]):
        raise ValueError("Este módulo local no admite bloques formativos (Mode B).")
    spec=pls.ModelSpec(
        {c["id"]: {"type":"single_item" if len(c["items"])==1 else "reflective",
                   "indicators":["I"+str(i) for i in c["items"]]} for c in cfg["constructs"]},
        [tuple(p) for p in cfg["paths"]], {})
    groups=data.pop("GROUP").tolist() if "GROUP" in data.columns else None
    return data,spec,cfg,groups

def extra(payload, progress):
    a=payload["action"]; o=payload.get("options",{})
    if a=="power":
        return extras.nca_power(o["sizes"],o["effects"],o.get("slope",1),o.get("p",.05),o["rep"],o["test_rep"],o["seed"],progress)
    data,spec,cfg,groups=build(payload)
    seed=cfg["seed"]
    if a=="indirect": return extras.specific_indirect(data,spec,o["reps"],seed,progress)
    sc=(o["scale_min"],o["scale_max"]) if o.get("scale_min") is not None and o.get("scale_max") is not None else None
    if a=="ipma": return extras.ipma(data,spec,o["target"],scale=sc)
    if a=="predict": return extras.plspredict_full(data,spec,o["folds"],o.get("repetitions",1),seed)
    if a=="cvpat": return extras.cvpat(data,spec,o["folds"],seed)
    if a=="modmed": return extras.moderated_mediation(data,spec,o["x"],o["m"],o["y"],o["w"],o["stage"],o["reps"],seed,progress)
    if a=="fimix": return extras.fimix(data,spec,o["kmax"],o.get("starts",10),seed,o.get("k"),progress)
    if a=="bipma": return extras.bipma(data,spec,o["target"],o["perms"],seed,o.get("level",80),sc)
    if a=="ncarob":
        return extras.nca_robustness(data,spec,o["outcome"],o["perms"],seed,sc)
    if a=="micom":
        if groups is None: raise ValueError("Falta la variable de grupo.")
        return extras.micom(data,spec,groups,o["perms"],seed,progress)
    raise ValueError("Acción desconocida: "+a)

def clean(x):
    if isinstance(x,dict): return {k:clean(v) for k,v in x.items()}
    if isinstance(x,list): return [clean(v) for v in x]
    if isinstance(x,float) and not math.isfinite(x): return None
    return x

def dispatch(raw, progress=lambda _: None):
    payload=json.loads(raw)
    a=payload["action"]
    result=estimate(payload, progress) if a=="estimate" else necessity(payload, progress) if a=="nca" else extra(payload, progress)
    return json.dumps(clean(result),allow_nan=False)

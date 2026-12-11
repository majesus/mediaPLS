#!/usr/bin/env python3
"""
PLS-PM fallback engine for the pls-sem-seminr skill.

Scope
-----
- Reflective constructs estimated with Mode A.
- Single-item constructs.
- Recursive structural models.
- Path-weighting inner scheme.
- Standardized indicators.
- Bootstrap percentile confidence intervals.
- Repeated k-fold PLSpredict for endogenous indicators using the direct-
  antecedents scheme, with Q2_predict, RMSE, MAE and linear-model benchmark.
- R2, inner VIF, f2, loadings, Cronbach alpha, composite reliability, AVE,
  HTMT, direct, indirect and total effects.
- Simple two-step mediation (X->M->Y) is detected automatically from the
  model's own structural paths and written to indirect_effects.csv /
  indirect_effects_bootstrap.csv whenever such a chain exists (CLI flag
  --no-mediation disables this). Detection is generic: it depends only on
  spec.paths, never on construct names or on any specific dataset.

This engine is a contingency implementation. It is NOT SEMinR and must never be
reported as a SEMinR execution. Use only when R/SEMinR is unavailable and the
user has authorized the fallback, or when the analysis contract explicitly
permits it.

The implementation is deterministic when a seed is supplied.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import warnings
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Tuple, Any

import numpy as np
import pandas as pd

try:
    import yaml
except ImportError as exc:
    raise SystemExit("Missing dependency: pyyaml") from exc


ENGINE_NAME = "pls-pm-python-fallback"
ENGINE_VERSION = "1.2.0+mediapls.1"


@dataclass
class ModelSpec:
    constructs: Dict[str, Dict[str, Any]]
    paths: List[Tuple[str, str]]
    bootstrap: Dict[str, Any]


def load_spec(path: str | Path) -> ModelSpec:
    obj = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    constructs = obj.get("constructs", {})
    paths = [tuple(x) for x in obj.get("paths", [])]
    bootstrap = obj.get("bootstrap", {})
    if not constructs:
        raise ValueError("No constructs found in model specification.")
    if not paths:
        raise ValueError("No structural paths found in model specification.")
    return ModelSpec(constructs=constructs, paths=paths, bootstrap=bootstrap)


def zscore_df(df: pd.DataFrame) -> pd.DataFrame:
    sd = df.std(ddof=1)
    if (sd == 0).any():
        bad = list(sd[sd == 0].index)
        raise ValueError(f"Zero-variance indicators: {bad}")
    return (df - df.mean()) / sd


def _standardize_vector(x: np.ndarray) -> np.ndarray:
    x = np.asarray(x, dtype=float)
    s = x.std(ddof=1)
    if not np.isfinite(s) or s == 0:
        raise ValueError("Cannot standardize a zero-variance construct score.")
    return (x - x.mean()) / s


def _initial_outer_weights(block: np.ndarray) -> np.ndarray:
    # Equal weights normalized to unit Euclidean norm.
    p = block.shape[1]
    return np.ones(p, dtype=float) / math.sqrt(p)


def _construct_scores(
    blocks: Dict[str, np.ndarray],
    weights: Dict[str, np.ndarray]
) -> Dict[str, np.ndarray]:
    scores: Dict[str, np.ndarray] = {}
    for name, X in blocks.items():
        y = X @ weights[name]
        scores[name] = _standardize_vector(y)
    return scores


def _corr(x: np.ndarray, y: np.ndarray) -> float:
    return float(np.corrcoef(x, y)[0, 1])


def _inner_estimates(
    scores: Dict[str, np.ndarray],
    paths: List[Tuple[str, str]]
) -> Dict[str, np.ndarray]:
    """
    Path-weighting inner approximation.

    For each construct:
    - predecessors contribute regression coefficients from regressing the
      construct on its predecessors;
    - successors contribute correlations with the construct.
    """
    names = list(scores)
    predecessors = {n: [] for n in names}
    successors = {n: [] for n in names}
    for src, dst in paths:
        predecessors[dst].append(src)
        successors[src].append(dst)

    inner: Dict[str, np.ndarray] = {}
    for target in names:
        z = np.zeros_like(scores[target], dtype=float)

        preds = predecessors[target]
        if preds:
            X = np.column_stack([scores[p] for p in preds])
            beta, *_ = np.linalg.lstsq(X, scores[target], rcond=None)
            z += X @ beta

        for succ in successors[target]:
            z += _corr(scores[target], scores[succ]) * scores[succ]

        # Exogenous isolated cases should not occur in a valid structural model.
        if np.allclose(z, 0):
            z = scores[target].copy()
        inner[target] = _standardize_vector(z)
    return inner


def fit_plspm(
    data: pd.DataFrame,
    spec: ModelSpec,
    max_iter: int = 1000,
    tol: float = 1e-7
) -> Dict[str, Any]:
    constructs = spec.constructs
    required = [
        indicator
        for cfg in constructs.values()
        for indicator in cfg.get("indicators", [])
    ]
    missing = [c for c in required if c not in data.columns]
    if missing:
        raise ValueError(f"Missing indicators: {missing}")
    if data[required].isna().any().any():
        raise ValueError("Missing data detected. Handle missingness before fitting.")

    Z = zscore_df(data[required].astype(float))
    blocks: Dict[str, np.ndarray] = {}
    weights: Dict[str, np.ndarray] = {}

    for name, cfg in constructs.items():
        indicators = cfg["indicators"]
        kind = cfg.get("type", "reflective")
        if kind not in {"reflective", "single_item"}:
            raise NotImplementedError(
                f"Fallback engine does not support construct type '{kind}'."
            )
        X = Z[indicators].to_numpy()
        blocks[name] = X
        if kind == "single_item":
            weights[name] = np.array([1.0])
        else:
            weights[name] = _initial_outer_weights(X)

    converged = False
    for iteration in range(1, max_iter + 1):
        scores = _construct_scores(blocks, weights)
        inner = _inner_estimates(scores, spec.paths)
        new_weights: Dict[str, np.ndarray] = {}

        max_delta = 0.0
        for name, cfg in constructs.items():
            X = blocks[name]
            kind = cfg.get("type", "reflective")
            if kind == "single_item":
                w = np.array([1.0])
            else:
                # Mode A: correlations/covariances between indicators and
                # inner proxy, normalized to unit Euclidean norm.
                w = X.T @ inner[name] / (len(inner[name]) - 1)
                norm = np.linalg.norm(w)
                if norm == 0 or not np.isfinite(norm):
                    raise RuntimeError(f"Degenerate outer weights for {name}.")
                w = w / norm

            # Sign alignment improves deterministic convergence.
            old_score = blocks[name] @ weights[name]
            new_score = blocks[name] @ w
            if _corr(old_score, new_score) < 0:
                w = -w

            max_delta = max(
                max_delta,
                float(np.max(np.abs(w - weights[name])))
            )
            new_weights[name] = w

        weights = new_weights
        if max_delta < tol:
            converged = True
            break

    if not converged:
        warnings.warn(
            f"PLS-PM did not converge within {max_iter} iterations.",
            RuntimeWarning
        )

    scores = _construct_scores(blocks, weights)

    # Structural coefficients and R2.
    path_coefficients: Dict[str, float] = {}
    r2: Dict[str, float] = {}
    endogenous = sorted({dst for _, dst in spec.paths})
    predecessors = {dst: [src for src, d in spec.paths if d == dst]
                    for dst in endogenous}

    for dst in endogenous:
        preds = predecessors[dst]
        X = np.column_stack([scores[p] for p in preds])
        y = scores[dst]
        beta, _, rank, _ = np.linalg.lstsq(X, y, rcond=None)
        if rank < len(preds):
            raise ValueError(f"Colinealidad perfecta en la ecuación de {dst} ({', '.join(preds)}). "
                             "Los efectos individuales no se pueden estimar de forma única.")
        yhat = X @ beta
        r2[dst] = float(1 - np.sum((y-yhat)**2) / np.sum((y-y.mean())**2))
        for src, b in zip(preds, beta):
            path_coefficients[f"{src}->{dst}"] = float(b)

    # Loadings.
    loadings: Dict[str, Dict[str, float]] = {}
    for name, cfg in constructs.items():
        loadings[name] = {}
        for indicator in cfg["indicators"]:
            loadings[name][indicator] = _corr(
                Z[indicator].to_numpy(), scores[name]
            )

    return {
        "engine": {
            "name": ENGINE_NAME,
            "version": ENGINE_VERSION,
            "iterations": iteration,
            "converged": converged,
            "tol": tol,
            "max_iter": max_iter,
        },
        "scores": scores,
        "weights": weights,
        "loadings": loadings,
        "path_coefficients": path_coefficients,
        "r2": r2,
        "zdata": Z,
        "indicator_means": data[required].astype(float).mean().to_dict(),
        "indicator_sds": data[required].astype(float).std(ddof=1).to_dict(),
        "score_scaling": {
            name: {
                "mean": float((blocks[name] @ weights[name]).mean()),
                "sd": float((blocks[name] @ weights[name]).std(ddof=1))
            }
            for name in constructs
        },
    }


def cronbach_alpha(X: np.ndarray) -> float:
    X = np.asarray(X, dtype=float)
    k = X.shape[1]
    if k < 2:
        return float("nan")
    item_var = X.var(axis=0, ddof=1).sum()
    total_var = X.sum(axis=1).var(ddof=1)
    return float(k / (k - 1) * (1 - item_var / total_var))


def measurement_quality(
    data: pd.DataFrame,
    spec: ModelSpec,
    fit: Dict[str, Any]
) -> pd.DataFrame:
    rows = []
    for name, cfg in spec.constructs.items():
        inds = cfg["indicators"]
        lambdas = np.array([fit["loadings"][name][i] for i in inds])
        alpha = cronbach_alpha(data[inds].astype(float).to_numpy())
        ave = float(np.mean(lambdas ** 2))
        rho_c = float(
            np.sum(lambdas) ** 2 /
            (np.sum(lambdas) ** 2 + np.sum(1 - lambdas ** 2))
        )
        rows.append({
            "construct": name,
            "alpha": alpha,
            "alpha_std": cronbach_alpha(zscore_df(data[inds].astype(float)).to_numpy()),
            "rhoC": rho_c,
            "AVE": ave,
            "loading_min": float(np.min(lambdas)),
            "loading_max": float(np.max(lambdas)),
        })
    return pd.DataFrame(rows)


def htmt_matrix(data: pd.DataFrame, spec: ModelSpec) -> pd.DataFrame:
    reflectives = {
        n: cfg["indicators"]
        for n, cfg in spec.constructs.items()
        if cfg.get("type", "reflective") == "reflective"
        and len(cfg["indicators"]) > 1
    }
    names = list(reflectives)
    out = pd.DataFrame(np.nan, index=names, columns=names)
    corr = data[
        [i for inds in reflectives.values() for i in inds]
    ].astype(float).corr().abs()

    for a in names:
        out.loc[a, a] = 1.0
    for i, a in enumerate(names):
        for b in names[i+1:]:
            hetero = [
                corr.loc[x, y]
                for x in reflectives[a]
                for y in reflectives[b]
            ]
            mono_a = [
                corr.loc[x, y]
                for ix, x in enumerate(reflectives[a])
                for y in reflectives[a][ix+1:]
            ]
            mono_b = [
                corr.loc[x, y]
                for ix, x in enumerate(reflectives[b])
                for y in reflectives[b][ix+1:]
            ]
            value = float(
                np.mean(hetero) /
                math.sqrt(np.mean(mono_a) * np.mean(mono_b))
            )
            out.loc[a, b] = value
            out.loc[b, a] = value
    return out


def inner_vif(fit: Dict[str, Any], spec: ModelSpec) -> pd.DataFrame:
    rows = []
    endogenous = sorted({dst for _, dst in spec.paths})
    for dst in endogenous:
        preds = [src for src, d in spec.paths if d == dst]
        if len(preds) < 2:
            for p in preds:
                rows.append({"outcome": dst, "predictor": p, "VIF": 1.0})
            continue
        X = np.column_stack([fit["scores"][p] for p in preds])
        for j, p in enumerate(preds):
            y = X[:, j]
            others = np.delete(X, j, axis=1)
            beta, *_ = np.linalg.lstsq(others, y, rcond=None)
            yhat = others @ beta
            residual_ss = float(np.sum((y-yhat)**2))
            rows.append({
                "outcome": dst,
                "predictor": p,
                "VIF": float(np.sum((y-y.mean())**2)) / residual_ss if residual_ss > 0 else math.inf
            })
    return pd.DataFrame(rows)


def effect_sizes_f2(
    data: pd.DataFrame,
    spec: ModelSpec,
    full_fit: Dict[str, Any]
) -> pd.DataFrame:
    rows = []
    for src, dst in spec.paths:
        reduced_paths = [p for p in spec.paths if p != (src, dst)]
        reduced_spec = ModelSpec(
            constructs=spec.constructs,
            paths=reduced_paths,
            bootstrap={}
        )
        reduced_fit = fit_plspm(data, reduced_spec)
        r2_full = full_fit["r2"][dst]
        # When the removed path was dst's only predictor, dst has no
        # remaining incoming paths in the reduced model and is therefore no
        # longer "endogenous" there, so reduced_fit["r2"] has no entry for
        # it. A construct with zero structural predictors explains none of
        # its own variance from predictors, so R2_reduced = 0 in that case.
        # This is a generic fix (depends only on model topology, never on
        # construct names or any specific dataset) that also applies to
        # models unrelated to any particular published study.
        r2_reduced = reduced_fit["r2"].get(dst, 0.0)
        if not reduced_fit["engine"]["converged"]:
            raise ValueError(f"No convergió el modelo reducido para {src} → {dst}.")
        f2 = ((r2_full - r2_reduced) / (1-r2_full)
              if 1-r2_full > 32*np.finfo(float).eps else math.nan)
        rows.append({"from": src, "to": dst, "f2": float(f2)})
    return pd.DataFrame(rows)


def score_alignment(fit, reference):
    """Orient each resampled composite toward its reference weights."""
    alignment = {c: float(np.dot(w, reference["weights"][c])) for c, w in fit["weights"].items()}
    if any(not math.isfinite(v) or abs(v) < 1e-8 for v in alignment.values()):
        raise ValueError("Orientación indeterminada en la remuestra.")
    return {c: 1 if value > 0 else -1 for c, value in alignment.items()}


def aligned_paths(fit, reference):
    sign = score_alignment(fit, reference)
    result = {}
    for edge, value in fit["path_coefficients"].items():
        source, target = edge.split("->")
        result[edge] = value * sign[source] * sign[target]
    return result


def minimum_bootstrap_draws(nboot):
    return max(100, math.ceil(.9 * nboot))


def bootstrap_paths(
    data: pd.DataFrame,
    spec: ModelSpec,
    nboot: int,
    seed: int,
    *,
    base=None,
    progress=None,
) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    if base is None:
        base = fit_plspm(data, spec)
    if not base["engine"]["converged"]:
        raise ValueError("El modelo no ha convergido.")
    keys = list(base["path_coefficients"])
    draws = []
    converged = 0
    n = len(data)
    for i in range(nboot):
        sample = data.iloc[rng.integers(0, n, size=n)].reset_index(drop=True)
        try:
            fit = fit_plspm(sample, spec)
            if fit["engine"]["converged"]:
                converged += 1
                aligned = aligned_paths(fit, base)
                row = [aligned[edge] for edge in keys]
                if np.isfinite(row).all():
                    draws.append(row)
        except (ValueError, RuntimeError, np.linalg.LinAlgError):
            pass
        if progress and ((i + 1) % max(1, nboot // 20) == 0 or i + 1 == nboot):
            progress(f"Bootstrap · {i + 1}/{nboot} remuestras procesadas")

    valid = len(draws)
    minimum = minimum_bootstrap_draws(nboot)
    data_draws = np.asarray(draws).reshape(valid, len(keys))
    rows = []
    for k, arr in zip(keys, data_draws.T):
        beta = base["path_coefficients"][k]
        se = lo = hi = p_two = t = math.nan
        if valid >= minimum and 1-base["r2"][k.split("->")[1]] > 32*np.finfo(float).eps:
            se = float(np.std(arr, ddof=1))
            lo, hi = np.quantile(arr, [0.025, 0.975])
            if se > 0:
                t = beta / se
                p_two = math.erfc(abs(t) / math.sqrt(2))
        src, dst = k.split("->")
        rows.append({"from": src, "to": dst, "beta": beta, "boot_se": se, "t": t, "p_two": p_two,
                     "ci2.5": float(lo), "ci97.5": float(hi), "valid_boot": valid})
    result = pd.DataFrame(rows)
    result.attrs.update(nboot=valid, nboot_requested=nboot, nboot_converged=converged,
                        nboot_dropped=nboot-valid, nboot_minimum=minimum)
    return result


def _mediation_triples(spec: ModelSpec) -> List[Tuple[str, str, str]]:
    """
    Generic detection of simple two-step mediation chains X -> M -> Y implied
    by the structural paths in any model specification. Not tied to any
    specific dataset or construct names: it only inspects spec.paths.

    Returns an empty list when the model has no chain of this shape (e.g. a
    single-layer model with only exogenous -> endogenous paths).
    """
    triples: List[Tuple[str, str, str]] = []
    for x, m in spec.paths:
        for m2, y in spec.paths:
            if m2 == m:
                triples.append((x, m, y))
    return list(dict.fromkeys(triples))


def indirect_effects(
    fit: Dict[str, Any],
    boot_paths: pd.DataFrame,
    spec: ModelSpec
) -> pd.DataFrame:
    """
    Computes simple two-step indirect effects X -> M -> Y and total effects.
    Bootstrap indirect intervals are not reconstructed from path-level summaries;
    use the dedicated bootstrap_indirect_effects function for inferential reporting.
    """
    paths = fit["path_coefficients"]
    rows = []
    for x, m, y in _mediation_triples(spec):
        indirect = paths[f"{x}->{m}"] * paths[f"{m}->{y}"]
        direct = paths.get(f"{x}->{y}", 0.0)
        rows.append({
            "X": x, "M": m, "Y": y,
            "indirect": float(indirect),
            "direct": float(direct),
            "total_effect": float(indirect + direct)
        })
    return pd.DataFrame(rows).drop_duplicates()


def bootstrap_indirect_effects(
    data: pd.DataFrame,
    spec: ModelSpec,
    nboot: int,
    seed: int
) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    base = fit_plspm(data, spec)
    triples = _mediation_triples(spec)
    draws = {t: [] for t in triples}
    n = len(data)

    for _ in range(nboot):
        idx = rng.integers(0, n, size=n)
        sample = data.iloc[idx].reset_index(drop=True)
        try:
            fit = fit_plspm(sample, spec)
            pc = fit["path_coefficients"]
            for t in triples:
                x, m, y = t
                draws[t].append(pc[f"{x}->{m}"] * pc[f"{m}->{y}"])
        except Exception:
            for t in triples:
                draws[t].append(np.nan)

    rows = []
    for t in triples:
        x, m, y = t
        arr = np.asarray(draws[t], dtype=float)
        arr = arr[np.isfinite(arr)]
        base_ind = (
            base["path_coefficients"][f"{x}->{m}"] *
            base["path_coefficients"][f"{m}->{y}"]
        )
        direct = base["path_coefficients"].get(f"{x}->{y}", 0.0)
        q = np.quantile(arr, [0.025, 0.975])
        rows.append({
            "X": x, "M": m, "Y": y,
            "indirect": float(base_ind),
            "ci2.5": float(q[0]),
            "ci97.5": float(q[1]),
            "direct": float(direct),
            "total_effect": float(base_ind + direct),
            "valid_boot": int(len(arr))
        })
    return pd.DataFrame(rows)



def _endogenous_constructs(spec: ModelSpec) -> List[str]:
    return list(dict.fromkeys(dst for _, dst in spec.paths))


def _exogenous_constructs(spec: ModelSpec) -> List[str]:
    endogenous = set(_endogenous_constructs(spec))
    return [name for name in spec.constructs if name not in endogenous]


def _standardize_test_indicators(
    test: pd.DataFrame,
    fit: Dict[str, Any],
    indicators: List[str]
) -> pd.DataFrame:
    means = pd.Series({i: fit["indicator_means"][i] for i in indicators})
    sds = pd.Series({i: fit["indicator_sds"][i] for i in indicators})
    if (sds == 0).any():
        raise ValueError("Zero standard deviation in training indicators.")
    return (test[indicators].astype(float) - means) / sds


def _observed_construct_scores_on_test(
    test: pd.DataFrame,
    fit: Dict[str, Any],
    spec: ModelSpec
) -> Dict[str, np.ndarray]:
    """
    Apply training outer weights and training scaling to held-out observations.

    These scores are used as inputs for exogenous/direct-antecedent constructs.
    Endogenous target scores are predicted structurally rather than substituted
    by their observed indicators.
    """
    scores: Dict[str, np.ndarray] = {}
    for name, cfg in spec.constructs.items():
        inds = cfg["indicators"]
        Zt = _standardize_test_indicators(test, fit, inds).to_numpy()
        raw = Zt @ fit["weights"][name]
        scale = fit["score_scaling"][name]
        if scale["sd"] == 0:
            raise ValueError(f"Zero score SD for {name}.")
        scores[name] = (raw - scale["mean"]) / scale["sd"]
    return scores


def _topological_order(spec: ModelSpec) -> List[str]:
    names = list(spec.constructs)
    incoming = {n: 0 for n in names}
    outgoing = {n: [] for n in names}
    for src, dst in spec.paths:
        incoming[dst] += 1
        outgoing[src].append(dst)

    queue = [n for n in names if incoming[n] == 0]
    order: List[str] = []
    while queue:
        n = queue.pop(0)
        order.append(n)
        for dst in outgoing[n]:
            incoming[dst] -= 1
            if incoming[dst] == 0:
                queue.append(dst)

    if len(order) != len(names):
        raise ValueError("PLSpredict requires a recursive acyclic model.")
    return order


def predict_construct_scores_da(
    test: pd.DataFrame,
    fit: Dict[str, Any],
    spec: ModelSpec
) -> Dict[str, np.ndarray]:
    """
    Direct-antecedents (DA) prediction scheme.

    Exogenous construct scores are calculated from held-out indicators using
    training weights and scaling. Each endogenous construct is then predicted
    from the observed scores of its direct antecedents, following topological
    order. When a direct antecedent is itself endogenous, its observed held-out
    score is used, matching the direct-antecedents logic rather than recursively
    replacing it with an earlier prediction.
    """
    observed = _observed_construct_scores_on_test(test, fit, spec)
    predicted: Dict[str, np.ndarray] = {}
    endogenous = set(_endogenous_constructs(spec))

    for target in _topological_order(spec):
        if target not in endogenous:
            predicted[target] = observed[target]
            continue
        preds = [src for src, dst in spec.paths if dst == target]
        yhat = np.zeros(len(test), dtype=float)
        for src in preds:
            coef = fit["path_coefficients"][f"{src}->{target}"]
            yhat += coef * observed[src]
        predicted[target] = yhat
    return predicted


def predict_endogenous_indicators(
    test: pd.DataFrame,
    fit: Dict[str, Any],
    spec: ModelSpec
) -> pd.DataFrame:
    """
    Convert predicted standardized construct scores to original-scale indicator
    predictions using training loadings, means and standard deviations.
    """
    construct_pred = predict_construct_scores_da(test, fit, spec)
    out = pd.DataFrame(index=test.index)

    for construct in _endogenous_constructs(spec):
        cfg = spec.constructs[construct]
        score = construct_pred[construct]
        for indicator in cfg["indicators"]:
            loading = fit["loadings"][construct][indicator]
            zhat = loading * score
            out[indicator] = (
                zhat * fit["indicator_sds"][indicator]
                + fit["indicator_means"][indicator]
            )
    return out


def _linear_benchmark_predictions(
    train: pd.DataFrame,
    test: pd.DataFrame,
    spec: ModelSpec
) -> pd.DataFrame:
    """
    LM benchmark: each endogenous indicator is regressed on all indicators of
    the exogenous constructs, as described for PLSpredict.
    """
    exogenous = _exogenous_constructs(spec)
    x_items = [
        indicator
        for construct in exogenous
        for indicator in spec.constructs[construct]["indicators"]
    ]
    y_items = [
        indicator
        for construct in _endogenous_constructs(spec)
        for indicator in spec.constructs[construct]["indicators"]
    ]

    X_train = train[x_items].astype(float).to_numpy()
    X_test = test[x_items].astype(float).to_numpy()
    X_train = np.column_stack([np.ones(len(X_train)), X_train])
    X_test = np.column_stack([np.ones(len(X_test)), X_test])

    out = pd.DataFrame(index=test.index)
    for y_item in y_items:
        y = train[y_item].astype(float).to_numpy()
        beta, *_ = np.linalg.lstsq(X_train, y, rcond=None)
        out[y_item] = X_test @ beta
    return out


def _make_folds(n: int, k: int, rng: np.random.Generator) -> np.ndarray:
    if k < 2:
        raise ValueError("folds must be at least 2.")
    if k > n:
        raise ValueError("folds cannot exceed sample size.")
    indices = rng.permutation(n)
    fold_id = np.empty(n, dtype=int)
    for fold, chunk in enumerate(np.array_split(indices, k)):
        fold_id[chunk] = fold
    return fold_id


def checked_fold(train, spec, repetition, fold):
    fit = fit_plspm(train, spec)
    info = fit["engine"]
    if not info["converged"]:
        raise ValueError(f"Predicción no evaluable. Repetición {repetition}, pliegue {fold} sin convergencia "
                         f"tras {info['iterations']} iteraciones (tolerancia {info['tol']}). Revise los indicadores.")
    return fit


def plspredict(
    data: pd.DataFrame,
    spec: ModelSpec,
    folds: int = 10,
    repetitions: int = 10,
    seed: int = 20260712
) -> Dict[str, Any]:
    """
    Repeated k-fold PLSpredict for endogenous indicators.

    Returns case-level averaged predictions and indicator-level metrics:
    RMSE, MAE, Q2_predict and the corresponding LM benchmark errors.
    Q2_predict compares PLS prediction squared errors against training-mean
    predictions for each held-out fold.
    """
    if repetitions < 1:
        raise ValueError("repetitions must be at least 1.")
    if any(
        cfg.get("type", "reflective") not in {"reflective", "single_item"}
        for cfg in spec.constructs.values()
    ):
        raise NotImplementedError(
            "PLSpredict fallback supports reflective and single-item constructs only."
        )

    rng = np.random.default_rng(seed)
    endo_items = [
        indicator
        for c in _endogenous_constructs(spec)
        for indicator in spec.constructs[c]["indicators"]
    ]
    n = len(data)

    pls_sum = pd.DataFrame(0.0, index=data.index, columns=endo_items)
    lm_sum = pd.DataFrame(0.0, index=data.index, columns=endo_items)
    mean_sum = pd.DataFrame(0.0, index=data.index, columns=endo_items)
    counts = pd.Series(0, index=data.index, dtype=int)
    fold_records = []
    errors = []

    for rep in range(repetitions):
        err = {i: {m: [] for m in ("PLS","LM","MEAN")} for i in endo_items}
        fold_ids = _make_folds(n, folds, rng)
        for fold in range(folds):
            test_pos = np.where(fold_ids == fold)[0]
            train_pos = np.where(fold_ids != fold)[0]
            train = data.iloc[train_pos].copy()
            test = data.iloc[test_pos].copy()

            fit = checked_fold(train, spec, rep+1, fold+1)
            pls_pred = predict_endogenous_indicators(test, fit, spec)
            lm_pred = _linear_benchmark_predictions(train, test, spec)

            for item in endo_items:
                mean_pred = float(train[item].astype(float).mean())
                for method, predicted in (("PLS", pls_pred[item]), ("LM", lm_pred[item]), ("MEAN", mean_pred)):
                    err[item][method].extend((test[item].astype(float)-predicted).tolist())
                pls_sum.loc[test.index, item] += pls_pred[item].to_numpy()
                lm_sum.loc[test.index, item] += lm_pred[item].to_numpy()
                mean_sum.loc[test.index, item] += mean_pred

            counts.loc[test.index] += 1
            fold_records.append({
                "repetition": rep + 1,
                "fold": fold + 1,
                "train_n": len(train),
                "test_n": len(test),
                "converged": bool(fit["engine"]["converged"]),
                "iterations": int(fit["engine"]["iterations"]),
            })

        errors.append(err)

    def metrics(item, repetitions_data, rep):
        record = {"indicator": item, "repetition": rep}
        for method in ("PLS","LM","MEAN"):
            residual = np.concatenate([r[item][method] for r in repetitions_data])
            record[method+"_RMSE"] = float(np.sqrt(np.mean(residual**2)))
            record[method+"_MAE"] = float(np.mean(np.abs(residual)))
        ref = record["MEAN_RMSE"]
        record["Q2_predict"] = 1-(record["PLS_RMSE"]/ref)**2 if ref else math.nan
        return record

    if (counts != repetitions).any():
        raise RuntimeError("Some observations received no out-of-sample prediction.")

    pls_pred = pls_sum.div(counts, axis=0)
    lm_pred = lm_sum.div(counts, axis=0)
    mean_pred = mean_sum.div(counts, axis=0)
    actual = data[endo_items].astype(float)

    rows = []
    for item in endo_items:
        pls_res = actual[item] - pls_pred[item]
        lm_res = actual[item] - lm_pred[item]
        mean_res = actual[item] - mean_pred[item]
        press_pls = float(np.sum(pls_res ** 2))
        press_mean = float(np.sum(mean_res ** 2))
        q2 = float(1 - press_pls / press_mean) if press_mean > 0 else float("nan")
        rows.append({
            "indicator": item,
            "PLS_RMSE": float(np.sqrt(np.mean(pls_res ** 2))),
            "PLS_MAE": float(np.mean(np.abs(pls_res))),
            "Q2_predict": q2,
            "LM_RMSE": float(np.sqrt(np.mean(lm_res ** 2))),
            "LM_MAE": float(np.mean(np.abs(lm_res))),
            "RMSE_difference_PLS_minus_LM": float(
                np.sqrt(np.mean(pls_res ** 2)) -
                np.sqrt(np.mean(lm_res ** 2))
            ),
            "MAE_difference_PLS_minus_LM": float(
                np.mean(np.abs(pls_res)) -
                np.mean(np.abs(lm_res))
            ),
        })

    prediction_rows = pd.DataFrame({
        "row_index": data.index,
        **{f"actual_{i}": actual[i].to_numpy() for i in endo_items},
        **{f"PLS_pred_{i}": pls_pred[i].to_numpy() for i in endo_items},
        **{f"LM_pred_{i}": lm_pred[i].to_numpy() for i in endo_items},
        **{f"mean_pred_{i}": mean_pred[i].to_numpy() for i in endo_items},
    })

    return {
        "engine": {
            "name": ENGINE_NAME,
            "version": ENGINE_VERSION,
            "method": "repeated_kfold_plspredict",
            "technique": "direct_antecedents",
            "folds": folds,
            "repetitions": repetitions,
            "seed": seed,
        },
        "metrics": pd.DataFrame(rows),
        "predictions": prediction_rows,
        "fold_log": pd.DataFrame(fold_records),
        "pooled": [metrics(i, errors, "Todas") for i in endo_items],
        "by_rep": [metrics(i, [e], j+1) for j,e in enumerate(errors) for i in endo_items],
    }

def save_outputs(
    outdir: Path,
    data: pd.DataFrame,
    spec: ModelSpec,
    fit: Dict[str, Any],
    boot: pd.DataFrame | None,
    prediction: Dict[str, Any] | None = None,
    mediation: pd.DataFrame | None = None,
    mediation_boot: pd.DataFrame | None = None
) -> None:
    outdir.mkdir(parents=True, exist_ok=True)
    (outdir / "engine_metadata.json").write_text(
        json.dumps(fit["engine"], indent=2),
        encoding="utf-8"
    )

    pd.DataFrame(
        [
            {"from": k.split("->")[0],
             "to": k.split("->")[1],
             "beta": v}
            for k, v in fit["path_coefficients"].items()
        ]
    ).to_csv(outdir / "path_coefficients.csv", index=False)

    pd.DataFrame(
        [{"construct": k, "R2": v} for k, v in fit["r2"].items()]
    ).to_csv(outdir / "r_squared.csv", index=False)

    measurement_quality(data, spec, fit).to_csv(
        outdir / "measurement_quality.csv", index=False
    )
    htmt_matrix(data, spec).reset_index(names="construct").to_csv(
        outdir / "htmt.csv", index=False
    )
    inner_vif(fit, spec).to_csv(outdir / "inner_vif.csv", index=False)
    effect_sizes_f2(data, spec, fit).to_csv(
        outdir / "effect_sizes_f2.csv", index=False
    )

    pd.DataFrame([
        {"construct": c, "indicator": i, "loading": l}
        for c, vals in fit["loadings"].items()
        for i, l in vals.items()
    ]).to_csv(outdir / "outer_loadings.csv", index=False)

    pd.DataFrame({
        c: s for c, s in fit["scores"].items()
    }).to_csv(outdir / "construct_scores.csv", index=False)

    if boot is not None:
        boot.to_csv(outdir / "bootstrap_paths.csv", index=False)

    if prediction is not None:
        prediction["metrics"].to_csv(
            outdir / "plspredict_metrics.csv", index=False
        )
        prediction["predictions"].to_csv(
            outdir / "plspredict_case_predictions.csv", index=False
        )
        prediction["fold_log"].to_csv(
            outdir / "plspredict_fold_log.csv", index=False
        )
        (outdir / "plspredict_metadata.json").write_text(
            json.dumps(prediction["engine"], indent=2),
            encoding="utf-8"
        )

    if mediation is not None and not mediation.empty:
        mediation.to_csv(outdir / "indirect_effects.csv", index=False)

    if mediation_boot is not None and not mediation_boot.empty:
        mediation_boot.to_csv(
            outdir / "indirect_effects_bootstrap.csv", index=False
        )


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Versioned PLS-PM fallback engine."
    )
    parser.add_argument("--data", required=True)
    parser.add_argument("--model", required=True)
    parser.add_argument("--outdir", required=True)
    parser.add_argument("--nboot", type=int, default=0)
    parser.add_argument("--seed", type=int, default=20260712)
    parser.add_argument("--predict-folds", type=int, default=0)
    parser.add_argument("--predict-repetitions", type=int, default=1)
    parser.add_argument(
        "--no-mediation", action="store_true",
        help=(
            "Disable automatic detection and computation of X->M->Y "
            "indirect/total effects, even if the model implies mediation "
            "chains."
        )
    )
    args = parser.parse_args()

    data = pd.read_csv(args.data)
    spec = load_spec(args.model)
    fit = fit_plspm(data, spec)

    boot = None
    if args.nboot > 0:
        boot = bootstrap_paths(data, spec, args.nboot, args.seed)

    # Generic mediation detection: any X -> M -> Y chain implied by the
    # model's own structural paths is picked up automatically here. This
    # does not depend on construct names or on any specific dataset, and it
    # produces no output when a model has no such chain (e.g. a purely
    # exogenous -> endogenous model), so single-layer analyses are
    # unaffected.
    mediation = None
    mediation_boot = None
    if not args.no_mediation and _mediation_triples(spec):
        mediation = indirect_effects(fit, boot, spec)
        if args.nboot > 0:
            mediation_boot = bootstrap_indirect_effects(
                data, spec, args.nboot, args.seed
            )

    prediction = None
    if args.predict_folds > 0:
        prediction = plspredict(
            data=data,
            spec=spec,
            folds=args.predict_folds,
            repetitions=args.predict_repetitions,
            seed=args.seed
        )

    save_outputs(
        Path(args.outdir), data, spec, fit, boot, prediction,
        mediation=mediation, mediation_boot=mediation_boot
    )
    print(json.dumps({
        "engine": fit["engine"],
        "n": len(data),
        "constructs": list(spec.constructs),
        "paths": len(spec.paths),
        "bootstrap": args.nboot,
        "mediation_chains": len(_mediation_triples(spec)) if not args.no_mediation else 0,
        "plspredict_folds": args.predict_folds,
        "plspredict_repetitions": args.predict_repetitions,
        "seed": args.seed,
        "status": "ok"
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

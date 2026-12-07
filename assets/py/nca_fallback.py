#!/usr/bin/env python3
"""
NCA (Necessary Condition Analysis) fallback engine for the pls-sem-seminr
skill.

Scope
-----
- Bivariate CE-FDH (Ceiling Envelopment - Free Disposal Hull) necessity
  effect size d = C/S for one outcome against one or more conditions.
- Permutation test for the significance of d.
- Bottleneck tables (actual values and percentiles).
- Empirical scope by default; theoretical scope via an optional bounds file.

This engine is completely generic: it operates on whatever --outcome and
--conditions columns are passed on the command line, for any CSV. It has no
knowledge of, and no special-cased behaviour for, any specific dataset,
construct set or published study. Any resemblance in variable names used in
documentation or examples to a particular paper is illustrative only.

Explicit, documented limitations (do not silently exceed them)
----------------------------------------------------------------
- Only the CE-FDH ceiling technique is implemented. CR-FDH (regression-based
  ceiling) is NOT implemented; do not report CR-FDH results from this engine.
- Only the "low X constrains high Y" (empty region in the upper-left of the
  scatter) necessity direction is implemented, which is the standard NCA
  setup and the one used in the overwhelming majority of published
  applications. A hypothesised necessity relationship running in the
  opposite direction is NOT supported; flip the sign of the condition before
  running this engine if that is the intended relationship, and say so in
  the report.
- No scope-outlier or ceiling-outlier diagnostics (visual inspection of the
  scatter plot remains the analyst's responsibility).
- No multivariate/dependent-conditions "AND"/"OR" combinations; each
  condition is assessed one at a time against the outcome, as in a standard
  bivariate NCA table.
- This engine is NOT the R `NCA` package (Dul, 2022) and is not a validated
  substitute for it. Cross-check with the R package or with SmartPLS's NCA
  module before treating results as final, exactly as required for the
  PLS-PM fallback engine in this same skill.

This engine is a contingency implementation, in the same spirit and under
the same authorization rules as fallback_python/plspm_fallback.py: use it
only when R and the `NCA` package are unavailable, or when the analysis
contract explicitly permits it, and always label every output as coming
from this engine, never as an R `NCA` execution.
"""

from __future__ import annotations

import argparse
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

ENGINE_NAME = "nca-python-fallback"
ENGINE_VERSION = "1.0.0"
CEILING_TECHNIQUE = "CE-FDH"


@dataclass
class Bounds:
    x_min: float
    x_max: float
    y_min: float
    y_max: float


def _empirical_bounds(x: np.ndarray, y: np.ndarray) -> Bounds:
    return Bounds(
        x_min=float(np.min(x)), x_max=float(np.max(x)),
        y_min=float(np.min(y)), y_max=float(np.max(y)),
    )


def load_bounds_json(path: Optional[str]) -> Dict[str, Dict[str, float]]:
    """
    Optional theoretical-bounds file. JSON object keyed by column name, each
    value a {"min": ..., "max": ...} pair. Only columns present in the file
    use their theoretical bounds; any column absent from the file falls back
    to its empirical bounds. Generic: no column names are assumed.
    """
    if not path:
        return {}
    obj = json.loads(Path(path).read_text(encoding="utf-8"))
    for col, bnd in obj.items():
        if "min" not in bnd or "max" not in bnd:
            raise ValueError(f"Bounds for '{col}' must have 'min' and 'max'.")
    return obj


def _resolve_bounds(
    x: np.ndarray, y: np.ndarray,
    condition: str, outcome: str,
    scope: str, bounds_file: Dict[str, Dict[str, float]]
) -> Bounds:
    emp = _empirical_bounds(x, y)
    if scope == "empirical":
        return emp
    # theoretical: use bounds_file entries when available, else fall back to
    # empirical for whichever side (condition/outcome) is not declared.
    x_min = bounds_file.get(condition, {}).get("min", emp.x_min)
    x_max = bounds_file.get(condition, {}).get("max", emp.x_max)
    y_min = bounds_file.get(outcome, {}).get("min", emp.y_min)
    y_max = bounds_file.get(outcome, {}).get("max", emp.y_max)
    return Bounds(x_min=float(x_min), x_max=float(x_max),
                   y_min=float(y_min), y_max=float(y_max))


def ce_fdh_peers(x: np.ndarray, y: np.ndarray) -> List[Tuple[float, float]]:
    """
    Generic CE-FDH ceiling line as a non-decreasing step function.

    A point is a "peer" (defines a step of the ceiling) if it strictly
    increases the running maximum of y as x increases. Returns the sorted
    list of (x, y) peers; the ceiling value for any x is the y of the last
    peer with peer_x <= x.
    """
    order = np.argsort(x, kind="mergesort")
    xs, ys = x[order], y[order]
    peers: List[Tuple[float, float]] = []
    running_max = -np.inf
    for xi, yi in zip(xs, ys):
        if yi > running_max:
            peers.append((float(xi), float(yi)))
            running_max = yi
    return peers


def ceiling_value(peers: List[Tuple[float, float]], x_query: float) -> float:
    """Ceiling(x) for an arbitrary x, using the CE-FDH step function."""
    val = -np.inf
    for px, py in peers:
        if px <= x_query:
            val = py
        else:
            break
    return val


def effect_size_ce_fdh(
    x: np.ndarray, y: np.ndarray, bounds: Bounds
) -> Tuple[float, float, float, List[Tuple[float, float]]]:
    """
    Returns (d, C, S, peers) for the CE-FDH ceiling line within `bounds`.

    C is the ceiling zone: the area between the ceiling line and the top of
    the scope (bounds.y_max), integrated over [bounds.x_min, bounds.x_max].
    S is the scope: (x_max - x_min) * (y_max - y_min).
    """
    peers = ce_fdh_peers(x, y)
    peers = [p for p in peers if bounds.x_min <= p[0] <= bounds.x_max]
    if not peers:
        raise ValueError("No peers within the declared scope bounds.")

    scope_area = (bounds.x_max - bounds.x_min) * (bounds.y_max - bounds.y_min)
    if scope_area <= 0:
        raise ValueError("Degenerate scope: zero width or height.")

    # Integrate (y_max - ceiling(x)) over x in [x_min, x_max], holding the
    # step function constant between consecutive peers.
    xs = [p[0] for p in peers] + [bounds.x_max]
    ceiling_zone = 0.0
    current_y = peers[0][1]
    prev_x = bounds.x_min
    peer_idx = 0
    boundaries = xs[1:]
    for i, next_x in enumerate(boundaries):
        width = next_x - prev_x
        if width > 0:
            ceiling_zone += width * (bounds.y_max - current_y)
        if i < len(peers) - 1:
            current_y = peers[i + 1][1]
        prev_x = next_x

    d = float(ceiling_zone / scope_area)
    return d, float(ceiling_zone), float(scope_area), peers


def permutation_pvalue(
    x: np.ndarray, y: np.ndarray, bounds_kind: str,
    bounds_file: Dict[str, Dict[str, float]],
    condition: str, outcome: str,
    d_obs: float, permutations: int, seed: int
) -> float:
    """
    Approximate permutation test (Dul, 2016): repeatedly shuffle the
    condition values (breaking the X-Y pairing) and recompute d. The p-value
    is the proportion of permuted d at least as large as the observed d,
    with a +1/+1 correction to avoid a zero p-value.
    """
    rng = np.random.default_rng(seed)
    count = 0
    n = len(x)
    for _ in range(permutations):
        x_perm = x[rng.permutation(n)]
        bounds_p = _resolve_bounds(
            x_perm, y, condition, outcome, bounds_kind, bounds_file
        )
        try:
            d_perm, *_ = effect_size_ce_fdh(x_perm, y, bounds_p)
        except ValueError:
            continue
        if d_perm >= d_obs:
            count += 1
    return float((count + 1) / (permutations + 1))


def effect_size_label(d: float) -> str:
    """Dul (2016) arbitrary benchmark thresholds."""
    if d < 0.1:
        return "small"
    if d < 0.3:
        return "medium"
    if d < 0.5:
        return "large"
    return "very large"


def bottleneck_table(
    peers: List[Tuple[float, float]], x_all: np.ndarray,
    bounds: Bounds, steps: int
) -> pd.DataFrame:
    """
    Bottleneck table for one condition: for each outcome level (as a
    percentage of the outcome's scope range, in `steps` equidistant steps),
    the minimal condition level required (as a percentage of the
    condition's scope range and as an actual value), plus the percentage
    and number of cases in x_all that do not reach that required level.
    "NN" marks levels where no condition level is required (the lowest
    observed condition value already permits that outcome level).
    """
    rows = []
    n = len(x_all)
    y_levels = np.linspace(0, 100, steps + 1)
    for lvl in y_levels:
        y_threshold = bounds.y_min + (lvl / 100.0) * (bounds.y_max - bounds.y_min)
        required_x: Optional[float] = None
        for px, py in peers:
            if py >= y_threshold - 1e-12:
                required_x = px
                break
        if required_x is None or required_x <= bounds.x_min + 1e-12:
            rows.append({
                "outcome_level_pct": round(float(lvl), 3),
                "required_condition_pct": "NN",
                "required_condition_actual": "NN",
                "pct_cases_below": 0.0,
                "n_cases_below": 0,
            })
            continue
        x_range = bounds.x_max - bounds.x_min
        req_pct = (
            0.0 if x_range == 0
            else (required_x - bounds.x_min) / x_range * 100.0
        )
        below = int(np.sum(x_all < required_x))
        rows.append({
            "outcome_level_pct": round(float(lvl), 3),
            "required_condition_pct": round(float(req_pct), 3),
            "required_condition_actual": round(float(required_x), 6),
            "pct_cases_below": round(100.0 * below / n, 3),
            "n_cases_below": below,
        })
    return pd.DataFrame(rows)


def run_nca(
    data: pd.DataFrame,
    outcome: str,
    conditions: List[str],
    scope: str,
    bounds_file: Dict[str, Dict[str, float]],
    permutations: int,
    seed: int,
    steps: int,
) -> Dict[str, Any]:
    y = data[outcome].astype(float).to_numpy()
    effects_rows = []
    bottlenecks: Dict[str, pd.DataFrame] = {}

    for cond in conditions:
        x = data[cond].astype(float).to_numpy()
        bounds = _resolve_bounds(x, y, cond, outcome, scope, bounds_file)
        d, c_area, s_area, peers = effect_size_ce_fdh(x, y, bounds)
        p_value = permutation_pvalue(
            x, y, scope, bounds_file, cond, outcome, d, permutations, seed
        )
        effects_rows.append({
            "condition": cond,
            "outcome": outcome,
            "ceiling_technique": CEILING_TECHNIQUE,
            "scope": scope,
            "d": round(d, 4),
            "effect_size_label": effect_size_label(d),
            "ceiling_zone": round(c_area, 6),
            "scope_area": round(s_area, 6),
            "p_value": round(p_value, 4),
            "n_peers": len(peers),
            "permutations": permutations,
        })
        bottlenecks[cond] = bottleneck_table(peers, x, bounds, steps)

    return {
        "engine": {
            "name": ENGINE_NAME,
            "version": ENGINE_VERSION,
            "ceiling_technique": CEILING_TECHNIQUE,
            "scope": scope,
            "permutations": permutations,
            "seed": seed,
            "steps": steps,
            "n": len(data),
            "not_r_nca_package": True,
        },
        "effect_sizes": pd.DataFrame(effects_rows),
        "bottlenecks": bottlenecks,
    }


def save_outputs(outdir: Path, result: Dict[str, Any]) -> None:
    outdir.mkdir(parents=True, exist_ok=True)
    (outdir / "nca_engine_metadata.json").write_text(
        json.dumps(result["engine"], indent=2), encoding="utf-8"
    )
    result["effect_sizes"].to_csv(outdir / "nca_effect_sizes.csv", index=False)
    for cond, table in result["bottlenecks"].items():
        safe_name = "".join(c if c.isalnum() else "_" for c in cond)
        table.to_csv(outdir / f"nca_bottleneck_{safe_name}.csv", index=False)


def main() -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Generic CE-FDH NCA fallback engine. Not tied to any specific "
            "dataset; --outcome and --conditions accept any column names."
        )
    )
    parser.add_argument("--data", required=True)
    parser.add_argument("--outcome", required=True)
    parser.add_argument(
        "--conditions", required=True,
        help="Comma-separated list of condition column names."
    )
    parser.add_argument(
        "--scope", choices=["empirical", "theoretical"], default="empirical"
    )
    parser.add_argument(
        "--bounds-json", default=None,
        help=(
            "Optional JSON file with theoretical {min,max} bounds per "
            "column, used only when --scope theoretical. Columns absent "
            "from the file fall back to their empirical bounds."
        )
    )
    parser.add_argument("--permutations", type=int, default=5000)
    parser.add_argument("--seed", type=int, default=20260712)
    parser.add_argument("--steps", type=int, default=10)
    parser.add_argument("--outdir", required=True)
    args = parser.parse_args()

    data = pd.read_csv(args.data)
    conditions = [c.strip() for c in args.conditions.split(",") if c.strip()]
    if not conditions:
        raise SystemExit("--conditions must list at least one column.")
    bounds_file = load_bounds_json(args.bounds_json)

    result = run_nca(
        data=data,
        outcome=args.outcome,
        conditions=conditions,
        scope=args.scope,
        bounds_file=bounds_file,
        permutations=args.permutations,
        seed=args.seed,
        steps=args.steps,
    )
    save_outputs(Path(args.outdir), result)
    print(json.dumps({
        "engine": result["engine"],
        "conditions": conditions,
        "outcome": args.outcome,
        "status": "ok",
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

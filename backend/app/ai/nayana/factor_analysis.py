"""NAYANA — Exploratory Scikit-Learn Peer-Group Factor Analysis.

Uses unsupervised K-Means clustering on standardized vulnerability dimensions
to surface distinct vulnerability archetypes (e.g., medical-shock households,
low-income high-dependent households) for policy insight.

Explicitly labelled as EXPLORATORY profiling — NOT a supervised predictor trained
on ground-truth eligibility labels.
"""
from typing import Any
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

FACTOR_COLS = [
    "household_income",
    "medical_expenses",
    "dependents",
    "employment_status",
    "housing_conditions",
    "disability_needs",
    "household_size",
]


def run_cohort_cluster_analysis(records: list[dict[str, Any]], n_clusters: int = 4) -> dict[str, Any]:
    """Run K-Means peer-group analysis on factor score vectors.

    Each record should contain:
      - family_code: str
      - total_score: float
      - factor_scores: dict[factor_key -> normalized_score]
    """
    if len(records) < n_clusters:
        return {
            "status": "insufficient_data",
            "message": f"At least {n_clusters} assessed families are required for clustering.",
            "disclaimer": "Exploratory unsupervised analysis only; not a validated predictive model.",
            "clusters": [],
            "assignments": {},
        }

    rows = []
    for rec in records:
        fs = rec.get("factor_scores", {})
        row = {col: float(fs.get(col, 0.0)) for col in FACTOR_COLS}
        row["family_code"] = rec["family_code"]
        row["total_score"] = float(rec.get("total_score", 0.0))
        rows.append(row)

    df = pd.DataFrame(rows)
    X = df[FACTOR_COLS].values
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    k = min(n_clusters, len(df))
    model = KMeans(n_clusters=k, random_state=42, n_init=10)
    labels = model.fit_predict(X_scaled)
    df["cluster_id"] = labels

    clusters = []
    label_map: dict[int, str] = {}
    for cid in sorted(df["cluster_id"].unique()):
        sub = df[df["cluster_id"] == cid]
        means = {col: round(float(sub[col].mean()), 1) for col in FACTOR_COLS}
        # Name archetype from dominant standardized driver
        top_dim = max(FACTOR_COLS, key=lambda c: means[c])
        pretty = top_dim.replace("_", " ").title()
        avg_total = round(float(sub["total_score"].mean()), 1)
        if avg_total >= 70:
            name = f"Acute Need ({pretty}-Driven)"
        elif avg_total >= 50:
            name = f"Elevated Risk ({pretty}-Driven)"
        elif avg_total >= 35:
            name = f"Moderate Burden ({pretty}-Driven)"
        else:
            name = "Lower Vulnerability Profile"
        label_map[int(cid)] = name
        clusters.append({
            "cluster_id": int(cid),
            "archetype": name,
            "count": int(len(sub)),
            "avg_vulnerability_score": avg_total,
            "mean_factor_scores": means,
        })

    clusters.sort(key=lambda c: c["avg_vulnerability_score"], reverse=True)
    assignments = {
        row["family_code"]: label_map[int(row["cluster_id"])]
        for _, row in df.iterrows()
    }

    return {
        "status": "completed",
        "method": "Scikit-learn KMeans (StandardScaler, random_state=42)",
        "disclaimer": (
            "Exploratory unsupervised peer-group profiling over NAYANA factor vectors. "
            "Not trained to predict ground-truth poverty or replace eligibility checks."
        ),
        "n_families": int(len(df)),
        "inertia": round(float(model.inertia_), 2),
        "clusters": clusters,
        "assignments": assignments,
    }

"""Regrade catalog findings on their reported scales and verify coverage."""

import argparse
import json
from collections import Counter
from build_data import SOURCES, load_evidence, require
from observed_performance import observed_measure


RUBRIC_ID = "nice-catalog-evaluation"
VERSION = "observed-performance-1.0"
JUDGE = "catalog-observed-performance-1.0"
RUBRIC = {
    "id": RUBRIC_ID,
    "version": VERSION,
    "scope": "Grade the exact tested workflow and mapped part of the NICE statement.",
    "criteria": {
        "fit": "Carry forward the source-backed scope judgment. A score on partial or proxy evidence retains that fit.",
        "performance": (
            "Retain supported criterion-based verdicts with their decision rules. Otherwise use Scored for an "
            "identifiable observed metric, count, quantity, fraction, or result series on its original scale. "
            "Require the original result excerpt and preserve its units and wording. Use Insufficient where no "
            "supported measurement can be extracted. Keep conflicting or mixed prior verdicts Inconclusive. "
            "Scored answers how the workflow performed on its reported measure. Pass/fail requires a matched rule."
        ),
        "proficiency": "Retain calibrated grades and use Unrated when calibration is unavailable.",
    },
}


def regrade(packet, findings):
    assessments = {row["scope"]["findingId"]: row for row in packet["evaluations"]}
    require(len(assessments) == len(packet["evaluations"])
            and assessments.keys() == findings.keys(), "Expected exactly one assessment per finding")
    if not any(row["version"] == VERSION for row in packet["rubrics"]):
        packet["rubrics"].append(RUBRIC)
    if not any(row["id"] == JUDGE for row in packet["judges"]):
        packet["judges"].append({
            "id": JUDGE,
            "type": "deterministic-rules",
            "method": "Draft observed-scale grading from the cited result, using scripts/observed_performance.py.",
        })

    for finding_id, assessment in assessments.items():
        if assessment["rubricVersion"] != VERSION:
            assessment["priorRubricVersion"] = assessment["rubricVersion"]
        assessment["rubricVersion"] = VERSION
        performance = assessment["performance"]
        if performance.get("basis") not in {"criterion-gap", "observed-scale", "unresolved-measurement"}:
            continue
        finding = findings[finding_id]
        measurement = observed_measure(finding)
        assessment["judgeId"] = JUDGE
        assessment["reviewStatus"] = "draft"
        if measurement:
            metric = measurement["metric"]
            value = measurement["value"]
            fit = assessment["fit"]["value"]
            assessment["performance"] = {
                "value": "Scored",
                "judgeSummary": (
                    f"{metric}: {value}. This grade describes the measured workflow "
                    f"with {fit.lower()} fit to the NICE statement."
                ),
                "findingIds": [finding_id],
                "basis": "observed-scale",
                "measurement": measurement,
            }
        else:
            assessment["performance"] = {
                "value": "Insufficient",
                "judgeSummary": "The result lacks a quantitative observation the rubric can identify and an applicable decision rule.",
                "findingIds": [finding_id],
                "basis": "unresolved-measurement",
            }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify decisions without writing the catalog.")
    args = parser.parse_args()
    path = SOURCES / "evaluations.json"
    original = path.read_text(encoding="utf-8")
    packet = json.loads(original)
    _, evidence = load_evidence(SOURCES, json.loads((SOURCES / "studies.json").read_text(encoding="utf-8")))
    findings = {row["id"]: row for row in evidence}
    regrade(packet, findings)
    results = packet["evaluations"]
    counts = Counter(row["performance"]["value"] for row in results)
    rules = Counter(
        row["performance"]["measurement"]["rule"]
        for row in results if row["performance"]["value"] == "Scored"
    )
    insufficient_unrated = sum(
        row["performance"]["value"] == "Insufficient" and row["proficiency"]["value"] == "Unrated"
        for row in results
    )
    for rating, count in sorted(counts.items()):
        print(f"{rating}: {count:,}")
    for rule, count in sorted(rules.items()):
        print(f"  {rule}: {count:,}")
    print(f"Insufficient and Unrated: {insufficient_unrated:,}/{len(results):,} "
          f"({insufficient_unrated / len(results):.2%})")
    require(10 * insufficient_unrated <= len(results), "Coverage exceeds the 10% limit")
    updated = json.dumps(packet, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        require(original == updated, "The regraded catalog differs from the stored output")
    else:
        path.write_text(updated, encoding="utf-8")


if __name__ == "__main__":
    main()

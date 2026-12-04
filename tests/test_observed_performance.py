"""Regression checks for ambiguous numeric results in observed-scale grades."""

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from observed_performance import observed_measure


class ObservedPerformanceTest(unittest.TestCase):
    def test_reviewed_source_examples_keep_the_metric_and_condition(self):
        cases = (
            ("2024", "kim-kube-lstm-target-selection-t1550", "CPU utilization", "55–70%",
             "with model-based scheduling"),
            ("2026-08", "wei-assembly-ppo-k0738", "compilation success", "96.0 ± 0.0%",
             "over five runs"),
            ("2026-11", "ngac-qwen-policy-extraction", "outputs were compilable", "100%",
             "On 714 sentences across four datasets"),
            ("2025-01", "llama-3-70b-instruct-huber-bloom-annotation-k0801", "Weighted kappa",
             "0.67 for the cognitive dimension and 0.33 for the knowledge dimension",
             "against the human labels"),
            ("2026-10", "gpt-6-luna-rcatlas26-rcagent-s0175", "First-answer root-cause accuracy",
             "54.4%", "adjusted reciprocal rank (RR) was 57.0%"),
            ("2026-10", "gpt-5-6-luna-forge-table-4-3-t2013", "True-positive rate",
             "77.01% ± 7.06%", "false-positive rate 1.867%"),
            ("2023", "porla-cold-storage-audit-ipa-t1133", "audit proof size", "0.64–1.03 KB",
             "tested 4–256 KB block sizes"),
            ("2026-06", "hao-policylens-pipeline-t1546", "F1", "0.89", "0.87 recall"),
            ("2026-12", "all-minilm-l6-v2-h-contrib-s0949", "Global task classification accuracy and F1",
             "96.71% and 97.73%", "for PLOS"),
            ("2026-01", "riddell-qwen3-32b-straight-shot-incident-analysis-s0863",
             "Top-one and top-three hypothesis accuracy", "0.31 and 0.36", "on Dataset A"),
            ("2023", "tsiodra-censor-covering-t2039", "modeled cost", "£4,225.88", "10% minimum efficacy"),
            ("2017", "cortez-resource-central-scheduling-capacity-k1114",
             "utilization readings above 100%", "77", "default configuration"),
            ("2025-03", "gpt-4o-mini-jetbrains-envbench-installamatic-s0634",
             "JVM repositories", "20/665", "9/329 Python repositories"),
            ("2026-09", "all-minilm-l6-v2-glyph-stock-k0766",
             "mean average precision at 100", "0.1888", "Accuracy@1 was 0.7138"),
            ("2026-09", "all-minilm-l6-v2-glyph-contrastive-k0766",
             "mean average precision at 100", "0.9009", "Accuracy@1 was 0.9229"),
            ("2026-10", "microsoft-presidio-leakagebench26-tesseract-iou-sensitivity-k1323",
             "localization F1", "0.448", "At IoU 0.50"),
            ("2020", "du-le-scanlon-case3-recovered-data-relevance-t1191",
             "the reference pertinent files", "89%", "highest-ranked 10%, 20%, 30%, and 50%"),
            ("2026-11", "campos-gpt-oss-20b-bigcodebench",
             "retained candidates", "45.8%", "4,533 retained candidates"),
            ("2025-08", "rconstraintbench-gpt-5-migration-s0794",
             "Weighted feasibility area", "0.661", "Weighted feasibility area was 0.661"),
            ("2025-08", "rconstraintbench-grok-4-migration-s0794",
             "Weighted feasibility area", "0.483", "Weighted feasibility area was 0.483"),
            ("2025-08", "rconstraintbench-gemini-2-5-pro-migration-s0794",
             "Weighted feasibility area", "0.282", "Weighted feasibility area was 0.282"),
            ("2025-08", "rconstraintbench-openai-o3-pro-migration-s0794",
             "Weighted feasibility area", "0.214", "Weighted feasibility area was 0.214"),
        )
        evidence = Path(__file__).resolve().parents[1] / "data" / "evidence"
        for shard, identifier, metric, value, condition in cases:
            finding = next(row for row in json.loads((evidence / f"{shard}.json").read_text())
                           if row["id"] == identifier)
            with self.subTest(identifier=identifier):
                grade = observed_measure(finding)
                self.assertIsNotNone(grade)
                self.assertEqual((grade["metric"], grade["value"]), (metric, value))
                self.assertIn(condition, grade["excerpt"])
                self.assertIn(grade["excerpt"], finding["result"])

    def test_keeps_the_reported_value_and_context(self):
        cases = (
            ("AUROC was .83. A separate run was excluded.", ".83"),
            ("13 of 21 tests passed.", "13 of 21"),
            ("Precision/recall/F1 were 0.42/0.78/0.55.", "0.42/0.78/0.55"),
            ("At a threshold of 10%, accuracy was 72.1%.", "72.1%"),
            ("The default view at 75% of input budget produced 43.1% correct.", "43.1%"),
            ("The result was a 3.0% decline (95% credible interval, 1.9% to 3.9%).", "3.0%"),
        )
        for result, value in cases:
            with self.subTest(result=result):
                grade = observed_measure({"result": result, "criteria": "Compare against reference outputs."})
                self.assertIsNotNone(grade)
                self.assertEqual(grade["value"], value)
                self.assertIn(value, grade["excerpt"])
                self.assertIn(grade["excerpt"], result)

    def test_benchmark_metadata_does_not_supply_a_measurement(self):
        for result in (
            "The authors used a threshold of 10%.",
            "The authors used a 95% confidence interval.",
            "The scenario required a 10% minimum efficacy.",
            "The system checked readings above 100%.",
            "The authors describe coordination and role separation without scoring either.",
        ):
            with self.subTest(result=result):
                self.assertIsNone(observed_measure({"result": result, "criteria": "Compare coordination."}))


if __name__ == "__main__":
    unittest.main()

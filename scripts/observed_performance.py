"""Extract a traceable observed performance grade from a curated result."""

import re
from decimal import Decimal


# Keep the source representation, including bounds and signed values.
NUMBER = r"[−+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|[−+-]?\.\d+"
VALUE = rf"(?<![\w./])(?P<value>(?:[<>≤≥~≈]\s*)?(?:{NUMBER}))(?![\w]|\.\d|\s*,\d)"
PERCENT = r"(?:%|percent\b|percentage points?\b)"
UNITS = (
    r"percentage points?|percent|ms|milliseconds?|seconds?|minutes?|hours?|days?|"
    r"cycles?|tokens?(?:/s| per second)?|[KMGT]i?B|bytes?|[x×]|%"
)
FRACTION = re.compile(
    rf"(?<![\w./])(?P<value>(?:{NUMBER})\s*(?:/|out of|of)\s*(?:{NUMBER}))"
    r"(?![\w/]|\.\d|\s*%)",
    re.I,
)
METRIC = (
    r"(?:weighted|macro|micro|mean|median|average|strict|exact|overall|balanced|"
    r"top[- ]?\d+|normalized|relative|absolute|aggregate|first[- ]pass|end[- ]to[- ]end)[ -]+"
)
METRIC = (
    rf"(?:{METRIC}){{0,3}}(?:"
    r"(?:(?:[a-z][\w-]*[ -]){0,2})?(?:accuracy|precision|recall|sensitivity|specificity|"
    r"correctness|completion|coverage|completeness|success|failure|acceptance|agreement|"
    r"retention|latency|runtime|throughput|leakage|preference|detection|overlap|"
    r"error|reduction|improvement|speedup|score|rate|proportion|reward|cost|utility|gain|loss|"
    r"similarity|efficiency|consistency|fidelity|comprehensiveness|sufficiency|"
    r"correlation|duration|readability|performance|variance|availability|compliance|"
    r"execution time|processing time|response time|parsing time|feasibility area)"
    r"|(?:R|G)[- ](?:Score|Eval)|GA|FTA|PA|NED|"
    r"(?:localization\s+)?F[- ]?(?:0\.5|1|2)(?:[- ]score)?|pass@\d+|hit@\d+|A@\d+|"
    r"AUROC|AUPRC|ROC[- ]AUC|PR[- ]AUC|AUC|RMSE|RMSLE|MSE|MAE|MAPE|MCC|"
    r"NDCG(?:@\d+)?|MRR|MAP(?:@\d+)?|BLEU(?:-\d+)?|ROUGE(?:-[\w]+)?|"
    r"BERTScore|METEOR|WER|CER|AP\d*|mAP\d*|R²|R-squared|kappa|IoU|"
    r"Matthews correlation coefficient|Spearman(?:’s)?(?: rho| ρ)?|Pearson(?:’s)?(?: r)?)"
)
RANGED_METRIC = re.compile(
    r"(?<![\w-])(?P<metric>(?:R-Score|precision@\d+|recall@\d+|F1|BERTScore|"
    r"mean|median|coefficient|scores?|recall|precision|accuracy|(?:weighted\s+)?kappa))\b"
    r"(?:\s+(?:on|for|across|by|with|against)\s+[\w’%– -]{1,90}\s+(?:was|were|of)|"
    r"\s+(?:was|were|of|mean|median))?"
    rf"(?:\s*[:=])?\s+{VALUE}(?:[ \t]*(?P<unit>{UNITS})(?![\w-]))?",
    re.I,
)
NAMED = re.compile(
    rf"(?<![\w-])(?P<metric>{METRIC})(?![\w-])"
    r"(?:\s+\([A-Z][A-Z\d@-]*\))?"
    r"(?:\s+(?:of|at|was|were|is|reached|stood at|equaled|to|for|on)\b"
    r"|\s*[:=≈–—]|\s*\()?(?:\s+(?:approximately|about|roughly))?"
    rf"\s*{VALUE}(?:[ \t]*(?P<unit>(?:%\s*)?±\s*(?:{NUMBER})\s*(?:{UNITS})|"
    rf"{UNITS})(?![\w-]))?",
    re.I,
)
VALUE_BEFORE_METRIC = re.compile(
    rf"{VALUE}(?P<unit>%|[ \t]+percentage points?)?[ \t]+"
    r"(?P<metric>F[- ]?(?:0\.5|1|2)(?:[- ]score)?|ROC[- ]AUC|AUROC|AUPRC|AUC|"
    r"accuracy|precision|recall|sensitivity|specificity|correctness|coverage|"
    r"compilation success|test pass|BLEU(?:-\d+)?|ROUGE(?:-[\w]+)?|BERTScore|"
    r"exact match|pass rate|success rate)\b",
    re.I,
)
METRIC_AT_CUTOFF = re.compile(
    r"\b(?P<metric>(?:(?:mean\s+)?average precision|precision|recall|accuracy)\s+at\s+\d+)"
    rf"\s+(?:was|were|is|reached)\s+{VALUE}(?:[ \t]*(?P<unit>{UNITS})(?![\w-]))?", re.I,
)
SHARE = re.compile(rf"{VALUE}[ \t]*(?P<unit>{PERCENT})", re.I)
PERCENT_RANGE = re.compile(
    rf"(?<![\w./])(?P<value>(?:{NUMBER})\s*(?:{PERCENT})?\s*(?:to|[-–—])\s*"
    rf"(?:{NUMBER})\s*{PERCENT})(?![\w]|\.\d)", re.I,
)
QUANTITY_RANGE = re.compile(
    rf"(?<![\w./])(?P<value>(?:{NUMBER})\s*(?:to|[-–—])\s*(?:{NUMBER})\s*"
    rf"(?:{UNITS}))(?![\w-]|\.\d)", re.I,
)
UNCERTAIN_PERCENT = re.compile(
    rf"(?<![\w./±])(?P<value>(?:{NUMBER})\s*(?:%)?\s*±\s*(?:{NUMBER})\s*%)",
    re.I,
)
KAPPA_DIMENSIONS = re.compile(
    rf"\b(?P<metric>Weighted kappa) against the human labels was "
    rf"(?P<value>(?:{NUMBER}) for the cognitive dimension and (?:{NUMBER}) for the knowledge dimension)",
    re.I,
)
COORDINATED_METRICS = re.compile(
    r"\b(?P<metric>(?:[A-Za-z][\w-]*[ \t]+){0,6}(?:accuracy|precision|recall|F1|top-one)"
    r"[ \t]+and[ \t]+(?:[A-Za-z][\w-]*[ \t]+){0,3}(?:accuracy|precision|recall|F1))"
    rf"\s+(?:were|was)\s+(?P<value>(?:{NUMBER})%?\s+and\s+(?:{NUMBER})%?)(?![\w]|\.\d)",
    re.I,
)
COST = re.compile(
    rf"\b(?P<metric>(?:modeled |estimated |total )?cost)\s+(?:of|was|at)\s+"
    rf"(?P<value>[£€$](?:{NUMBER}))(?![\w]|\.\d|,\d)", re.I,
)
THRESHOLD_COUNT = re.compile(
    rf"{VALUE}\s+(?P<metric>(?:[a-z-]+\s+){{0,3}}(?:readings|observations|cases|events)"
    rf"\s+(?:above|below|exceeding|under)\s+(?:{NUMBER})\s*%)", re.I,
)
REVIEW_RECALL = re.compile(
    r"\b(?:highest-ranked|top)\s+\d+(?:\.\d+)?%[^.!?]{0,100}?"
    rf"\b(?:contained|recovered|retrieved)\s+{VALUE}(?P<unit>%)\s+of\s+"
    r"(?P<metric>(?:the\s+)?(?:reference\s+)?pertinent\s+(?:files|artifacts))\b",
    re.I,
)
QUANTITY = re.compile(
    rf"{VALUE}[ \t]*(?P<unit>{UNITS})(?![\w-])", re.I,
)
COUNT = re.compile(
    rf"{VALUE}\s+(?:[a-z]+[- ]+){{0,3}}(?:passed|succeeded|failed|resolved|correct|"
    r"matched|recovered|verified|completed|detected|caught|flagged|missed|"
    r"omitted|unsupported|incorrect|errors?|regressions?|false positives?|"
    r"false negatives?|timed out|success(?:es)?|violations?|failures?)\b",
    re.I,
)
SERIES = re.compile(
    rf"(?<![\w./])(?P<value>(?:{NUMBER})(?:\s*/\s*(?:{NUMBER})){{2,}})(?![\w/]|\.\d)",
    re.I,
)
OUTCOME_PERCENT = re.compile(
    rf"\b(?:scored|achieved|reached|received|averaged|reported)\s+{VALUE}"
    rf"[ \t]*(?P<unit>{PERCENT})", re.I,
)
INTERVAL_LABEL = re.compile(
    r"\b(?:CI|confidence intervals?|confidence level|bootstrap intervals?|credible intervals?)\b",
    re.I,
)
METADATA = re.compile(
    r"\b(?:task|table|figure|appendix|model|class|version|dataset|row|section|"
    r"rank|threshold|cutoff|temperature|budget|target|level|window|context limit|"
    r"inter-rater|interrater|rater agreement|confidence interval)\s*$", re.I,
)
SENTENCE_BREAK = re.compile(r"(?<!\d)[.;!?]\s+|(?<=\d)[.;!?]\s+(?=[A-Z])|\n")
COMPARATOR = re.compile(
    r"\b(?:compared (?:with|to)|versus|vs\.?|whereas|"
    r"(?:(?:under|with|using|for|by)\s+(?:the\s+)?(?:random selection|"
    r"(?:comparison|control|reference|baseline)\s+(?:group|workflow|method|model|condition|setting))))\b",
    re.I,
)
OUTCOME_LABEL = re.compile(
    rf"^[ \t]+(?:(?:of\s+)?(?:{NUMBER})\s+)?(?P<label>[A-Za-z][\w’'-]*(?:[ \t]+[\w’'-]+){{0,7}})"
)
NON_LABEL_START = re.compile(
    r"^(?:and|or|on|in|with|without|at|under|from|by|to|over|across|during|when|for|versus|compared)\b",
    re.I,
)


def excerpt_for(result, start, end):
    """Return the source sentence (or clause) retaining the reported context."""
    left = 0
    for boundary in SENTENCE_BREAK.finditer(result):
        if boundary.end() <= start:
            left = boundary.end()
        elif boundary.start() >= end:
            return left, boundary.start()
    return left, len(result)


def usable_number(result, match):
    start, end = match.span("value")
    prefix = result[max(0, start - 48):start]
    suffix = result[end:end + 55]
    open_parenthesis = prefix[prefix.rfind("(") + 1:] if "(" in prefix else ""
    return (
        not METADATA.search(prefix)
        and not re.match(
            r"\s*(?:%|percent)?\s*(?:CI|confidence intervals?|confidence level|"
            r"bootstrap intervals?|credible intervals?)\b",
            suffix, re.I,
        )
        and not re.match(r"\.\d|/\d|\s*[-–]\s*\d", suffix)
        and not re.search(r"(?:[±\[]\s*|\bSD[ =:]*)$", prefix, re.I)
        and not (")" not in open_parenthesis and INTERVAL_LABEL.search(open_parenthesis))
    )


def measurement_label(match, before, tail):
    if label := match.groupdict().get("metric"):
        return re.sub(r"^(?:and|or)\s+", "", label.strip(), flags=re.I)
    if signal := re.search(r"\b(?P<label>(?:audit )?proof size)\s+(?:was|of)\s*$", before, re.I):
        return signal["label"]
    if following := OUTCOME_LABEL.match(tail):
        label = re.split(
            r"\s+(?:(?:on|in|with|at|under|from|by|to|over|across|during|when|for|versus|compared)\s+|"
            r"(?:and|or)\s+(?=[\d+-]))",
            following["label"], maxsplit=1, flags=re.I,
        )[0]
        if not NON_LABEL_START.match(label):
            return re.sub(r"^of\s+", "", label, flags=re.I)
    return None


def observed_measure(finding):
    """Return a metric/value and exact source excerpt, or leave it ungraded."""
    result = finding["result"]
    # Priority matters when multiple measurements occur in a single result.
    for rule, pattern in (
        ("scoped-agreement", KAPPA_DIMENSIONS),
        ("coordinated-metrics", COORDINATED_METRICS),
        ("threshold-count", THRESHOLD_COUNT),
        ("reported-cost", COST),
        ("review-recall", REVIEW_RECALL),
        ("metric-at-cutoff", METRIC_AT_CUTOFF),
        ("reported-series", SERIES),
        ("reported-fraction", FRACTION),
        ("named-metric", NAMED),
        ("metric-with-context", RANGED_METRIC),
        ("value-before-metric", VALUE_BEFORE_METRIC),
        ("reported-uncertainty", UNCERTAIN_PERCENT),
        ("reported-percentage-range", PERCENT_RANGE),
        ("observed-percentage", OUTCOME_PERCENT),
        ("reported-percentage", SHARE),
        ("reported-quantity-range", QUANTITY_RANGE),
        ("reported-quantity", QUANTITY),
        ("observed-count", COUNT),
    ):
        for match in pattern.finditer(result):
            if not usable_number(result, match):
                continue
            left, right = excerpt_for(result, *match.span())
            excerpt = result[left:right].strip()
            start = match.start("value")
            end = match.end("unit") if match.groupdict().get("unit") else match.end("value")
            before = result[left:start]
            after = result[end:right]
            if re.match(r"^\s*(?:at|under|with|using)\s+", before, re.I) and "," not in before:
                if re.match(r"^\s*[^.!?;,]{0,36},", after):
                    continue
            if re.search(r"\b(?:top|highest[- ]ranked)\s*$", before, re.I):
                continue
            if re.search(r"\b(?:at|on|for)\s*$", before, re.I) and re.match(
                r"\s+(?:was|were|is|reached|scored)\b", after, re.I,
            ):
                continue
            if COMPARATOR.search(before) or re.match(
                r"^\s+(?:with|under|using)\s+(?:the\s+)?random selection\b", after, re.I,
            ):
                continue
            if rule == "reported-fraction":
                numerator, denominator = re.split(r"\s*(?:/|out of|of)\s*", match["value"], flags=re.I)
                as_number = lambda value: Decimal(value.replace(",", "").replace("−", "-"))
                if not 0 <= as_number(numerator) <= as_number(denominator) or as_number(denominator) == 0:
                    continue
            if rule == "reported-series" and not re.search(
                r"\b(?:precision|recall|f1|accuracy|score|coverage|error|sensitivity|specificity)\b",
                excerpt + " " + finding["criteria"], re.I,
            ):
                continue
            if rule in {"named-metric", "metric-with-context"} and (
                re.search(r"\b(?:and|or)\s+(?:[\w-]+\s+){1,6}(?:were|are|of)\s*$",
                          result[max(0, match.start("metric") - 32):match.start("value")], re.I)
                and re.match(r"\s*(?:,|\band\b)\s*[+-]?(?:\d|\.\d)", result[match.end():], re.I)
            ):
                continue
            if rule in {"named-metric", "metric-with-context"} and re.search(
                r"\b(?:budget|threshold|cutoff|sample size|context limit)\b",
                result[match.end("metric"):match.start("value")], re.I,
            ):
                continue
            if rule in {"reported-percentage", "observed-percentage", "reported-percentage-range"}:
                if re.search(
                    r"\b(?:top|target of|confidence of|at a|threshold of|cutoff of|"
                    r"above|below|exceed(?:ing|ed)|under|up to)\s*$",
                    result[max(0, start - 28):start], re.I,
                ) or re.match(
                    r"\s+(?:(?:minimum|maximum|required|threshold|cutoff)\b|"
                    r"(?:[\w-]+\s+){0,2}(?:breakpoint|cutoff|threshold)\s+(?:occurred|was|fell|is)\b)",
                    after, re.I,
                ):
                    continue
            if rule in {"reported-percentage", "observed-percentage"} and re.match(
                r"\s+of\s+(?:the\s+|an?\s+)?(?:input |token |time |compute )?budget\b",
                result[match.end():], re.I,
            ):
                continue
            if rule == "observed-count" and re.search(r"[.]", match["value"]):
                continue
            if rule == "reported-quantity" and re.search(
                r"\b(?:per|within|minimum|maximum|at least|up to|under)\s*$",
                result[max(0, match.start() - 20):match.start()], re.I,
            ):
                continue
            if rule in {"reported-quantity-range", "reported-quantity"} and not re.search(
                r"\b(?:ran|took|elapsed|restored|recovered|reduced|overhead|"
                r"runtime|latency|duration|time|throughput|speed|loss|proof size|"
                r"memory usage|cost|response|processed)\b", excerpt, re.I,
            ):
                continue
            if rule == "reported-quantity" and (
                re.match(r"\s*(?:for|on|in)\s+\d", result[match.end():], re.I)
                or re.search(r"\b(?:for|at|on|using)\s*$", result[max(0, match.start() - 20):match.start()], re.I)
            ):
                continue
            metric = measurement_label(match, before, after)
            if rule == "reported-series":
                metric = "Reported score series"
            if not metric:
                # Retain a contextual observation rather than inventing a label
                # from the number's unit or claiming this is an overall score.
                metric = "Observed result"
            return {
                "rule": rule, "metric": metric, "value": result[start:end],
                "excerpt": excerpt,
            }
    return None

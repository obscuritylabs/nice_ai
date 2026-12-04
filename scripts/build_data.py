"""Validate curated catalog data and generate browser assets."""

import argparse
import hashlib
import json
import re
import shutil
from collections import defaultdict
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

from observed_performance import observed_measure

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / "data"
PUBLIC = ROOT / "public" / "catalog"
NICE_SOURCE = "https://csrc.nist.gov/csrc/media/Projects/cprt/documents/nice/v2-2-0_nf_components.json"
NICE_SHA256 = "3ad1d9d7e0d6b32895cb569f86c3bc05af2937a68e96eab4d1c9b3d9fa6e575e"
STATEMENT_TYPES = {"task", "knowledge", "skill"}
RATING_VALUES = {
    "fit": {"Proxy", "Partial", "Full"},
    "performance": {"Insufficient", "Scored", "Inconclusive", "Unsatisfactory", "Satisfactory"},
    "proficiency": {"Unrated", "Developing", "Proficient", "Advanced"},
}
CHUNK_SIZE = 64
FINDING_SUMMARY_FIELDS = ("id", "title", "niceId", "variantId", "alignment", "outcome")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def require_text(value, field):
    require(isinstance(value, str) and value.strip(), f"Missing {field}")


def require_url(value):
    require_text(value, "source URL")
    url = urlsplit(value)
    require(url.scheme in {"http", "https"} and url.hostname, f"Invalid source URL: {value}")


def index(items, field):
    result = {}
    for item in items:
        key = item.get(field)
        require_text(key, field)
        require(key not in result, f"Duplicate {field}: {key}")
        result[key] = item
    return result


PUBLICATION_FIELDS = ("title", "publisher", "date", "authors")
YEAR = r"[0-9]{4}"
MONTH = r"0[1-9]|1[0-2]"
EVIDENCE_SHARD = re.compile(rf"({YEAR})(?:-({MONTH}|unknown-month))?\.json")
PUBLICATION_DATE = re.compile(rf"({YEAR})(?:-({MONTH})(?:-[0-9]{{2}})?)?")


def legacy_study_id(citation):
    identity = [citation[field] for field in PUBLICATION_FIELDS]
    return hashlib.sha256(json.dumps(identity).encode()).hexdigest()


def resolve_studies(publications, evidence):
    studies = index(publications, "id")
    legacy_ids = {}
    by_doi = defaultdict(list)
    for study in publications:
        identifier = study["id"]
        for field in ("title", "publisher", "date"):
            require_text(study.get(field), f"{field} for {identifier}")
        authors = study.get("authors")
        require(isinstance(authors, list) and authors, f"Missing authors for {identifier}")
        for author in authors:
            require_text(author, f"author for {identifier}")
        if "url" in study:
            require_url(study["url"])
        if "doi" in study:
            require_text(study["doi"], f"DOI for {identifier}")
            by_doi[study["doi"].strip().casefold()].append(study)
        for alias in [legacy_study_id(study), *study.get("legacyIds", [])]:
            require(alias not in legacy_ids or legacy_ids[alias] == identifier,
                    f"Ambiguous legacy citation for {identifier}")
            legacy_ids[alias] = identifier

    for doi, group in by_doi.items():
        if len(group) > 1:
            distinctions = set()
            for study in group:
                distinction = study.get("edition")
                require_text(distinction, f"edition for shared DOI {doi} ({study['id']})")
                distinctions.add(distinction.strip().casefold())
            require(len(distinctions) == len(group), f"Duplicate edition for DOI {doi}")

    resolved = []
    for record in evidence:
        citation = record["citation"]
        if "studyId" in record:
            identifier = record["studyId"]
            require(identifier in studies, f"Unknown study {identifier} for {record['id']}")
            require(set(citation) <= {"locator", "url"}, f"Unexpected citation fields for {record['id']}")
        else:
            legacy = legacy_study_id(citation)
            identifier = legacy_ids.get(legacy, legacy)
        if identifier in studies:
            study = studies[identifier]
            publication = {k: study[k] for k in (*PUBLICATION_FIELDS, "doi", "url") if k in study}
            citation = {**publication, **{k: citation[k] for k in ("url", "locator") if k in citation}}
        resolved.append({**record, "studyId": identifier, "citation": citation})
    return resolved


def read_array(path):
    try:
        items = json.loads(path.read_text(encoding="utf-8"))
    except ValueError as error:
        raise ValueError(f"Invalid JSON in {path}: {error}") from error
    require(isinstance(items, list), f"Expected a JSON array in {path}")
    return items


def load_evidence(sources, publications):
    monolith = sources / "evidence.json"
    directory = sources / "evidence"
    if not directory.exists():
        raw = monolith.read_bytes()
        evidence = resolve_studies(publications, json.loads(raw))
        index(evidence, "id")
        return raw, evidence

    require(not monolith.exists(), "Use either data/evidence.json or data/evidence/, not both")
    require(directory.is_dir(), f"Expected a directory at {directory}")
    order_file = directory / "order.json"
    require(order_file.is_file(), f"Missing evidence order file: {order_file}")
    order = read_array(order_file)
    for identifier in order:
        require_text(identifier, "evidence ID in order.json")
    ordered_ids = set(order)
    require(len(ordered_ids) == len(order), "Duplicate evidence IDs in order.json")

    shards = {}
    annual_years = set()
    split_years = set()
    for path in sorted(directory.iterdir()):
        if path == order_file:
            continue
        match = EVIDENCE_SHARD.fullmatch(path.name)
        require(path.is_file() and (match or path.name == "undated.json"), f"Invalid evidence shard: {path}")
        if match:
            year, month = match.groups()
            (split_years if month else annual_years).add(year)
        records = read_array(path)
        require(all(isinstance(record, dict) for record in records), f"Expected evidence objects in {path}")
        shards[path.name] = records

    overlap = annual_years & split_years
    require(not overlap, f"Mixed annual and monthly evidence shards for {', '.join(sorted(overlap))}")
    by_id = index((record for records in shards.values() for record in records), "id")
    missing = by_id.keys() - ordered_ids
    extra = ordered_ids - by_id.keys()
    require(not missing and not extra,
            f"Evidence IDs in order.json differ from shards (missing: {sorted(missing)}, extra: {sorted(extra)})")

    ordered = [by_id[identifier] for identifier in order]
    evidence = resolve_studies(publications, ordered)
    shard_by_id = {record["id"]: name for name, records in shards.items() for record in records}
    for record in evidence:
        publication_date = record["citation"].get("date")
        match = PUBLICATION_DATE.fullmatch(publication_date.strip()) if isinstance(publication_date, str) else None
        expected = "undated.json"
        if match:
            year, month = match.groups()
            expected = f"{year}-{month or 'unknown-month'}.json" if year in split_years else f"{year}.json"
        actual = shard_by_id[record["id"]]
        require(actual == expected, f"Evidence {record['id']} belongs in {expected}, found in {actual}")

    # Hash the same bytes as a pretty-printed monolith in append order.
    raw = (json.dumps(ordered, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    return raw, evidence


def make_catalog(nice, models, evidence, workbook):
    version = nice["documents"][0]["version"]
    nodes = index(nice["elements"], "element_identifier")
    model_index = index(models, "id")
    variants = {}
    for model in models:
        require_text(model.get("name"), "model name")
        require_text(model.get("publisher"), "model publisher")
        require_url(model.get("source"))
        if card := model.get("card"):
            require_url(card.get("url"))
            require_text(card.get("summary"), "model card summary")
        for variant in model["variants"]:
            identifier = variant.get("id")
            require_text(identifier, "variant ID")
            require(identifier not in variants and identifier not in model_index,
                    f"Duplicate model or variant ID: {identifier}")
            require_text(variant.get("name"), "variant name")
            require_text(variant.get("format"), "variant format")
            if variant.get("source"):
                require_url(variant["source"])
            variants[identifier] = {**variant, "modelId": model["id"]}

    neighbors = defaultdict(set)
    for relationship in nice["relationships"]:
        left = relationship["source_element_identifier"]
        right = relationship["dest_element_identifier"]
        require(left in nodes and right in nodes, f"Unresolved NIST link: {left} → {right}")
        neighbors[left].add(right)
        neighbors[right].add(left)

    require_url(workbook.get("source"))
    require(workbook["version"] == version, "NICE workbook and JSON versions differ")
    for alignment in workbook["alignments"]:
        role, task, statement, cell = (alignment[key] for key in ("roleId", "taskId", "statementId", "cell"))
        require(nodes.get(role, {}).get("element_type") == "work_role"
                and nodes.get(task, {}).get("element_type") == "task"
                and nodes.get(statement, {}).get("element_type") in {"knowledge", "skill"}
                and re.fullmatch(r"C[1-9]\d*", cell), f"Invalid workbook alignment: {alignment}")

    studies = {}
    summaries = []
    for position, record in enumerate(evidence):
        identifier = record["id"]
        kind = nodes.get(record["niceId"], {}).get("element_type")
        require(record["niceVersion"] == version and kind in STATEMENT_TYPES,
                f"Invalid NICE statement or version for {identifier}")
        require(record["variantId"] in variants, f"Unknown variant for {identifier}")
        require(record["alignment"] in {"direct", "partial", "proxy"}, f"Invalid alignment for {identifier}")
        require(record["outcome"] in {"met", "not met", "mixed", "measured"}, f"Invalid outcome for {identifier}")
        for field in ("title", "mappingRationale", "method", "criteria", "result", "limitations"):
            require_text(record.get(field), f"{field} for {identifier}")
        constraints = record.get("constraints")
        require(isinstance(constraints, dict) and constraints, f"Missing constraints for {identifier}")
        for label, value in constraints.items():
            require_text(label, f"constraint label for {identifier}")
            require_text(value, f"constraint {label} for {identifier}")
        citation = record["citation"]
        require_url(citation.get("url"))
        for field in ("title", "publisher", "date", "locator"):
            require_text(citation.get(field), f"citation {field} for {identifier}")
        authors = citation.get("authors")
        require(isinstance(authors, list) and authors, f"Missing authors for {identifier}")
        for author in authors:
            require_text(author, f"author for {identifier}")

        study_id = record["studyId"]
        if study_id not in studies:
            studies[study_id] = (len(studies), {"id": study_id, **{k: citation[k] for k in PUBLICATION_FIELDS}})
        study = studies[study_id][0]
        summary = {field: record[field] for field in FINDING_SUMMARY_FIELDS}
        summaries.append({**summary, "study": study, "chunk": position // CHUNK_SIZE})

    return {
        "version": version,
        "niceSource": NICE_SOURCE,
        "workbookSource": workbook["source"],
        "nodes": {key: {"kind": node["element_type"], "title": node.get("title"),
                        "text": node.get("text"), "related": sorted(neighbors[key])}
                  for key, node in nodes.items()},
        "models": {key: {"name": model["name"], "publisher": model["publisher"], "source": model["source"],
                         "variants": [variant["id"] for variant in model["variants"]],
                         "hasCard": bool(model.get("card"))}
                   for key, model in model_index.items()},
        "variants": variants,
        "alignments": workbook["alignments"],
        "studies": [study for _, study in studies.values()],
        "evidence": summaries,
    }


def evidence_month(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}(?:-\d{2})?", value):
        return False
    try:
        date.fromisoformat(f"{value}-01" if len(value) == 7 else value)
    except ValueError:
        return False
    return True


def catalog_assessments(path, evidence, catalog):
    if not path.exists():
        return [], {}
    packet = json.loads(path.read_bytes())
    require(packet.get("schemaVersion") == 1, "Unsupported evaluations schema")
    records = index(evidence, "id")
    rubrics = {(rubric["id"], rubric["version"]) for rubric in packet["rubrics"]}
    require(len(rubrics) == len(packet["rubrics"]), "Duplicate evaluation rubric version")
    judges = index(packet["judges"], "id")
    assessments = index(packet["evaluations"], "id")
    summaries = []
    details = defaultdict(list)
    for identifier, assessment in assessments.items():
        nice_id = assessment["niceId"]
        variant_id = assessment["variantId"]
        node = catalog["nodes"].get(nice_id)
        require(node and node["kind"] in STATEMENT_TYPES and assessment["niceVersion"] == catalog["version"]
                and variant_id in catalog["variants"], f"Invalid NICE statement or variant for {identifier}")
        require((assessment["rubricId"], assessment["rubricVersion"]) in rubrics
                and assessment["judgeId"] in judges, f"Unresolved rubric or judge for {identifier}")
        status = assessment["reviewStatus"]
        require(status in {"draft", "reviewed"}, f"Invalid review status for {identifier}")
        cutoff = assessment["evidenceCutoff"]
        evaluated = assessment["evaluationDate"]
        require(evidence_month(cutoff) and len(cutoff) == 10
                and evidence_month(evaluated) and len(evaluated) == 10
                and cutoff <= evaluated, f"Invalid cutoff or evaluation date for {identifier}")
        dated = assessment["evidenceDate"]
        require(dated is None or (evidence_month(dated) and dated <= cutoff), f"Invalid evidence date for {identifier}")
        scope_finding = assessment["scope"]["findingId"]
        finding_ids = {scope_finding}
        ratings = {}
        for field, values in RATING_VALUES.items():
            rating = assessment[field]
            require(rating["value"] in values, f"Invalid {field} rating for {identifier}")
            require_text(rating["judgeSummary"], f"{field} judge summary for {identifier}")
            require(isinstance(rating["findingIds"], list) and rating["findingIds"],
                    f"Missing {field} evidence for {identifier}")
            finding_ids.update(rating["findingIds"])
            ratings[field] = rating["value"]
        for finding_id in finding_ids:
            finding = records.get(finding_id)
            require(finding and finding["niceId"] == nice_id and finding["variantId"] == variant_id,
                    f"Finding {finding_id} does not match {identifier}")
        performance = assessment["performance"]
        measurement = performance.get("measurement")
        if performance["value"] == "Scored":
            require(measurement is not None and performance["findingIds"] == [scope_finding]
                    and measurement == observed_measure(records[scope_finding]),
                    f"Unverifiable observed performance for {identifier}")
        else:
            require(measurement is None, f"Unexpected observed measurement for {identifier}")
        dates = [records[finding_id]["citation"]["date"] for finding_id in finding_ids]
        uses_snapshot = dated is not None and not any(dated == observed for observed in dates)
        if uses_snapshot:
            revision = catalog["variants"][variant_id].get("revision")
            require(revision == dated or (revision or "").endswith(f"-{dated}"),
                    f"Unknown evidence date provenance for {identifier}")
        source = ("snapshot" if uses_snapshot else "publication") if dated else (
            "after-cutoff" if assessment["performance"].get("basis") == "after-cutoff" else "undated"
        )
        summaries.append({"id": nice_id, "kind": node["kind"], "date": dated, "dateSource": source,
                          "assessmentId": identifier, "findingId": scope_finding,
                          "draft": status == "draft", **ratings})
        details[scope_finding].append({
            "id": identifier, "draft": status == "draft", "rubricVersion": assessment["rubricVersion"],
            "ratings": {
                field: {key: assessment[field][key] for key in ("value", "judgeSummary", "findingIds", "measurement")
                        if key in assessment[field]}
                for field in RATING_VALUES
            },
        })
    return summaries, details


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def lookup_path(collection, identifier):
    require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", identifier),
            f"Invalid {collection} ID for a static URL: {identifier}")
    return f"{collection}/{identifier}.json"


def write_lookup_catalog(catalog, evidence, revision):
    target = PUBLIC / "v1"
    statements = {
        identifier: {"id": identifier, **{key: node[key] for key in ("kind", "title", "text")}}
        for identifier, node in catalog["nodes"].items() if node["kind"] in STATEMENT_TYPES
    }
    variants = catalog["variants"]
    ids = {"statements": statements, "variants": variants, "findings": [record["id"] for record in evidence]}
    paths = {}
    for collection, entries in ids.items():
        paths[collection] = {key: lookup_path(collection, key) for key in entries}
        require(len({path.casefold() for path in paths[collection].values()}) == len(entries),
                f"Case-insensitive filename collision in {collection}")

    # Remove obsolete lookup files when rebuilding after a catalog edit.
    if target.exists():
        shutil.rmtree(target)
    for collection in paths:
        (target / collection).mkdir(parents=True)

    by_statement = defaultdict(list)
    by_variant = defaultdict(list)
    finding_index = []
    for record in evidence:
        identifier = record["id"]
        nice_id, variant_id = record["niceId"], record["variantId"]
        path = paths["findings"][identifier]
        summary = {key: record[key] for key in (*FINDING_SUMMARY_FIELDS, "studyId")}
        finding_index.append({**summary, "url": path})
        linked_summary = {**summary, "url": f"../{path}"}
        by_statement[nice_id].append(linked_summary)
        by_variant[variant_id].append(linked_summary)
        write_json(target / path, {
            **record,
            "statementUrl": f"../{paths['statements'][nice_id]}",
            "variantUrl": f"../{paths['variants'][variant_id]}",
            "appUrl": f"../../../#/evidence/{identifier}",
        })

    statement_index = []
    for identifier, statement in statements.items():
        path = paths["statements"][identifier]
        findings = by_statement[identifier]
        statement_index.append({**statement, "findingCount": len(findings), "url": path})
        write_json(target / path, {**statement, "niceVersion": catalog["version"], "findings": findings})

    variant_index = []
    for identifier, variant in variants.items():
        path = paths["variants"][identifier]
        model = catalog["models"][variant["modelId"]]
        findings = by_variant[identifier]
        variant_index.append({
            **{key: variant[key] for key in ("id", "name", "format", "modelId")},
            "modelName": model["name"], "findingCount": len(findings), "url": path,
        })
        write_json(target / path, {
            **variant,
            "model": {key: model[key] for key in ("name", "publisher", "source")},
            "findings": findings,
        })

    indexes = {"statements": statement_index, "variants": variant_index, "findings": finding_index}
    for collection, entries in indexes.items():
        write_json(target / f"{collection}.json", entries)
    write_json(target / "manifest.json", {
        "schemaVersion": 1,
        "niceVersion": catalog["version"],
        "niceSource": catalog["niceSource"],
        "catalogRevision": revision,
        "indexes": {collection: f"{collection}.json" for collection in indexes},
        "lookups": {
            "statement": "statements/{niceId}.json",
            "variant": "variants/{variantId}.json",
            "finding": "findings/{findingId}.json",
        },
    })


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--check", action="store_true")
    modes.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    nice_raw = (SOURCES / "nice.json").read_bytes()
    require(hashlib.sha256(nice_raw).hexdigest() == NICE_SHA256, "Official NICE JSON checksum changed")
    models_raw = (SOURCES / "models.json").read_bytes()
    alignments_raw = (SOURCES / "alignments.json").read_bytes()
    study_file = SOURCES / "studies.json"
    studies_raw = study_file.read_bytes() if study_file.exists() else b"[]"
    evidence_raw, evidence = load_evidence(SOURCES, json.loads(studies_raw))
    data = {"nice": json.loads(nice_raw), "models": json.loads(models_raw),
            "evidence": evidence, "alignments": json.loads(alignments_raw)}
    catalog = make_catalog(data["nice"], data["models"], data["evidence"], data["alignments"])
    assessments, assessment_details = catalog_assessments(SOURCES / "evaluations.json", evidence, catalog)
    data["assessments"] = catalog["assessments"] = assessments

    def finding_detail(record):
        details = assessment_details.get(record["id"])
        return {**record, "assessments": details} if details else record

    if args.offline:
        data["evidence"] = [finding_detail(record) for record in evidence]
        template = (ROOT / "scripts" / "offline.html").read_bytes()
        for extension in ("css", "js"):
            timeline_file = ROOT / "web" / "src" / f"outcome-timeline.{extension}"
            template = template.replace(
                b"{{outcome-timeline." + extension.encode("ascii") + b"}}", timeline_file.read_bytes()
            )
        def embed(match):
            name = match[1].decode("ascii")
            return nice_raw.rstrip(b"\r\n") if name == "nice" else json.dumps(
                data[name], ensure_ascii=False, indent=2
            ).replace("<", r"\u003c").encode("utf-8")
        page = re.sub(rb"\{\{(nice|models|evidence|alignments|assessments)\}\}", embed, template)
        target = ROOT / "offline" / "index.html"
        target.parent.mkdir(exist_ok=True)
        target.write_bytes(page)
        print(f"Wrote {target.relative_to(ROOT)}")
    elif not args.check:
        PUBLIC.mkdir(parents=True, exist_ok=True)
        for stale in PUBLIC.glob("evidence-*.json"):
            stale.unlink()
        chunks = []
        for start in range(0, len(evidence), CHUNK_SIZE):
            chunk = {record["id"]: finding_detail(record) for record in evidence[start:start + CHUNK_SIZE]}
            payload = json.dumps(chunk, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            filename = f"evidence-{hashlib.sha256(payload).hexdigest()[:20]}.json"
            (PUBLIC / filename).write_bytes(payload)
            chunks.append(filename)
        write_json(PUBLIC / "model-cards.json", {model["id"]: model["card"] for model in data["models"] if model.get("card")})
        write_json(PUBLIC / "index.json", {**catalog, "chunks": chunks})
        revision_sources = (nice_raw, models_raw, evidence_raw, alignments_raw, studies_raw)
        revision = hashlib.sha256(b"\0".join(revision_sources)).hexdigest()
        write_lookup_catalog(catalog, evidence, revision)
    print(f"Validated NICE {catalog['version']}, {len(catalog['models']):,} models, "
          f"{len(catalog['variants']):,} variants, and {len(catalog['evidence']):,} evidence records.")


if __name__ == "__main__":
    main()

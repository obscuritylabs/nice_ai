"""Validate curated catalog data and generate browser assets."""

import argparse
import hashlib
import json
import re
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / "data"
PUBLIC = ROOT / "public" / "catalog"
NICE_SOURCE = "https://csrc.nist.gov/csrc/media/Projects/cprt/documents/nice/v2-2-0_nf_components.json"
NICE_SHA256 = "3ad1d9d7e0d6b32895cb569f86c3bc05af2937a68e96eab4d1c9b3d9fa6e575e"
STATEMENT_TYPES = {"task", "knowledge", "skill"}
CHUNK_SIZE = 64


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

    index(evidence, "id")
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
        summary = {field: record[field] for field in ("id", "title", "niceId", "variantId", "alignment", "outcome")}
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


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--check", action="store_true")
    modes.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    raw = {name: (SOURCES / f"{name}.json").read_bytes() for name in ("nice", "models", "evidence", "alignments")}
    require(hashlib.sha256(raw["nice"]).hexdigest() == NICE_SHA256, "Official NICE JSON checksum changed")
    data = {name: json.loads(content) for name, content in raw.items()}
    study_file = SOURCES / "studies.json"
    publications = json.loads(study_file.read_bytes()) if study_file.exists() else []
    data["evidence"] = resolve_studies(publications, data["evidence"])
    catalog = make_catalog(data["nice"], data["models"], data["evidence"], data["alignments"])
    if args.offline:
        template = (ROOT / "scripts" / "offline.html").read_bytes()
        def embed(match):
            name = match[1].decode("ascii")
            return raw[name].rstrip(b"\r\n") if name == "nice" else json.dumps(
                data[name], ensure_ascii=False, indent=2
            ).replace("<", r"\u003c").encode("utf-8")
        page = re.sub(rb"\{\{(nice|models|evidence|alignments)\}\}", embed, template)
        target = ROOT / "offline" / "index.html"
        target.parent.mkdir(exist_ok=True)
        target.write_bytes(page)
        print(f"Wrote {target.relative_to(ROOT)}")
    elif not args.check:
        PUBLIC.mkdir(parents=True, exist_ok=True)
        for stale in PUBLIC.glob("evidence-*.json"):
            stale.unlink()
        chunks = []
        evidence = data["evidence"]
        for start in range(0, len(evidence), CHUNK_SIZE):
            chunk = {record["id"]: record for record in evidence[start:start + CHUNK_SIZE]}
            payload = json.dumps(chunk, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            filename = f"evidence-{hashlib.sha256(payload).hexdigest()[:20]}.json"
            (PUBLIC / filename).write_bytes(payload)
            chunks.append(filename)
        write_json(PUBLIC / "model-cards.json", {model["id"]: model["card"] for model in data["models"] if model.get("card")})
        write_json(PUBLIC / "index.json", {**catalog, "chunks": chunks})
    print(f"Validated NICE {catalog['version']}, {len(catalog['models']):,} models, "
          f"{len(catalog['variants']):,} variants, and {len(catalog['evidence']):,} evidence records.")


if __name__ == "__main__":
    main()

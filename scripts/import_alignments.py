"""Extract explicit, role-scoped links from column C of the NIST workbook."""

import argparse
import hashlib
import io
import json
import re
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

DATA = Path(__file__).resolve().parents[1] / "data"
SOURCE = "https://www.nist.gov/document/nice-framework-components-v220"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("workbook", type=Path, help="path to the official NIST workbook")
args = parser.parse_args()
nice = json.loads((DATA / "nice.json").read_bytes())
workbook_bytes = args.workbook.read_bytes()
elements = {item["element_identifier"]: item["element_type"] for item in nice["elements"]}
alignments = []
unresolved = []

with ZipFile(io.BytesIO(workbook_bytes)) as workbook:
    strings = [
        "".join(part.text or "" for part in item.findall("./{*}t") + item.findall("./{*}r/{*}t"))
        for item in ET.fromstring(workbook.read("xl/sharedStrings.xml"))
    ]
    sheets = ET.fromstring(workbook.read("xl/workbook.xml")).find("{*}sheets")
    relationships = {
        item.get("Id"): item.get("Target")
        for item in ET.fromstring(workbook.read("xl/_rels/workbook.xml.rels"))
    }

    def value(cell):
        raw = cell.findtext("{*}v", "")
        return strings[int(raw)] if cell.get("t") == "s" and raw else raw

    for sheet in sheets:
        role = sheet.get("name")
        if elements.get(role) != "work_role":
            continue
        relationship = next(value for key, value in sheet.attrib.items() if key.endswith("}id"))
        target = relationships[relationship]
        sheet_path = target.lstrip("/") if target.startswith("/") else f"xl/{target}"
        xml = ET.fromstring(workbook.read(sheet_path))
        for row in xml.findall(".//{*}row"):
            cells = {re.sub(r"\d+$", "", cell.get("r")): value(cell) for cell in row}
            task = cells.get("A", "").strip()
            if elements.get(task) != "task" or not cells.get("C"):
                continue
            cell_ref = f"C{row.get('r')}"
            statements = set()
            for line in cells["C"].replace("_x000D_", "\n").splitlines():
                entry = line.strip()
                if not entry:
                    continue
                match = re.match(r"([KS]\d{4})\s*:", entry)
                statement = match[1] if match else None
                if elements.get(statement) in {"knowledge", "skill"}:
                    statements.add(statement)
                else:
                    unresolved.append({
                        "roleId": role,
                        "taskId": task,
                        "cell": cell_ref,
                        "entry": entry,
                    })
            for statement in sorted(statements):
                alignments.append({
                    "roleId": role,
                    "taskId": task,
                    "statementId": statement,
                    "cell": cell_ref,
                })

output = {
    "version": nice["documents"][0]["version"],
    "source": SOURCE,
    "workbookSha256": hashlib.sha256(workbook_bytes).hexdigest(),
    "alignments": alignments,
    "unresolved": unresolved,
}
target = DATA / "alignments.json"
temporary = target.with_suffix(".json.tmp")
temporary.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
temporary.replace(target)
print(
    f"{len(alignments)} alignments, "
    f"{len(unresolved)} workbook entries without a matching NICE ID"
)

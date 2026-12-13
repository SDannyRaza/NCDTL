"""Register the supplied updated Task 02 PDF in the course catalogue.

Usage: python scripts/register-task02.py <path-to-expanded-lecture.pdf>
The old T02 DOCX entry is replaced because that file is absent from this build.
Run `node scripts/prepare-course.mjs` afterwards to refresh lazy web indexes.
"""

import hashlib
import json
from pathlib import Path
from shutil import copy2
import sys
import pymupdf

ROOT = Path(__file__).resolve().parents[1]
if len(sys.argv) != 2:
    raise SystemExit("Provide the updated Task 02 PDF path")
source = Path(sys.argv[1]).resolve()
if not source.is_file() or source.suffix.lower() != ".pdf":
    raise SystemExit("Task 02 PDF not found")
relative = Path("02_02Dec_Spacecraft_Design/02_Task_At_Briefing") / source.name
destination = ROOT / "public/resources" / relative
destination.parent.mkdir(parents=True, exist_ok=True)
copy2(source, destination)
with pymupdf.open(destination) as pdf:
    search_text = "\n".join(page.get_text() for page in pdf)
    pages = len(pdf)
data = json.loads((ROOT / "src/course.json").read_text(encoding="utf-8"))
entry = next(item for item in data["weeks"][1]["sources"] if item["name"] == "NCDTL_T02_Week2_Digital_Spacecraft_Component_Library.docx" or item["id"] == "src-a7b562fca3f8")
entry.update({"path": relative.as_posix(), "name": source.name, "ext": ".pdf", "mime": "application/pdf", "bytes": destination.stat().st_size, "sha256": hashlib.sha256(destination.read_bytes()).hexdigest(), "content": "", "count": pages, "search": search_text})
(ROOT / "src/course.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"Registered {source.name}: {pages} pages, {destination.stat().st_size} bytes")

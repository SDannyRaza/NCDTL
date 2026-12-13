"""Restore catalogued participant resources from the original course package.

Usage: python scripts/restore-course-files.py <participant-directory>
Only missing files with the exact bytes and SHA-256 recorded in course.json are copied.
"""

import hashlib
import json
from pathlib import Path
from shutil import copy2
import sys

ROOT=Path(__file__).resolve().parents[1]
if len(sys.argv)!=2:
    raise SystemExit('Provide the Participant package directory')
package=Path(sys.argv[1]).resolve()
if not package.is_dir():
    raise SystemExit('Participant package directory not found')
catalog=json.loads((ROOT/'src/course.json').read_text(encoding='utf-8'))
entries=[*catalog['shared'],*(s for week in catalog['weeks'] for s in week['sources'])]
restored=[];unresolved=[]
for entry in entries:
    destination=ROOT/'public/resources'/entry['path']
    if destination.exists():
        continue
    source=package/entry['path']
    if not source.is_file():
        unresolved.append((entry['path'],'source unavailable'))
        continue
    raw=source.read_bytes()
    if len(raw)!=entry['bytes'] or hashlib.sha256(raw).hexdigest()!=entry['sha256']:
        unresolved.append((entry['path'],'source differs from course catalogue'))
        continue
    destination.parent.mkdir(parents=True,exist_ok=True)
    copy2(source,destination)
    restored.append(entry['path'])
print(f'Restored {len(restored)} exact catalogue files')
for path in restored: print('  +',path)
for path,reason in unresolved: print('  !',path,reason)
if unresolved: raise SystemExit(1)

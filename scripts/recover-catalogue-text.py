"""Expose catalogue previews for two original DOCX files missing from the package.

The extracted HTML was preserved in course.json. Output is marked as recovered
text and is never presented as the missing original Word document.
"""

import hashlib
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
path=ROOT/'src/course.json'
catalog=json.loads(path.read_text(encoding='utf-8'))
names={
 'NCDTL_D05_Component_Specifications_Interfaces_Engineering_Budgets.docx',
 'NCDTL_D06-B_Payload_Communication_OBC_Data_Handling_Modelling.docx',
}
for week in catalog['weeks']:
 for source in week['sources']:
  if source['name'] not in names: continue
  original=source['name']
  body=source.get('content')
  if not body: raise SystemExit(f'No preserved preview for {original}')
  new_name=Path(original).stem+'_Recovered_Catalogue_Text.html'
  relative=Path(source['path']).with_name(new_name)
  destination=ROOT/'public/resources'/relative
  destination.parent.mkdir(parents=True,exist_ok=True)
  page='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Recovered catalogue text</title><style>body{max-width:900px;margin:2rem auto;padding:0 1rem;color:#243747;font:17px/1.6 Georgia,serif}header{padding:1rem;border-left:4px solid #2e8292;background:#e9f2f4;font:15px/1.5 system-ui}table{border-collapse:collapse;width:100%}td,th{border:1px solid #aac0cb;padding:.45rem}img{max-width:100%}</style><header><strong>Recovered catalogue text</strong><br>The original '''+original+''' was absent from the supplied participant package. This is its previously extracted course preview; equations, tables and formatting should be checked against an authenticated original before engineering use.</header><main>'''+body+'''</main></html>'''
  destination.write_text(page,encoding='utf-8')
  raw=page.encode('utf-8')
  source.update({'name':new_name,'path':relative.as_posix(),'ext':'.html','mime':'text/html','bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest(),'originalName':original,'recoveryStatus':'Catalogue text; original DOCX unavailable'})
  print(f'Recovered {original} as {new_name}')
path.write_text(json.dumps(catalog,ensure_ascii=False,separators=(',',':')),encoding='utf-8')

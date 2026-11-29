import json,subprocess
d=json.load(open('/tmp/d19pr-detail.json'))
out={}
for k,v in d.items():
  if 'err' in v: continue
  for c in v['commits']['nodes']:
    sha=c['commit']['oid']
    r=subprocess.run(['gh','api',f'repos/jtbinith/qodo-hack-2026/commits/{sha}/statuses','--paginate'],capture_output=True,text=True)
    try: st=json.loads(r.stdout)
    except Exception: st=[]
    out.setdefault(k,[]).append({'sha':sha,'date':c['commit']['committedDate'],'statuses':[{'context':s['context'],'state':s['state'],'desc':s['description'],'at':s['created_at']} for s in st]})
json.dump(out,open('/tmp/d19status.json','w'));print(len(out))

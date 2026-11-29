import json,re,collections
d=json.load(open('/tmp/d19pr-detail.json'))
rows=[]
pat=re.compile(r'<summary>\s*(\d+)\.\s*(.*?)</summary>',re.S)
for k,v in d.items():
  if 'err' in v: continue
  crs=[c for c in v['comments']['nodes'] if c['author']['login']=='qodo-code-review' and 'Code Review by Qodo' in c['body']]
  for c in crs:
    for m in pat.finditer(c['body']):
      s=m.group(2); codes=re.findall(r'<code>(.*?)</code>',s)
      title=re.sub(r'<[^>]+>','',s.split('<code>')[0]).strip()
      rows.append(dict(pr=int(k),state=v['state'],head=v['headRefName'],title=title,codes=codes,url=c['url']))
json.dump(rows,open('/tmp/d19findings.json','w'))
print('findings',len(rows))
print(collections.Counter(tuple(r['codes']) for r in rows).most_common(30))
per=collections.Counter(r['pr'] for r in rows)
print('PRs with code review comment', len({r['pr'] for r in rows}))

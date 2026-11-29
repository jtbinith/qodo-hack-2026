import json,subprocess,sys
q='''query($n:Int!){repository(owner:"jtbinith",name:"qodo-hack-2026"){pullRequest(number:$n){number title state mergedAt createdAt headRefName
 reviewThreads(first:100){nodes{comments(first:1){nodes{author{login} url createdAt body}}}}
 comments(first:100){nodes{author{login} url createdAt body}}
 reviews(first:50){nodes{author{login} state submittedAt}}
 commits(first:100){nodes{commit{oid committedDate checkSuites(first:20){nodes{checkRuns(first:30){nodes{name conclusion status completedAt}}}}}}}}}}'''
out={}
for n in json.load(open('/tmp/d19prs.json')):
  num=n['number']
  r=subprocess.run(['gh','api','graphql','-f','query='+q,'-F',f'n={num}'],capture_output=True,text=True)
  out[num]=json.loads(r.stdout)['data']['repository']['pullRequest'] if r.returncode==0 else {'err':r.stderr}
json.dump(out,open('/tmp/d19pr-detail.json','w'))
print('done',len(out))

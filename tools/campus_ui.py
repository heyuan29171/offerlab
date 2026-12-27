"""Read public campus job cards through normal next-page navigation."""
from pathlib import Path
import json,sys,time,datetime,re
from playwright.sync_api import sync_playwright
SITES={'nio':'https://nio.jobs.feishu.cn/campus/position','xp':'https://xiaopeng.jobs.feishu.cn/campus/position','byte':'https://jobs.bytedance.com/campus/position','mi':'https://xiaomi.jobs.f.mioffice.cn/campus/position'}
def run(site,limit,dest,headless=True):
 root=Path(dest)/site
 root.mkdir(parents=True,exist_ok=True)
 url=SITES[site]
 with sync_playwright() as pw:
  b=pw.chromium.launch(**({'channel':'msedge'} if sys.platform=='win32' else ({'channel':'chrome'} if sys.platform=='linux' and __import__('os').getenv('GITHUB_ACTIONS') else {})),headless=headless)
  p=b.new_page(viewport={'width':1440,'height':960})
  p.on('response',lambda r:print(site,'list',r.status,flush=True) if 'search/job/posts' in r.url and r.status!=200 else None)
  p.set_default_timeout(50000)
  seen=set()
  for idx in range(limit):
   try:
    with p.expect_response(lambda r:r.status==200 and 'json' in r.headers.get('content-type','') and r.url.split('?')[0].endswith('/search/job/posts')) as response:
     if idx==0:p.goto(url,wait_until='domcontentloaded',timeout=50000)
     else:
      nxt=p.locator('li[class*="pagination-next"]').first
      if nxt.get_attribute('aria-disabled')=='true':break
      nxt.evaluate('el=>el.click()')
    data=response.value.json()['data']
    items=data['job_post_list']
    if not items:break
    p.wait_for_function("id=>Array.from(document.links).some(a=>a.href.includes('/'+id+'/detail'))",arg=items[0]['id'],timeout=18000)
    links=p.evaluate("Array.from(document.links).map(a=>a.href).filter(h=>h.includes('/detail'))")
    cards=[]
    for r in items:
     jid=str(r['id'])
     if jid in seen or not jid.isdigit():continue
     href=next((a.split('?')[0] for a in links if '/'+jid+'/detail' in a and a.startswith(url+'/')),None)
     if not href:continue
     seen.add(jid)
     fields={k:r.get(k) for k in ('id','title','description','requirement','publish_time')}
     fields.update(url=href,city=(r.get('city_info') or {}).get('name'),cities=[x['name'] for x in (r.get('city_list') or []) if x.get('name')],category=(r.get('job_category') or {}).get('name'),kind=(r.get('recruit_type') or {}).get('name'),project=((r.get('job_subject') or {}).get('name') or {}).get('zh_cn'))
     cards.append(fields)
    if not cards:break
    (root/('%04d.json'%(idx+1))).write_text(json.dumps(cards,ensure_ascii=False),'utf8')
    if idx%10==0:print(site,idx+1,len(seen),data['count'],flush=True)
    if len(seen)>=data['count']:break
    time.sleep(1)
   except Exception as e:
    print(site,idx+1,type(e).__name__,str(e)[:155],flush=True);break
  b.close()
if __name__=='__main__':run(sys.argv[1],int(sys.argv[2]),sys.argv[3])

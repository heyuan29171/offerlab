"""Refresh public vacancy metadata. No credentials, applications, or user files."""
from catalogue import (CATALOG,TODAY,HOSTS,SOURCES,canonical,matchkey,employer,norm,
                       safe_item,source_card,dateval,platform,season)
from pathlib import Path
from urllib.parse import urlsplit
import sys,json,os,re,datetime as dt,collections,hashlib,random,time,concurrent.futures as cf
import requests
from bs4 import BeautifulSoup

def load_catalog(path=CATALOG):
    first,second=path.read_text('utf8').strip().split(';\nconst CATALOGUE=')
    return json.loads(first.split('=',1)[1]),json.loads(second.rstrip(';'))

def serialize(legacy,items):
    def part(data):
        return '[\n'+',\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c').replace('>',r'\u003e') for x in data)+'\n]'
    return 'const PUBLIC_JOBS='+part(legacy)+';\nconst CATALOGUE='+part(items)+';\n'

def check(legacy,items):
    ids=set()
    for r in legacy+items:
        assert re.fullmatch(r'[A-Za-z0-9_-]+',r['id']) and r['id'] not in ids, 'ID conflict'
        ids.add(r['id'])
        assert not r.get('deadline') or dateval(r['deadline']), 'invalid date'
        assert not r.get('url') or canonical(r['url']), 'invalid link'
    for x in items:
        if x['id'].startswith('job-'):
            assert safe_item(x) and urlsplit(x['url']).hostname in SOURCES
            assert not x.get('openMajor') or '不限' in x.get('majorEvidence','')
    return len(ids)

def role(j):
    return employer(j['company']),norm(re.sub(r'[（(][AJ]\d{5,}[)）]','',j['title']))

def merge(legacy,items,new,today):
    existing=legacy+items
    by_url=collections.defaultdict(dict)
    for j in existing:
        if j.get('url'):
            by_url[canonical(j['url'])][role(j)]=j
    roles={role(j) for j in existing}
    by_key={matchkey(j) for j in existing}
    known={j['id'] for j in existing}
    stats=collections.Counter()
    for j in new:
        if not j or not safe_item(j) or urlsplit(j['url']).hostname not in SOURCES:continue
        u=canonical(j['url'])
        if u in by_url:
            row=by_url[u].get(role(j))
            if row is not None:
                apply_check(row,'catalogue' if urlsplit(j['url']).hostname in HOSTS.values() else 'listed',today)
                if row['id'].startswith('job-'):
                    for k in ('city','majorEvidence','openMajor','summary','reqs','pay','cohort','degree','graduateLimit'):
                        if j.get(k) or k=='openMajor':row[k]=j[k]
                    if j.get('deadline'):row['deadline']=j['deadline']
                stats['seen']+=1
            else:
                stats['different_role']+=1
            continue
        if j['id'] in known or role(j) in roles or matchkey(j) in by_key:
            stats['duplicate']+=1
            continue
        items.append(j)
        apply_check(j,'catalogue' if urlsplit(j['url']).hostname in HOSTS.values() else 'listed',today)
        by_url[u][role(j)]=j
        roles.add(role(j))
        by_key.add(matchkey(j))
        known.add(j['id'])
        stats['added']+=1
    return stats

def expired(row,today):
    return bool(row.get('deadline') and row['deadline']<today)

def classify(status,body):
    if status in (404,410):return 'missing'
    if status!=200 or not body or re.search('访问验证|安全验证|访问受限|滑块验证|访问频繁|人机验证',body):return 'pending'
    if re.search(r'(?:该|当前|此)?(?:岗位|职位|职缺)(?:已下线|已过期|已结束|已停止招聘|不存在|已关闭|已失效|已撤销)|招聘已结束|投递已截止|已停止投递',body):
        return 'closed'
    if re.search('立即申请|投个简历|投递简历|立即投递|申请职位|投递岗位',body):return 'listed'
    return 'pending'

def apply_check(j,status,today):
    j['statusChecked']=today
    if status=='missing':
        if j.get('missingDate') and j['missingDate']<today:status='closed'
        else:
            j['missingDate']=today
            status='pending'
    elif status in ('catalogue','listed'):
        j.pop('missingDate',None)
        if status=='catalogue' and j.get('checkState')=='listed' and j.get('lastSeen')==today:status='listed'
        j.update(lastSeen=today,closed=False)
    if status=='closed':j['closed']=True
    j['checkState']=status

def review_state(j,status,body):
    state=classify(status,body[:2600])
    if urlsplit(j['url']).hostname=='www.nowcoder.com' and status==200:
        # The status next to the main vacancy precedes related listings.
        prefix=body[:520]
        if re.search('访问验证|安全验证|访问受限|滑块验证|访问频繁|人机验证',body[:2600]):return 'pending'
        if norm(j['title']) not in norm(prefix):return 'pending'
        if re.search(r'(?:^|\s)已结束(?:\s|$)',prefix):
            return 'pending' if re.search('立即申请|立即投递',prefix) else 'closed'
        if state=='listed' and not re.search('立即申请|立即投递',prefix):return 'pending'
    if state in ('missing','pending'):
        return state
    # A generic "closed" message or a related job on the page is not evidence.
    title=norm(j['title'])
    if not title or title not in norm(body[:1000]):
        return 'pending'
    if state=='listed' and urlsplit(j['url']).hostname=='www.ncss.cn':
        if not all(t in body for t in ('职位详情','投递简历','分享给朋友')):
            return 'pending'
    return state

def campus_state(j,status,body,enabled):
    state=review_state(j,status,body)
    if state in ('missing','closed') or status!=200:
        return state
    if re.search('访问验证|安全验证|访问受限|滑块验证|访问频繁|人机验证',body):
        return 'pending'
    if (enabled and norm(j['title']) and norm(j['title']) in norm(body[:1000])
            and '职位描述' in body and '职位要求' in body):
        return 'listed'
    return 'pending'


def review_campus(group):
    # These hosts return a JS shell. Read public rendered text and never click Apply.
    from playwright.sync_api import sync_playwright, Error as BrowserError
    with sync_playwright() as pw:
        options={'headless':True}
        if sys.platform=='win32':
            options['channel']='msedge'
        elif os.getenv('GITHUB_ACTIONS'):
            options['channel']='chrome'
        browser=pw.chromium.launch(**options)
        page=browser.new_page(service_workers='block')
        page.set_default_timeout(9000)
        failures=0
        try:
            for j in group[:24]:
                if failures>=3:break
                url=j['url']
                host=urlsplit(url).hostname
                if host not in HOSTS.values() or not url.startswith('https://'+host+'/campus/position/'):continue
                time.sleep(1.5)
                try:
                    response=page.goto(url,wait_until='domcontentloaded',timeout=16000)
                    code=response.status if response else 0
                    if code in (401,403,429):
                        apply_check(j,'pending',TODAY)
                        break
                    if canonical(page.url)!=canonical(url):
                        state='pending'
                    elif code!=200:
                        state=classify(code,'')
                    else:
                        page.wait_for_function("""() => /职位描述|已下线|已结束|已停止招聘|已过期|验证/.test(document.body.innerText)""")
                        text=page.locator('body').inner_text()
                        button=page.get_by_role('button',name='投递',exact=True).first
                        enabled=button.is_visible() and button.is_enabled()
                        state=campus_state(j,code,text,enabled) if canonical(page.url)==canonical(url) else 'pending'
                except BrowserError:
                    state='pending'
                apply_check(j,state,TODAY)
                failures=failures+1 if state=='pending' else 0
        finally:
            browser.close()


def review(group):
    if group and urlsplit(group[0]['url']).hostname in HOSTS.values():
        return review_campus(group)
    with requests.Session() as s:
        return review_group(group,s)

def review_group(group,s):
    for j in group:
        time.sleep(1.2)
        try:
            u=j['url']
            if not u.startswith('https://') or urlsplit(u).hostname not in SOURCES:continue
            r=s.get(u,allow_redirects=False,timeout=9)
            if r.status_code in (401,403,429):
                apply_check(j,'pending',TODAY)
                break
            soup=BeautifulSoup(r.content,'html.parser')
            body=' '.join(soup.stripped_strings)
            state=review_state(j,r.status_code,body)
            apply_check(j,state,TODAY)
        except requests.RequestException:
            apply_check(j,'pending',TODAY)

def review_queue(records,day,limit=80):
    groups=collections.defaultdict(list)
    for j in records:
        if j.get('pastCycle') or expired(j,day) or j.get('closed') or j.get('lastSeen')==day or j.get('statusChecked')==day:continue
        if not j.get('url'):continue
        host=urlsplit(j['url']).hostname
        if host not in SOURCES:continue
        groups[host].append(j)
    for host,group in groups.items():
        group.sort(key=lambda j:(j.get('statusChecked') or j.get('lastSeen') or '',j.get('deadline') or '9999',j['id']))
        yield group[:limit]

def collect_feed(root):
    from campus_ui import run
    for key in HOSTS:
        try:
            run(key,4,root)
            for p in sorted((root/key).glob('*.json')):
                for card in json.loads(p.read_text('utf8')):
                    row=source_card(key,card)
                    if row:yield row
        except Exception as e:print(key,type(e).__name__)
    yield from national()

def national():
    import random
    s=requests.Session()
    terms=['实习',str(season(TODAY))+'届','校招','应届毕业生','管培生','实习生','运营实习','人力实习','财务实习','技术实习','设计实习','供应链实习','农业实习','产品实习','市场实习','研发实习']
    source='https://www.ncss.cn/student/jobs/'
    checked=set()
    for word in random.Random(TODAY).sample(terms,4):
        try:
            time.sleep(1)
            response=s.get(source+'jobslist/ajax/',allow_redirects=False,params={'jobName':word,'offset':1,'limit':20},timeout=10)
            if response.status_code in (401,403,429):break
            if response.status_code!=200:continue
            for item in response.json()['data']['list'][:10]:
                jid=item['jobId']
                if not re.fullmatch('[A-Za-z0-9_-]+',jid) or jid in checked:continue
                checked.add(jid)
                url=source+jid+'/detail.html'
                time.sleep(1)
                r=s.get(url,allow_redirects=False,timeout=9)
                if r.status_code in (401,403,429):return
                raw=' '.join(BeautifulSoup(r.content,'html.parser').stripped_strings)
                if review_state({'title':item['jobName'],'url':url},r.status_code,raw)!='listed':continue
                header,desc=raw.split('职位详情',1)
                if '分享给朋友' not in header:continue
                header=header.split('分享给朋友')[-1]
                item.update(url=url,header=header,body=desc.split('扫码快速投递')[0],kind='实习' if '实习' in item['jobName'] else '全职')
                row=platform(item)
                if row:yield row
        except Exception as e:print('ncss',type(e).__name__)

def closures_on(records,day):
    return sum(1 for j in records if j.get('closed') and j.get('statusChecked')==day)

def main():
    import tempfile
    old,items=load_catalog(CATALOG)
    before=check(old,items)
    already_closed={j['id'] for j in old+items if j.get('closed')}
    with tempfile.TemporaryDirectory() as scratch:
        feed=list(collect_feed(Path(scratch)))
    if not feed:raise SystemExit('No sources returned usable listings. Existing site preserved.')
    sources=collections.Counter(urlsplit(j['url']).hostname for j in feed)
    for host in (*HOSTS.values(),'www.ncss.cn'):
        if not sources[host]:
            print(f'No usable listings collected from {host}. Existing entries retained.')
    # The report contains nested source counts, not just numeric counters.
    stats=dict(merge(old,items,feed,TODAY))
    previously_checked={j['id'] for j in old+items if j.get('statusChecked')==TODAY}
    queue=list(review_queue(old+items,TODAY))
    with cf.ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(review,queue))
    stats['reviewed_this_run']=sum(j.get('statusChecked')==TODAY and j['id'] not in previously_checked for j in old+items)
    after=check(old,items)
    if not before<=after<=before+450:raise SystemExit('Unexpected catalogue size')
    stats.update(feeds=dict(sources),total=after,expired=sum(expired(j,TODAY) for j in old+items),
                 checked=sum(j.get('statusChecked')==TODAY for j in old+items),
                 pending=sum(j.get('checkState')=='pending' for j in old+items),
                 closed=sum(bool(j.get('closed')) for j in old+items))
    stats['newly_closed']=closures_on((j for j in old+items if j['id'] not in already_closed),TODAY)
    if stats['newly_closed']>30:
        raise SystemExit('Unexpected mass closure; review source before publishing.')
    buf=serialize(old,items)
    candidate=CATALOG.with_suffix('.candidate')
    candidate.write_text(buf,encoding='utf8')
    assert check(*load_catalog(candidate))==after
    os.replace(candidate,CATALOG)
    print(TODAY,json.dumps(stats))
    if os.getenv('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'],'a',encoding='utf8') as f:f.write(TODAY+' '+json.dumps(stats)+'\n')
if __name__=='__main__':main()

"""OfferLab public catalogue. Store vacancy facts, never applications or contact records."""
from pathlib import Path
from urllib.parse import urlsplit
import collections, datetime as dt, hashlib, json, re, unicodedata
ROOT=Path(__file__).resolve().parents[1]
APP=ROOT/'03-应用'
CATALOG=APP/'jobs.js'
TODAY=dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date().isoformat()
EMPLOYER={'byte':'字节跳动','mi':'小米集团','xp':'小鹏汽车','nio':'蔚来'}
HOSTS={'byte':'jobs.bytedance.com','mi':'xiaomi.jobs.f.mioffice.cn','xp':'xiaopeng.jobs.feishu.cn','nio':'nio.jobs.feishu.cn'}
SOURCES={**{v:EMPLOYER[k]+'校招官网' for k,v in HOSTS.items()},'www.ncss.cn':'国家大学生就业服务平台','www.nowcoder.com':'牛客','www.shixiseng.com':'实习僧','career.cmbchina.com':'招商银行招聘'}
PRIVATE=re.compile(r'(?:[\w.+-]+@[\w.-]+\.\w+|(?<!\d)1[3-9]\d{9}(?!\d)|\b(?:QQ|微信|加微|联系电话|联系人|简历发送至|邮箱地址)\s*[:：]|[<>]|[\ue000-\uf8ff])',re.I)
OPEN=re.compile('专业不限|专业要求[：:]?不限|不限专业|不限所学专业|无专业限制|专业不作限制|不限制专业|不设专业限制|各专业均可')
SKILLS='财务分析|财务核算|成本核算|市场调研|新媒体运营|社群运营|内容运营|平面设计|供应链管理|SPSS|Stata|Power BI|Swift|Rust|Python|JavaScript|TypeScript|Java|SQL|Scala|Go|C++|C#|R语言|C语言|HTML|CSS|Linux|Docker|Kubernetes|Git|React|Vue|Android|iOS|Swift|Kotlin|Figma|Excel|PowerPoint|PPT|Word|Photoshop|Illustrator|Premiere|CAD|MATLAB|AutoCAD|CATIA|SolidWorks|Tableau|PyTorch|TensorFlow|Hadoop|Spark|MySQL|Redis|Kafka|Elasticsearch|LLM|AIGC|剪映|普通话|英语|日语|法语|德语|韩语|机械设计|电路设计|深度学习|机器学习|大模型|数据结构|计算机网络|数据分析|数据可视化|数据标注|统计学|用户研究|文案撰写|视频剪辑|项目管理|活动策划|沟通能力|团队协作'.split('|')
TOPICS='软件开发 算法优化 需求分析 业务分析 数据分析 数据处理 系统设计 代码开发 效率优化 大模型 数据挖掘 数据平台 算法研发 性能优化 搜索推荐 计算机视觉 自然语言处理 模型训练 用户增长 智能驾驶 整车测试 产品设计 测试用例 硬件设计 根因分析 质量控制 装配工艺 供应链 工艺改进 仿真分析 机械设计 产线管理 招聘渠道 员工关系 薪酬绩效 合同管理 品牌传播 客户服务 用户调研 商业分析 用户运营 市场调研 市场推广 竞争分析 渠道运营 财务分析 业务拓展 内容运营 用户体验 产品迭代 客户需求 财务核算 采购管理 海外市场 短视频 后期制作 视频剪辑 社交媒体 活动策划 物流管理 门店管理 工程管理 设备维护 新媒体运营 直播运营 社群运营 客户维护 客户开发 内容创作 平面设计 媒介投放 运营数据 面试安排 简历筛选 材料整理 数据录入 订单处理 课程辅导 课堂教学 教学服务 现场管理 市场营销 项目执行 销售管理 技术支持 解决方案 前端开发 后端开发 客户沟通'.split()
def text(x):return re.sub(r'\s+',' ',str(x or '')).strip()
def norm(x):return re.sub(r'[\W_]+','',unicodedata.normalize('NFKC',text(x)).lower())
def employer(x):
 n=norm(x)
 for a,b in [('北京字节跳动','字节跳动'),('字节跳动','字节跳动'),('小米集团','小米'),('上海蔚来汽车','蔚来'),('nio蔚来','蔚来'),('广州小鹏汽车','小鹏汽车')]:
  if n.startswith(a):return b
 return re.sub('股份有限公司|有限责任公司|有限公司','',n)
def matchkey(j):
 title=norm(re.sub(r'[(（](?:J|A)\d+[)）]','',j['title']))
 return employer(j['company']),title,norm(j.get('city','').split('、')[0].rstrip('市'))
def canonical(u):
 if not isinstance(u,str) or re.search(r'[\x00-\x20\\]',u):return ''
 try:
  p=urlsplit(u)
  if p.scheme not in ('http','https') or not p.hostname or p.username is not None or p.password is not None or p.port is not None:return ''
 except ValueError:return ''
 return (p.hostname+p.path.rstrip('/')).lower()+('?' +p.query if p.hostname not in SOURCES or p.hostname=='career.cmbchina.com' else '')
def digest(s):return hashlib.sha256(s.encode()).hexdigest()[:18]
def dateval(x):
 if not isinstance(x,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',x):return ''
 try:return dt.date.fromisoformat(x).isoformat()
 except ValueError:return ''
def safe_item(j):
 return bool(canonical(j.get('url','')) and j.get('title') and j.get('company') and j.get('reqs') and not PRIVATE.search(str([j.get(k) for k in ['title','company','summary','majorEvidence','city','cohort','pay','reqs','degree','type','graduateLimit']])))
def major(raw,field=''):
 clauses=[re.sub(r'^[（(]?\d{1,2}[、.）)]\s*','',text(x)) for x in re.split(r'[\n；。;，,]',raw) if '专业' in x]
 negative=any(re.search(r'(?:并非|不是|不属于|不接受|不适用).{0,3}(?:不限专业|专业不限)',x) for x in clauses)
 clear=next((x for x in clauses if OPEN.search(x)),None)
 limits=[x for x in clauses if re.search(r'相关专业|类专业|专业要求|所学专业|专业为|等专业|专业背景|专业毕业|专业在读|专业本科|仅限.{0,18}专业|须为.{0,18}专业',x) and not OPEN.search(x)]
 # Headings and explicit waivers are not mandatory major restrictions.
 limits=[x for x in limits if not re.search(r'无需.{0,12}专业背景|学历与专业背景[：:]\s*(?:本科|硕士|大专|博士)(?:及以上)?学历\s*$|专业要求[·：: ]+\s*(?:大[一二三四]或)?大[一二三四]在校生\s*$',x)]
 strict=any(not re.search('优先|加分|更佳|优选',x) for x in limits)
 explicit=field in ('不限','不限专业','专业不限','无专业限制','各专业','所有专业')
 declared=bool(field and not explicit and field not in ('无','--','未注明'))
 free=bool((clear or explicit) and not negative and not strict and not declared)
 evidence=clear if free else next((x for x in limits if not re.search('优先|加分|更佳|优选',x)),next(iter(limits),''))
 if evidence and len(evidence)>85:
  pos=evidence.index('专业')
  start=max(0,pos-32)
  evidence=('…' if start else '')+evidence[start:pos+27]+('…' if len(evidence)>pos+27 else '')
 if free:return True,'专业不限'+('，存在专业偏好' if limits or '优先' in (clear or '') else '')
 if evidence and not PRIVATE.search(evidence):return False,'专业原文：'+evidence
 if declared and not PRIVATE.search(field):return False,'专业栏：'+field[:80]
 return False,'未确认专业限制，投递前请查看原文'
def facts(title,body,qual,typ):
 req=[]
 for pat in [r'每周(?:至少|最少|出勤|到岗|在岗|不低于|不少于|工作|可|能|需|保证|稳定|实习|可出勤|：| ){0,6}[1-7一二三四五六](?:[-~—至到、/][1-7一二三四五六])?(?:个工作日|天|日)(?:及以上|以上|优先)?',r'(?:连续实习|实习时间|实习期|实习时长|实习周期|稳定实习|至少实习|实习|为期)(?:为|不低于|最少|不少于|至少|需|可|满|在|：| ){0,5}(?:1[02]|[1-9一二两三四五六八])(?:[-~—至到][0-9]{1,2})?个?月(?:及以上|以上|优先)?',r'英语(?:水平|要求|通过|需通过|达到|大学英语|至少|全国大学英语| )*[四六46]级(?:及以上|以上|优先)?']:
  m=re.search(pat,body)
  if m:req.append(m[0]+('（优先）' if '优先' in body[m.end():m.end()+8] and '优先' not in m[0] else ''))
 skills=[];bonus=[];ref=[];groups=[]
 for phrase in re.split(r'[。；;\n]',qual):
  found=[]
  for k in SKILLS:
   if k.lower() not in phrase.lower() or k in found:continue
   if re.match('[a-zA-Z]',k) and not re.search('(?<![a-zA-Z])'+re.escape(k)+'(?![a-zA-Z])',phrase,re.I):continue
   found.append(k)
  if not found:continue
  preference=re.search('优先|加分|更佳|优选',phrase)
  needed=re.search('熟练|掌握|精通|熟悉|具备|擅长|能够使用',phrase)
  alternatives=re.search('或|之一|任一|一种|一门|一项|等语言|/',phrase)
  if alternatives and not preference and needed and 2<=len(found)<=5 and re.search('任一|一种|一门|之一',phrase):
   languages=[k for k in found if k in ('C++','C#','Python','Java','JavaScript','Swift','Go','Rust','Scala','Kotlin','TypeScript','C语言')]
   if len(languages)>=2 and languages not in groups:
    groups.append(languages)
    req.append('编程语言（任选其一）：'+'、'.join(languages))
    found=[k for k in found if k not in languages]
  bucket=bonus if preference else skills if needed and not alternatives else ref
  for k in found:
   if k not in bucket:bucket.append(k)
 bonus=[k for k in bonus if k not in skills]
 ref=[k for k in ref if k not in skills+bonus and all(k not in group for group in groups)]
 for arr,label in [(skills,'技能要求：'),(bonus,'优先考虑：'),(ref,'原文提及：')]:
  if arr:req.append(label+'、'.join(arr[:5]))
 topics=sorted((body.find(k),k) for k in TOPICS if k in body)
 return req,'工作涉及'+ '、'.join(t for _,t in topics[:4])+'。' if topics else ''
def record(company,title,city,kind,degree,cohort,pay,url,free,evidence,summary,reqs,deadline='',listed='',today=TODAY):
 u=canonical(url)
 if not u or not url.startswith('https://') or urlsplit(url).hostname not in SOURCES or not free and not evidence:return
 if deadline and (not dateval(deadline) or deadline<today):return
 fields=[]
 def put(t,l):
  if t and not any(x['text']==t for x in fields):fields.append({'text':t,'level':l})
 put(evidence,'参考')
 if degree and degree!='不限':put('学历：'+degree,'必须')
 if cohort:put(cohort,'参考' if '优先' not in cohort else '加分')
 for q in reqs:
  q=text(q)
  if not q or len(q)>165 or PRIVATE.search(q):continue
  put(q,'参考' if q.startswith(('专业条件见','原文提及','原文涉及','职位要求中提到','公告提及')) else '加分' if re.search('优先|加分|更佳',q) else '必须')
 if not fields:return
 item=dict(id='job-'+digest(u),company=company,title=title,city=city,type=kind,degree=degree,cohort=cohort,graduateLimit='' if '优先' in cohort else cohort,pay=pay,url=url,source=SOURCES[urlsplit(url).hostname],openMajor=free,majorEvidence=evidence,summary=summary,reqs=fields,deadline=deadline,collectedAt=today,lastSeen=today,posted=listed)
 if safe_item(item):return item
def season(today):
 return int(today[:4])+int(int(today[5:7])>=9)

def cohort_label(label,body):
 # Avoid inventing a single hard graduation year for ranges and preferences.
 if not re.search(r'优先|及以后|及之前|之后|往届|不限|毕业时间',label):
  years=re.findall(r'(?<!\d)(?:20)?(\d\d)(?=届|[、/~\-至到或](?:20)?\d\d届)',label)
  if len(set(years))==1:return '20'+years[0]+'届'
 return '在校生' if '在校生' in body else ''

def obsolete_cycle(label,today):
 # An ad aimed solely at cohorts before the current hiring season is stale.
 cutoff=season(today)
 cohorts=[int(y) if len(y)==4 else 2000+int(y) for y in re.findall(r'(?<!\d)(20\d\d|\d\d)(?=年?(?:届|秋招|春招|(?:全球)?校园招聘))',label)]
 if not cohorts or max(cohorts)>=cutoff:return False
 # Do not reject multi-year ads such as 27/26届 or 2026-2028届.
 return not re.search(rf'(?<!\d)(?:20)?{cutoff%100:02d}(?=\D|$)',label)

def source_card(k,x,today=TODAY):
 title=text(x['title']);category=text(x.get('category'))
 if not title or len(title)>115 or not x.get('requirement'):return
 if not x['url'].startswith('https://'+HOSTS[k]+'/campus/position/'):return
 kind='实习' if '实习' in text(x.get('kind'))+title+text(x.get('project')) else '校招'
 qual=x['requirement']; desc=x.get('description') or '';body=desc+'\n'+qual
 project=text(x.get('project'))
 if obsolete_cycle(project+' '+title,today):return
 city='、'.join(dict.fromkeys(x.get('cities') or [x.get('city') or '']))
 degree=next(iter(re.findall(r'(?:本科|硕士|博士|大专)(?:及以上|及以上学历|在读|研究生)?',qual)),'')
 if '优先' in qual.split('；')[0] and '及以上' not in degree:degree=''
 cohort=cohort_label(project+' '+title,body)
 free,evidence=major(qual)
 req,summary=facts(title,body,qual,kind)
 info=' · '.join(v for v in [project,category] if v)
 if info:summary=info+'。'+summary
 posted=''
 if str(x.get('publish_time')).isdigit():
  posted=dt.datetime.fromtimestamp(int(x['publish_time'])/1000,dt.timezone(dt.timedelta(hours=8))).date().isoformat()
 return record(EMPLOYER[k],title,city,kind,degree,cohort,'',x['url'],free,evidence,summary,req,listed=posted,today=today)
def platform(r,today=TODAY):
 h=r['header'];b=r['body'];n=text(r['jobName'])
 if not re.search(r'实习|校招|校园招聘|应届|(?:20)?\d{2}届|毕业生',n) and r['kind']!='实习':return
 if re.search(r'校园大使|见习岗\d|招聘公告|简章|多岗位|宣讲|空宣|招聘会|校招专员|岗位合集|急聘|高薪|兼职|招聘需求|未招|校园招聘$|招聘启事|[0-9]人[）)]/|专场|双选会|20[12][0-5]届',n):return
 if len(re.findall('[一-龥]',b))<22 or len(b)>3800:return
 if re.search(r'报名截止|截止时间|投递截止|已截止|停止招聘|已结束|已下线|已招满|暑期|暑假工|培训费|押金|刷单|收费培训|入职费|保证金|兼职刷|加微率|佣金制|岗位一[:：]|202[0-5]年|[0-9]月[0-9]{1,2}日.{0,6}(?:到岗|入职)|(?:报名|网申)时间|[\ue000-\uf8ff]',b+n):return
 if obsolete_cycle(n,today):return
 if '投递简历' not in h or '更新' not in h:return
 m=re.search(r'分享\s*(.*?)\s*\|\s*([^|]+)\s*\|',h)
 if not m:return
 pay,degree=[text(v) for v in m.groups()]
 pay=pay+'/月' if re.fullmatch(r'[\d.k-]+',pay) else '面议' if pay=='面议' else ''
 if re.search('无薪|无工资|不提供薪',b):pay='无薪'
 city=h.rsplit('投递简历',1)[0].split()[-1].replace('市辖区','')
 if not re.fullmatch('[一-龥]{2,20}',city) or city.endswith(('大学','院','公司','中心','平台')):return
 city=re.sub('^.{2,3}省','',city)
 city=re.sub('^(.{2,5})市.*',r'\1',city)
 kind='实习' if r['kind']=='实习' or '实习' in n else '校招'
 field=text(r.get('major'))
 f,ev=major(b,field)
 cohort=cohort_label(n,b)
 req,summary=facts(n,b,b,kind)
 if not summary and not req and len(b)<80:return
 updated=dt.datetime.fromtimestamp(r['updateDate']/1000,dt.timezone(dt.timedelta(hours=8))).date().isoformat()
 if (dt.date.fromisoformat(today)-dt.date.fromisoformat(updated)).days>48:return
 return record(text(r['recName']),n,city,kind,degree.replace('专科','大专'),cohort,pay,r['url'],f,ev,summary+'平台更新于'+updated+'。',req,today=today)
def ext(x,today=TODAY):
 return record(x['company'],x['title'],x['city'],x['type'],x['degree'],x['cohort'],x['salary'],x['sourceUrl'],x.get('openMajor') is True and bool(OPEN.search(x['majorEvidence'])),x['majorEvidence'],x['summary'],x['requirements'],x['deadline'],x.get('posted',''),today)







if(typeof window!=='undefined'){
  try{
    const items=JSON.parse(vault.getItem('offerlab.imported')||'[]');
    window.JDS_IMPORTED=items.filter(j=>/^local-[a-f0-9-]+$/.test(j.id)&&Array.isArray(j.reqs));
  }catch{window.JDS_IMPORTED=[]}
}
function allJds(){return dedupeJds(JDS.concat(window.JDS_IMPORTED||[]))}
function refreshRawCache(){}
function parseJdBlock(text){
  const lines = String(text || "").split(/\r?\n/).map(l=>l.trim());
  const out = {
    company: "", title: "", city: "", pay: "", type: "", graduateLimit: "",
    source: "手工导入", url: "", collectedAt: todayStr(), reqs: []
  };

  const FIELD_RE = /^(公司|企业|岗位|职位|城市|地点|薪资|待遇|类型|性质|届别|毕业|来源|链接|网址)\s*[:：]\s*(.*)$/;
  let inReq = false;
  let curLevel = "必须";

  for(const line of lines){
    if(!line) continue;

    const m = line.match(FIELD_RE);
    if(m){
      const k = m[1], v = m[2].trim();
      if(/公司|企业/.test(k)) out.company = v;
      else if(/岗位|职位/.test(k)) out.title = v;
      else if(/城市|地点/.test(k)) out.city = v;
      else if(/薪资|待遇/.test(k)) out.pay = v;
      else if(/类型|性质/.test(k)) out.type = v;
      else if(/届别|毕业/.test(k)) out.graduateLimit = v;
      else if(/来源/.test(k)) out.source = v;
      else if(/链接|网址/.test(k)) out.url = v;
      continue;
    }

    if(/^(任职要求|岗位要求|任职资格|职位要求|技能要求)/.test(line)){ inReq = true; curLevel = "必须"; continue; }
    if(/^(加分项|加分条件|优先条件|优先)/.test(line)){ inReq = true; curLevel = "加分"; continue; }
    if(/^(岗位职责|工作职责|职位描述|职责描述)/.test(line)){ inReq = true; curLevel = "职责"; continue; }

    const item = line.replace(/^(\d+[.、．)）]|[•·\-*]|[①-⑩])\s*/, "").trim();
    if(item.length < 4) continue;

    if(inReq && curLevel === "职责"){

      continue;
    }
    if(inReq || /^\d+[.、．)）]/.test(line) || /^[•·\-*]/.test(line)){
      if(curLevel !== "职责") out.reqs.push({ level: curLevel, text: item });
    }
  }

  return out;
}


function parseJdBatch(text){
  const lines = String(text||"").split(/\r?\n/);
  const blocks = [];
  let cur = [];
  const STARTER = /^\s*(公司|企业)\s*[:：]/;
  for(const line of lines){
    if(STARTER.test(line) && cur.some(l=>l.trim())){
      blocks.push(cur.join("\n"));
      cur = [];
    }
    cur.push(line);
  }
  if(cur.some(l=>l.trim())) blocks.push(cur.join("\n"));

  if(blocks.length === 1 && !STARTER.test(text)){
    return String(text||"").split(/\n\s*\n/).map(b=>b.trim()).filter(Boolean)
      .map(parseJdBlock).filter(j=>j.title || j.reqs.length);
  }

  return blocks.map(parseJdBlock).filter(j=>j.title || j.reqs.length);
}


function normalizeCity(raw){
  const s0 = String(raw || "").trim();
  if(!s0) return { city: "", cities: [] };

  const parts = s0.split(/[、,，\/／|;；]|\s+/).map(x => x.trim()).filter(Boolean);

  const CLEAN = (x) => {
    let t = x.replace(/^浙江省·/,'').replace(/^(广东省|浙江省|江苏省|山东省|四川省|陕西省|辽宁省)(?=..)/,'');

    t = t.replace(/[（(][^）)]*[）)]/g, "").trim();

    t=t.replace(/[-·].*$/,'').replace(/^常州武进区$/,'常州').replace(/市.+[区县]$/, '').replace(/^(.{2})[市·].+$/,'$1');

    t = t.replace(/市$/, "").trim();
    return t;
  };

  let cities = parts.map(CLEAN).filter(x => x.length >= 2 && x.length <= 6);

  
  cities = cities.filter(x => !/全国|不限|远程|线上/.test(x));

  cities = [...new Set(cities)];

  
  if(!cities.length) return { city: "", cities: [] };
  return { city: cities[0], cities, multi: cities.length > 1 };
}

function normalizeJd(raw, idx){
  const id = raw.id || ("jd-imp-" + String(idx + 1).padStart(3, "0"));
  const reqs = (raw.reqs || []).map(r=>{
    const text = typeof r==="string" ? r : r.text || "";
    return {
      dim: r.dim || guessDim(text),
      level: ["参考","加分"].includes(r.level)?r.level:"必须",
      text,
      keys: r.keys || extractSkillKeys(text),
      threshold: r.threshold,
      match:(typeof r.match==="string"?r.match:null)??(/^技能要求[：:]/.test(text)&&!/(?:或|任选|之一|任一)/.test(text)?'all':undefined), evidence:r.evidence, satisfied:r.satisfied,
      hard: r.hard !== undefined ? r.hard : guessHard(text)
    };
  });
  return {
    id,
    file: raw.file || "",
    company: raw.company || "未写公司",
    title: raw.title || "未写岗位",
    ...normalizeCity(raw.city),
    closed:/inn_(xlnzc8opeu9w|twi2skkbmjnh|vzakedehnled|uebjt0jvdbv5)/.test(raw.url||''),
    deadline:raw.deadline || ({xlnzc8opeu9w:'2027-01-22',twi2skkbmjnh:'2026-04-30',vzakedehnled:'2027-07-11',rh8nacshdmjv:'2026-12-31',n3yi31zsm2ts:'2027-01-08',rvyi7hm5nqfh:'2026-12-18'})[raw.url?.match(/inn_(\w+)/)?.[1]] || (/inn_uebjt0jvdbv5/.test(raw.url||"")?"2026-10-15":""), summary:raw.summary||"",
    remote: !!raw.remote || /远程|居家办公|线上办公/.test(raw.city||""),
    remoteNote: raw.remoteNote || "",
    pay: raw.pay || "",
    type: raw.type || "",
    graduateLimit: raw.graduateLimit || "",
    source: raw.source || "导入",
    url: raw.url || "",
    collectedAt: raw.collectedAt || todayStr(),
    weights: raw.weights || { hard: 20, stack: 25, project: 25, algo: 15, growth: 10, culture: 5 },
    reqs
  };
}

function guessDim(text){
  if(/学历|毕业|届|在校|专业/.test(text)) return "hard";
  if(/算法|数据结构|竞赛|ACM|ICPC|刷题/.test(text)) return "algo";
  if(/沟通|协作|团队|责任心|主动|学习能力/.test(text)) return "culture";
  if(/成长|潜力|培养|晋升/.test(text)) return "growth";
  if(/项目|系统|经验|落地|上线/.test(text)) return "project";
  return "stack";
}

function guessHard(text){
  return /学历|毕业|届|本科|硕士|专业/.test(text);
}

const SKILL_ALIAS = {
  "C++": ["c++", "cpp", "c＋＋"],
  "Python": ["python"],
  "JavaScript": ["javascript", "js"],
  "TypeScript": ["typescript", "ts"],
  "Java": ["java"],
  "Go": ["golang", "go 语言", "go语言"],
  "Rust": ["rust"],
  "FastAPI": ["fastapi"],
  "Node.js": ["node.js", "nodejs", "node"],
  "React": ["react"],
  "Vue3": ["vue3", "vue 3", "vue"],
  "MySQL": ["mysql"],
  "PostgreSQL": ["postgresql", "postgres", "pg"],
  "SQLite": ["sqlite"],
  "Redis": ["redis"],
  "Kafka": ["kafka"],
  "RabbitMQ": ["rabbitmq"],
  "RocketMQ": ["rocketmq"],
  "Elasticsearch": ["elasticsearch", "es "],
  "Docker": ["docker", "容器化"],
  "Kubernetes": ["kubernetes", "k8s"],
  "Linux": ["linux", "unix"],
  "Git": ["git"],
  "Spring Boot": ["spring boot", "springboot", "spring 生态", "spring生态"],
  "Django": ["django"],
  "Flask": ["flask"],
  "Android": ["android", "安卓"],
  "Kotlin": ["kotlin"],
  "OCR": ["ocr"],
  "大模型": ["llm", "大模型"],
  "PowerPoint": ["powerpoint","ppt"],
  "Photoshop": ["photoshop"],
  "R语言": ["r 语言"],
  "MCP": ["mcp"]
};

// Parse each term once. Short ASCII names must not match inside other names.
const skillTerms = [...new Set([...SKILLS,...Object.keys(SKILL_ALIAS)])].map(key=>{
  const patterns=[key,...(SKILL_ALIAS[key]||[])].map(term=>{
    const value=term.toLowerCase().normalize('NFKC').trim();
    const escaped=value.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
    const left=/^[a-z0-9]/.test(value)?'(?:^|[^a-z0-9_])':'';
    const right=/[a-z0-9+#]$/.test(value)?'(?![a-z0-9_])':'';
    return left+escaped+right;
  });
  return [key,new RegExp([...new Set(patterns)].join('|'))];
});
function extractSkillKeys(text){
  const t=String(text||'').normalize('NFKC').toLowerCase();
  const hits=[];
  for(const [key,pattern] of skillTerms){
    if(pattern.test(t))hits.push(key);
  }
  return hits.filter(k=>!(k==='大模型'&&hits.includes('LLM API'))&&!(k==='数据结构'&&hits.includes('数据结构与算法')));
}


const OFFICIAL_HOST = /(^|\.)(?:cmbchina\.com|bytedance\.com|summer-ospp\.ac\.cn|google\.com|openeuler\.org|openruyi\.cn|opensource\.tencent\.com|openanolis\.cn|openssf\.org|riscv\.org|outreachy\.org|apache\.org|10086\.cn)$/;
const PLATFORM_HOST = /(^|\.)(?:(?:nowcoder|shixiseng|liepin|zhaopin|lagou|boss|zhipin|yingjiesheng)\.com(?:\.cn)?|smartedu\.cn|ncss\.cn|v2ex\.com|ready-2-remote\.com|grants\.watch|mokahr\.com|hotjob\.cn)$/;

const COMPANY_DOMAIN = /(^|\.)(lixiang|sf-express|bilibili|zhihu|dewu|huolala|catl|wanmei|wps|yonyou|cambricon|zte|hikvision|sangfor|sensetime|horizon|nio|xiaopeng|jd|meituan|pinduoduo|bytedance|tencent|alibaba|baidu|xiaomi|huawei|netease|kuaishou|didiglobal|ctrip|beisen)\.(com|cn)$/;
const REPOST_HOST = /jinliqiuzhi|shushuqiuzhi|mianshima|moseeker|watchjobs|youjupin|hicv|tatawangshen|lanqiao|bysjy|edu\.cn$/;

function linkKind(url){
  if(!url) return { kind: "none", label: "无链接" };
  let host = "";
  try{
    const parsed=new URL(url);
    if(!/^https?:$/.test(parsed.protocol)||parsed.username||parsed.password)return {kind:"bad",label:"链接无效"};
    host=parsed.hostname.replace(/^www\./,"");
  }catch(e){ return { kind:"bad",label:"链接无效" }; }
  if(PLATFORM_HOST.test(host)) return { kind: "platform", label: "招聘平台" };
  if(REPOST_HOST.test(host) || /\.edu\.cn$/.test(host)) return { kind: "repost", label: "转载页" };
  if(['xiaomi.jobs.f.mioffice.cn','xiaopeng.jobs.feishu.cn','nio.jobs.feishu.cn'].includes(host)) return {kind:'official',label:'公司官网'};
  if(OFFICIAL_HOST.test(host)) return { kind: "official", label: "公司官网" };
  if(COMPANY_DOMAIN.test(host) && /\/(employ|career|jobs?|position|recruit|search)/i.test(url)) return { kind: "official", label: "公司官网" };

  // A jobs-like path alone does not establish who owns the site.
  return { kind: "other", label: "其他来源" };
}

function inactiveListing(j){
  return !!j.closed||!!j.pastCycle||!!j.deadline&&j.deadline<todayStr();
}

function todayStr(){
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}

function dedupeJds(list){
  const seen = new Set();
  return list.filter(j=>{
    const k = (j.company||"") + "|" + (j.title||"") + '|'+(j.city||'');
    const sourceKey=(j.url||'').split('?')[0].replace(/_$/,'');
    if(sourceKey.includes('shixiseng.com/intern/inn_')){
      if(seen.has(sourceKey))return false;
      seen.add(sourceKey);
    }
    if(seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function importJds(rawList){
  const existing = window.JDS_IMPORTED || [];
  const known = allJds();
  const normalized = rawList.map((r,i)=>normalizeJd({...r,id:'local-'+Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('-')}, existing.length + i));
  const fresh=dedupeJds(known.concat(normalized)).slice(known.length);
  window.JDS_IMPORTED=existing.concat(fresh);
  let persisted=false;
  try{vault.setItem('offerlab.imported',JSON.stringify(window.JDS_IMPORTED));persisted=true}catch{}
  return {
    persisted,added: fresh.length,
    total: window.JDS_IMPORTED.length
  };
}

if (typeof module !== 'undefined') {
  module.exports = { allJds, parseJdBlock, parseJdBatch, normalizeJd, extractSkillKeys, dedupeJds, importJds, linkKind };
}
if (typeof window !== 'undefined') {
  window.allJds = allJds;
  window.linkKind = linkKind;
  window.refreshRawCache = refreshRawCache;
  window.parseJdBlock = parseJdBlock;
  window.parseJdBatch = parseJdBatch;
  window.normalizeJd = normalizeJd;
  window.extractSkillKeys = extractSkillKeys;
  window.importJds = importJds;
}


for (const raw of CATALOGUE) {
 const jd=normalizeJd(raw, PUBLIC_JOBS.length);
 for(const k of ['majorEvidence','cohort','posted','lastSeen','statusChecked','checkState'])jd[k]=raw[k]||'';
 jd.pastCycle=raw.pastCycle===true;
 jd.openMajor=raw.openMajor===true;
 jd.closed=jd.closed||raw.closed===true;
 PUBLIC_JOBS.push(jd);
}

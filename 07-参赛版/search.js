





const SEARCH_SITES = [
  { name: "牛客网", host: "nowcoder.com", tip: "校招岗最全，JD 写得细", weight: 3 },
  { name: "实习僧", host: "shixiseng.com", tip: "可按实习周期和毕业届别核对", weight: 3 },
  { name: "BOSS 直聘", host: "zhipin.com", tip: "岗位多，但要登录才能看全文", weight: 2 },
  { name: "字节跳动招聘", host: "jobs.bytedance.com", tip: "官网直招，要求最权威", weight: 3 },
  { name: "腾讯招聘", host: "join.qq.com", tip: "官网直招", weight: 3 },
  { name: "美团招聘", host: "zhaopin.meituan.com", tip: "官网直招", weight: 2 },
  { name: "阿里招聘", host: "talent.alibaba.com", tip: "官网直招", weight: 2 },
  { name: "快手招聘", host: "zhaopin.kuaishou.cn", tip: "官网直招", weight: 2 },
  { name: "智联招聘", host: "zhaopin.com", tip: "综合站，校社混合", weight: 1 },
  { name: "猎聘", host: "liepin.com", tip: "偏社招，实习岗少", weight: 1 }
];

const EXPAND = {
  "后端": ["后端开发", "服务端", "后端工程师", "backend", "Java 后端", "Python 后端", "C++ 后端"],
  "前端": ["前端开发", "Web 前端", "React", "Vue", "fullstack 前端"],
  "全栈": ["全栈开发", "全栈工程师", "full stack"],
  "算法": ["算法工程师", "算法开发", "机器学习", "推荐算法", "CV 算法"],
  "实习": ["暑期实习", "日常实习", "实习生"],
  "校招": ["校园招聘", "应届生"],

  "C++": ["C++", "CPP", "C++ 开发"],
  "Python": ["Python", "Python 开发"],
  "Java": ["Java", "Java 后端"],
  "Go": ["Go", "Golang", "Go 后端"],
  "数据": ["数据开发", "数据平台", "大数据", "数据仓库"],
  "AI": ["AI 应用", "大模型应用", "LLM 应用", "AI 工程师"],
  "测试": ["测试开发", "QA", "自动化测试"],
  "客户端": ["Android", "iOS", "客户端开发"],
  "嵌入式": ["嵌入式软件", "车载软件", "车云"]
};

const JD_IMPORT_TEMPLATE = `# JD {{序号}} · {{岗位名}}（{{公司}}）

> 采集时间：{{YYYY-MM-DD}}
> 来源：{{站点}} {{URL}}
> 薪资：{{薪资}} · {{学历}} · {{频次}} · {{时长}}

## 岗位职责
{{职责}}

## 任职要求
{{要求}}

## 加分项
{{加分项}}
`;

function generateQueries(kw, opts){
  opts = opts || {};
  const words = kw.split(/[\s,，、]+/).filter(Boolean);
  const out = [];

  const sets = words.map(w=>{
    const key = Object.keys(EXPAND).find(k=>w.toLowerCase().includes(k.toLowerCase()));
    return key ? [w, ...EXPAND[key]] : [w];
  });

  let combos = [[]];
  for(const s of sets){
    const next = [];
    for(const c of combos) for(const v of s.slice(0,4)) next.push([...c, v]);
    combos = next.slice(0, 8);
  }
  for(const c of combos){
    let q = c.join(' ');
    if(opts.year) q += ' ' + opts.year;
    if(opts.city) q += ' ' + opts.city;
    out.push(q);
  }
  return out;
}

function buildFetchPrompt(kw, opts){
  opts = opts || {};
  const qs = generateQueries(kw, opts);
  const sites = opts.sites && opts.sites.length ? SEARCH_SITES.filter(s=>opts.sites.includes(s.host)) : SEARCH_SITES.filter(s=>s.weight>=2);
  return `请帮我搜一批真实在招的岗位 JD，用于求职匹配分析。

## 检索关键词
${qs.map(q=>'- '+q).join('\n')}

## 优先站点
${sites.map(s=>`- ${s.name}（${s.host}）：${s.tip}`).join('\n')}

## 数量
至少 ${opts.count || 6} 份，同城同类岗位不超过 2 份，尽量覆盖不同公司。

## 输出要求
1. 每份 JD 单独存一个文件，放在 02-素材/jd/ 目录，文件名 jd-{{两位序号}}-{{岗位简称}}.md
2. 用下面的模板，缺的字段写「未标注」，不要编造：
${JD_IMPORT_TEMPLATE}
3. 岗位职责与任职要求**保留原文**，不要改写、不要总结。原文有错别字也照抄。
4. 必须记录来源 URL 与采集日期。同一份 JD 不要重复收录。
5. 把文件里的技能名做同义词归一标注：例如原文写 SpringBoot，在要求末补一句「（Spring Boot）」。

## 抓不到的时候
- 如果某站点需要登录才能看全文，跳过，换别的站点补数量。
- 如果全网的岗位都和你给的关键词对不上，如实说"没搜到匹配岗位"，不要拿相近岗位凑数。
- 如果某份 JD 已被收录过（内容重复度高），跳过。

完成后告诉我：抓到了几份、分别是哪个公司哪个岗、有没有因为登录墙放弃的站点。`;
}

function parseJdText(raw){
  const lines = raw.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
  const title = lines.find(l=>/工程师|开发|实习|算法|开发岗/.test(l) && l.length < 40) || '未识别岗位名';

  const SEC_RE = /^(岗位职责|工作职责|职位描述|职责描述|任职要求|岗位要求|任职资格|职位要求|加分项|加分条件|优先条件)/;
  const sections = []; // {name, start}
  lines.forEach((l,i)=>{
    const m = l.match(SEC_RE);
    if(m) sections.push({ name: m[1], line: i });
  });
  if(sections.length === 0) sections.push({ name: '其他', line: 0 });

  const tagged = lines.map((text, i)=>{
    let sec = sections[0].name;
    for(const s of sections) if(i >= s.line) sec = s.name;
    return { text, sec, line: i };
  });

  const isItem = l => /^\d+[.、．)）]/.test(l) || /^[•·\-*]/.test(l);
  const clean = l => l.replace(/^(\d+[.、．)）]|[•·\-*])\s*/, '');
  const secOf = name => tagged.filter(t => t.sec === name);

  const dutyLines  = tagged.filter(t => /职责|描述/.test(t.sec) && isItem(t.text)).map(t => clean(t.text));
  const bonusLines = tagged.filter(t => /加分|优先/.test(t.sec) && isItem(t.text)).map(t => clean(t.text));
  const mustSecs   = tagged.filter(t => /要求|资格/.test(t.sec));
  const mustLines  = mustSecs.filter(t => isItem(t.text)).map(t => clean(t.text));

  let must = mustLines.length ? mustLines : tagged.filter(t=>isItem(t.text)).map(t=>clean(t.text));
  let bonus = bonusLines;
  let duties = dutyLines;

  if(bonus.length === 0){
    const bonusRe = /加分|优先|更佳|更好|有加分/;
    must = must.filter(t=>{
      if(bonusRe.test(t)){ bonus.push(t); return false; }
      return true;
    });
  }

  must = must.filter(t => t.length > 4);
  bonus = bonus.filter(t => t.length > 4);
  duties = duties.filter(t => t.length > 4);

  return { title, must, bonus, duties, total: must.length + bonus.length };
}

window.SEARCH_SITES = SEARCH_SITES;
window.EXPAND = EXPAND;
window.generateQueries = generateQueries;
window.buildFetchPrompt = buildFetchPrompt;
window.parseJdText = parseJdText;

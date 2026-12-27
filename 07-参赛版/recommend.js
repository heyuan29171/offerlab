



const PREFERENCE = {
  cities: [],
  cityWeight: 1.0,

  internPayFloor: 150,

  types: ["暑期实习", "日常实习", "校招"],

  acceptRemote: true,
  onlyRemote: false,
  directions: [],

  avoid: [],

  preferSkills: []
};

const DIRECTION_RULES = [
  { name: "后端",     kw: ["后端", "服务端", "Java", "Go", "Python", "C++", "服务开发", "后端开发"] },
  { name: "全栈",     kw: ["全栈", "前端", "客户端", "Web", "小程序"] },
  { name: "基础架构", kw: ["基础架构", "中间件", "存储", "分布式", "云原生", "K8s", "容器"] },
  { name: "数据平台", kw: ["数据平台", "数据开发", "大数据", "数仓", "湖仓", "ETL"] },
  { name: "算法",     kw: ["算法工程师", "算法研究员", "机器学习", "深度学习", "CV", "NLP"] },
  { name: "测试",     kw: ["测试", "QA", "质量"] },
  { name: "客户端",   kw: ["Android", "iOS", "客户端开发"] }
];

function directionOf(jd){
  const title = jd.title || "";
  if(/前端|网页开发/i.test(title)&&!/全栈/.test(title))return '前端';
  if(/客户端|Android|iOS/i.test(title))return '客户端';
  if(/全栈/.test(title))return '全栈';
  const body = (jd.reqs || []).map(r => r.text).join(" ");

  for(const rule of DIRECTION_RULES){
    if(rule.kw.some(k => title.toLowerCase().includes(k.toLowerCase()))) return rule.name;
  }

  for(const rule of DIRECTION_RULES){
    if(rule.kw.some(k => body.toLowerCase().includes(k.toLowerCase()))) return rule.name;
  }
  return "其他";
}


function parsePay(pay){
  if(!pay) return { kind:"unknown", low:0, high:0 };
  const s = String(pay).replace(/\d+\s*薪/g,'');
  const nums = (s.match(/\d+(\.\d+)?/g) || []).map(Number).filter(n=>n>0);
  if(!nums.length) return { kind:"unknown", low:0, high:0 };
  const low = Math.min(...nums), high = Math.max(...nums);
  if(/\/\s*天|每天|日薪/.test(s)) return { kind:"day", low, high };
  if(/K|k|千/.test(s)) return { kind:"month", low: low*1000, high: high*1000 };
  if(/万/.test(s)) return { kind:"year", low: low*10000, high: high*10000 };
  if(/\d{4,}/.test(s)) return { kind:"month", low, high };
  return { kind:"unknown", low, high };
}





const TECH_RE = /开发|工程师|研发|架构|算法|测试|运维|SRE|DevOps|安全|前端|后端|客户端|全栈|嵌入式|DBA|java|python|c\+\+|golang|数据|开源|青训|训练营|技术|工程|计算机|人工智能|AI|mentorship|mentoring|outreachy|冬令营|夏令营|研学|intern|developer|engineer|software|backend|frontend|full.?stack|data scien|machine learning|algorithm/i;
const NON_TECH_RE = /产品经理|产品运营|内容运营|新媒体运营|市场|销售|品牌|视觉设计|交互设计|HR|人力|招聘|财务|会计|法务|投研|投行|期货|证券分析|行业研究|咨询顾问|商业分析|行政/;

function isTechJd(jd){
  const title = jd.title || "";

  if(TECH_RE.test(title)) return true;

  if(NON_TECH_RE.test(title)) return false;

  return false;
}

function prefScore(jd){
  let got = 0, max = 0;
  const reasons = [];

  if(PREFERENCE.cities.length){
    max += 30;
    const jdCities = jobCities(jd);
    if(!jdCities.length){
      got += 15; // 城市未写，不减满
    } else {
      const hit = jdCities.filter(c => PREFERENCE.cities.some(p => c.includes(p) || p.includes(c)));
      if(hit.length){
        got += 30;
        reasons.push(jdCities.length > 1 ? "可选城市含 " + hit.join("/") : "城市在列表里");
      }
    }
  }

  max += 20;
  const typeStr = jd.type || "";
  const isIntern = /实习/.test(typeStr) || /实习/.test(jd.title || "");
  const typeHit = typeStr && PREFERENCE.types.some(t => typeStr.includes(t));
  if(typeHit){ got += 20; }
  else if(!typeStr){ got += 10; }
  else { got += 0; }   // 明确不在接受范围，不给分

  max += 0; // 不占权重，只做过滤与提示
  if(!PREFERENCE.acceptRemote && jd.remote){ reasons.push("远程岗，你不想远程"); }

  const dir = directionOf(jd);
  if(PREFERENCE.directions.length){
    max += 25;
    if(PREFERENCE.directions.includes(dir)){ got += 25; reasons.push("方向合适（" + dir + "）"); }
    else if(dir === "其他"){ got += 12; }
  }

  max += 15;
  const p = parsePay(jd.pay);
  if(p.kind === "day"){
    if(p.high >= PREFERENCE.internPayFloor){ got += 15; }
    else if(p.high >= PREFERENCE.internPayFloor * 0.6){ got += 8; }
  } else if(p.kind === "month"){
    got += 15; // 校招月薪一般不低
  } else {
    got += 8; // 没写薪资，中性
  }

  max += 10;
  const text = (jd.title||"") + " " + (jd.reqs||[]).map(r=>r.text).join(" ");
  const hitAvoid = PREFERENCE.avoid.some(k => text.includes(k));
  if(!hitAvoid) got += 10;
  else reasons.push("命中排斥项");

  const score = max ? Math.round(got / max * 100) : 0;
  return { score, reasons, direction: dir, pay: p, avoided: hitAvoid };
}



function freshmanFit(jd){
  let score = 0;
  const why = [];
  const text = (jd.reqs || []).map(r=>r.text).join(" ") + " " + (jd.title||"");

  if(/大一大二|大一|大二|低年级|不限届别|年级不限|在校生均可|本硕博/.test(text)){
    score += 40;
    why.push("明确接受低年级");
  } else if(/在校|在读|本科在读/.test(text)){
    score += 25;
    why.push("只要求在校");
  }

  const rem = (typeof isReallyRemote === 'function') ? isReallyRemote(jd) : !!jd.remote;
  if(rem){
    score += 30;
    why.push("可远程，具体工时待确认");
  }

  if(!/\d+\s*年(以上)?(工作|开发)?经验|精通|资深|独立负责过/.test(text)){
    score += 20;
    why.push("未识别到经验年限限制");
  }

  if(/培养|训练营|青训|实习计划|导师|带教|助研|科研助理|开源/.test(text)){
    score += 10;
    why.push("带培养性质");
  }

  return { score, why };
}

function freshmanScore(result){
  const pref = prefScore(result.jd);
  const fit = freshmanFit(result.jd);
  const total = Math.round(result.total * 0.3 + pref.score * 0.2 + fit.score * 0.5);
  return {
    total,
    matchPart: Math.round(result.total * 0.3),
    prefPart: Math.round(pref.score * 0.2),
    fitPart: Math.round(fit.score * 0.5),
    pref, fit,
    verdict: total >= 75 ? "优先投" : total >= 60 ? "可以投" : total >= 45 ? "试试看" : "备选"
  };
}


function recommendScore(result){
  const pref = prefScore(result.jd);
  const check = eligibility(result.jd);
  const gate = !check.ok ? 0 : check.review ? 50 : 100;
  const total = Math.round(result.total * 0.5 + pref.score * 0.35 + gate * 0.15);
  return {
    total,
    matchPart: Math.round(result.total * 0.5),
    prefPart: Math.round(pref.score * 0.35),
    gatePart: Math.round(gate * 0.15),
    pref,
    verdict: pref.avoided ? "偏好不符" :
             total >= 80 ? "优先投" :
             total >= 65 ? "可以投" :
             total >= 50 ? "备选" : "跳过"
  };
}

function recommendList(results, limit){
  const rows = results.map(r=>{
    const rec = recommendScore(r);
    return { result: r, rec };
  });
  rows.sort((a,b)=>b.rec.total - a.rec.total);
  return limit ? rows.slice(0, limit) : rows;
}

function planFeasibility(picked, weeks){
  const gapMap = {};
  picked.forEach(r=>{
    r.gaps.filter(g=>g.level === "必须").forEach(g=>{
      if(!gapMap[g.key]){
        gapMap[g.key] = { key: g.key, days: (fixFor(g.key)||{}).days || 0, count: 0 };
      }
      gapMap[g.key].count++;
    });
  });
  const uniq = Object.values(gapMap).sort((a,b)=>b.count - a.count);
  const totalDays = uniq.reduce((a,g)=>a+g.days, 0);
  const totalWeeks = Math.ceil(totalDays / 7);
  return {
    gaps: uniq,
    totalDays,
    totalWeeks,
    weeks: weeks || 12,
    feasible: totalWeeks <= (weeks || 12)
  };
}

if (typeof module !== 'undefined') {
  module.exports = { PREFERENCE, DIRECTION_RULES, directionOf, parsePay, prefScore, recommendScore, recommendList, planFeasibility, isTechJd, freshmanFit, freshmanScore };
}
if (typeof window !== 'undefined') {
  window.PREFERENCE = PREFERENCE;
  window.DIRECTION_RULES = DIRECTION_RULES;
  window.directionOf = directionOf;
  window.parsePay = parsePay;
  window.prefScore = prefScore;
  window.recommendScore = recommendScore;
  window.recommendList = recommendList;
  window.planFeasibility = planFeasibility;
  window.isTechJd = isTechJd;
  window.freshmanFit = freshmanFit;
  window.freshmanScore = freshmanScore;
  window.freshmanFit = freshmanFit;
  window.freshmanScore = freshmanScore;
}

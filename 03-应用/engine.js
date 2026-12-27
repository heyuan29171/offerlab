


const LEVEL_NAME = ["未接触", "了解", "做过项目", "独立交付"];

const _C = (typeof CANDIDATE !== "undefined") ? CANDIDATE : require("./data.js").CANDIDATE;
const _J = (typeof JDS !== "undefined") ? JDS : require("./data.js").JDS;
const _S = (typeof SYNONYMS !== "undefined") ? SYNONYMS : require("./data.js").SYNONYMS;

function normKey(k) { return _S[k] || k; }
function skillLevel(k) { return _C.skills[normKey(k)] ?? 0; }


function judgeReq(req) {

  if (!req.keys || req.keys.length === 0) {
    if (req.hard) {
      const ok = req.satisfied !== false;
      return { status: ok ? "pass" : "fail", coverage: ok ? 1 : 0, hits: [], missing: [], hard: true };
    }
    return req.evidence
      ? { status: "pass", coverage: 1, hits: [], missing: [], hard: false }
      : { status: "fail", coverage: 0, hits: [], missing: [], hard: false };
  }

  const th = req.threshold ?? 2;

  const hits = [], missing = [];
  let covered = 0;
  for (const k of req.keys) {
    const key = normKey(k);
    const lv = skillLevel(key);
    hits.push({ key, level: lv });
  }

  let sum = 0;
  for (const h of hits) {
    if (h.level >= th) sum += 1;
    else if (h.level > 0 && h.level >= th - 1) sum += 0.5;
    if (h.level < th) missing.push(h.key);
  }

  if (req.match !== "all") {
    const best = Math.max(...hits.map(h => h.level));
    if (best >= th) covered = 1;
    else if (best > 0 && best >= th - 1) covered = 0.5;
    else covered = 0;
  } else {
    covered = sum / hits.length;
  }
  const status = covered >= 1 ? "pass" : covered > 0 ? "partial" : "fail";
  return { status, coverage: covered, hits, missing, hard: false };
}



function dimScore(jd, dim) {
  const reqs = jd.reqs.filter(r => r.dim === dim && r.level!=="参考" && (r.keys?.length || r.evidence || r.satisfied!==undefined));
  if (reqs.length === 0) return null;
  let got = 0, max = 0;
  let mustFail = 0;
  for (const r of reqs) {
    const w = r.level === "必须" ? 2 : 1;
    max += w;
    const j = judgeReq(r);
    got += w * j.coverage;
    if (r.level === "必须" && j.status === "fail") mustFail++;
  }
  let raw = Math.round((got / max) * 100);

  if (mustFail > 0) raw = Math.min(raw, 55);
  return raw;
}

function hardGate(jd) {
  if(typeof eligibility==='function'){
    const gate = eligibility(jd);
    return gate.ok ? [] : gate.blocks.length ? gate.blocks : [{text:gate.timing.note,type:'时长'}];
  }
  const blocked = [];
  for (const r of jd.reqs.filter(r => r.hard)) {
    const j = judgeReq(r);
    if (j.status !== "pass") blocked.push({ text: r.text, fix: r.fix || "" });
  }
  return blocked;
}

function scoreJd(jd) {
  const dims = ["hard", "stack", "project", "algo", "growth", "culture"];
  const detail = {};
  let total = 0, wsum = 0;
  for (const d of dims) {
    const s = dimScore(jd, d);
    detail[d] = s;
    if (s === null) continue;

    const isBonusOnly = jd.reqs.filter(r => r.dim === d).every(r => r.level !== "必须");
    const eff = isBonusOnly ? Math.min(s, 60) : s;
    detail[d + "_eff"] = eff;
    total += eff * jd.weights[d];
    wsum += jd.weights[d];
  }
  let score = wsum ? Math.round(total / wsum) : 0;
  const blocked = hardGate(jd);
  if (blocked.length > 0) score = Math.min(score, 40);

  const mustGapCount = gapsOf(jd).filter(g => g.level === "必须").length;
  if (mustGapCount > 0) score = Math.max(0, score - Math.min(mustGapCount * 3, 15));
  return { scorable: wsum>0, dimensions: Object.values(detail).filter(x=>x!==null).length/2, total: score, dims: detail, blocked, mustGapCount };
}

function verdictOf(total, mustGapCount = 0) {

  if (mustGapCount >= 4) return { label: "四道硬伤，先别投", tone: "bad" };
  if (mustGapCount >= 2) return { label: "得先补两项", tone: "weak" };
  if (mustGapCount === 1) return { label: "补一项再投", tone: "ok" };

  if (total >= 85) return { label: "可以直接投", tone: "great" };
  if (total >= 70) return { label: "可以投", tone: "great" };
  if (total >= 55) return { label: "勉强够格", tone: "ok" };
  return { label: "不建议投", tone: "bad" };
}

function gapsOf(jd) {
  const out = [];
  for (const r of jd.reqs) {
    if(r.level==="参考")continue;
    const j = judgeReq(r);
    if (j.status === "pass") continue;
    if (r.keys && r.keys.length) {
      for (const k of j.missing) {
        out.push({
          dim: r.dim, level: r.level, text: r.text,
          key: k, have: `${k}：${LEVEL_NAME[skillLevel(k)]}`,
          need: `需达到「${LEVEL_NAME[r.threshold ?? 2]}」`,
          severity: j.status === "fail" ? 3 : 2
        });
      }
    } else if (r.hard) {
      out.push({
        dim: r.dim, level: r.level, text: r.text,
        key: "_hard", have: "不满足", need: r.fix || "需确认",
        severity: 4
      });
    }
  }

  const seen = new Set();
  const uniq = out.filter(g => {
    const k = g.key + "|" + g.level;
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
  uniq.sort((a, b) => b.severity - a.severity);
  return uniq;
}

function projectFor(key) {
  const hits = [];
  for (const p of _C.projects) {
    if (p.covers.includes(key)) hits.push(p.name);
  }
  return hits;
}

function fixFor(key){
 const tasks=typeof DAY_PLAN==='undefined'?null:DAY_PLAN[key];
 return {days:tasks?.at(-1)?.d||3,action:tasks?.[0]?.task||'按岗位要求完成一个可运行的小例子，写明使用方法和验证结果。'};
}

function globalGaps() {
  const counter = Object.create(null);
  for (const jd of (typeof allJds==='function'?allJds():_J)) {
    for (const g of gapsOf(jd)) {
      if (!counter[g.key]) counter[g.key] = { key: g.key, must: 0, bonus: 0, jds: [], severity: 0 };
      if (g.level === "必须") counter[g.key].must++;
      else counter[g.key].bonus++;
      counter[g.key].severity = Math.max(counter[g.key].severity, g.severity);
      if (!counter[g.key].jds.includes(jd.id)) counter[g.key].jds.push(jd.id);
    }
  }
  const arr = Object.values(counter);
  for (const a of arr) { a.fix = fixFor(a.key); a.priority = a.must * 10 + a.bonus * 3; }
  arr.sort((a,b)=>b.must-a.must||a.fix.days-b.fix.days||b.bonus-a.bonus);
  return arr;
}

if (typeof module !== 'undefined') {
  module.exports = { judgeReq, dimScore, scoreJd, verdictOf, gapsOf, projectFor, fixFor, globalGaps, hardGate, LEVEL_NAME, skillLevel };
}

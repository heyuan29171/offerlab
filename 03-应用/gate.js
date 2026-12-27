const DEGREE_RANK = { "不限": 0, "大专": 1, "本科": 2, "硕士": 3, "博士": 4 };
const DEGREE_PATTERNS = [
  { re: /博士/, rank: 4 },
  { re: /硕士|研究生/, rank: 3 },
  { re: /本科/, rank: 2 },
  { re: /大专|专科/, rank: 1 }
];

function parseDegree(text){
  const t = String(text || "");
  if(!t) return null;
  const requirement = t.split(/[，,；;。]/).find(s=>/大专|专科|本科|硕士|研究生|博士/.test(s)) || '';
  if(/不限学历|学历不限/.test(t) || /优先|更佳|加分/.test(requirement)) return null;
  let rank = 0;
  for(const p of DEGREE_PATTERNS){
    if(p.re.test(requirement)) rank = rank ? Math.min(rank,p.rank) : p.rank;
  }
  return rank === 0 ? null : rank;
}


function parseGrade(text){
  const t = String(text || "");
  if(!t) return null;

  if(/不限届|不限年级|非应届|任意年级|大一大二大三/.test(t)){
    return { any: true, years: [] };
  }

  const multi = t.match(/(20\d{2})\s*届?\s*[/、,，或和]\s*(20\d{2})\s*届/);
  if(multi){
    return { any: false, years: [parseInt(multi[1]), parseInt(multi[2])] };
  }

  const one = t.match(/(20\d{2})\s*届/);
  if(one) return { any: false, years: [parseInt(one[1])] };

  const after = t.match(/(20\d{2})\s*年\s*及?\s*以[后上]/);
  if(after) return { any: false, years: [], after: parseInt(after[1]) };
  return null;
}



function typeGate(jd){
  const gl = jd.graduateLimit || "";
  const allText = gl + " " + (jd.reqs || []).map(r => r.text).join(" ");
  const type = jd.type || "";
  const isInternPost = /实习/.test(type) || /实习/.test(jd.title || "");

  if(/不限届|不限年级|在校生均可|在读学生|大一大二|任意年级/.test(gl + " " + type)) return null;

  const short = gl.match(/(\d{2})\s*届/);
  const full = gl.match(/(20\d{2})\s*(届|年)?/);
  const year = short ? 2000 + parseInt(short[1]) : (full ? parseInt(full[1]) : null);

  if(year){
    if(/优先|加分|更佳/.test(gl))return null;

    if(/及以后|之后|以后/.test(gl) && PROFILE.grade >= year) return null;
    const years=parseGrade(gl)?.years || [];
    if(years.includes(PROFILE.grade)) return null;
    if(year !== PROFILE.grade){
      return { type: "届别", text: gl, why: "只招 " + year + " 届，你是 " + PROFILE.grade + " 届" };
    }

    return null;
  }


  if(isInternPost) return null;

  return null;
}


const REMOTE_STRONG = /远程办公|远程实习|线上实习|居家办公|居家实习|远程工作|支持远程|可远程|接受远程|远程为主|线上办公|线上协作|不需坐班|不用坐班|不用到岗|无需坐班|work from home|remote work/i;

function isReallyRemote(jd){

  const conditions=[jd.remoteNote,jd.title,...(jd.reqs||[]).map(r=>r.text)].join(' ');
  if(/不支持远程|不接受远程|不可远程|不能远程|不允许远程|原则上.{0,10}线下|可协商远程/.test(conditions))return false;
  if(jd.remote) return true;
  const text = [(jd.city||""), (jd.type||""), (jd.title||""), (jd.remoteNote||"")]
    .concat((jd.reqs||[]).map(r=>r.text)).join(" ");
  return REMOTE_STRONG.test(text.replace(/不(?:支持|可|接受)远程/g,""));
}


function checkHardGates(jd){
  const blocks = [];
  const myRank = DEGREE_RANK[PROFILE.degree] || 2;
  const reqs = jd.reqs || [];

  const tg = PROFILE.grade ? typeGate(jd) : null;
  if(tg) blocks.push(tg);

  const criteria = reqs.filter(r=>!/加分|优先|可选|参考/.test(r.level||'')&&!/优先|加分|更佳/.test(r.text||''));
  if(jd.graduateLimit && parseDegree(jd.graduateLimit)) criteria.push({text:jd.graduateLimit});
  criteria.forEach(r=>{
    const text = r.text || "";

    const dRank = parseDegree(text);
    if(PROFILE.degree && dRank !== null && dRank > myRank){
      blocks.push({ type: "学历", text, why: "要求" + Object.keys(DEGREE_RANK).find(k=>DEGREE_RANK[k]===dRank) + "，你是" + PROFILE.degree });
      return;
    }

    const g = parseGrade(text);
    if(PROFILE.grade && g && !g.any){
      if(g.after !== undefined){

        if(PROFILE.grade < g.after){
          blocks.push({ type: "届别", text, why: "要求 " + g.after + " 年及以后毕业，你是 " + PROFILE.grade + " 届" });
        }
      } else if(g.years.length){

        if(!g.years.includes(PROFILE.grade)){

          const isAfter = /及以后|之后|以后/.test(text);
          if(isAfter){
            const min = Math.min(...g.years);
            if(PROFILE.grade < min){
              blocks.push({ type: "届别", text, why: "要求 " + min + " 届及以后，你是 " + PROFILE.grade + " 届" });
            }
          } else {
            blocks.push({ type: "届别", text, why: "只招 " + g.years.join("/") + " 届，你是 " + PROFILE.grade + " 届" });
          }
        }
      }
    }
  });

  return { pass: blocks.length === 0, blocks:blocks.filter((b,i)=>blocks.findIndex(other=>other.why===b.why)===i) };
}


function parseDuration(jd){
  const raw = (jd.reqs || []).filter(r=>!/加分|优先|可选|参考/.test(r.level||"")&&!/优先|加分|更佳/.test(r.text||"")).map(r=>r.text).join(" ") + " " + (jd.pay||"") + " " + (jd.type||"");
  const text=raw.normalize('NFKC')
    .replace(/(?:十[一二]|[一二两三四五六七八九十])(?=个?月|天|周|至|到|[-~—])/g,s=>({"一":1,"二":2,"两":2,"三":3,"四":4,"五":5,"六":6,"七":7,"八":8,"九":9,"十":10,"十一":11,"十二":12})[s])
    .replace(/(\d+)\s*[-~—至到]\s*\d+\s*(?=个?月|天|周)/g,'$1');
  let daysPerWeek = null, months = null;
  const d = text.match(/每周[^\d]{0,4}(\d)\s*天|(\d)\s*天\s*\/\s*周/);
  if(d) daysPerWeek = parseInt(d[1] || d[2]);
  const m = text.match(/(?:至少|满|连续实习|实习\s*|为期)[^\d]{0,4}(\d+)\s*个?月|(\d+)\s*个月以[上]/);
  if(m) months = parseInt(m[1] || m[2]);
  const min=text.match(/(?:至少|连续|实习|不少于)\s*(\d{1,2})\s*(?:周|星期)/);
  return { daysPerWeek, months, weeks:min?Number(min[1]):0 };
}


function checkTiming(jd){
  const { daysPerWeek, months, weeks } = parseDuration(jd);
  if(weeks>PROFILE.windows[0].weeks)return {feasible:false,level:"bad",note:"要求至少 "+weeks+" 周，当前可实习 "+PROFILE.windows[0].weeks+" 周。"};
  if(weeks&&!months)return {feasible:true,level:"ok",note:"要求 "+weeks+" 周，可覆盖。每周出勤需另行核对。"};
  const isRemote = isReallyRemote(jd);

  if(isRemote && (!months||Math.ceil(months*4.3)<=PROFILE.windows[0].weeks)){

    return { feasible: true, level: "remote", note: "支持远程，具体工时需另行确认" };
  }


  const best = PROFILE.windows.reduce((a,b)=> (b.weeks > a.weeks ? b : a));
  const bestWeeks = best.weeks;

  if(!months){

    const note = daysPerWeek && daysPerWeek >= 1
      ? "每周 " + daysPerWeek + " 天，可考虑在" + best.name + "做（约 " + bestWeeks + " 周）"
      : "未注明连续实习时长，请确认到岗安排";
    return { feasible: true, level: "ok", note };
  }

  const needWeeks = Math.ceil(months * 4.3);

  if(needWeeks > bestWeeks){
    const gap = needWeeks - bestWeeks;

    return {feasible:false,level:'bad',note:'要求 '+months+' 个月，当前最多连续实习 '+bestWeeks+' 周。'};
  }
  return { feasible: true, level: "ok",
    note: "要求 " + months + " 个月，" + best.name + "（" + bestWeeks + " 周）能覆盖" };
}

function eligibility(jd){
  const gate = checkHardGates(jd);
  const now=new Date();
  const today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
  if(jd.pastCycle)return {ok:false,reason:'往届招聘',blocks:[{type:'招聘批次',why:'该岗位来自往届招聘公告'}],timing:{feasible:false,note:'请查看当届公告'}};
  if(jd.closed)return {ok:false,reason:'已下线',blocks:[{type:'招聘状态',why:'招聘方页面显示已下线'}],timing:{feasible:false,note:'不再推荐投递'}};
  if(jd.deadline && jd.deadline<today) return {ok:false,reason:'已截止',blocks:[{type:'截止日期',text:jd.deadline,why:'已于 '+jd.deadline+' 截止'}],timing:{note:'请查看招聘方最新信息',feasible:false}};
  if(!gate.pass)return {ok:false,reason:'硬门槛',blocks:gate.blocks,timing:{feasible:false,note:gate.blocks[0].why}};
  const timing=PROFILE.windows[0].weeks?checkTiming(jd):null;
  if(timing&&!timing.feasible)return {ok:false,reason:'时长不匹配',blocks:[],timing};
  if(!PROFILE.grade||!PROFILE.degree||!PROFILE.windows[0].weeks)return {ok:true,review:'待填写档案',reason:'',blocks:[],timing:{note:'请补全学历、毕业年份及可连续实习周数。',feasible:true}};
  const review=/校招|秋招|春招/.test(jd.type)&&! /\d{2}|不限/.test(jd.graduateLimit||"") ? "校招届别需确认" : /高年级|大三及以上|大三及大四|仅限大三/.test([jd.graduateLimit,...(jd.reqs||[]).map(q=>q.text)].join(" ")) ? "年级需确认" : timing.level==="tight" ? "时长需确认" : "";
  return { ok: true, reason: "", blocks: [], timing, review };
}

if (typeof module !== 'undefined') {
  module.exports = { PROFILE, isReallyRemote, parseDegree, parseGrade, checkHardGates, parseDuration, checkTiming, eligibility };
}
if (typeof window !== 'undefined') {
  window.PROFILE = PROFILE;
  window.isReallyRemote = isReallyRemote;
  window.parseDegree = parseDegree;
  window.parseGrade = parseGrade;
  window.checkHardGates = checkHardGates;
  window.parseDuration = parseDuration;
  window.checkTiming = checkTiming;
  window.eligibility = eligibility;
}

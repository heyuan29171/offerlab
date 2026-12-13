


function unlockAfter(key){
  const out = [];
  for(const jd of allJds()){
    const gate=eligibility(jd);
    if(!gate.ok||gate.review) continue;
    const gaps = gapsOf(jd);
    const mustGaps = gaps.filter(g=>g.level==='必须');
    if(!mustGaps.some(g=>g.key===key)) continue;

    const remain = mustGaps.filter(g=>g.key!==key);
    const s = scoreJd(jd);
    const newGaps = remain.map(g=>({key:g.key, fix:fixFor(g.key)}));
    const extraDays = newGaps.reduce((a,g)=>a+(g.fix?g.fix.days:0),0);
    out.push({ jd, remain: remain.map(g=>g.key), extraDays, before: s.total });
  }
  return out;
}

const DAY_PLAN=Object.fromEntries(SKILLS.map(key=>[key,[
 {d:1,task:'梳理 '+key+' 的岗位要求',detail:'从目标岗位选一个可验证的使用场景，列出输入、输出和约束。',deliver:'一份需求清单',check:'能解释为什么需要这项技术'},
 {d:2,task:'完成最小示例',detail:'独立实现主流程，记录关键选择和一次排错过程。',deliver:'可重复运行的示例',check:'从空目录按说明可复现'},
 {d:3,task:'验证和复盘',detail:'覆盖正常与异常输入，整理实际结果。',deliver:'测试记录和项目说明',check:'能回答边界条件与改进方案'}
]]));
DAY_PLAN['综合演练']=[{d:1,task:'综合演练',detail:'将练习串成一次完整演示。',deliver:'演示记录',check:'可以独立展示'}];
function buildPlan(weeks){
  weeks = weeks || 4;
  const totalDays = weeks * 7;
  const gs = globalGaps().filter(g=>DAY_PLAN[g.key] && g.key!=='综合演练');

  gs.sort((a,b)=>{
    const am = a.must>0 ? 1 : 0, bm = b.must>0 ? 1 : 0;
    if(am !== bm) return bm - am;
    return (b.must*10+b.bonus*3) - (a.must*10+a.bonus*3);
  });

  let day = 1;
  const blocks = [], overflow = [];
  for(const g of gs){
    const steps = DAY_PLAN[g.key];
    const span = steps[steps.length-1].d;
    if(day + span - 1 > totalDays){
      overflow.push({ key: g.key, must: g.must, bonus: g.bonus, span });
      continue;
    }
    blocks.push({
      key: g.key,
      must: g.must, bonus: g.bonus,
      start: day,
      end: day + span - 1,
      steps: steps.map(s=>({ ...s, absDay: day + s.d - 1 })),
      unlocks: unlockAfter(g.key)
    });
    day += span;
  }

  const rest = totalDays - (day - 1);
  const synth = DAY_PLAN['综合演练'];
  const synthSpan = synth[synth.length-1].d;
  let hasSynthesis = false;
  if(blocks.length >= 2 && rest >= synthSpan){
    blocks.push({
      key: '综合演练',
      must: 0, bonus: 0,
      start: day,
      end: day + synthSpan - 1,
      steps: synth.map(s=>({ ...s, absDay: day + s.d - 1 })),
      unlocks: [],
      synthesis: true
    });
    day += synthSpan;
    hasSynthesis = true;
  }

  return { blocks, overflow, used: day - 1, totalDays, rest: totalDays - (day-1), hasSynthesis };
}

window.unlockAfter = unlockAfter;
window.buildPlan = buildPlan;
window.DAY_PLAN = DAY_PLAN;

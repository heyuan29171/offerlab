// 五项自检：用 puppeteer 打开真实页面执行，比 vm 沙箱更贴近实际运行环境
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const EDGE = 'C://Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL = 'file:///' + path.join(__dirname, '..', '03-应用', 'index.html').replace(/\\/g, '/');

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: 'new', args: ['--no-sandbox'] });
  const pg = await b.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(URL, { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 500));

  const r = await pg.evaluate(() => {
    const out = { checks: [], stats: {} };
    // 1 技能等级合法性
    const bad = Object.entries(CANDIDATE.skills).filter(([k, v]) => !Number.isInteger(v) || v < 0 || v > 3);
    out.checks.push({ name: '技能等级必须是 0-3 整数', pass: bad.length === 0, detail: bad.length ? JSON.stringify(bad) : `${Object.keys(CANDIDATE.skills).length} 项全合法` });

    // 2 每条要求可判定
    let b2 = 0;
    const ALL = (typeof allJds === 'function') ? allJds() : JDS;
    ALL.forEach(j => j.reqs.forEach(r => {
      const x = judgeReq(r);
      if (!['pass', 'partial', 'fail'].includes(x.status)) b2++;
    }));
    out.checks.push({ name: '每条 JD 要求可判定', pass: b2 === 0, detail: `${ALL.reduce((a, j) => a + j.reqs.length, 0)} 条要求` });

    // 3 零技能未当证据
    const zero = Object.entries(CANDIDATE.skills).filter(([k, v]) => v === 0).map(([k]) => k);
    let b3 = [];
    CANDIDATE.projects.forEach(p => p.covers.forEach(c => { if (zero.includes(c)) b3.push(p.name + '→' + c); }));
    out.checks.push({ name: '零技能未混入项目证据', pass: b3.length === 0, detail: b3.length ? b3.join(', ') : '0 处' });

    // 4 分数区间
    let b4 = 0, scores = [];
    const ALL2 = (typeof allJds === 'function') ? allJds() : JDS;
    ALL2.forEach(j => { const s = scoreJd(j); scores.push(s.total); if (s.total < 0 || s.total > 100) b4++; });
    out.checks.push({ name: '匹配分在 0-100 区间', pass: b4 === 0, detail: scores.join(' / ') });

    // 5 培养计划不超窗
    let b5 = [];
    [2, 4, 8].forEach(w => {
      const res = buildPlan(w);
      if (res.used > res.totalDays) b5.push(w + '周 used超');
      if (res.blocks.some(bl => bl.end > res.totalDays)) b5.push(w + '周 block超');
    });
    out.checks.push({ name: '培养计划不超出周期窗口', pass: b5.length === 0, detail: b5.length ? b5.join(', ') : '2/4/8 周均正常' });

    // 统计
    out.stats = {
      jd: (typeof allJds === 'function' ? allJds().length : JDS.length),
      reqs: (typeof allJds === 'function' ? allJds() : JDS).reduce((a, j) => a + j.reqs.length, 0),
      must: (typeof allJds === 'function' ? allJds() : JDS).reduce((a, j) => a + j.reqs.filter(r => r.level === '必须').length, 0),
      skills: Object.keys(CANDIDATE.skills).length,
      projects: CANDIDATE.projects.length,
      gaps: globalGaps().length,
      mustGaps: globalGaps().filter(g => g.must > 0).length,
      avg: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    };
    return out;
  });

  // 6 页面导航全通
  const pages = ['home','goal','stock','align','gaps','resume','ledger','profile','about','search','import','plan'];
  const navFail = [];
  for (const p of pages) {
    try {
      await pg.evaluate(name=>{
        const b=document.querySelector(`.nav-item[data-page="${name}"]`)
          || document.querySelector(`.topnav .tn[data-page="${name}"]`);
        if(b) b.click();
      }, p);
      await new Promise(r => setTimeout(r, 200));
      const on = await pg.$eval(`#page-${p}`, el => el.classList.contains('on'));
      if (!on) navFail.push(p);
    } catch (e) { navFail.push(p + ':' + e.message.slice(0, 30)); }
  }
  r.checks.push({ name: '12 个页面导航可切换', pass: navFail.length === 0, detail: navFail.length ? navFail.join(', ') : '全部可切换' });

  await b.close();

  console.log('══════ 自检结果 ══════');
  r.checks.forEach((c, i) => console.log(`${c.pass ? '✓' : '✗'} ${i + 1}. ${c.name}  ——  ${c.detail}`));
  console.log('\n══════ 控制台 ══════');
  console.log(errs.length ? errs : '0 错误');
  const s = r.stats;
  console.log('\n══════ 数据 ══════');
  console.log(`${s.jd} 份 JD ｜ ${s.reqs} 条要求（${s.must} 必备）｜ ${s.skills} 项技能 ｜ ${s.projects} 个项目 ｜ ${s.gaps} 项缺口（${s.mustGaps} 必备）｜ 平均 ${s.avg} 分`);
  const allPass = r.checks.every(c => c.pass) && errs.length === 0;
  console.log('\n' + (allPass ? '全部通过' : '有失败项'));
  process.exit(allPass ? 0 : 1);
})();

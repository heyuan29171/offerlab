// OfferLab 逻辑审计：逐页统计内容量、空容器、交互可用性
const puppeteer = require('puppeteer-core');
const path = require('path');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL = 'file:///' + path.resolve('index.html').replace(/\\/g, '/');
const PAGES = ['home','goal','stock','align','gaps','plan','resume','ledger','search','import','profile','about'];

(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: 'new', args: ['--no-sandbox'] });
  const pg = await b.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });
  await pg.setViewport({ width: 1440, height: 960 });
  await pg.goto(URL, { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 1500));

  console.log('══════ 各页内容量 ══════');
  for (const p of PAGES) {
    await pg.evaluate(n=>{const b=document.querySelector(`.nav-item[data-page="${n}"]`)||document.querySelector(`.topnav .tn[data-page="${n}"]`);if(b)b.click();},p);
    await new Promise(r => setTimeout(r, 400));
    const info = await pg.evaluate(pp => {
      const el = document.getElementById('page-' + pp);
      if (!el) return { missing: true };
      const txt = el.innerText.replace(/\s+/g, ' ').trim();
      const empties = [...el.querySelectorAll('[id]')]
        .filter(n => {
          if (n.id === 'page-' + pp) return false;
          if (!n.id) return false;
          return n.children.length === 0 && !n.textContent.trim()
            && !['INPUT','SELECT','TEXTAREA','BUTTON','IMG'].includes(n.tagName);
        }).map(n => n.id);
      // 找出没有渲染出来的模板占位（含 ${ 说明 innerHTML 没执行）
      const rawTemplate = el.innerText.includes('${');
      return { len: txt.length, empties, rawTemplate };
    }, p);
    if (info.missing) { console.log(`${p.padEnd(9)} ✗ 页面不存在`); continue; }
    const flags = [];
    if (info.len < 80) flags.push('内容过少');
    if (info.empties.length) flags.push('空容器:' + info.empties.join(','));
    if (info.rawTemplate) flags.push('模板未渲染');
    console.log(`${p.padEnd(9)} ${String(info.len).padStart(5)} 字  ${flags.length ? '⚠ ' + flags.join(' | ') : '✓'}`);
  }

  console.log('\n══════ 交互测试 ══════');
  // 1 对齐页选 JD
  await pg.click('.nav-item[data-page="align"]');
  await new Promise(r => setTimeout(r, 300));
  const tabCount = await pg.$$eval('#jd-list2 .jd', n => n.length);
  await pg.click('#jd-list2 .jd:first-child');
  await new Promise(r => setTimeout(r, 500));
  const alignRows = await pg.$$eval('#al-body table tbody tr', n => n.length);
  console.log(`对齐页  JD 标签 ${tabCount} 个  选中后表格 ${alignRows} 行  ${alignRows > 5 ? '✓' : '⚠ 行数不足'}`);

  // 2 五个 JD 都能点开
  let clickFail = [];
  for (let i = 1; i <= tabCount; i++) {
    await pg.click(`#jd-list2 .jd:nth-child(${i})`);
    await new Promise(r => setTimeout(r, 350));
    const rows = await pg.$$eval('#al-body table tbody tr', n => n.length);
    const title = await pg.$eval('#al-title', n => n.textContent.trim());
    if (rows < 3 || !title) clickFail.push(`第${i}个(${title||'无标题'},${rows}行)`);
  }
  console.log(`五个 JD 逐个点开  ${clickFail.length ? '⚠ ' + clickFail.join(' / ') : '✓ 全部有内容'}`);

  // 3 补课表切周期
  await pg.click('.nav-item[data-page="plan"]');
  await new Promise(r => setTimeout(r, 300));
  const planRes = [];
  for (const w of ['2','4','8']) {
    await pg.select('#plan-weeks', w);
    await new Promise(r => setTimeout(r, 450));
    const rows = await pg.$$eval('#plan-detail table tbody tr', n => n.length);
    const sum = await pg.$eval('#plan-sum', n => n.textContent.trim());
    planRes.push(`${w}周:${rows}行`);
  }
  console.log(`补课表周期切换  ${planRes.join('  ')}  ${planRes.every(x=>parseInt(x.split(':')[1])>0) ? '✓' : '⚠'}`);

  // 4 搜 JD
  await pg.click('.nav-item[data-page="search"]');
  await new Promise(r => setTimeout(r, 300));
  await pg.type('#kw', '后端实习');
  await new Promise(r => setTimeout(r, 400));
  const sug = await pg.$$eval('#kw-suggest button', n => n.length);
  await pg.click('#btn-search');
  await new Promise(r => setTimeout(r, 600));
  const qPills = await pg.$$eval('#search-out .pill', n => n.length);
  console.log(`搜 JD  联想按钮 ${sug} 个  检索式 ${qPills} 组  ${sug>0&&qPills>0?'✓':'⚠'}`);

  // 5 复制指令
  await pg.evaluate(() => { navigator.clipboard.writeText = async () => {}; });
  const copyOk = await pg.evaluate(() => {
    const btn = document.getElementById('btn-copy-prompt');
    if (!btn) return 'no-btn';
    btn.click();
    return 'clicked';
  });
  await new Promise(r => setTimeout(r, 300));
  const copyText = await pg.$eval('#btn-copy-prompt', n => n.textContent.trim());
  console.log(`复制指令  按钮${copyOk}  反馈文案「${copyText}」  ${copyText==='已复制'?'✓':'⚠ 无反馈'}`);

  // 6 简历切换
  await pg.click('.nav-item[data-page="resume"]');
  await new Promise(r => setTimeout(r, 400));
  const resumeBtns = await pg.$$eval('#page-resume button', n => n.length);
  const resumePaper = await pg.$$eval('#page-resume .resume', n => n.length);
  console.log(`改简历  切换按钮 ${resumeBtns} 个  纸张 ${resumePaper} 张  ${resumePaper>0?'✓':'⚠'}`);

  // 7 台账导出
  await pg.click('.nav-item[data-page="ledger"]');
  await new Promise(r => setTimeout(r, 400));
  const ledgerRows = await pg.$$eval('#page-ledger table tbody tr', n => n.length);
  const hasExport = await pg.$$eval('#page-ledger button', n => n.some(x => /导出/.test(x.textContent)));
  console.log(`投递记录  表格 ${ledgerRows} 行  导出按钮 ${hasExport?'有':'无'}  ${ledgerRows>0&&hasExport?'✓':'⚠'}`);

  console.log('\n══════ 控制台 ══════');
  console.log(errs.length ? errs.slice(0, 8) : '无');

  await b.close();
})();

// 用本机 Edge 无头截图，逐个页面导出
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT = path.resolve(__dirname, '..');
const URL = 'file:///' + path.join(ROOT, '03-应用', 'index.html').replace(/\\/g, '/');
const OUT = path.join(ROOT, '04-产出', '截图');
fs.mkdirSync(OUT, { recursive: true });

const PAGES = [
  ['home', '01-总览'],
  ['align', '02-JD对齐'],
  ['gaps', '03-补齐清单'],
  ['resume', '04-简历改写'],
  ['ledger', '05-投递台账'],
  ['profile', '06-我的底牌'],
  ['about', '07-方法与边界'],
  ['search', '12-搜JD'],
  ['import', '13-截图导入'],
  ['plan', '14-培养计划'],
];

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none'],
    defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1.5 },
  });
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });

  await page.goto(URL, { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 700));

  for (const [name, file] of PAGES) {
    await page.click(`.nav-item[data-page="${name}"]`);
    await new Promise(r => setTimeout(r, 500));
    await page.screenshot({ path: path.join(OUT, file + '.png'), fullPage: true });
    console.log('  ✓', file);
  }

  // 对齐详情：点第一份 JD
  await page.click('.nav-item[data-page="align"]');
  await new Promise(r => setTimeout(r, 300));
  await page.click('#jd-list2 .jd:first-child');
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(OUT, '08-对齐详情.png'), fullPage: true });
  const rows = await page.$$eval('#al-body table tbody tr', els => els.length);
  console.log('  ✓ 08-对齐详情（' + rows + ' 行）');

  // 简历第 3 个方向
  await page.click('.nav-item[data-page="resume"]');
  await new Promise(r => setTimeout(r, 300));
  await page.click('#resume-tabs .btn:nth-child(3)');
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: path.join(OUT, '09-简历定制.png'), fullPage: true });
  console.log('  ✓ 09-简历定制');

  // 首屏单独一张（用于封面参考）
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await page.click('.nav-item[data-page="home"]');
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: path.join(OUT, '10-首屏.png'), fullPage: false });
  console.log('  ✓ 10-首屏');

  // 窄屏
  await page.setViewport({ width: 820, height: 900, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 400));
  await page.screenshot({ path: path.join(OUT, '11-窄屏.png'), fullPage: false });
  console.log('  ✓ 11-窄屏');

  await browser.close();
  console.log('\n控制台错误:', errs.length ? errs : '无');
})();

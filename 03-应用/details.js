function jobCities(j){
  return (j.cities?.length?j.cities:[j.city]).filter(c=>c&&!/远程|全国|不限|线上|居家|办公|省$/.test(c));
}
function jobLink(j){
  try{
    const url=new URL(j.url);
    if(!['https:','http:'].includes(url.protocol))return '';
    return '<a class="original-job" href="'+url.href.replace(/"/g,'%22')+'" target="_blank" rel="noopener noreferrer">招聘原文 ↗</a>';
  }catch{return '';}
}

const checkedRemote = {
  yscnhjqfluzg: {schedule:'至少 4 天',hours:'约 4–6 小时',mode:'全程远程',payNote:'200–300 元/天，正文说明需协商',question:'每天投入 4–6 小时，按整天、小时还是交付成果结算？',days:4,months:3,detail:'每天约 4–6 小时，日薪以沟通为准'},
  '1yrxwfuzozst': {schedule:'正文至少 3 天，平台标 5 天',mode:'在校可远程',question:'目前还在招吗？每周稳定 3 天、持续半年可以吗？',days:5,months:6,detail:'每周 3 天与 5 天的描述不一致'},
  '0x9ugc9iaftu': {mode:'远程',question:'每周 5 天是否需要固定在线？是否涉及跨时区协作？',days:5,months:3,detail:'需要对动漫有兴趣'},
  qpyl3v71i1ix: {schedule:'正文 3–4 天，平台标 4 天',mode:'居家轮班，自备电脑',hours:'8 小时，早班或晚班',question:'能根据课表排班吗？晚班最晚到 24 点，培训期间有报酬吗？',days:4,months:3,detail:'8 小时轮班，可能排到晚班'},
  rh8nacshdmjv: {mode:'远程，弹性工作',question:'按实际工作日还是按每份分析报告结算？',days:5,months:3,detail:'统计分析和报告撰写'},
  n3yi31zsm2ts: {mode:'标注可远程，需核实',question:'五个月内是否需要现场办公？可以用个人项目展示 Agent 开发经验吗？',days:5,months:5,detail:'要求实际开发过 Agent 和 RAG'}
};
function checkedInfo(j){
  return checkedRemote[j.url?.match(/inn_([a-z0-9]+)/)?.[1]];
}
function paidRemote(j){
  return !j.closed && (!j.deadline||j.deadline>=todayStr()) && isReallyRemote(j)
    && /实习/.test(j.type+' '+j.title) && !/必要时到客户现场|协商远程|现场实践|线下实践|远程.?线下灵活/.test(j.remoteNote||'')
    && !/(无薪|unpaid|面议|无偿|不提供工资|志愿者|25届)/i.test(j.pay)
    && /\d+.*(元|天|日|小时|月|k)/i.test(j.pay);
}
function leadRank(j){
  const info=checkedInfo(j);
  if(!info)return 0;

  return 100-info.days*10-info.months;
}
function jobNotes(j){
  const notes=[j.remoteNote,j.summary];
  const info=checkedInfo(j);
  if(info&&!j.closed)notes.unshift('12 月 13 日核对时可投 · 每周 '+info.days+' 天 · '+info.months+' 个月 · '+info.detail);
  if(j.closed)notes.unshift('原招聘页已下线，仅保留作岗位分析参考。');
  if(j.url?.includes('inn_rvyi7hm5nqfh'))notes.push('正文要求必要时到客户现场，薪酬与学历栏均有不同表述，请先核实。');
  if(!j.deadline)notes.push('未核实截止时间，请查看招聘原文确认是否仍接受投递。');
  return notes.filter(Boolean).map(n=>'<p class="source-note">'+esc(n)+'</p>').join('');
}
(() => {
  const dialog=document.createElement('dialog');
  dialog.id='job-modal';
  dialog.setAttribute('aria-labelledby','modal-title');
  document.body.append(dialog);
  function showJob(id){
    const r=window.RESULTS.find(x=>x.jd.id===id);
    if(!r)return;
    const j=r.jd;
    const info=[jobCities(j).join('、'),isReallyRemote(j)?'可远程':'',j.type,j.pay].filter(Boolean);
    dialog.innerHTML=`<div class="modal-head"><div>${esc(j.company)}</div><button type="button" aria-label="关闭详情" autofocus>×</button></div>
      <div class="modal-main"><h2 id="modal-title">${esc(j.title)}</h2>
        <p>${esc(info.join(' · '))}</p>
        <div class="rec-links">${jobLink(j)}<span>${esc(j.source)} · ${j.deadline?'截止 '+esc(j.deadline):'收录于 '+esc(j.collectedAt||'未知日期')}</span></div>
        ${jobNotes(j)}
        <h3>投递条件</h3>
        <p>${esc(r.gate.blocks[0]?.why||r.gate.review||'通过初筛')} · ${esc(r.gate.timing.note)}</p>
        ${j.graduateLimit?'<p>届别及学历　'+esc(j.graduateLimit)+'</p>':''}
        ${['必须','加分','参考'].map(level=>{
          const reqs=j.reqs.filter(q=>q.level===level);
          if(!reqs.length)return '';
          return '<h3>'+({必须:'岗位要求',加分:'优先条件',参考:'工作涉及（仅供参考）'})[level]+'</h3><ul>'+reqs.map(q=>'<li>'+esc(q.text)+'</li>').join('')+'</ul>';
        }).join('')}
        <p class="hint">根据招聘信息整理，具体要求和投递状态以原页面为准。</p>
      </div><div class="modal-foot"><button class="btn" data-action="compare">逐条对照</button><button class="btn pri" data-action="resume">按岗位改简历</button></div>`;
    dialog.querySelector('.modal-head button').onclick=()=>dialog.close();
    dialog.querySelector('[data-action=compare]').onclick=()=>{dialog.close();goPage('align');showAlign(id)};
    dialog.querySelector('[data-action=resume]').onclick=()=>{dialog.close();goPage('resume');switchResume(id)};
    dialog.showModal();dialog.scrollTop=0;
  }
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  document.addEventListener('click',e=>{
    const btn=e.target.closest('[data-details]');
    if(btn){showJob(btn.dataset.details);return}
    if(e.target.closest('a,button,input,select,textarea'))return;
    const row=e.target.closest('.rec-row');
    if(row)showJob(row.dataset.rid);
  });
  window.showJob=showJob;
})();
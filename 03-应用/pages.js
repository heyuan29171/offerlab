let resumePhoto = null;      // 照片 dataURL
let resumeJd = null;         // 当前版本 id
const drafts = vault.read("cvDrafts",{});


function findJd(jdId){
  const all = (typeof allJds === 'function') ? allJds() : JDS;
  return all.find(j => j.id === jdId) || JDS[0];
}


function strategyFor(){return {angle:mode==='demo'?'虚构演示，勿用于投递':'按岗位相关性排列项目'};}
function photoBlock(){
  return `<!--PHOTO_START--><div class="rs-photo ${resumePhoto ? "has" : "is-empty"}" title="点击上传或更换照片">${
    resumePhoto ? `<img src="${resumePhoto}" alt="证件照">` : `<span class="rs-photo-tip">点击上传照片</span>`
  }</div><!--PHOTO_END-->`;
}

function resumeRow(left, right){
  return `<div class="rs-row"><span>${left}</span><span class="rmeta">${right}</span></div>`;
}

function paperBody(id){
 const j=findJd(id), p=userProfile;
 const keys=new Set(j.reqs.flatMap(q=>q.keys||[]).map(normKey));
 const rank=x=>x.covers.filter(k=>keys.has(normKey(k))).length;
 const projects=CANDIDATE.projects.slice().sort((a,b)=>rank(b)-rank(a));
 const skills=Object.keys(p.skills).filter(k=>p.skills[k]>0).sort((a,b)=>Number(keys.has(b))-Number(keys.has(a))||p.skills[b]-p.skills[a]);
 const line=(items)=>items.filter(Boolean).map(esc).join(' · ');
 return '<div class="rs-head"><div class="rs-head-l"><h1>'+esc(p.name||'姓名待填写')+'</h1><p>'+line([p.phone,p.email,p.website])+'</p><p>'+line([p.school,p.major,p.degree,p.grade?p.grade+' 届':''])+'</p></div>'+photoBlock()+'</div>'+
 '<div contenteditable="plaintext-only" class="cv-content">'+
 '<h2>求职意向</h2><p>'+esc(j.title)+'</p>'+
 (p.summary?'<h2>个人简介</h2><p>'+esc(p.summary)+'</p>':'')+
 (skills.length?'<h2>技能</h2><p>'+line(skills.map(k=>k+'（'+LEVEL_NAME[p.skills[k]]+'）'))+'</p>':'')+
 (projects.length?'<h2>项目经历</h2>'+projects.slice(0,4).map(x=>'<h3>'+line([x.name,x.role,x.time])+'</h3><p>'+line(x.stack)+'</p>'+x.highlights.map(t=>'<p>• '+esc(t)+'</p>').join('')).join(''):'')+
 (p.awards?'<h2>竞赛与荣誉</h2><p>'+esc(p.awards)+'</p>':'')+'</div>';
}
function renderResume(jdId){
  const jd = findJd(jdId);
  if(!jd) return '<div class="empty">该方向暂无简历数据</div>';
  const st = strategyFor(jdId);
  const r = (window.RESULTS || []).find(x=>x.jd.id === jdId);

  const inner = paperBody(jdId);
  return `<div class="rs-wrap">
    <div class="rs-bar no-print">
      <div class="rs-bar-l">
        <b>${esc([jd.company,jd.title].filter(Boolean).join(" · "))}</b>
        <span class="rs-badge">匹配 ${r ? r.total : "—"} 分</span>
        <span class="rs-dim">${esc(st.angle || "")}</span>
      </div>
      <div class="rs-bar-r">
        <button class="btn sm" id="draft-library">草稿版本与对比</button>
        <button class="btn sm pri" data-act="record">记录投递版本</button>
        <button class="btn sm" data-act="history">历史版本</button>
        <button class="btn sm" data-act="print">打印 / 存 PDF</button>
        <button class="btn sm" data-act="reset">重置草稿</button>
        <button class="btn sm" data-act="reset-all">清空全部草稿</button>
      </div>
    </div>
    <div class="no-print cv-state"><span id="draft-state" role="status"></span><span id="sent-count"></span></div>
    <input class="rs-file no-print" hidden type="file" accept="image/png,image/jpeg,image/webp">
    <div class="resume" id="resume-paper"  spellcheck="false">${inner}</div>
    <p class="hint no-print">正文按岗位自动保存，页眉跟随个人档案。历史版本保留记录时的文字，照片仅用于本次打印。</p>
  </div>`;
}

let versions=vault.read('sentCopies',[]);
const localTime=ms=>new Date(ms).toLocaleString('zh-CN',{hour12:false});
function cvBlocks(node){
 const allowed=['H2','H3','P','DIV','BR'];
 return [...node.childNodes].map(n=>[allowed.includes(n.nodeName)?n.nodeName:'SPAN',n.nodeName==='BR'?'':(n.innerText??n.textContent??'')]);
}
function showBlocks(node,blocks){
 node.replaceChildren(...blocks.map(([tag,text])=>{
  const e=document.createElement(['H2','H3','P','DIV','BR'].includes(tag)?tag:'span');
  e.textContent=text;return e;
 }));
}
function updateDraftMenu(){
 const menu=document.getElementById('cv-recent');if(!menu)return;
 const recent=window.RESULTS.filter(r=>drafts[r.jd.id]).sort((a,b)=>drafts[b.jd.id].at-drafts[a.jd.id].at);
 menu.style.display=recent.length?'flex':'none';menu.replaceChildren();
 if(!recent.length)return;
 const sel=document.createElement('select');sel.setAttribute('aria-label','最近编辑的草稿');sel.className='rs-pick-sel';
 sel.add(new Option('最近编辑 · '+recent.length+' 份草稿',''));
 for(const {jd:j} of recent)sel.add(new Option(j.company+' · '+j.title+' · '+localTime(drafts[j.id].at),j.id));
 sel.onchange=()=>{if(sel.value)switchResume(sel.value)};
 menu.append(sel);
}
function applyDraft(){
 updateDraftMenu();
 const body=$('#resume-paper .cv-content');if(!body)return;
 const state=$('#draft-state'),version=drafts[resumeJd];
 if(version)showBlocks(body,version.blocks);
 if(window.setupCvDesign)setupCvDesign();
 state.textContent=!persistent?'浏览器未开放存储，草稿仅本页可用':version?'已保存草稿 · '+localTime(version.at):'根据当前档案生成 · 编辑后自动保存';
 $('#sent-count').textContent=versions.filter(x=>x.id===resumeJd).length+' 个投递版本';
 body.oninput=()=>{body.dataset.changed='1';saveResumeEdit()};
}
function saveResumeEdit(){
 const body=$('#resume-paper .cv-content');
 if(!body?.dataset.changed||!resumeJd)return;
 drafts[resumeJd]={blocks:cvBlocks(body),at:Date.now()};
 try{
  vault.write('cvDrafts',drafts);delete body.dataset.changed;updateDraftMenu();
  $('#draft-state').textContent=persistent?'已保存草稿 · '+localTime(drafts[resumeJd].at):'草稿仅本页可用';
 }catch{$('#draft-state').textContent='本机空间不足，草稿未保存。请先打印留存。'}
}
function updateArchiveCount(){
 const btn=$('#cv-archive');if(btn)btn.textContent='投递版本 · '+versions.length;
}
const cvDialog=document.createElement('dialog');
cvDialog.id='cv-dialog';cvDialog.className='no-print';cvDialog.setAttribute('aria-labelledby','cv-title');
document.body.append(cvDialog);
function cvModal(title,html){
 cvDialog.innerHTML='<header><h3 id="cv-title">'+esc(title)+'</h3><button type="button" class="btn sm" id="cv-close">关闭</button></header><div class="cv-pane">'+html+'</div>';
 $('#cv-close').onclick=()=>cvDialog.close();
 if(!cvDialog.open)cvDialog.showModal();cvDialog.scrollTop=0;
}
function currentCopy(){
 const j=findJd(resumeJd),head=$('#resume-paper .rs-head-l'),body=$('#resume-paper .cv-content');
 if(!head||!body||!j||j.id!==resumeJd)return;
 return {id:j.id,company:j.company,title:j.title,source:j.url,meta:[j.city,j.type,j.pay,j.deadline&&j.deadline+' 截止'].filter(Boolean).join(' · '),
 reqs:j.reqs.map(q=>[q.level,q.text].filter(Boolean).join(' · ')),head:[...head.children].map(n=>n.textContent).filter(Boolean),blocks:cvBlocks(body)};
}
function copyText(v){return [...v.head,...v.blocks.map(b=>b[1])].join('\n')}
function copyCard(v){
 return '<div class="cv-doc">'+v.head.map((t,i)=>i?'<p>'+esc(t)+'</p>':'<h2>'+esc(t)+'</h2>').join('')+v.blocks.map(([tag,t])=>['H2','H3'].includes(tag)?'<h4>'+esc(t)+'</h4>':'<p>'+esc(t)+'</p>').join('')+'</div>';
}
function jobAtTime(v){
 return '<div class="cv-job"><b>'+esc(v.company)+' · '+esc(v.title)+'</b><p>'+esc(v.meta)+'</p></div><details><summary>当时的岗位要求 · '+v.reqs.length+' 条</summary>'+v.reqs.map(t=>'<p>'+esc(t)+'</p>').join('')+(/^https?:\/\//i.test(v.source)?'<a href="'+esc(v.source)+'" target="_blank" rel="noopener noreferrer">打开招聘原文 ↗</a>':'')+'</details>';
}
function openRecord(){
 saveResumeEdit();
 const v=currentCopy();if(!v)return;
 const prev=versions.find(x=>x.id===v.id);
 const warnings=[];
 if(!persistent)warnings.push('此窗口无法持久保存，请使用允许本地存储的浏览器。');
 if(mode==='demo')warnings.push('演示空间仅用于模拟记录，请勿填写真实信息。');
 if(!userProfile.name||!(userProfile.phone||userProfile.email))warnings.push('请检查姓名和联系方式是否完整。');
 if(v.blocks.every(b=>!b[1].trim()))warnings.push('简历正文为空。');
 if(prev)warnings.push('上次记录于 '+localTime(prev.at)+(copyText(prev)===copyText(v)?'，简历文字与上次相同。':'，本次将保留两个版本。'));
 cvModal('记录已投递的简历',jobAtTime(v)+'<p>仅在本机留存本次简历文字和岗位要求，不保存照片，不会向招聘方发送任何内容。</p>'+
 warnings.map(x=>'<p class="cv-warn">'+esc(x)+'</p>').join('')+
 '<label>版本备注<input id="cv-label" maxlength="60" placeholder="例如，官网初投、面试前补发"></label><details open><summary>核对简历正文</summary>'+copyCard(v)+'</details><footer><button class="btn pri" id="cv-confirm">确认记录'+(mode==='demo'?'模拟投递':'已投递')+'</button><output></output></footer>');
 $('#cv-confirm').disabled=!persistent||v.blocks.every(b=>!b[1].trim());
 $('#cv-confirm').onclick=()=>{
  const item=progress[v.id]||{},stage=!item.stage||item.stage==='待投递'?'已投递':item.stage;
  v.label=$('#cv-label').value.trim();v.at=Date.now();
  const next=[v,...versions],nextProgress={...progress,[v.id]:{...item,stage,note:item.note||'',time:v.at}};
  try{
   vault.write('sentCopies',next);
   try{vault.write('offerlab.progress',nextProgress)}catch(err){vault.write('sentCopies',versions);throw err}
  }catch{cvDialog.querySelector('output').textContent='保存失败，请检查本机存储空间。';return}
  versions=next;progress=nextProgress;
  buildLedgerUI();$('#sent-count').textContent=versions.filter(x=>x.id===v.id).length+' 个投递版本';
  openHistory(v.id);
 };
}
function cvDiff(old,now){
 function subtract(a,b){
  const rest=b.slice();
  return a.filter(line=>{const i=rest.indexOf(line);if(i<0)return true;rest.splice(i,1);return false});
 }
 const lines=v=>copyText(v).split('\n').map(t=>t.trim()).filter(Boolean);
 const a=lines(old),b=lines(now),minus=subtract(a,b),plus=subtract(b,a);
 return '<div class="cv-diff">'+(minus.length+plus.length?minus.map(t=>'<p class="cv-warn">− '+esc(t)+'</p>').join('')+plus.map(t=>'<p class="cv-new">＋ '+esc(t)+'</p>').join(''):'<p>没有增删文字，忽略行序和排版。</p>')+'</div>';
}
function openHistory(id){
 const items=versions.filter(x=>!id||x.id===id);
 const exists=k=>window.RESULTS.some(r=>r.jd.id===k);
 cvModal('投递版本 · '+items.length,(id?'<button id="cv-all" class="btn sm">全部版本</button>':'')+
 (items.length?'<p>按记录时间倒序排列。仅保存在当前空间，更新档案不会改动历史。</p>':'<p>还没有留存版本。打开简历编辑，确认已经投递的内容后，点击「记录投递版本」。仅修改投递状态不会自动生成历史简历。</p>')+
 (id&&exists(id)?'<button class="btn sm" id="cv-edit">打开此岗位草稿</button>':'')+
 items.map((v,i)=>'<button class="cv-row" data-copy="'+i+'"><b>'+esc(v.company)+' · '+esc(v.title)+'</b><small>'+esc(v.label||'投递留档')+' · '+localTime(v.at)+'　查看 →</small></button>').join(''));
 if(id)$('#cv-all').onclick=()=>openHistory();
 if($('#cv-edit'))$('#cv-edit').onclick=()=>{cvDialog.close();goPage('resume');switchResume(id)};
 cvDialog.querySelectorAll('[data-copy]').forEach(btn=>btn.onclick=()=>{
  const v=items[Number(btn.dataset.copy)],live=exists(v.id),other=versions.filter(x=>x.id===v.id&&x!==v);
  let now;
  if(live){
   const tmp=document.createElement('div');tmp.innerHTML=paperBody(v.id);
   now={head:[...tmp.querySelector('.rs-head-l').children].map(n=>n.textContent).filter(Boolean),blocks:drafts[v.id]?.blocks||cvBlocks(tmp.querySelector('.cv-content'))};
  }
  cvModal(v.label||'投递留档','<button class="btn sm" id="cv-back">← 返回列表</button>　'+localTime(v.at)+jobAtTime(v)+
   (live||other.length?'<details><summary>对比简历文字</summary><p>减号表示仅此版本有，加号表示对方版本新增。</p><select id="cv-against">'+(live?'<option value="now">当前草稿</option>':'')+other.map((x,k)=>'<option value="'+k+'">'+esc(x.label||'历史版本')+' · '+localTime(x.at)+'</option>').join('')+'</select><div id="cv-diff"></div></details>':'')+
   copyCard(v)+'<footer>'+(live?'<button class="btn" id="cv-reuse">用此正文继续编辑</button>':'<span>原岗位已移出当前岗位库，仍可查看历史。</span>')+'<button class="btn" id="cv-remove">删除此版本</button><output></output></footer>');
  $('#cv-back').onclick=()=>openHistory(id);
  const sel=$('#cv-against');
  if(sel){sel.onchange=()=>$('#cv-diff').innerHTML=cvDiff(v,sel.value==='now'?now:other[Number(sel.value)]);sel.onchange()}
  if(live)$('#cv-reuse').onclick=()=>{
   if(!confirm('替换此岗位的当前草稿正文？页眉沿用最新个人档案，投递留档不变。'))return;
   cvDialog.close();goPage('resume');switchResume(v.id);const body=$('#resume-paper .cv-content');showBlocks(body,v.blocks);body.dispatchEvent(new Event('input'));body.focus();
  };
  $('#cv-remove').onclick=()=>{
   if(!confirm('永久删除这份简历和岗位要求的留档？投递状态与草稿会保留。'))return;
   const next=versions.filter(x=>x!==v);
   try{vault.write('sentCopies',next)}catch{cvDialog.querySelector('output').textContent='删除失败';return}
   versions=next;buildLedgerUI();if($('#sent-count'))$('#sent-count').textContent=versions.filter(x=>x.id===resumeJd).length+' 个投递版本';openHistory(id);
  };
 });
}
document.getElementById('cv-archive').onclick=()=>openHistory();
document.addEventListener('click',e=>{const b=e.target.closest('[data-cvlog]');if(b)openHistory(b.dataset.cvlog)});

function switchResume(jdId){
  if(resumeJd) saveResumeEdit();
  resumeJd = jdId;
  const picker = document.getElementById('resume-select');
  if(picker) picker.value = jdId || '';
  const out = $("#resume-out");
  if(out){out.innerHTML = renderResume(jdId);applyDraft()}
  $$("#resume-tabs .btn").forEach(b=>b.classList.toggle("pri", b.dataset.rid === jdId));
}

function loadResumePhoto(file){
  if(!file || !['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024) return;
  const reader = new FileReader();
  reader.onload = ()=>{
    resumePhoto = reader.result;
    const box = document.querySelector("#resume-out .rs-photo");
    if(box){
      box.classList.remove("is-empty");
      box.classList.add("has");
      box.innerHTML = `<img src="${resumePhoto}" alt="证件照">`;
    }
  };
  reader.readAsDataURL(file);
}

function bindResumeEvents(){
  if(window.__resumeBound) return;
  window.__resumeBound = true;

  document.addEventListener("click", e=>{
    const tab = e.target.closest("#resume-tabs [data-rid]");
    if(tab){ switchResume(tab.dataset.rid); return; }

    const photo = e.target.closest("#resume-out .rs-photo");
    if(photo){
      const input = document.querySelector("#resume-out .rs-file");
      if(input) input.click();
      return;
    }

    const act = e.target.closest("#resume-out [data-act]");
    if(!act) return;
    const out = $("#resume-out");
    if(act.dataset.act === "print"){
      saveResumeEdit();
      window.print();
    } else if(act.dataset.act==='record') openRecord();
    else if(act.dataset.act==='history') openHistory(resumeJd);
    else if(['reset','reset-all'].includes(act.dataset.act)){
      const all=act.dataset.act==='reset-all';
      if(!confirm((all?'清空所有岗位的简历草稿？':'从最新档案重新生成此岗位草稿？')+'已记录的历史版本不变。'))return;
      const next=all?{}:{...drafts};delete next[resumeJd];
      try{vault.write('cvDrafts',next)}catch{alert('重置失败');return}
      if(all){Object.keys(drafts).forEach(k=>delete drafts[k]);resumePhoto=null}
      delete drafts[resumeJd];
      out.innerHTML=renderResume(resumeJd);applyDraft();
    }
  });

  document.addEventListener("change", e=>{
    const f = e.target.closest ? e.target.closest("#resume-out .rs-file") : null;
    if(f && f.files && f.files[0]) loadResumePhoto(f.files[0]);
  });
}

function buildResumeUI(){
  const tabs = $("#resume-tabs");
  if(!tabs) return;
  if(!window.RESULTS.length){resumeJd=null;$('#resume-out').replaceChildren();tabs.innerHTML='<button class="btn" onclick="goPage(\'import\')">先导入目标岗位</button>';return;}


  const all = (typeof allJds === "function") ? allJds() : JDS;
  const rows = (window.RESULTS || []).slice().sort((a,b)=>b.total-a.total);
  const topIds = rows.slice().sort((a,b)=>Number(b.gate.ok)-Number(a.gate.ok)||Number(!!a.gate.review)-Number(!!b.gate.review)||b.total-a.total).slice(0,3).map(r=>r.jd.id);

  const selHtml = `<div class="rs-pick">
    <label class="rs-pick-k">选岗位</label>
    <select id="resume-select" aria-label="目标岗位" class="rs-pick-sel"></select>
  </div><div class="rs-pick" id="cv-recent"></div>`;

  tabs.innerHTML = selHtml + topIds.map(id=>{
    const jd = all.find(j=>j.id===id);
    const r = rows.find(x=>x.jd.id===id);
    if(!jd) return "";
    const label = (jd.company||'').slice(0,9)+' · '+jd.title.replace(/（/g, " · ").replace(/）/g, "").slice(0, 16);
    return `<button class="btn sm" data-rid="${jd.id}">${esc(label)}<span class="rs-tabscore">${r ? r.total : "—"}</span></button>`;
  }).join("");

  const sel = document.getElementById("resume-select");
  if(sel){
    sel.innerHTML = rows.map(r=>{
      const j = r.jd;
      return `<option value="${j.id}">${r.total} 分 · ${esc(j.company||"")} · ${esc(j.title.slice(0,22))}</option>`;
    }).join("");
    sel.addEventListener("change", ()=>switchResume(sel.value));
  }

  const recent=rows.filter(r=>drafts[r.jd.id]).sort((a,b)=>drafts[b.jd.id].at-drafts[a.jd.id].at);
  const selected=rows.some(r=>r.jd.id===resumeJd)?resumeJd:recent[0]?.jd.id||topIds[0];
  resumeJd=null;
  switchResume(selected);
  bindResumeEvents();
}

const progressSteps=['待投递','已投递','笔试','面试','收到 Offer','未通过','已撤回'];
let progress={};
try{progress=JSON.parse(vault.getItem('offerlab.progress')||'{}')||{}}catch{}
function ledgerRows(){
  const mode=$('#progress-filter').value;
  const word=$('#progress-query').value.trim().toLowerCase();
  return window.RESULTS.filter(r=>{
    const id=r.jd.id, tracked=offerPlan.has(id)||progress[id];
    if(mode!=='全部岗位'&&!tracked)return false;
    if(progressSteps.includes(mode)&&mode!==(progress[id]?.stage||'待投递'))return false;
    return [r.jd.company,r.jd.title,progress[id]?.note].join(' ').toLowerCase().includes(word);
  }).sort((a,b)=>(progress[b.jd.id]?.time||0)-(progress[a.jd.id]?.time||0)||b.total-a.total);
}
function progressSummary(){
  const tracked=window.RESULTS.filter(x=>offerPlan.has(x.jd.id)||progress[x.jd.id]);
  $('#ledger-plan').textContent=progressSteps.map(stage=>stage+' '+tracked.filter(x=>(progress[x.jd.id]?.stage||'待投递')===stage).length).join('　 · 　');
}
function saveProgress(id,stage,note){
  progress[id]={...progress[id],stage,note,time:Date.now()};
  try{vault.setItem('offerlab.progress',JSON.stringify(progress))}
  catch{$('#progress-total').textContent='未能保存，记录仅在本页有效'}
  progressSummary();
}
function buildLedgerUI(){
  const mode=$('#progress-filter'),body=$('#ledger-body');
  if(!mode.options.length){
    for(const label of ['我的记录',...progressSteps,'全部岗位'])mode.add(new Option(label,label));
    mode.onchange=buildLedgerUI;
    $('#progress-query').oninput=buildLedgerUI;
    window.addEventListener('planchange',buildLedgerUI);
    window.addEventListener('offerpage',e=>{if(e.detail==='ledger')buildLedgerUI()});
  }
  updateArchiveCount();
  const rows=ledgerRows();
  $('#progress-total').textContent=rows.length+' 份';
  progressSummary();
  let visible=0;
  function more(){
    const page=rows.slice(visible,visible+40);
    body.insertAdjacentHTML('beforeend',page.map(r=>{
      const j=r.jd, record=progress[j.id];
      return `<tr data-record="${j.id}"><td><button class="job-text" data-details="${j.id}"><b>${esc(j.company)}</b><br>${esc(j.title)}</button><br>${jobLink(j)} <button class="job-text" data-cvlog="${esc(j.id)}">${versions.some(v=>v.id===j.id)?'查看投递版本':'关联简历'}</button></td>
        <td>${r.total}<br><small>${esc(r.verdict.label)}</small></td>
        <td><select aria-label="投递状态">${progressSteps.map(v=>'<option'+(v===record?.stage?' selected':'')+'>'+v+'</option>').join('')}</select></td>
        <td><textarea aria-label="跟进备注" rows="2" placeholder="联系人、面试时间等">${esc(record?.note||'')}</textarea></td>
        <td class="updated"><button class="job-text" data-follow="${esc(j.id)}">${record?.when?esc(record.when.replace('T',' ')):'安排跟进'}</button><br><small>${record?new Date(record.time).toLocaleDateString('zh-CN'):'—'}</small></td></tr>`;
    }).join(''));
    visible+=page.length;
    if(visible<rows.length){
      body.insertAdjacentHTML('beforeend','<tr><td colspan="5"><button class="btn">加载更多</button></td></tr>');
      const tail=body.lastElementChild;
      tail.querySelector('button').onclick=()=>{tail.remove();more()};
    }
  }
  body.innerHTML=rows.length?'':'<tr><td colspan="5">暂无记录。在岗位详情中加入计划，或切到「全部岗位」直接记录进度。</td></tr>';
  more();
  if(window.paintTracking)paintTracking(rows);
  body.oninput=e=>{
    const tr=e.target.closest('[data-record]');
    if(!tr)return;
    const id=tr.dataset.record;
    saveProgress(id,tr.querySelector('select').value,tr.querySelector('textarea').value);
    tr.querySelector('.updated small').textContent=new Date().toLocaleDateString('zh-CN');
    if(e.target.matches('select'))buildLedgerUI();
  };
}
function exportCSV(){
  const rows=ledgerRows();
  const lines=[['公司','岗位','城市','报酬','匹配分','判定','状态','备注','下次跟进','事项','最近更新','原文']];
  for(const r of rows){
    const j=r.jd, item=progress[j.id];
    lines.push([j.company,j.title,j.city,j.pay,r.total,r.verdict.label,item?.stage||'待投递',item?.note||'',item?.when||'',item?.task||'',item?new Date(item.time).toLocaleDateString('zh-CN'):'',j.url]);
  }
  const quote=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';
  const data='\ufeff'+lines.map(row=>row.map(quote).join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));
  a.download='OfferLab-投递记录.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
window.buildResumeUI = buildResumeUI;
window.buildLedgerUI = buildLedgerUI;
window.exportCSV = exportCSV;

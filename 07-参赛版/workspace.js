(()=>{
 const el=id=>document.getElementById(id),h=cleanHTML;
 const table=el('ledger'),bar=document.createElement('div'),view=document.createElement('div');
 bar.className='flow-bar';
 bar.innerHTML=['列表','看板','日历','待跟进'].map((x,i)=>'<button data-flow="'+i+'">'+x+'</button>').join('')+'<small></small>';
 el('progress-tools').before(bar);
 table.before(view);
 const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 let selected=dateKey(new Date()),month=selected.slice(0,7),tab=Number(vault.getItem('flowView')||0);
 function storeRecord(id,item){
  const next={...progress,[id]:{...progress[id],...item,time:Date.now()}};
  try{vault.write('offerlab.progress',next)}catch{alert('保存失败，请检查浏览器存储空间');return false}
  progress=next;buildLedgerUI();return true;
 }
 const stage=id=>progress[id]?.stage||'待投递';
 function eventTitle(j,it){return (it.task||'跟进')+' · '+j.company+' · '+j.title}
 function calendarFile(j,it){
  const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const escIcs=v=>String(v).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,c=>'\\'+c);
  const d=new Date(it.when);
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//OfferLab//Application//ZH','BEGIN:VEVENT','UID:'+encodeURIComponent(j.id)+'-'+d.getTime()+'@offerlab.local','DTSTAMP:'+stamp(new Date()),'DTSTART:'+stamp(d),'DTEND:'+stamp(new Date(+d+3600000)),'SUMMARY:'+escIcs(eventTitle(j,it)),'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:OfferLab','END:VALARM','END:VEVENT','END:VCALENDAR',''];
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}));link.download='OfferLab-跟进.ics';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);
 }
 function edit(id){
  const j=window.RESULTS.find(x=>x.jd.id===id)?.jd;if(!j)return;
  const it=progress[id]||{};
  cvModal('安排跟进','<div class="cv-job"><b>'+h(j.company)+' · '+h(j.title)+'</b></div><form class="flow-track"><label>事项<input name="task" maxlength="80" placeholder="例如，技术一面、联系招聘方" value="'+h(it.task||'')+'"></label><label>下次跟进 · 本地时间<input name="when" type="datetime-local" value="'+h(it.when||'')+'"></label><label>备注<textarea name="note" rows="3" placeholder="联系人、会议链接、需要准备的内容">'+h(it.note||'')+'</textarea></label><small>每个岗位保留下一次安排。导入系统日历后由日历提醒，默认时长 1 小时，提前 30 分钟提醒。备注不写入日历。</small><footer>'+(it.when?'<button type="button" class="btn" id="flow-done">完成跟进</button>':'')+'<button class="btn" value="ics">保存并导出日历</button><button class="btn pri">保存</button><output></output></footer></form>');
  const form=cvDialog.querySelector('form');
  form.onsubmit=e=>{
   e.preventDefault();const fields=Object.fromEntries(new FormData(form)),ics=e.submitter?.value==='ics';
   if(!fields.when&&(ics||fields.task.trim())){form.querySelector('output').textContent='请填写跟进时间。';return}
   if(storeRecord(id,{...fields,stage:stage(id)})){if(ics)calendarFile(j,fields);cvDialog.close()}
  };
  if(el('flow-done'))el('flow-done').onclick=()=>{
   const note=[form.elements.note.value,'已完成 · '+it.when.replace('T',' ')+' '+(it.task||'跟进')].filter(Boolean).join('\n');
   if(storeRecord(id,{task:'',when:'',note}))cvDialog.close();
  };
 }
 function card(r){
  const j=r.jd,id=h(j.id),rec=progress[j.id]||{},late=rec.when&&new Date(rec.when)<new Date();
  return `<article class="flow-item" draggable="true" data-track="${id}"><b>${h(j.company)}</b><strong>${h(j.title)}</strong>
  <p>${h([j.city,j.pay].filter(Boolean).join(' · '))}</p>
  ${rec.note?'<p>'+h(rec.note.slice(0,90))+'</p>':''}
  <button data-follow="${id}" class="flow-event ${late?'late':''}">${rec.when?h((late?'已逾期 · ':'')+(rec.task||'跟进')+' '+rec.when.replace('T',' ')):'＋ 安排跟进'}</button>
  <div class="flow-actions"><select aria-label="更改投递状态">${progressSteps.map(x=>'<option '+(x===stage(j.id)?'selected':'')+'>'+x+'</option>').join('')}</select>
  <button data-details="${id}">岗位</button><button data-cvlog="${id}">简历</button></div></article>`;
 }
 window.paintTracking=rows=>{
  const scheduled=rows.filter(r=>progress[r.jd.id]?.when).sort((a,b)=>progress[a.jd.id].when.localeCompare(progress[b.jd.id].when));
  const overdue=scheduled.filter(x=>new Date(progress[x.jd.id].when)<new Date()).length;
  bar.querySelector('small').textContent=scheduled.length+' 项跟进 · '+overdue+' 项逾期';
  for(const btn of bar.querySelectorAll('button'))btn.setAttribute('aria-pressed',Number(btn.dataset.flow)===tab);
  table.hidden=tab!==0;view.hidden=tab===0;
  if(!tab)return;
  const scroll=view.querySelector('.flow-rail')?.scrollLeft||0;
  if(tab===1){
   const colors=['#8794aa','#4665dc','#ba7c29','#8152c8','#1c916d','#b45150','#838b9f'];
   view.innerHTML='<p class="flow-caption">拖动卡片或用下拉菜单更新状态。向右滚动可查看后续阶段。</p><div class="flow-rail">'+progressSteps.map((s,i)=>{
    const cards=rows.filter(x=>stage(x.jd.id)===s);
    return '<div class="flow-col" data-stage-to="'+s+'" style="--mark:'+colors[i]+'"><h4>'+s+'<small>'+cards.length+'</small></h4>'+cards.map(card).join('')+'</div>';
   }).join('')+'</div>';
   view.querySelector('.flow-rail').scrollLeft=scroll;
  }else if(tab===2){
   const [y,m]=month.split('-').map(Number),days=new Date(y,m,0).getDate(),offset=(new Date(y,m-1,1).getDay()+6)%7;
   const appointments=key=>scheduled.filter(r=>progress[r.jd.id].when.startsWith(key));
   view.innerHTML='<div class="flow-nav"><button data-shift="-1">上月</button><b>'+month+'</b><button data-shift="0">今天</button><button data-shift="1">下月</button></div><div class="flow-grid">'+[...'一二三四五六日'].map(d=>'<b>'+d+'</b>').join('')+'<span></span>'.repeat(offset)+Array.from({length:days},(_,i)=>{
    const date=month+'-'+String(i+1).padStart(2,'0'),n=appointments(date).length;
    return '<button data-day="'+date+'" class="'+(date===dateKey(new Date())?'today':'')+'" aria-pressed="'+(selected===date)+'">'+(i+1)+'<small>'+(n?n+' 项':'')+'</small></button>';
   }).join('')+'</div><h4>'+selected+'</h4>'+(appointments(selected).map(card).join('')||'<p>当天无安排。可从列表或看板中安排跟进。</p>');
  }else view.innerHTML=scheduled.map(card).join('')||'<p>暂无安排。请在列表或看板中点击「安排跟进」。</p>';
 };
 bar.onclick=e=>{if(e.target.dataset.flow!==undefined){tab=Number(e.target.dataset.flow);try{vault.setItem('flowView',String(tab))}catch{}buildLedgerUI()}};
 document.addEventListener('click',e=>{const b=e.target.closest('[data-follow]');if(b)edit(b.dataset.follow)});
 view.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.day)selected=b.dataset.day;
  else if(b.dataset.shift!==undefined){
   const [y,m]=month.split('-').map(Number),step=Number(b.dataset.shift);
   selected=dateKey(step?new Date(y,m-1+step,1):new Date());month=selected.slice(0,7);
  }else return;
  buildLedgerUI();
 };
 view.onchange=e=>{if(e.target.matches('select'))storeRecord(e.target.closest('[data-track]').dataset.track,{stage:e.target.value})};
 let drag='';
 view.ondragstart=e=>{drag=e.target.closest('[data-track]')?.dataset.track||'';if(drag)e.dataTransfer.setData('text/plain',drag)};
 view.ondragover=e=>{const col=e.target.closest('.flow-col');if(drag&&col){e.preventDefault();for(const x of view.querySelectorAll('.flow-col'))x.classList.toggle('dragging',x===col)}};
 view.ondragend=()=>{drag='';view.querySelectorAll('.dragging').forEach(x=>x.classList.remove('dragging'))};
 view.ondrop=e=>{const col=e.target.closest('.flow-col');if(!drag||!col)return;e.preventDefault();storeRecord(drag,{stage:col.dataset.stageTo});drag=''};
 buildLedgerUI();
 window.setupCvDesign=()=>{
  const paper=el('resume-paper'),body=paper?.querySelector('.cv-content');if(!body)return;
  const id=resumeJd,settings=vault.read('cvLayout',{}),s=settings[id]||{theme:'plain',tight:false};
  let controls=el('layout-panel');
  if(!controls){
   controls=document.createElement('div');controls.className='cv-design no-print';controls.id='layout-panel';
   paper.closest('.rs-wrap').prepend(controls);
  }
  controls.innerHTML='<b>简历排版</b>'+[['plain','简洁'],['ink','蓝色侧标'],['classic','经典宋体']].map(([k,n])=>'<button data-theme-key="'+k+'">'+n+'</button>').join('')+'<label><input type="checkbox" id="cv-tight"> 紧凑间距</label><button id="cv-order">调整模块顺序</button><div class="cv-move"></div>';
  const tight=el('cv-tight'),move=controls.querySelector('.cv-move');
  function paint(){
   paper.dataset.theme=s.theme;paper.dataset.tight=s.tight?'yes':'no';tight.checked=!!s.tight;
   controls.querySelectorAll('[data-theme-key]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.themeKey===s.theme));
  }
  function persist(){paint();settings[id]=s;try{vault.write('cvLayout',settings)}catch{alert('排版未能保存，请检查本地空间')}}
  tight.onchange=()=>{s.tight=tight.checked;persist()};
  const sections=()=>{
   const groups=[];
   for(const node of body.childNodes){if(node.nodeName==='H2')groups.push([]);if(groups.length)groups.at(-1).push(node)}
   return groups;
  };
  function order(){
   const groups=sections();
   move.innerHTML=groups.length?groups.map((group,i)=>'<span draggable="true" data-part="'+i+'">'+h(group[0].textContent.slice(0,24))+'<button aria-label="上移" data-delta="-1" '+(i?'':'disabled')+'>↑</button><button aria-label="下移" data-delta="1" '+(i===groups.length-1?'disabled':'')+'>↓</button></span>').join(''):'请保留模块标题后再排序';
  }
  function shift(i,to){
   const groups=sections();if(!groups[i]||!groups[to])return;
   groups.splice(to,0,groups.splice(i,1)[0]);groups.flat().forEach(n=>body.append(n));body.dispatchEvent(new Event('input'));order();
  }
  controls.onclick=e=>{
   const btn=e.target;
   if(btn.dataset.themeKey){s.theme=btn.dataset.themeKey;persist()}
   if(btn.id==='cv-order'){if(move.childNodes.length)move.replaceChildren();else order()}
   if(btn.dataset.delta){const i=Number(btn.closest('span').dataset.part);shift(i,i+Number(btn.dataset.delta))}
  };
  let start=null;
  move.ondragstart=e=>{start=Number(e.target.dataset.part);e.dataTransfer.setData('text/plain',String(start))};
  move.ondragover=e=>{if(start!==null)e.preventDefault()};
  move.ondrop=e=>{e.preventDefault();const target=e.target.closest('[data-part]');if(target&&start!==null)shift(start,Number(target.dataset.part));start=null};
  move.ondragend=()=>{start=null};
  body.addEventListener('input',()=>{if(move.childNodes.length)order()});paint();
 };
 setupCvDesign();
})();

(function(){
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const DIM_NAME = { hard:"硬门槛", stack:"技术栈", project:"项目相关", algo:"算法基础", growth:"成长潜力", culture:"文化契合" };
  const toneOf = n => n>=72?"great":n>=58?"ok":n>=40?"weak":"bad";
  const esc=cleanHTML;

  window.$ = $; window.$$ = $$; window.esc = esc;
  window.LEVEL_NAME = LEVEL_NAME;

  function goPage(name, btn){
    $$('.nav-item, .topnav .tn').forEach(x=>x.classList.remove('on'));
    $$('.nav-item[data-page="'+name+'"], .topnav .tn[data-page="'+name+'"]').forEach(x=>x.classList.add('on'));
    $$('.page').forEach(p=>p.classList.remove('on'));
    const target=document.getElementById('page-'+name);
    if(target) target.classList.add('on');
    window.dispatchEvent(new CustomEvent('offerpage',{detail:name}));
    requestAnimationFrame(()=>{ if(window.buildToc) window.buildToc(); });
    try{window.scrollTo({top:0,behavior:'smooth'})}catch(e){}
  }


  let tocObserver = null;
  function buildToc(){
    const page = document.querySelector('.page.on');
    const list = document.getElementById('toc-list');
    const box  = document.getElementById('toc');
    if(!page || !list || !box){ return; }
    if(tocObserver){ tocObserver.disconnect(); tocObserver = null; }

    const nodes = [];
    page.querySelectorAll('.hd h2, .card-h h3, .sec h2').forEach(h=>{
      if(!h.textContent.trim()) return;
      const holder = h.closest('.card, .hd, .sec') || h;
      if(!holder.id) holder.id = 'sec-' + Math.random().toString(36).slice(2,8);
      nodes.push({ id: holder.id, text: h.textContent.trim(), el: holder, isTop: h.tagName === 'H2' });
    });

    if(nodes.length < 2){ box.style.display = 'none'; list.innerHTML = ''; return; }
    box.style.display = '';

    list.innerHTML = nodes.map(n=>
      `<a href="#${n.id}" data-t="${n.id}" class="${n.isTop?'lv1':'lv2'}">${n.text}</a>`
    ).join('');

    list.querySelectorAll('a').forEach(a=>{
      a.addEventListener('click', e=>{
        e.preventDefault();
        const target = document.getElementById(a.dataset.t);
        if(!target) return;
        target.scrollIntoView({behavior:'smooth', block:'start'});
      });
    });

    const links = [...list.querySelectorAll('a')];
    const main = document.querySelector('.main');
    const sync = ()=>{
      const ref = 120; // 距视口顶部多远算「已进入」
      let current = links[0];
      nodes.forEach((n,i)=>{
        if(n.el.getBoundingClientRect().top <= ref) current = links[i];
      });
      links.forEach(a=>a.classList.toggle('on', a === current));
    };
    main.addEventListener('scroll', sync, {passive:true});
    window.addEventListener('scroll', sync, {passive:true});
    sync();
  }
  window.buildToc = buildToc;

  window.goPage = goPage;
  $$('.nav-item, .topnav .tn').forEach(b=>b.addEventListener('click',()=>goPage(b.dataset.page,b)));


  function computeResults(){
    const jds = (typeof allJds === 'function') ? allJds() : JDS;
    return jds.map(jd=>{
      const s = scoreJd(jd);
      const gs = gapsOf(jd);
      const mustGapCount = gs.filter(g=>g.level==='必须').length;
      const gate = eligibility(jd);
      const verdict = !gate.ok
        ? { label: ['已截止','已下线'].includes(gate.reason)?gate.reason:gate.blocks[0]?.type ? gate.blocks[0].type+"不符" : gate.reason, tone: "bad" }
        : gate.review ? {label:gate.review,tone:'weak'}
        : !s.scorable ? {label:'技能信息不足',tone:'weak'}
        : verdictOf(s.total, mustGapCount);
      return { jd, ...s, gate, verdict, gaps: gs, mustGapCount };
    });
  }
  let RESULTS = computeResults();
  window.RESULTS = RESULTS;

  Object.defineProperty(window, '_RESULTS_LIVE', { get(){ return RESULTS; }, configurable: true });

  function showAlign(id){
    const r = window.RESULTS.find(x=>x.jd.id===id);
    if(!r) return;
    $$('.jd[data-jd]').forEach(el=>el.classList.toggle('pick', el.dataset.jd===id));
    document.getElementById('align-select').value=id;
    document.getElementById('al-head').style.display='flex';
    $('#al-title').textContent = r.jd.title;
    $('#al-sub').innerHTML=esc([r.jd.company,r.jd.city].filter(Boolean).join(' · '))+'　'+jobLink(r.jd);

    const dimRows = Object.keys(DIM_NAME).map(d=>{
      const s = r.dims[d];
      if(s===null) return `<div class="dim-row miss"><span class="lbl">${DIM_NAME[d]}<span class="w">${r.jd.weights[d]}%</span></span>
        <div class="bar"><i style="width:100%"></i></div><span class="val">JD 未提</span></div>`;
      const eff = r.dims[d+'_eff'] ?? s;
      return `<div class="dim-row"><span class="lbl">${DIM_NAME[d]}<span class="w">${r.jd.weights[d]}%</span></span>
        <div class="bar"><i class="i-${toneOf(eff)}" style="width:${eff}%"></i></div><span class="val">${eff}</span></div>`;
    }).join('');

    const reqRows = r.jd.reqs.map(req=>{
      const block = r.gate.blocks.find(b=>b.text===req.text);
      const j = block ? {status:'fail',hits:[]} : judgeReq(req);
      const cls = j.status==='pass'?'p-pass':j.status==='partial'?'p-part':'p-fail';
      const txt = req.level==='参考'?'仅参考':!block && !req.keys?.length && (!req.evidence || /需本人确认/.test(req.evidence))?'待确认':j.status==='pass'?'已满足':j.status==='partial'?'差一级':'未满足';
      let evi = '';
      if(block) evi=esc(block.why);
      
      else if(req.evidence) evi = `<span style="color:var(--ter)">${esc(req.evidence)}</span>`;
      else if(j.hits.length){
        const best = j.hits.slice().sort((a,b)=>b.level-a.level)[0];
        const projs = projectFor(best.key);
        evi = `<span class="mono">${esc(best.key)} · ${LEVEL_NAME[best.level]}</span>`;
        if(projs.length) evi += `<span style="color:var(--ter)"> ← ${esc(projs[0])}</span>`;
      }
      return `<tr>
        <td><span class="pill ${req.level==='必须'?'p-must':'p-bonus'}">${req.level}</span></td>
        <td>${esc(req.text)}</td>
        <td><span class="pill ${txt==='待确认'?'p-part':cls}">${txt}</span></td>
        <td style="font-size:12px">${evi}</td>
      </tr>`;
    }).join('');

    const gapBox = r.gaps.length ? r.gaps.map(g=>`
      <div class="gap s${g.severity}">
        <div class="gap-t"><strong>${esc(g.key==='_hard'?'硬门槛':'缺 '+g.key)}</strong>
          <span class="pill ${g.level==='必须'?'p-must':'p-bonus'}">${g.level}</span>
          <span class="days">${g.fix ? '约 '+g.fix.days+' 天' : ''}</span></div>
        <div class="txt">${esc(g.text)}　｜　${esc(g.have)} · ${esc(g.need)}</div>
        <div class="fix">${esc((fixFor(g.key)||{}).action||'')}</div>
      </div>`).join('') : '<div class="empty">这份 JD 没有缺口</div>';

    $('#al-body').innerHTML = `
      ${!r.gate.ok?'<p class="gate-warning">'+esc(r.gate.blocks[0]?.why||r.gate.timing.note)+'</p>':''}
      <div class="badge-line">
        <span class="tag">匹配 ${r.scorable?r.total:'—'}</span>
        <span class="tag">${r.verdict.label}</span>
        <span class="tag">毕业要求：${esc(r.jd.graduateLimit)}</span>
        <span class="tag">缺口 ${r.gaps.length}</span>
      </div>
      <div class="grid g2">
        <div>${dimRows}</div>
        <div style="font-size:12.5px;color:var(--sub)">
          <div style="margin-bottom:8px"><b style="color:var(--ink)">匹配分怎么来的</b></div>
          <p>每条要求按必备项权重 2、加分项权重 1 计入。满足得满分，差一级得半分，未满足得 0 分。维度分 = 得分 / 满分。</p>
          <p style="margin-top:8px">某维度该 JD 没提要求时显示「JD 未提」，权重按比例分给其他维度——不扣分也不送分。</p>
          <p style="margin-top:8px">成长潜力、文化契合若该 JD 只有加分项、没有必备项，该维度贡献上限压到 60 分，避免靠「开源活跃」这类软加分把总分撑虚。</p>
        </div>
      </div>
      <div class="hr"></div>
      <div class="card-h"><h3>逐条</h3><span class="sub">${r.jd.reqs.length} 条</span></div>
      <table><thead><tr><th style="width:56px">性质</th><th>JD 原文要求</th><th style="width:76px">判定</th><th>我的证据</th></tr></thead>
      <tbody>${reqRows}</tbody></table>
      <div class="hr"></div>
      <div class="card-h"><h3>这份 JD 的缺口</h3><span class="sub">${r.gaps.length} 项</span></div>
      ${gapBox}
    `;
  }
  window.showAlign = showAlign;



  let alignSearchKw = '';
  function paintAlignTabs(){
    const sel = document.getElementById('align-select');
    const tabsBox = document.getElementById('jd-list2');
    if(!tabsBox) return;

    if(sel){
      const previous=sel.value;
      sel.innerHTML = window.RESULTS.slice().sort((a,b)=>b.total-a.total)
        .map(r=>`<option value="${r.jd.id}">${r.scorable?r.total+' 分':'待核对'} · ${esc(r.jd.company||"")} · ${esc(r.jd.title.slice(0,20))}</option>`)
        .join('');
      if(window.RESULTS.some(x=>x.jd.id===previous))sel.value=previous;
      sel.onchange=()=>showAlign(sel.value);
    }

    let list = window.RESULTS.slice().sort((a,b)=>b.total-a.total);
    if(alignSearchKw){
      const k = alignSearchKw.toLowerCase();
      list = list.filter(r=>{
        const j = r.jd;
        return (j.company||"").toLowerCase().includes(k)
            || (j.title||"").toLowerCase().includes(k)
            || (j.city||"").toLowerCase().includes(k);
      });
    }
    const top = list.slice(0, 12);
    tabsBox.innerHTML = top.map(r=>`
      <div class="jd" data-jd="${r.jd.id}">
        <div class="jd-t">
          <div>
            <h4>${esc(r.jd.title.replace(/（.*/,"").slice(0,14))}</h4>
            <div class="meta">${esc(r.jd.city||"")}　缺 ${r.gaps.length}</div>
          </div>
          <div class="score ${r.verdict.tone}">${r.scorable?r.total:'—'}</div>
        </div>
      </div>`).join("");

    let hint = document.getElementById('align-more');
    if(!hint && tabsBox.parentElement){
      hint = document.createElement('div');
      hint.id = 'align-more';
      hint.className = 'tabs-more';
      tabsBox.parentElement.appendChild(hint);
    }
    if(hint){
      hint.textContent = list.length > 12
        ? `这里只列前 12 份。全部 ${list.length} 份用上面的下拉选，或搜公司名`
        : (list.length ? `共 ${list.length} 份` : '没匹配到，换个词试试');
    }

    tabsBox.querySelectorAll("[data-jd]").forEach(el=>{
      el.addEventListener("click", ()=>showAlign(el.dataset.jd));
    });
  }
  window.paintAlignTabs = paintAlignTabs;

  (function bindAlignSearch(){
    const el = document.getElementById('align-search');
    if(!el) return;
    el.addEventListener('input', ()=>{
      alignSearchKw = el.value.trim();
      paintAlignTabs();
    });
  })();

  function gapExamples(g){
    const jobs = new Map(window.RESULTS.map(r=>[r.jd.id,r.jd]));
    const names=g.jds.slice(0,4).map(id=>jobs.get(id)).filter(Boolean).map(j=>j.company+' · '+j.title);
    return names.join('、')+(g.jds.length>4?' 等 '+g.jds.length+' 份':'');
  }
  function renderHome(){
    const scored=window.RESULTS.filter(r=>r.scorable&&r.gate.ok);
    const avg = scored.length?Math.round(scored.reduce((a,r)=>a+r.total,0)/scored.length):'—';
    const best = scored.slice().sort((a,b)=>b.total-a.total)[0];
    const mustGaps = globalGaps().filter(g=>g.must>0).length;
    const hs=document.getElementById('hero-stats'); if(hs) hs.innerHTML = `
      <div class="stat"><div class="v">${window.RESULTS.length}</div><div class="k">个岗位</div></div>
      <div class="stat"><div class="v">${avg}</div><div class="k">可评分且初筛通过的平均分</div></div>
      <div class="stat"><div class="v">${mustGaps}</div><div class="k">必备项缺口</div></div>
      <div class="stat"><div class="v">${best?.total??'—'}</div><div class="k">${best?'最高：'+esc(best.jd.title.replace(/（.*/,'')):'暂无通过初筛的可评分岗位'}</div></div>
    `;
    $('#metrics').textContent='';
    const cardHtml = r=>`
      <div class="jd" data-jd="${r.jd.id}">
        <div class="jd-t">
          <div><h4>${esc(r.jd.title)}</h4><div class="co">${esc(r.jd.company)}</div></div>
          <div><div class="score ${r.verdict.tone}">${r.scorable?r.total:'—'}</div><div class="vd ${r.verdict.tone}">${r.verdict.label}</div></div>
        </div>
        <div class="meta"><span>${esc(r.jd.city)}</span><span>${esc(r.jd.pay)}</span><span>${esc(r.jd.type)}</span>
          <span>缺口 ${r.gaps.length}</span></div>
        <div class="bar"><i class="i-${r.verdict.tone}" style="width:${r.total}%"></i></div>
      </div>`;
    const byScore = window.RESULTS.slice().sort((a,b)=>b.total-a.total);
    const HOME_LIMIT = 12;
    $('#jd-list').innerHTML = byScore.slice(0, HOME_LIMIT).map(cardHtml).join('')
      + (byScore.length > HOME_LIMIT
        ? `<div class="jd-more"><button class="btn" onclick="goPage('goal')">还有 ${byScore.length - HOME_LIMIT} 份，去投递计划里筛</button></div>`
        : '');
    paintAlignTabs();
    showAlign(document.getElementById('align-select').value);
    const hm = document.getElementById('home-more');
    if(hm) hm.textContent = byScore.length > HOME_LIMIT
      ? `按匹配分排，先看前 ${HOME_LIMIT} 份`
      : '点开看逐条';

    const mustGapList = globalGaps().filter(g=>g.must>0);
    const mustGapDays = mustGapList.reduce((a,g)=>a+(g.fix?g.fix.days:0),0);

    const totalReq = window.RESULTS.reduce((a,r)=>a+r.jd.reqs.length,0);
    const mustReq  = window.RESULTS.reduce((a,r)=>a+r.jd.reqs.filter(x=>x.level==='必须').length,0);
    const srcCount = new Set(window.RESULTS.map(r=>r.jd.source||'内置')).size;
    const setF=(id,v)=>{ const el=document.getElementById(id); if(el) el.textContent=v; };
    setF('f-jd', `${window.RESULTS.length} 份，来自 ${srcCount} 个来源`);
    setF('f-req', `${totalReq} 条，其中必备 ${mustReq} 条`);
    setF('f-skill', `${Object.keys(CANDIDATE.skills).length} 项，自评四级`);
    setF('f-proj', `${CANDIDATE.projects.length} 个`);
    setF('f-avg', avg + ' 分');

    const passCount = window.RESULTS.filter(r=>r.total>=85).length;
    const descEl = document.querySelector('#page-home .desc');
    if(descEl && !descEl.dataset.filled){
      const exceed = window.RESULTS.filter(r=>r.mustGapCount===0).length;
      descEl.innerHTML = `岗位库包含招聘摘要及自行导入的要求。必备项按两倍权重计入。<br><br>`
        + `${window.RESULTS.length} 份里，${exceed} 份无已知必备缺口，${passCount} 份匹配分在 85 以上。平均 ${avg} 分。`;
      descEl.dataset.filled = '1';
    }
    setF('f-gap', `${mustGapList.length} 项，合计 ${mustGapDays} 天可补完`);
    const njd=document.getElementById('n-jd'); if(njd) njd.textContent = window.RESULTS.length;
    $('#align-tag').textContent = window.RESULTS.length + ' 份';

    const top = globalGaps().filter(g=>g.must>0).slice(0,3);
    $('#top3').innerHTML = top.map((g,i)=>{
      const jds = gapExamples(g);
      return `<div class="gap">
        <div class="gap-t"><strong>${esc(g.key)}</strong>
          <span class="pill p-must">必备 ${g.must} 份</span>
          <span class="days">${g.fix.days} 天</span></div>
        <div class="txt">${esc(jds)}</div>
        <div class="fix">${esc(g.fix.action)}</div>
      </div>`;
    }).join('');
    $('#top3-sub').textContent = '按压中份数排';
    const ngap=document.getElementById('n-gap'); if(ngap) ngap.textContent = globalGaps().filter(g=>g.must>0).length;

    $$('#page-home .jd[data-jd]').forEach(el=>el.addEventListener('click',()=>{
      $$('.nav-item').forEach(x=>x.classList.remove('on'));
      $$('.nav-item').find(x=>x.dataset.page==='align').classList.add('on');
      $$('.page').forEach(p=>p.classList.remove('on'));
      $('#page-align').classList.add('on');
      showAlign(el.dataset.jd);
      try{window.scrollTo({top:0,behavior:'smooth'})}catch(e){}
    }));
  }

  function renderGaps(){
    const gs = globalGaps();
    const must = gs.filter(g=>g.must>0);
    const totalDays = must.reduce((a,g)=>a+g.fix.days,0);
    $('#gap-stats').innerHTML = `
      <div class="metric"><div class="k">必须补</div><div class="v">${must.length}</div><div class="n">会让某份 JD 直接扣分</div></div>
      <div class="metric"><div class="k">加分</div><div class="v">${gs.length-must.length}</div><div class="n">补了提分，不补也能投</div></div>
      <div class="metric"><div class="k">全补完</div><div class="v">${totalDays} 天</div><div class="n">每天按 2 小时</div></div>`;
    $('#gap-list').innerHTML = gs.map((g,i)=>`
      <div class="gap s${g.must>0?3:2}">
        <div class="gap-t">
          <strong>${esc(g.key)}</strong>
          ${g.must>0?`<span class="pill p-must">必备 ${g.must} 份</span>`:''}
          ${g.bonus>0?`<span class="pill p-bonus">加分 ${g.bonus} 份</span>`:''}
          <span class="days">${g.fix.days} 天</span>
        </div>
        <div class="txt">${esc(gapExamples(g))}</div>
        <div class="fix">${esc(g.fix.action)}</div>
      </div>`).join('');

    let left = 14, plan = [], day = 1;
    for(const g of gs){
      if(g.must===0 && plan.length>=3) break;
      if(g.fix.days > left) continue;
      plan.push({...g, start: day});
      day += g.fix.days; left -= g.fix.days;
      if(left<=0) break;
    }
    $('#plan14').innerHTML = plan.length ? plan.map(p=>`
      <div class="gap s3">
        <div class="gap-t"><strong>第 ${p.start}–${p.start+p.fix.days-1} 天 · ${esc(p.key)}</strong>
          <span class="days">${p.fix.days} 天</span></div>
        <div class="fix">${esc(p.fix.action)}</div>
      </div>`).join('') + `<p class="hint">两周内能补完的是这几样。剩下的（Java、大数据、K8s）要 20 天以上，投递时直接跳过要求它们的岗位，别硬补。</p>`
      : '<div class="empty">暂无</div>';
  }

  function renderProfile(){}
  (function goalPage(){

    const restorePreferences = storage => {
      try {
        const saved = JSON.parse(storage.getItem('offerlab.preferences.v1'));
        for(const key of ['cities','directions']){
          if(Array.isArray(saved?.[key]) && saved[key].every(v=>typeof v==='string' && v))
            PREFERENCE[key] = [...new Set(saved[key])];
        }
      } catch {}
    };
    try { restorePreferences(vault); } catch {}
    const pref = {
      cities: [...PREFERENCE.cities],
      types: [...PREFERENCE.types],
      directions: [...PREFERENCE.directions],
      payFloor: PREFERENCE.internPayFloor,
      remoteMode: 'all',   // all 全看 / only 只看远程 / none 不看远程
      onlyIntern: false,
      techOnly: true,      // 默认只看计算机技术岗
      onlyEligible: true,  // 默认仅看符合条件
      freshmanFirst: false  // 默认按低年级友好度排
    };

    let picked = new Set();
    try { picked = new Set(JSON.parse(vault.getItem('offerlab.plan')||'[]')); } catch {}
    function savePicks(next,keepPage=false){
      try { vault.write('offerlab.plan',[...next]); }
      catch {
        alert('投递计划未保存，仍保留原计划。请检查浏览器的本地存储空间。');
        return false;
      }
      picked=next;
      renderRec(keepPage);
      renderPick();
      return true;
    }
    window.offerPlan = {
      has:id=>picked.has(id),
      toggle(id){
        const next=new Set(picked);
        if(next.has(id)) next.delete(id); else next.add(id);
        return savePicks(next,true);
      }
    };
    let recFilter = '全部';

    const byId = id => window.RESULTS.find(r=>r.jd.id===id);

    function renderGate(){
      const box = document.getElementById('gate-summary');
      const sub = document.getElementById('gate-profile');
      if(!box) return;

      const rows = window.RESULTS.map(r=>({ r, e: eligibility(r.jd) }));
      const pass = rows.filter(x=>x.e.ok);
      const inactive=rows.filter(x=>['已下线','已截止'].includes(x.e.reason)).length;
      const hardBlock = rows.filter(x=>!x.e.ok && x.e.reason==='硬门槛');
      const timeBlock = rows.filter(x=>!x.e.ok && x.e.reason==='时长不匹配');

      const byType = { 学历: 0, 届别: 0 };
      hardBlock.forEach(x=>{
        const b = x.e.blocks[0];
        if(b) byType[b.type] = (byType[b.type]||0)+1;
      });

      if(sub) sub.textContent = [PROFILE.degree,PROFILE.grade?PROFILE.grade+' 届':'',PROFILE.major].filter(Boolean).join(' · ')||'待完善档案';

      box.innerHTML = `
        <div class="metrics" style="padding-top:0;border-top:none;margin-bottom:26px">
          <div class="metric"><div class="k">未发现硬性冲突</div><div class="v">${pass.length}</div><div class="n">含资料待确认的岗位</div></div>
          <div class="metric"><div class="k">届别不符</div><div class="v">${byType.届别}</div><div class="n">毕业年份受限</div></div>
          <div class="metric"><div class="k">学历不符</div><div class="v">${byType.学历}</div><div class="n">未达学历要求</div></div>
          <div class="metric"><div class="k">时长不符</div><div class="v">${timeBlock.length}</div><div class="n">连续实习时间不足</div></div>
        </div>
        <div class="pref-row"><span class="pref-k">资格筛选</span>
          <div class="pref-v">
            <button class="chip${pref.onlyEligible?' on':''}" id="gate-toggle">${pref.onlyEligible?'仅看符合条件':'全部岗位'}</button>
            <span style="font-size:12px;color:var(--ter)">共 ${rows.length} 份 · 未发现硬性冲突 ${pass.length} 份 · 已下线或截止 ${inactive} 份</span>
          </div></div>
        <div class="pref-row"><span class="pref-k">排序方式</span>
          <div class="pref-v">
            <button class="chip${pref.freshmanFirst?' on':''}" id="gate-fresh">${pref.freshmanFirst?'按低年级友好度':'按综合推荐分'}</button>
            <span style="font-size:12px;color:var(--ter)">${pref.freshmanFirst?'匹配 30% · 偏好 20% · 低年级友好度 50%':'匹配 50% · 偏好 35% · 资格 15%'}</span>
          </div></div>
        <div class="pref-row"><span class="pref-k">可实习</span>
          <div class="pref-v" style="gap:6px">
            ${PROFILE.windows.map(w=>`<span class="wk">${esc(w.name)}<i>${w.days} 天</i></span>`).join('')}
            <span style="font-size:12px;color:var(--ter)">远程岗位同样核对实习周期</span>
          </div></div>
        <p class="hint">筛选依据为学历、毕业年份和实习时间。未注明的条件需向招聘方确认。</p>`;

      const fb = document.getElementById('gate-fresh');
      if(fb) fb.addEventListener('click', ()=>{
        pref.freshmanFirst = !pref.freshmanFirst;
        renderGate(); renderRec(); renderPick();
      });

      const tg = document.getElementById('gate-toggle');
      if(tg) tg.addEventListener('click', ()=>{
        pref.onlyEligible = !pref.onlyEligible;
        renderGate(); renderRec(); renderPick();
      });
    }

    function renderPref(){
      const box = document.getElementById('pref-form');
      if(!box) return;
      const allCities = [...new Set(window.RESULTS.flatMap(r=>jobCities(r.jd)))];
      const allTypes  = [...new Set(window.RESULTS.map(r=>r.jd.type).filter(Boolean))];
      const allDirs   = [...new Set(window.RESULTS.map(r=>directionOf(r.jd)))];

      const chips = (list, sel, key) => {
        const label = {cities:'不限城市', directions:'不限方向'}[key];
        const options = label ? ['', ...new Set([...list, ...sel])] : list;
        return options.map(x=>{
          const on = x ? sel.includes(x) : !sel.length;
          return `<button type="button" class="chip${on?' on':''}" aria-pressed="${on}" data-pk="${key}" data-pv="${esc(x)}">${esc(x || label)}</button>`;
        }).join('');
      };

      const TYPE_GROUPS = ['暑期实习', '日常实习', '校招'];
      const techCount = window.RESULTS.filter(r=>isTechJd(r.jd)).length;
      box.innerHTML = `
        <div class="pref-row"><span class="pref-k">岗位性质</span>
          <div class="pref-v">
            <button class="chip${pref.techOnly?' on':''}" id="pref-tech">${pref.techOnly?'只看计算机技术岗':'全部岗位'}</button>
            <span style="font-size:12px;color:var(--ter)">库里 ${techCount} / ${window.RESULTS.length} 份是技术岗</span>
          </div></div>
        <div class="pref-row"><span class="pref-k">只要实习</span>
          <div class="pref-v">
            <button class="chip${pref.onlyIntern?' on':''}" id="pref-only-intern">${pref.onlyIntern?'已开启：只出实习岗':'关闭：实习和校招都出'}</button>
          </div></div>
        <div class="pref-row"><span class="pref-k">远程</span>
          <div class="pref-v">
            <div class="remote-switch" role="group" aria-label="远程筛选">
              ${[['all','全看'],['only','只看远程'],['none','不看远程']].map(([value,label])=>
                `<button type="button" class="chip${pref.remoteMode===value?' on':''}" aria-pressed="${pref.remoteMode===value}" data-rmode="${value}">${label}</button>`).join('')}
            </div>
            <span style="font-size:12px;color:var(--ter)" id="remote-count" aria-live="polite"></span>
          </div></div>
        <div class="pref-row"><span class="pref-k">岗位类型</span><div class="pref-v">${chips(TYPE_GROUPS,pref.types,'types')}</div></div>
        <div class="pref-row"><span class="pref-k">城市</span><div class="pref-v">${chips(allCities,pref.cities,'cities')}</div></div>
        <div class="pref-row"><span class="pref-k">方向</span><div class="pref-v">${chips(allDirs,pref.directions,'directions')}</div></div>
        <div class="pref-row"><span class="pref-k">日薪下限</span>
          <div class="pref-v"><input type="number" id="pref-pay" value="${pref.payFloor}" min="0" max="1000" step="50"> 元 / 天</div></div>
        <p class="hint">岗位性质、实习和远程条件会筛掉岗位。类型、城市、方向和日薪只影响排序。</p>`;

      box.querySelectorAll('[data-pk]').forEach(b=>{
        b.addEventListener('click', ()=>{
          const k = b.dataset.pk, v = b.dataset.pv;
          if(v==='') pref[k] = [];
          else if(pref[k].includes(v)) pref[k] = pref[k].filter(x=>x!==v);
          else pref[k].push(v);

          PREFERENCE[k] = pref[k];
          if(k==='cities'||k==='directions'){
            try { vault.setItem('offerlab.preferences.v1', JSON.stringify({cities:pref.cities,directions:pref.directions})); } catch {}
          }
          renderPref(); renderRec(); renderPick();
        });
      });
      const techBtn = document.getElementById('pref-tech');
      if(techBtn) techBtn.addEventListener('click', ()=>{
        pref.techOnly = !pref.techOnly;
        renderPref(); renderRec(); renderPick();
      });

      const onlyInternBtn = document.getElementById('pref-only-intern');
      if(onlyInternBtn) onlyInternBtn.addEventListener('click', ()=>{
        pref.onlyIntern = !pref.onlyIntern;
        renderPref(); renderRec(); renderPick();
      });
      box.querySelectorAll('[data-rmode]').forEach(b=>{
        b.addEventListener('click', ()=>{
          pref.remoteMode = b.dataset.rmode;
          box.querySelectorAll('[data-rmode]').forEach(option=>{
            option.classList.toggle('on',option===b);
            option.setAttribute('aria-pressed',String(option===b));
          });
          renderRec(); renderPick();
        });
      });
      const payEl = document.getElementById('pref-pay');
      if(payEl) payEl.addEventListener('input', ()=>{
        const v = parseFloat(payEl.value);
        if(!isNaN(v)){ pref.payFloor = v; PREFERENCE.internPayFloor = v; renderRec(); renderPick(); }
      });
    }


    const PAGE_SIZE = 20;
    let recPage = 1;
    let recommendedIds = [];
    let recKeyword = '';


    function renderRec(keepPage){
      const box = document.getElementById('rec-list');
      const sub = document.getElementById('rec-sub');
      const tabs = document.getElementById('rec-tabs');
      if(!box) return;
      if(!keepPage) recPage = 1;

      PREFERENCE.cities = pref.cities;
      PREFERENCE.types = pref.types;
      PREFERENCE.directions = pref.directions;
      PREFERENCE.internPayFloor = pref.payFloor;

      let rows;
      if(pref.freshmanFirst){

        rows = window.RESULTS.map(r=>{
          const fr = freshmanScore(r);
          return { result: r, rec: fr };
        });
        rows.sort((a,b)=>b.rec.total - a.rec.total);
      } else {
        rows = recommendList(window.RESULTS);
      }
      const remoteTotal = rows.filter(x=>isReallyRemote(x.result.jd)).length;
      if(pref.remoteMode!=='all'){
        rows=rows.filter(x=>isReallyRemote(x.result.jd)===(pref.remoteMode==='only'));
      }
      const counts=['远程共 '+remoteTotal+' 份'];
      if(pref.onlyEligible) {
        rows=rows.filter(x=>x.result.gate.ok);
        counts.push('未发现硬性冲突 '+rows.length);
      }
      if(pref.techOnly) {
        rows=rows.filter(x=>isTechJd(x.result.jd));
        counts.push('技术岗 '+rows.length);
      }
      if(pref.onlyIntern) {
        rows=rows.filter(({result:{jd}})=>/实习/.test([jd.type,jd.title].join(' ')));
        counts.push('实习岗 '+rows.length);
      }
      const line=Number($('#g-pass').value);
      if(line>0 && $('#g-pass').validity.valid){
        rows=rows.filter(x=>x.result.total>=line);
        counts.push('达标 '+rows.length);
      }

      if(recKeyword){
        const k = recKeyword.toLowerCase();
        rows = rows.filter(x=>{
          const j = x.result.jd;
          return (j.company||'').toLowerCase().includes(k)
              || (j.title||'').toLowerCase().includes(k)
              || (j.city||'').toLowerCase().includes(k);
        });
      }
      if(recKeyword) counts.push('搜索后 '+rows.length);
      const rc=document.getElementById('remote-count');
      if(rc) rc.textContent=pref.remoteMode==='only'?counts.join(' → '):'当前筛选 '+rows.length+' 份，其中远程 '+rows.filter(x=>isReallyRemote(x.result.jd)).length+' 份';
      const groups = ['全部','优先投','可以投','试试看','备选','跳过','偏好不符','待确认','资格受限'];
      for(const x of rows){
        const gate=x.result.gate;
        if(!gate.ok) x.rec.verdict='资格受限';
        else if(gate.review||!x.result.jd.reqs.some(q=>q.keys?.length)) x.rec.verdict='待确认';
      }
      if(!rows.some(x=>x.rec.verdict===recFilter)) recFilter='全部';
      const shown = recFilter==='全部' ? rows : rows.filter(x=>x.rec.verdict===recFilter);
      recommendedIds=shown.filter(x=>['优先投','可以投'].includes(x.rec.verdict)).map(x=>x.result.jd.id);
      const bulk=document.getElementById('rec-all');
      if(bulk) {
        bulk.disabled=!recommendedIds.length;
        bulk.title='加入当前分组中所有“优先投”和“可以投”的岗位';
      }
      if(sub) sub.textContent = `当前 ${shown.length} 份 · 推荐 ${recommendedIds.length} 份`;
      if(tabs) tabs.innerHTML = groups.map(g=>{
        const n = g==='全部' ? rows.length : rows.filter(x=>x.rec.verdict===g).length;
        if(n===0 && g!=='全部') return '';
        return `<button class="btn sm${g===recFilter?' pri':''}" data-rf="${g}">${g} ${n}</button>`;
      }).join('');

      if(tabs) tabs.querySelectorAll('[data-rf]').forEach(b=>{
        b.addEventListener('click', ()=>{ recFilter = b.dataset.rf; recPage = 1; renderRec(true); });
      });

      const searchBox = document.getElementById('rec-search');
      if(searchBox){
        searchBox.style.display = window.RESULTS.length > 15 ? '' : 'none';
      }

      const pageRows = shown.slice(0, recPage * PAGE_SIZE);
      const hasMore = shown.length > pageRows.length;

      box.innerHTML = pageRows.map(({result:r, rec})=>{
        const on = picked.has(r.jd.id);
        const preference = rec.pref;
        const j = r.jd;
        return `<div class="jd rec-row${on?' pick':''}" data-rid="${j.id}">
          <div class="jd-t">
            <div style="min-width:0;flex:1">
              <h4><button class="job-text" data-details="${j.id}">${esc(j.title)}</button></h4>
              <div class="meta">${esc(j.company)}　<b>${esc(j.city||'城市未写')}</b>　${esc(j.type||'')}${((typeof isReallyRemote==='function')?isReallyRemote(j):j.remote)?'　<span class="pill p-pass">远程</span>':''}　${esc(preference.direction)}</div>
              <div class="rec-why">${esc(preference.reasons.join(' · ') || '无特殊偏好命中')}${preference.avoided?'　⚠ 命中排斥项':''}</div>
              ${(()=>{
                const e = eligibility(j);
                if(e.review) return '<div class="rec-gate">'+esc(e.review)+'</div>';
                if(e.ok){
                  if(!pref.freshmanFirst)return '<div class="rec-gate ok">'+esc(e.timing.note)+'</div>';
                  const fit = freshmanFit(j);
                  const txt = fit.why.length ? fit.why.join(' · ') : '没有特殊友好标记';
                  return `<div class="rec-gate ok">${esc(txt)}</div>`;
                }
                const why = e.blocks.length ? e.blocks[0].why : e.timing.note;
                return `<div class="rec-gate bad">${esc(e.reason)}：${esc(why)}</div>`;
              })()}
            </div>
            <div class="rec-score">
              <div class="rs-n">${rec.total}</div>
              <div class="rs-l">${esc(!r.gate.ok||rec.verdict==='待确认'?r.verdict.label:rec.verdict)}</div>
              <div class="rs-d">${pref.freshmanFirst
                ? '友好 ' + (rec.fit?rec.fit.score:'-') + ' · 匹配 ' + (r.scorable?r.total:'—')
                : '匹配 ' + (r.scorable?r.total:'—') + ' · 偏好 ' + preference.score}</div>
            </div>
            <button aria-label="加入或移出投递计划" aria-pressed="${on}" class="pickbox${on?' on':' '}">${on?'✓':''}</button>
          </div>
          <div class="rec-links"><button class="job-text" data-details="${j.id}">查看要求</button>${jobLink(j)}<span>${j.deadline?'截止 '+esc(j.deadline):''}</span></div>
        </div>`;
      }).join('') || '<div class="empty">这个分组下没有岗位</div>';

      if(hasMore){
        box.innerHTML += `<div style="padding:22px 0;text-align:center">
          <button class="btn" id="rec-more">还有 ${shown.length - pageRows.length} 份，加载更多</button>
          <div style="font-size:12px;color:var(--ter);margin-top:10px">已显示 ${pageRows.length} / ${shown.length}</div>
        </div>`;
        document.getElementById('rec-more')?.addEventListener('click', ()=>{
          recPage++; renderRec(true);
        });
      } else if(shown.length > PAGE_SIZE){
        box.innerHTML += `<div style="padding:18px 0;text-align:center;font-size:12px;color:var(--ter)">已显示全部 ${shown.length} 份</div>`;
      }

      box.querySelectorAll('.pickbox').forEach(pb=>{
        pb.addEventListener('click', e=>{
          e.stopPropagation();
          const row = pb.closest('[data-rid]');
          const id = row.dataset.rid;
          window.offerPlan.toggle(id);
        });
      });
    }

    const today=new Date();
    const years=new Set(Array.from({length:10},(_,i)=>today.getFullYear()-2+i));
    if(PROFILE.grade)years.add(PROFILE.grade);
    for(const year of [...years].sort())$('#kw-year').add(new Option(year+' 届',year));
    const cities=new Set([...$('#kw-city').options].map(x=>x.value));
    for(const city of new Set(window.RESULTS.flatMap(r=>jobCities(r.jd))))if(!cities.has(city))$('#kw-city').add(new Option(city,city));
    const dates=vault.read('targetDates',{});
    for(const [key,offset] of [['g-from',0],['g-to',60],['g-onboard',90]]){
      const el=$('#'+key);
      el.value=dates[key]||new Date(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()+offset)).toISOString().slice(0,10);
      let committed=el.value;
      el.addEventListener('change',()=>{
        try { vault.write('targetDates',{...dates,[key]:el.value}); }
        catch {
          el.value=committed;
          renderPick();
          alert('计划日期未保存，请检查浏览器的本地存储空间。');
          return;
        }
        committed=dates[key]=el.value;
      });
    }
    function renderPick(){
      window.dispatchEvent(new Event('planchange'));
      const box = document.getElementById('pick-summary');
      const feas = document.getElementById('pick-feasible');
      const sub = document.getElementById('pick-sub');
      if(!box) return;
      const list = [...picked].map(id=>byId(id)).filter(Boolean);

      if(sub) sub.textContent = list.length ? `${list.length} 份` : '还没选';

      if(!list.length){
        box.innerHTML = '<div class="empty">上面勾几份。投递几十份是常态，不用挑得太省</div>';
        if(feas) feas.innerHTML = '';
        return;
      }

      const rows = list.map(r=>{
        const rec = pref.freshmanFirst?freshmanScore(r):recommendScore(r);
        const must = r.gaps.filter(g=>g.level==='必须');
        return { r, rec, must };
      }).sort((a,b)=>b.rec.total - a.rec.total);

      const line=Number($('#g-pass').value)||0;
      const scoredPlan=rows.filter(x=>x.r.scorable);
      const noGap = rows.filter(x=>x.r.scorable && x.r.total>=line && x.r.gate.ok && !x.r.gate.review && x.must.length===0 && x.r.jd.reqs.some(q=>q.keys?.length));
      const hasGap = rows.filter(x=>!noGap.includes(x));

      box.innerHTML = `
        <div class="metrics" style="padding-top:0;border-top:none;margin-bottom:28px">
          <div class="metric"><div class="k">已选</div><div class="v">${list.length}</div><div class="n">份</div></div>
          <div class="metric"><div class="k">优先查看</div><div class="v">${noGap.length}</div><div class="n">无已知必备缺口</div></div>
          <div class="metric"><div class="k">待处理</div><div class="v">${hasGap.length}</div><div class="n">需核对条件或技能</div></div>
          <div class="metric"><div class="k">平均分</div><div class="v">${scoredPlan.length?Math.round(scoredPlan.reduce((a,x)=>a+x.r.total,0)/scoredPlan.length):'—'}</div><div class="n">可评分 ${scoredPlan.length} 份</div></div>
        </div>
        ${noGap.length?`
        <div style="font-size:12px;color:var(--ter);margin-bottom:12px">优先查看 · ${noGap.length} 份</div>
        ${noGap.map(x=>`
          <div class="gap" style="border-left-color:var(--great)">
            <div class="gap-t"><button class="job-text" data-details="${x.r.jd.id}">${esc(x.r.jd.company)} · ${esc(x.r.jd.title)}</button>${jobLink(x.r.jd)}<button class="btn sm" data-remove-plan="${x.r.jd.id}">移除</button>
              <span class="pill p-pass">${x.r.total} 分</span>
              <span class="days">${esc(x.r.jd.city||'')}</span></div>
          </div>`).join('')}`:''}
        ${hasGap.length?`
        <div style="font-size:12px;color:var(--ter);margin:28px 0 12px">待核对 · ${hasGap.length} 份</div>
        ${hasGap.map(x=>`
          <div class="gap">
            <div class="gap-t"><button class="job-text" data-details="${x.r.jd.id}">${esc(x.r.jd.company)} · ${esc(x.r.jd.title)}</button>${jobLink(x.r.jd)}<button class="btn sm" data-remove-plan="${x.r.jd.id}">移除</button>
              <span class="pill p-must">${x.r.scorable?x.r.total+' 分':'待核对'}</span>
              <span class="days">${esc(!x.r.gate.ok||x.r.gate.review||!x.r.scorable?x.r.verdict.label:x.r.total<line?'低于达标线':!x.must.length?x.r.verdict.label:'差 '+x.must.map(g=>g.key).join('、'))}</span></div>
          </div>`).join('')}`:''}`;

      box.querySelectorAll('[data-remove-plan]').forEach(btn=>btn.onclick=()=>window.offerPlan.toggle(btn.dataset.removePlan));
      if(!feas) return;
      const start=$('#g-from').valueAsNumber, end=$('#g-to').valueAsNumber, onboard=$('#g-onboard').valueAsNumber;
      const hours=$('#g-hours').valueAsNumber;
      if(![start,end,onboard,hours].every(Number.isFinite)||!$('#g-hours').validity.valid||!$('#g-pass').validity.valid){
        feas.textContent='请补全日期，每周投入 2 至 60 小时，匹配分范围为 0 至 100。';return;
      }
      if(start>end||end>onboard){
        feas.textContent='请检查日期，投递开始日应不晚于截止日，截止日应不晚于入职日。';return;
      }
      const candidates=list.filter(r=>r.gate.ok);
      if(!candidates.length){feas.textContent='所选岗位均未通过资格筛查，请先核对投递要求。';return;}
      const f=planFeasibility(candidates,12);
      const capacity=Math.floor(((end-start)/86400000+1)*hours/7);
      const need=f.totalDays*2;
      feas.innerHTML=`<div class="hr"></div><div class="gap">
        <div class="gap-t"><strong>投递期可投入 ${capacity} 小时</strong>
        <span class="days">${need?'预计需 '+need+' 小时，'+(need>capacity?'还差 '+(need-capacity)+' 小时':'时间足够'):'暂无已识别的必备技能缺口'}</span></div>
        <p>${f.gaps.map(g=>esc(g.key)+' '+g.days*2+' 小时').join(' · ')}</p>
        <p class="hint">按每天学习 2 小时换算，统计已选且未发现硬性冲突的 ${candidates.length} 个岗位。实际到岗时间和未识别的要求仍需核对。</p>
      </div>`;
    }

    const recSearch = document.getElementById('rec-search');
    if(recSearch) recSearch.addEventListener('input', ()=>{
      recKeyword = recSearch.value.trim();
      recPage = 1;
      renderRec(true);
    });

    const alignSearch = document.getElementById('align-search');
    if(alignSearch) alignSearch.addEventListener('input', ()=>{
      alignSearchKw = alignSearch.value.trim();
      paintAlignTabs();
    showAlign(document.getElementById('align-select').value);
    });

    const btnAll = document.getElementById('rec-all');
    if(btnAll) btnAll.addEventListener('click', ()=>{
      savePicks(new Set([...picked,...recommendedIds]));
    });
    const btnNone = document.getElementById('rec-none');
    if(btnNone) btnNone.addEventListener('click', ()=>{
      savePicks(new Set());
    });

    ['g-hours','g-from','g-to','g-onboard','g-pass'].forEach(id=>{
      const el=document.getElementById(id);
      if(el) el.addEventListener('input', ()=>{if(id==='g-pass')renderRec();renderPick();});
    });

    renderGate(); renderPref(); renderRec(); renderPick();
    window.renderGoal = ()=>{ renderGate(); renderPref(); renderRec(); renderPick(); };
  })();

  function renderStock(){
    const box = document.getElementById('stock-list');
    const stats = document.getElementById('stock-stats');
    const sum = document.getElementById('stock-sum');
    const tabs = document.getElementById('stock-tabs');

    if(!box) return;

    const EVAL = (typeof STOCK_EVAL !== 'undefined') ? STOCK_EVAL : [];
    let filter = '全部';

    const stages=['现在开始','等待时机','同步推进','已完成'];
    const notes=['本周可以行动','等待报名、导师或空档','与现有任务一起做','已有可展示成果'];
    const plan=vault.read('practicePlan',{});
    const stage=x=>stages.includes(plan[x.cat]?.stage)?plan[x.cat].stage:x.stage;
    function refresh(){
      const count=g=>EVAL.filter(x=>stage(x)===g).length;
      sum.textContent=EVAL.length+' 项 · 已完成 '+count('已完成')+' 项';
      stats.innerHTML='<div class="metrics" style="padding-top:0;border:0;row-gap:24px">'+stages.map((g,i)=>`<div class="metric"><div class="k">${g}</div><div class="v">${count(g)}</div><div class="n">${notes[i]}</div></div>`).join('')+'</div><p class="hint" style="margin-top:22px">下方可以调整每项的时间和启动条件。初始安排仅供参考，不按年级限制。</p>';
      tabs.innerHTML=['全部',...stages,...EVAL.map(x=>x.cat)].map(g=>`<button type="button" class="btn sm ${g===filter?'pri':''}" data-sf="${g}">${g}${stages.includes(g)?' '+count(g):''}</button>`).join('');
      const items=EVAL.filter(x=>filter==='全部'||filter===stage(x)||filter===x.cat);
      box.innerHTML=items.map(x=>`<section class="gap stock-item"><div class="gap-t"><strong>${esc(x.name)}</strong><span class="pill">${x.cat}</span></div>
        <p>${esc(x.why)} ${esc(x.verdict)}</p><p>可交付成果 · ${esc(x.evidence)}</p>
        <div class="editgrid"><label>时间安排<select data-stage="${x.cat}">${stages.map(g=>'<option '+(stage(x)===g?'selected':'')+'>'+g+'</option>').join('')}</select></label>
        <label>启动条件或下一步<input maxlength="160" placeholder="例如，等报名开放后组队" data-note="${x.cat}" value="${esc(plan[x.cat]?.note||'')}"></label></div></section>`).join('')||'<p>此阶段暂无安排，切换到全部可调整时间。</p>';
    }
    tabs.onclick=e=>{if(e.target.dataset.sf){filter=e.target.dataset.sf;refresh()}};
    box.oninput=e=>{
      const {stage:s,note:n}=e.target.dataset,k=s||n;if(!k)return;
      plan[k]={...plan[k],[s?'stage':'note']:e.target.value};
      try{vault.write('practicePlan',plan)}catch{sum.textContent='未能保存，请检查本地空间';return}
      if(s)refresh();
    };
    window.renderStock=refresh;refresh();
  }
  renderStock();


  if (typeof buildResumeUI === 'function') buildResumeUI();
  if (typeof buildLedgerUI === 'function') buildLedgerUI();

  window.renderHome = renderHome;
  window.renderGaps = renderGaps;
  window.renderProfile = renderProfile;
  renderHome(); renderGaps(); renderProfile();

  window.rebuildAll = function(){
    if(typeof saveResumeEdit==='function')saveResumeEdit();
    RESULTS = computeResults();
    window.RESULTS = RESULTS;
    window.dispatchEvent(new Event('jobschange'));

    ['renderHome','renderGaps','renderPlan','renderGoal','renderProfile'].forEach(fn=>{
      if(typeof window[fn] === 'function'){ try{ window[fn](); }catch(e){ console.warn(fn, e); } }
    });
    if(typeof buildLedgerUI === 'function'){ try{ buildLedgerUI(); }catch(e){} }
    if(typeof buildResumeUI === 'function'){ try{ buildResumeUI(); }catch(e){} }
    if(window.buildToc) window.buildToc();
  };

  if (window.buildToc) window.buildToc();
})();

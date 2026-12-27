
(function(){
  const $ = window.$, $$ = window.$$, esc = window.esc;

  function renderSiteTable(){
    $('#site-body').innerHTML = SEARCH_SITES.map(s=>`
      <tr><td>${esc(s.name)}</td><td class="mono">${esc(s.host)}</td>
        <td><span class="pill ${s.weight>=2?'p-pass':'p-bonus'}">${s.weight}</span></td>
        <td style="color:var(--ter)">${esc(s.tip)}</td></tr>`).join('');
  }
  renderSiteTable();

  const kwInput = $('#kw');
  kwInput.addEventListener('input', ()=>{
    const v = kwInput.value.trim();
    const box = $('#kw-suggest');
    if(!v){ box.innerHTML = ''; return; }
    const rel = roleSuggest(v);
    const sk = skillSuggest(v);
    let html = '';
    if(rel.length){
      html += rel.map(r=>`<div style="width:100%;font-size:11.5px;color:var(--ter);margin-bottom:4px">联想方向：${esc(r.note)}</div>
        ${r.roles.map(x=>`<button class="btn sm" data-kw="${esc(x)}">${esc(x)}</button>`).join('')}`).join('');
    }
    if(sk.length){
      html += `<div style="width:100%;font-size:11.5px;color:var(--ter);margin:8px 0 4px">相关技能：</div>
        <span class="pill ${sk[0].level>=2?'p-pass':'p-part'}">${esc(sk[0].key)} · ${LEVEL_NAME[sk[0].level]}</span>
        ${sk.slice(1,6).map(x=>`<button class="btn sm" data-kw="${esc(x.key)}">${esc(x.key)}</button>`).join('')}`;
    }
    box.innerHTML = html;
    box.querySelectorAll('[data-kw]').forEach(b=>b.addEventListener('click',()=>{
      kwInput.value = b.dataset.kw;
      doSearch();
    }));
  });

  function doSearch(){
    const kw = kwInput.value.trim();
    if(!kw){ $('#search-out').innerHTML = '<div class="card"><div class="empty">先输一个关键词</div></div>'; return; }
    const year = $('#kw-year').value;
    const city = $('#kw-city').value;
    const queries = generateQueries(kw, {year, city});
    const prompt = buildFetchPrompt(kw, {year, city, count:6});

    const knownWords = Object.keys(EXPAND);
    const knownRoles = ROLE_HINTS.flatMap(r=>r.kw);
    const lower = kw.toLowerCase();
    const recognized = knownWords.some(k=>lower.includes(k.toLowerCase()))
      || knownRoles.some(k=>lower.includes(k.toLowerCase()) || k.toLowerCase().includes(lower));
    const warn = recognized ? '' : `
      <div class="card" style="border-top-color:#7FA6FF">
        <div class="card-h"><h3>这个词没见过</h3></div>
        <div class="fix" style="border-left-color:#7FA6FF">
          「${esc(kw)}」不在词表里，下面只是把你的原词直接当检索式，没有做同义扩展。<br>
          想拿到更好的结果，换成更常见的说法试试：后端实习、C++ 校招、算法实习、全栈开发、AI 应用。
        </div>
      </div>`;

    $('#search-out').innerHTML = warn + `
      <div class="card">
        <div class="card-h"><h3>展开后的检索式</h3><span class="sub">${queries.length} 组</span></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${queries.map(q=>`<span class="pill p-must mono">${esc(q)}</span>`).join('')}
        </div>
        <p class="hint">同义扩展帮你不漏岗：搜「后端」会自动带上「服务端」「backend」「Java 后端」「C++ 后端」等写法，避免因为 JD 用词不同而错过匹配的岗位。</p>
      </div>

      <div class="card">
        <div class="card-h"><h3>抓取指令（复制到 WorkBuddy 执行）</h3>
          <button class="btn sm" id="btn-copy-prompt" style="margin-left:auto">复制指令</button></div>
        <pre class="mono" style="background:var(--s2);border:1px solid var(--hair);border-radius:6px;padding:14px;white-space:pre-wrap;line-height:1.75;font-size:11.5px;max-height:360px;overflow:auto">${esc(prompt)}</pre>
        <p class="hint">浏览器不能直接跨域抓招聘网站（会被 CORS 拦住，也需要登录态）。所以这一步交给 WorkBuddy：它按指令去搜、去读、去脱敏，把每份 JD 落成一个文件放进 <code>02-素材/jd/</code>。收集后，请到「导入岗位」粘贴招聘文本。</p>
      </div>

      <div class="card">
        <div class="card-h"><h3>当前已收录</h3><span class="sub">${window.RESULTS.length} 份</span></div>
        <table><thead><tr><th>文件</th><th>岗位</th><th>公司</th><th>城市</th><th style="width:70px">匹配</th></tr></thead>
        <tbody>${RESULTS.slice().sort((a,b)=>b.total-a.total).map(r=>`
          <tr><td class="mono" style="color:var(--ter)">${esc(r.jd.file)}</td>
            <td><button class="job-text" data-details="${r.jd.id}">${esc(r.jd.title)}</button> ${jobLink(r.jd)}</td><td>${esc(r.jd.company)}</td><td>${esc(r.jd.city)}</td>
            <td><b class="score ${r.verdict.tone}" style="font-size:14px">${r.total}</b></td></tr>`).join('')}
        </tbody></table>
      </div>`;

    $('#btn-copy-prompt').addEventListener('click', e=>{
      navigator.clipboard.writeText(prompt).then(()=>{
        e.target.textContent = '已复制';
        setTimeout(()=>e.target.textContent='复制指令', 1600);
      }).catch(()=>{

        const r = document.createRange();
        r.selectNodeContents(document.querySelector('#search-out pre'));
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(r);
      });
    });
  }
  $('#btn-search').addEventListener('click', doSearch);
  kwInput.addEventListener('keydown', e=>{ if(e.key==='Enter') doSearch(); });

  function renderPlan(weeks){
    const res = buildPlan(weeks);
    const blocks = res.blocks, overflow = res.overflow;
    const totalDays = res.totalDays;
    const used = res.used;
    const mustCount = blocks.filter(b=>b.must>0).length;

    $('#plan-sum').textContent = `${blocks.length} 个模块 · ${mustCount} 项必备 · 占用 ${used} / ${totalDays} 天${res.rest>0?` · 余 ${res.rest} 天`:''}`;

    $('#plan-gantt').innerHTML = blocks.length ? `
      <div style="overflow-x:auto;width:100%;max-width:100%"><div class="gantt-inner" style="min-width:640px">
      ${blocks.map(b=>{
        const left = ((b.start-1)/totalDays)*100;
        const width = ((b.end-b.start+1)/totalDays)*100;
        const bg = b.synthesis ? '#7FA6FF' : (b.must>0?'#F2C14E':'#3B3476');
        const fg = b.synthesis ? '#100D24' : (b.must>0?'#100D24':'#8F87BB');
        return `<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
          <div style="width:110px;font-family:var(--serif);font-weight:800;font-size:13.5px;color:var(--ink);text-align:right">${esc(b.key)}</div>
          <div style="flex:1;height:22px;background:var(--s3);border-radius:4px;position:relative">
            <div style="position:absolute;left:${left}%;width:${width}%;height:100%;border-radius:4px;
              background:${bg};display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:600;color:${fg}">
              ${b.end-b.start+1}天
            </div>
          </div>
          <div style="width:150px;font-size:11.5px;color:var(--ter)">
            ${b.synthesis?'<span class="pill p-pass">综合</span>':''}
            ${b.must>0?`<span class="pill p-must">必备 ${b.must}</span>`:''}
            ${b.bonus>0?`<span class="pill p-bonus">加分 ${b.bonus}</span>`:''}
          </div>
        </div>`;
      }).join('')}${res.rest>0?`
      <div style="display:flex;align-items:center;gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid var(--hair)">
        <div style="width:110px"></div>
        <div style="flex:1;font-size:12px;color:var(--ter)">窗口还剩 ${res.rest} 天，但没有能整块塞进去的模块了</div>
      </div>`:''}
      </div></div>` : '<div class="empty">这段时间还不够补完第一项</div>';

    $('#plan-detail').innerHTML = blocks.map(b=>`
      <div class="card">
        <div class="card-h">
          <h3>第 ${b.start}–${b.end} 天 · ${esc(b.key)}</h3>
          <span class="sub">
            ${b.synthesis?'把前面补的东西合成一个能演示的成果':`${b.must>0?`必备 ×${b.must}　`:''}${b.bonus>0?`加分 ×${b.bonus}`:''}`}
          </span>
        </div>
        <table><thead><tr><th style="width:52px">天</th><th style="width:130px">做什么</th><th>具体动作</th><th style="width:200px">交付物</th></tr></thead>
        <tbody>${b.steps.map(s=>`
          <tr><td class="mono" style="color:var(--accent)">D${s.absDay}</td>
            <td><b style="font-weight:550">${esc(s.task)}</b></td>
            <td style="color:var(--sub)">${esc(s.detail)}</td>
            <td style="color:var(--ter)"><span class="pill p-pass">${esc(s.deliver)}</span></td></tr>`).join('')}
        </tbody></table>
        ${b.synthesis ? `
        <div class="hr"></div>
        <div class="fix" style="border-left-color:#7FA6FF">这一块不补新技能，只是把前面补的 Redis、Kafka、Docker 一起用上，做出一个能当场演示的成果。面试时讲这个，比讲四个独立的「我学过」有用。</div>`
        : `<div class="hr"></div>
        <div style="font-size:12px;color:var(--ter);margin-bottom:8px">补完这一项之后：</div>
        ${b.unlocks.length ? b.unlocks.map(u=>`
          <div class="gap s3" style="border-left-color:${u.remain.length?'var(--ok)':'var(--great)'}">
            <div class="gap-t"><strong>${esc(u.jd.title)}</strong>
              <span class="pill ${u.remain.length?'p-part':'p-pass'}">${u.remain.length?'还差 '+u.remain.join('、'):'已识别的技能缺口清零'}</span>
              <span class="days">${u.remain.length?'再 '+u.extraDays+' 天':'需复核原文'}</span></div>
            <div class="fix">当前匹配 ${u.before} 分。${u.remain.length?`补齐 ${u.remain.join('、')} 后，这份 JD 的必备项就全过了。`:'补齐后这份 JD 的必备项全部通过。'}</div>
          </div>`).join('') : '<div class="empty">这一项不影响任何 JD 的必备项</div>'}`}
      </div>`).join('') + `
      <div class="card">
        <div class="card-h"><h3>这段时间排不进</h3><span class="sub">${overflow.length} 项${res.rest>0?`　窗口余 ${res.rest} 天`:''}</span></div>
        ${overflow.length ? overflow.map(o=>{
          const short = res.rest>0 && o.span > res.rest;
          return `
          <div class="gap s2">
            <div class="gap-t"><strong>${esc(o.key)}</strong>
              ${o.must>0?`<span class="pill p-must">必备 ×${o.must}</span>`:''}
              ${o.bonus>0?`<span class="pill p-bonus">加分 ×${o.bonus}</span>`:''}
              <span class="days">需 ${o.span} 天${short?`，窗口只剩 ${res.rest} 天`:''}</span></div>
            <div class="fix">${esc((fixFor(o.key)||{}).action||'')}</div>
          </div>`;}).join('') : '<div class="empty">这段时间够用，全部排进去了</div>'}
        <p class="hint">不硬塞。排不进去的先放着——要么拉长周期，要么投递时跳过要求它们的岗位。</p>
      </div>

      <div class="card">
        <div class="card-h"><h3>刻意不排进计划的</h3></div>
        <div class="gap s3" style="border-left-color:var(--bad)">
          <div class="gap-t"><strong>Java / Spring Boot / 大数据</strong><span class="days">需 20 天以上</span></div>
          <div class="fix">这三项要么补完性价比极低（Java 21 天，只为个别岗位），要么短期补不上（大数据/湖仓）。正确做法是投递时直接跳过要求它们的岗位，把时间花在能压过 3 份以上 JD 的项上。</div>
        </div>
        <p class="hint">计划按「必备出现次数 × 10 + 加分出现次数 × 3」排序。每天按 2 小时估算。D1 是明天，不是今天。</p>
      </div>`;
  }

  $('#plan-weeks').addEventListener('change', e=>renderPlan(parseInt(e.target.value,10)));
  window.renderPlan=()=>renderPlan(Number($('#plan-weeks').value)||4);
  window.renderPlan();
})();

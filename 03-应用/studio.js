(() => {
  const root = document.querySelector('#page-discover');
  const get = id => document.getElementById(id);
  const safe = value => esc(value ?? '').replace(/"/g,'&quot;');
  const icons = {
    discover:'M3 12 12 3l9 9-9 9z M9 12l3-3 3 3-3 3z',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
    save:'M6 4h12v17l-6-4-6 4z',
    add:'M12 5v14M5 12h14', arrow:'M5 12h14m-6-6 6 6-6 6',
    check:'M4 12l5 5L20 6', link:'M5 19 19 5M6 5h13v13'
  };
  const icon = name => '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="'+icons[name]+'"/></svg>';
  const groups = [
    ['工作台',{start:'开始使用',discover:'岗位发现',goal:'投递计划',ledger:'投递记录',resume:'简历编辑'}],
    ['分析与成长',{home:'数据概览',align:'岗位对照',gaps:'能力缺口',plan:'学习计划',stock:'经历规划'}],
    ['工具',{search:'职位搜索',import:'数据导入',profile:'个人档案',projects:'项目经历',about:'评分说明'}]
  ];
  const nav=get('nav'), top=get('topnav');
  nav.querySelectorAll('.nav-div').forEach(el=>el.remove());
  for(const [label,pages] of groups){
    const heading=document.createElement('div');
    heading.className='groupname'; heading.textContent=label; nav.append(heading);
    for(const [key,name] of Object.entries(pages)){
      for(const host of [nav,top]){
        const btn=host.querySelector('[data-page="'+key+'"]')||document.createElement('button');
        if(key==='discover'||key==='projects'||key==='start'){
          btn.className=(host===nav?'nav-item':'tn')+(key==='discover'?' on':'');
          btn.dataset.page=key;
          btn.innerHTML=host===nav?icon(key==='projects'?'save':key==='start'?'add':'discover'):'';
          btn.onclick=()=>goPage(key);
        }
        btn.title=name;
        if(host===nav) btn.append(document.createTextNode(name));
        else btn.textContent=name;
        host.append(btn);
      }
    }
  }
  const wave=Array.from({length:65},(_,i)=>{
    const f=i/64;
    return '<path d="M0 '+(72+f*28)+' C145 '+(150-f*137)+' 170 '+(-104+f*280)+' 328 '+(65-f*32)+' S495 '+(50-116*f)+' 620 '+(28+f*115)+'"/>';
  }).join('');
  const missingMajor=j=>!j.majorEvidence||j.majorEvidence.startsWith('未确认');
  const status=j=>j.pastCycle?'往届招聘':j.closed?'已下线':j.deadline&&j.deadline<todayStr()?'已截止':
     j.checkState==='pending'?'待复核':j.deadline?j.deadline+' 截止':'截止日待确认';
  function reviewNote(j){
    const date=j.statusChecked||j.lastSeen;
    if(j.pastCycle)return '招聘批次已过，请查找本届公告';
    if(j.checkState==='catalogue'&&date)return date+' 仍在招聘列表中，投递入口请看原文';
    if(j.checkState==='pending')return j.statusChecked?'上次未能确认 · '+j.statusChecked:'尚需复核原文';
    if(j.checkState==='listed'&&date)return date+' 招聘页可见，投递前请再确认名额';
    return date?'来源收录于 '+date:'暂无来源核对记录';
  }
  root.innerHTML=`
    <div class="mast">
      <div class="mesh" aria-hidden="true"><svg viewBox="0 -61 620 220" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width=".85">${wave}</svg></div>
      <div><h2>岗位发现</h2><div id="coverage"></div></div>
      <button id="import-job">${icon('add')}导入岗位</button>
    </div>
    <div class="tools">
      <label class="query">${icon('search')}<input type="search" id="query" placeholder="搜公司、岗位、城市或技能" aria-label="搜索公司、职位或技能"></label>
      <button id="qualified" aria-pressed="true">${icon('check')}未发现硬性冲突</button>
      <select id="work-mode" aria-label="工作方式"><option value="">工作方式不限</option><option value="remote">可远程</option><option value="mixed">混合或协商</option><option value="onsite">明确线下</option></select>
      <select id="pay-filter" aria-label="薪资待遇"><option value="">薪资不限</option><option value="cash">标明报酬</option><option value="talk">薪资面议</option><option value="none">无薪</option><option value="unknown">薪资未明确</option></select>
      <select id="place" aria-label="城市"></select>
      <button id="saved" aria-pressed="false">${icon('save')}收藏 <span></span></button>
      <button id="clear-filters">重置</button>
    </div>
    <div class="quickrow">
      <label><input type="checkbox" id="any-major"> 专业不限</label>
      <label><input type="checkbox" id="only-intern"> 实习</label>
      <label><input type="checkbox" id="campus-only"> 校招</label>
      <label><input type="checkbox" id="dated-only"> 明确截止日</label>
      <button id="more-filters" aria-expanded="false" aria-controls="filter-drawer">更多筛选</button>
    </div>
    <div class="fine-filters" id="filter-drawer" hidden>
      <select id="major-state" aria-label="专业要求"><option value="">全部专业条件</option><option value="open">明确不限专业</option><option value="limited">有专业要求或偏好</option><option value="unknown">专业待确认</option></select>
      <select id="source-filter" aria-label="数据来源"><option value="">全部来源</option></select>
      <label><input type="checkbox" id="only-score"> 有可评分要求</label>

      <label>最低日薪 <input id="daily-min" inputmode="numeric" type="number" min="0" placeholder="不限" title="按标注的日薪下限筛选，不折算月薪、时薪"> 元</label>
      <label><input type="checkbox" id="hide-closed" checked> 隐藏下线、过期和往届</label>
      <select id="job-age" aria-label="招聘状态与核对日期"><option value="">全部核对状态</option><option value="recent">近 7 天招聘详情可见</option><option value="expired">下线、已过期或往届</option><option value="deadline">7 天内截止</option><option value="stale">超过 30 天未核对</option><option value="pending">待复核</option><option value="unknown">无核对记录</option></select>
      <button id="save-search">保存当前筛选</button><button id="recall-search">恢复我的筛选</button>
    </div>
    <div id="paid-info" hidden><span></span><label><input type="checkbox" id="checked-only"> 只看核对过原文的岗位</label></div>
    <div class="workbench">
      <div class="catalog">
        <div class="list-head"><strong id="count" aria-live="polite"></strong><button id="compare-list" title="并排比较当前结果中的 2 至 3 个岗位">岗位对比</button><select id="order" aria-label="排序方式"><option value="fit">综合推荐</option><option value="score">匹配分优先</option><option value="date">最近收录</option><option value="gaps">必备缺口最少</option></select></div>
        <div id="openings"></div>
        <div class="flip"><button id="prev-chunk">上一页</button><span id="chunk-label" aria-live="polite"></span><button id="next-chunk">下一页</button></div>
      </div>
      <article id="dossier"></article>
    </div>`;
  const batchSize=40;
  let page=0;
  get('more-filters').onclick=()=>{
    const drawer=get('filter-drawer');
    drawer.hidden=!drawer.hidden;
    get('more-filters').setAttribute('aria-expanded',String(!drawer.hidden));
    get('more-filters').textContent=drawer.hidden?'更多筛选':'收起筛选';
  };
  let saved=new Set(), current, rows=[], pool=[];
  try { saved=new Set(JSON.parse(vault.getItem('offerlab.saved')||'[]')); } catch {}
  const list=get('openings'), detail=get('dossier');
  const active=id=>get(id).getAttribute('aria-pressed')==='true';
  const set=(id,v)=>get(id).setAttribute('aria-pressed',String(v));

  const board=document.createElement('dialog');
  board.id='job-compare';
  board.setAttribute('aria-labelledby','board-title');
  document.body.append(board);
  let choices=[];
  const getTime=j=>{
    const parsed=parseDuration(j), verified=checkedInfo(j);
    return {days:verified?.days||parsed.daysPerWeek,months:verified?.months||parsed.months};
  };
  function drawBoard(){
    const selected=choices.map(id=>pool.find(x=>x.jd.id===id));
    const facts=[
      ['招聘页报酬',x=>checkedInfo(x.jd)?.payNote||x.jd.pay||'未注明'],
      ['每周出勤',x=>checkedInfo(x.jd)?.schedule||(getTime(x.jd).days?getTime(x.jd).days+' 天':'未注明')],
      ['每日工时',x=>checkedInfo(x.jd)?.hours||'未核实'],
      ['实习周期',x=>getTime(x.jd).months?getTime(x.jd).months+' 个月':'未注明'],
      ['办公方式',x=>x.remote?(checkedInfo(x.jd)?.mode||x.jd.remoteNote||'标注可远程，需确认到岗要求'):(x.cities.join('、')||'未注明')],
      ['截止日期',x=>x.jd.closed?'已下线':x.jd.deadline||'待核实'],
      ['专业条件',x=>x.jd.majorEvidence||'请查阅招聘原文'],
      ['最近核对',x=>reviewNote(x.jd)],
      ['投递资格',x=>x.gate.blocks[0]?.why||x.gate.review||x.gate.reason||'未发现硬性冲突'],
      ['技能缺口',x=>[...new Set(x.gaps.filter(g=>g.level==='必须'&&g.key!=='_hard').map(g=>g.key))].join('、')||(x.skills?'未识别到必备技能缺口':'技术信息不足')],
      ['建议先问',x=>checkedInfo(x.jd)?.question||'目前还在招吗？每周需要固定出勤几天？']
    ];
    const cell=(r,i)=>`<div class="board-position">
      <input type="search" data-find="${i}" aria-label="搜索第 ${i+1} 列岗位" placeholder="搜公司、岗位或城市">
      <select data-slot="${i}" aria-label="更换第 ${i+1} 个岗位"></select>
      <small aria-live="polite" data-hits="${i}"></small>
      <strong>${safe(r.jd.title)}</strong>
      <span>${safe(r.jd.company)}</span>
      <div><b>${r.scorable?r.total:'—'}</b> 匹配分</div></div>`;
    board.innerHTML=`<header><div><h2 id="board-title">岗位对比</h2><p>可在每列上方更换岗位，报酬和工时以双方确认为准。</p></div><button aria-label="关闭岗位对比" data-close>×</button></header>
      <div class="board-scroll"><div class="board-grid" style="--columns:${choices.length}">
        <div class="board-key">目标岗位</div>${selected.map(cell).join('')}
        ${facts.map(([name,value])=>'<div class="board-key">'+name+'</div>'+selected.map(r=>'<div>'+safe(value(r))+'</div>').join('')).join('')}
        <div class="board-key">下一步</div>${selected.map((r,i)=>`<div class="board-next"><button data-view="${i}">查看详情</button>${jobLink(r.jd)}</div>`).join('')}
      </div></div>`;
    board.querySelector('[data-close]').onclick=()=>board.close();
    board.querySelectorAll('[data-find]').forEach(input=>{
      const i=Number(input.dataset.find), pick=board.querySelector('[data-slot="'+i+'"]');
      function populate(){
        const terms=input.value.toLowerCase().trim().split(/\s+/);
        const matches=rows.filter(x=>!choices.includes(x.jd.id)&&terms.every(t=>x.text.includes(t)));
        const options=[selected[i],...matches.slice(0,80)].map(x=>new Option([x.jd.company,x.jd.title,x.jd.city].filter(Boolean).join(' · '),x.jd.id));
        pick.replaceChildren(...options);
        board.querySelector('[data-hits="'+i+'"]').textContent=matches.length>80?'另有 '+matches.length+' 个岗位，列出前 80 个':matches.length?'可更换为其他 '+matches.length+' 个岗位':'没有其他匹配岗位';
      }
      input.oninput=populate;
      populate();
    });
    board.querySelectorAll('[data-slot]').forEach(el=>el.onchange=()=>{
      const slot=el.dataset.slot, left=board.querySelector('.board-scroll').scrollLeft;
      choices[slot]=el.value;
      drawBoard();
      board.querySelector('.board-scroll').scrollLeft=left;
      board.querySelectorAll('select')[slot].focus({preventScroll:true});
    });
    board.querySelectorAll('[data-view]').forEach(btn=>btn.onclick=()=>{
      board.close();
      const index=rows.findIndex(r=>r.jd.id===choices[btn.dataset.view]);
      if(index<0)return;
      page=Math.floor(index/batchSize);
      current=rows[index].jd.id;
      paint(false);
      const target=list.querySelector('[data-row="'+index+'"]');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'nearest'});
      if(matchMedia('(max-width: 900px)').matches) detail.scrollIntoView({block:'start'});
    });
  }
  board.onclick=e=>{if(e.target===board)board.close()};
  get('compare-list').onclick=()=>{
    const local=rows.slice(page*batchSize,(page+1)*batchSize);
    choices=[...new Set([current,...local.map(x=>x.jd.id),...rows.slice(0,3).map(x=>x.jd.id)])].slice(0,3);
    drawBoard();board.showModal();
  };
  function refresh(){
    pool=window.RESULTS.map(r=>{
      const j=r.jd;
      const cities=jobCities(j);
      const skills=r.scorable;
      const fit=r.total-(skills?0:100)-(r.gate.review?8:0)-(r.dimensions<2?18:0)-(j.checkState==='pending'?15:0)
        +(j.openMajor?9:0)+(j.deadline&&!inactive(j)?7:0)+(j.lastSeen?6:0)+(r.gate.ok?0:-180);
      return {...r,cities,skills,fit,inactive:inactive(j),remote:isReallyRemote(j),text:[j.company,j.title,j.city,j.type,j.source,j.cohort,j.majorEvidence,...j.reqs.map(x=>x.text)].join(' ').toLowerCase()};
    });
  get('order').title='推荐优先展示不限专业、有截止日期和近期收录的岗位，资格受限或依据不足的排在后面。分数只衡量可评分要求的覆盖程度。';
    const city=get('place'), old=city.value;
    city.replaceChildren(new Option('全部城市',''));
    [...new Set(pool.flatMap(x=>x.cities))].filter(x=>x&&x!=='远程').sort((a,b)=>a.localeCompare(b,'zh')).forEach(x=>city.add(new Option(x,x)));
    city.value=old; if(city.selectedIndex<0) city.selectedIndex=0;
    const live=pool.filter(r=>!inactive(r.jd));
    get('coverage').textContent=pool.length.toLocaleString()+' 条记录 · '+live.filter(x=>x.jd.openMajor).length.toLocaleString()+' 条不限专业';
    const menu=get('source-filter'), prior=menu.value;
    menu.replaceChildren(new Option('全部来源',''));
    [...new Set(pool.map(x=>x.jd.source).filter(Boolean))].sort().forEach(v=>menu.add(new Option(v,v)));
    menu.value=prior;if(menu.selectedIndex<0)menu.selectedIndex=0;
    filter();
  }
  function payInfo(j){
    const value=(j.pay||'').normalize('NFKC').replace(/\s/g,'');
    if(/无薪|无偿|不提供工资|unpaid|^0元/i.test(value))return {kind:'none'};
    if(/面议|协商|待定/.test(value))return {kind:'talk'};
    const day=value.match(/(\d+(?:\.\d+)?)(?:元)?(?:[-~至—–](\d+(?:\.\d+)?))?元?(?:\/|每)(?:天|日)/)||value.match(/(?:日薪|每天|每日)[:¥￥]?(\d+(?:\.\d+)?)/);
    if(day&&Number(day[1])>0)return {kind:'cash',min:Number(day[1])};
    return {kind:/[1-9]\d*(?:\.\d+)?(?:k|千|万|元|\/月|\/小时)/i.test(value)?'cash':'unknown'};
  }
  const checks=vault.read('jobChecks',{});
  const checkedDate=j=>checks[j.id]||(j.checkState==='pending'?'':j.lastSeen||(checkedInfo(j)?'2026-12-13':''));
  const inactive=inactiveListing;
  const daysFromToday=date=>Math.round((Date.parse(date)-Date.parse(todayStr()))/86400000);
  const recent=j=>j.checkState==='listed'&&!!j.statusChecked&&daysFromToday(j.statusChecked)>=-6&&daysFromToday(j.statusChecked)<=0&&!inactive(j);
  const isIntern=j=>/实习/.test(j.majorEvidence?j.type:j.type+' '+j.title);
  const isCampus=j=>/校招|校园招聘/.test(j.majorEvidence?j.type:j.type+' '+j.title);
  function fits(x){
    const j=x.jd,p=payInfo(j),floor=Number(get('daily-min').value),pay=get('pay-filter').value;
    const age=get('job-age').value;
    if(age==='expired'?!inactive(j):get('hide-closed').checked&&inactive(j))return false;
    if(age==='deadline'&&(inactive(j)||!j.deadline||daysFromToday(j.deadline)>7))return false;
    if(age==='pending'&&j.checkState!=='pending')return false;
    if(age==='recent'&&!recent(j))return false;
    if(age==='unknown'&&(checkedDate(j)||j.statusChecked||j.checkState==='pending'))return false;
    if(age==='stale'&&(!checkedDate(j)||daysFromToday(checkedDate(j))>=-30))return false;
    if(get('any-major').checked&&!j.openMajor)return false;
    const major=get('major-state').value,source=get('source-filter').value;
    if(source&&j.source!==source)return false;
    if(major==='open'&&!j.openMajor || major==='limited'&&(j.openMajor||missingMajor(j)) || major==='unknown'&&!missingMajor(j))return false;
    if(get('only-score').checked&&!x.scorable)return false;
    if(get('dated-only').checked&&!j.deadline)return false;
    if(get('campus-only').checked&&!isCampus(j))return false;
    if(get('only-intern').checked&&!isIntern(j))return false;
    if(pay&&pay!==p.kind)return false;
    if(floor>0&&!(p.min>=floor))return false;
    const work=get('work-mode').value;
    const hybrid=/混合办公|混合到岗|需.*到现场|必要时到客户现场|协商远程|线下实践|现场实践|远程.?线下灵活|部分远程/.test([j.remoteNote,j.title].join(' '));
    if(work==='mixed')return hybrid;
    if(work==='remote')return x.remote&&!hybrid;
    if(work==='onsite')return !x.remote&&!hybrid&&/线下办公|现场办公|坐班|到岗办公|不支持远程|必须到岗/.test([j.remoteNote,j.title,...j.reqs.map(r=>r.text)].join(' '));
    return true;
  }
  let paidView=false,pendingSearch;
  const searchInputs=['query','place','order','work-mode','pay-filter','daily-min','any-major','major-state','source-filter','only-score','dated-only','campus-only','only-intern','hide-closed','checked-only','job-age'];
  const searchButtons=['qualified','saved'];
  function updateSalary(){
    const disabled=['talk','none','unknown'].includes(get('pay-filter').value);
    get('daily-min').disabled=disabled;
    if(disabled)get('daily-min').value='';
    const shortcut=get('only-intern').checked&&get('work-mode').value==='remote'&&get('pay-filter').value==='cash';
    paidView=shortcut;
    if(!shortcut)get('checked-only').checked=false;
  }
  get('save-search').onclick=()=>{
    clearTimeout(pendingSearch);
    filter(true);
    try{
      vault.write('mySearch',Object.fromEntries([...searchInputs.map(k=>[k,get(k).type==='checkbox'?get(k).checked:get(k).value]),...searchButtons.map(k=>[k,active(k)])]));
      get('recall-search').hidden=false;get('save-search').textContent='已保存';
    }catch{get('save-search').textContent='保存失败'}
  };
  get('recall-search').hidden=!vault.getItem('mySearch');
  get('recall-search').onclick=()=>{
    const prefs=vault.read('mySearch',{});
    for(const k of searchInputs){const elem=get(k);if(elem.type==='checkbox')elem.checked=!!prefs[k];else elem.value=prefs[k]??''}
    for(const k of searchButtons)set(k,!!prefs[k]);
    updateSalary();filter();
  };

  function filter(keep=false){
    clearTimeout(pendingSearch);
    get("save-search").textContent="保存当前筛选";
    const history=get('job-age').value==='expired';
    get('hide-closed').disabled=history;
    get('qualified').disabled=history;
    const words=get('query').value.toLowerCase().trim().split(/\s+/);
    const city=get('place').value, order=get('order').value;
    rows=pool.filter(x=>(history||!active('qualified')||x.gate.ok)&&fits(x)&&(!active('saved')||saved.has(x.jd.id))&&(!city||x.cities.includes(city))&&words.every(w=>x.text.includes(w)));
    get('paid-info').hidden=!paidView;
    if(paidView){
      const checked=rows.filter(r=>checkedDate(r.jd));
      get('paid-info').querySelector('span').textContent=checked.length+' 份已核对原文，另有 '+(rows.length-checked.length)+' 份待核对。薪酬按招聘页标注。';
      if(get('checked-only').checked)rows=checked;
    }
    rows.sort((a,b)=>Number(!!a.inactive)-Number(!!b.inactive)||(order==='fit'?Number(a.jd.checkState==='pending')-Number(b.jd.checkState==='pending'):0)||(paidView&&order==='fit'?leadRank(b.jd)-leadRank(a.jd):0)||(order==='fit'?b.fit-a.fit:order==='date'?String(b.jd.collectedAt||'').localeCompare(a.jd.collectedAt||''):order==='gaps'?a.mustGapCount-b.mustGapCount:0)||b.total-a.total);
    get('compare-list').disabled=rows.length<2;
    get('count').textContent=rows.length+' 个岗位';
    get('saved').querySelector('span').textContent=pool.filter(x=>saved.has(x.jd.id)).length;
    if(!keep||!rows.some(x=>x.jd.id===current)) current=rows[0]?.jd.id;
    page=Math.floor(Math.max(0,rows.findIndex(x=>x.jd.id===current))/batchSize);
    paint(keep);
  }
  get('prev-chunk').onclick=()=>movePage(-1);
  get('next-chunk').onclick=()=>movePage(1);
  function movePage(delta){
    if(!rows[(page+delta)*batchSize])return;
    page+=delta;current=rows[page*batchSize].jd.id;paint(false);
  }
  function paint(keep){
    const scroll=keep?list.scrollTop:0;
    const start=page*batchSize,end=Math.min(start+batchSize,rows.length);
    get('prev-chunk').disabled=page===0;
    get('next-chunk').disabled=end>=rows.length;
    get('chunk-label').textContent=rows.length?(start+1)+'–'+end+' / '+rows.length:'暂无结果';
    list.innerHTML=rows.slice(start,end).map(({jd:j,total,gate,remote,scorable},i)=>`
      <div class="opening" data-selected="${j.id===current}">
        <button class="choice" data-row="${start+i}" aria-pressed="${j.id===current}">
          <strong>${safe(j.title)}</strong>
          <span>${safe(j.company)}${j.openMajor?' · 不限专业':''}</span>
          <small>${safe([inactive(j)||j.checkState==='pending'?status(j):j.deadline?j.deadline+' 截止':recent(j)?'近期可见':'',paidView?(checkedDate(j)?'已核对':'待核对'):j.city,paidView&&checkedInfo(j)?'每周 '+checkedInfo(j).days+' 天':remote?'可远程':'',j.pay||'薪资未注明',gate.review].filter(Boolean).join('  ·  '))}</small>
          <b>${!gate.ok?'受限':scorable?total:'—'}</b>
        </button>
        <button class="bookmark" data-save="${start+i}" aria-label="${saved.has(j.id)?'取消收藏':'收藏'}${safe(j.title)}" aria-pressed="${saved.has(j.id)}">${icon('save')}</button>
      </div>`).join('')||'<p class="blank">没有符合筛选条件的岗位</p>';
    list.scrollTop=scroll;
    inspect();
  }
  function inspect(){
    const r=rows.find(x=>x.jd.id===current);
    if(!r){
      if(!pool.length){
        detail.innerHTML='<div class="blank">还没有岗位。先粘贴一份 JD，或开启内置岗位库。<button id="first-job">导入岗位</button></div>';
        get('first-job').onclick=()=>get('import-job').click();return;
      }
      detail.innerHTML='<div class="blank">试试其他关键词，或放宽筛选条件。<br><button id="reset-empty">取消筛选</button></div>';
      get('reset-empty').onclick=()=>reset(false);
      return;
    }
    const {jd:j,gate}=r;
    const skills=[...new Set(j.reqs.filter(q=>q.level!=='参考').flatMap(q=>q.keys||[]))];
    const proven=skills.filter(k=>skillLevel(k)>=2);
    const gaps=[...new Set(r.gaps.filter(g=>g.level==='必须'&&g.key!=='_hard').map(g=>g.key))];
    const review=gate.review;
    const checked=gate.ok?(review||'通过资格初筛'):gate.blocks[0]?.why||gate.reason;
    const match=proven.map(k=>[k,projectFor(normKey(k))?.[0]]).find(x=>x[1]);
    const href=/^https?:\/\//i.test(j.url)?'<a href="'+safe(j.url)+'" target="_blank" rel="noopener noreferrer">招聘原文 '+icon('link')+'</a>':'';
    detail.innerHTML=`
      <div class="job-head">
        <div><div class="employer">${safe(j.company)}</div><h3>${safe(j.title)}</h3>
        <div class="facts">${safe([j.city,j.type,j.pay,j.deadline&&j.deadline+' 截止'].filter(Boolean).join('   /   '))}</div></div>
        <div class="rating"><strong>${r.scorable?r.total:'—'}</strong><span>${r.scorable?'匹配分 · '+r.dimensions+' 个维度':'评分依据不足'}</span></div>
      </div>
      ${j.majorEvidence?'<div class="evidence-strip"><b>'+safe(j.majorEvidence)+'</b> · '+safe(j.cohort||'届别需确认')+'<br>'+safe(j.summary||"")+(j.deadline||(j.summary||'').includes('截止日')?'':'<br>未写明确切截止日，请先确认投递窗口。')+'</div>':''}
      <div class="actions">
        <button class="primary" id="tailor">按此岗位改简历 ${icon('arrow')}</button>
        <button id="pick"></button>
        ${href}
      </div>
      <div class="fine-filters"><span>${safe(status(j))} · ${safe(reviewNote(j))}${checks[j.id]?' · 手动核对 '+safe(checks[j.id]):''}</span>
      <button id="mark-checked">我已核对原文</button></div>
      ${jobNotes(j)}<div class="evidence">
        <h4>匹配分析</h4>
        <div><span>投递资格</span><div><b class="${gate.ok&&!review&&gate.timing.level!=='tight'?'good':'caution'}">${safe(checked)}</b><p>${safe(gate.timing.note)}</p></div></div>
        <div><span>已有技能</span><div>${proven.map(s=>'<em>'+safe(s)+'</em>').join('')||(skills.length?'暂无项目级技能匹配':'技能信息不足，分数仅供参考')}${match?'<p>'+safe(match[0]+' · '+match[1])+'</p>':''}</div></div>
        <div><span>技能缺口</span><div>${safe(gaps.join('、')||(r.mustGapCount?r.mustGapCount+' 条要求待核对':(skills.length?'未发现明确缺口':'需核对具体技术要求')))}</div></div>
      </div>
      <div class="requirements"><h4>岗位要求 <button id="compare">逐条对照 ${icon('arrow')}</button></h4>
        ${j.reqs.map(q=>{
          const keys=[...new Set(q.keys||[])];
          const lines=keys.map(k=>{
            const list=projects.filter(p=>p.stack.some(v=>normKey(v)===normKey(k)));
            const label=list.length?'项目提及 · '+list.map(p=>p.name).join('、'):skillLevel(k)>0?'有自评，暂无对应项目':'档案未记录';
            return '<small style="display:block;white-space:normal;margin-top:5px;color:var(--sub)">'+safe(k+' · '+label)+'</small>';
          });
          return '<div><small>'+safe(q.level)+'</small><span>'+safe(q.text)+lines.join('')+'</span></div>';
        }).join('')}
        <footer>${safe([j.source,j.collectedAt&&j.collectedAt+' 收录'].filter(Boolean).join(' · '))}</footer>
      </div>`;
    detail.scrollTop=0;
    get('mark-checked').onclick=()=>{
      const next={...checks,[j.id]:todayStr()};
      try{vault.write('jobChecks',next)}catch{alert('未能保存核对日期。');return}
      Object.assign(checks,next);filter(true);
    };
    get('tailor').onclick=()=>{goPage('resume');if(get('resume-select').value!==j.id) switchResume(j.id)};
    get('compare').onclick=()=>{goPage('align');get('align-select').value=j.id;showAlign(j.id)};
    get('pick').onclick=()=>offerPlan.toggle(j.id);
    paintPlan();
  }
  function paintPlan(){
    if(get('pick')) get('pick').innerHTML=offerPlan.has(current)?icon('check')+'已加入计划':icon('add')+'加入计划';
  }
  list.onclick=e=>{
    const btn=e.target.closest('button'); if(!btn) return;
    if(btn.dataset.save!==undefined){
      const id=rows[btn.dataset.save].jd.id;
      const next=new Set(saved);
      if(next.has(id)) next.delete(id); else next.add(id);
      try{vault.setItem('offerlab.saved',JSON.stringify([...next]))}catch{alert('收藏没有保存，请检查浏览器的本地存储空间。');return}
      saved=next;
      filter(true);
      list.querySelector('[data-save="'+btn.dataset.save+'"]')?.focus({preventScroll:true});
      return;
    }
    current=rows[btn.dataset.row].jd.id;
    list.querySelectorAll('.choice').forEach(b=>{
      b.setAttribute('aria-pressed',b===btn);
      b.parentNode.dataset.selected=String(b===btn);
    });
    inspect();
    if(matchMedia('(max-width: 900px)').matches) detail.scrollIntoView({block:'start'});
  };
  function reset(eligible=true,paintNow=true){
    get('job-age').value='';get('query').value='';get('place').value='';get('order').value='fit';
    get('work-mode').value=get('pay-filter').value=get('daily-min').value='';get('only-intern').checked=false;get('any-major').checked=false;get('major-state').value=get('source-filter').value='';get('only-score').checked=false;get('dated-only').checked=false;get('campus-only').checked=false;get('hide-closed').checked=eligible;get('checked-only').checked=false;updateSalary();set('saved',false);set('qualified',eligible&&mode!=='demo');if(paintNow)filter();
  }
  get('checked-only').onchange=()=>filter();
  get('clear-filters').onclick=()=>reset();
  function quickPicks(host){
    const live=pool.filter(x=>!x.inactive).map(x=>x.jd);
    const picks=[
      ['intern','不限专业实习',j=>j.openMajor&&isIntern(j)],
      ['campus','不限专业校招',j=>j.openMajor&&isCampus(j)],
      ['recent','近 7 天招聘详情可见',recent]
    ];
    host.replaceChildren();
    for(const [key,label,test] of picks){
      const count=live.filter(test).length;
      if(!count) continue;
      const btn=document.createElement('button');
      btn.type='button';btn.dataset.pickJobs=key;
      btn.textContent=label;
      const value=document.createElement('strong');
      value.textContent=count.toLocaleString();
      btn.append(value);
      btn.onclick=()=>{
        reset(false,false);
        get('hide-closed').checked=true;
        if(key==='recent'){
          get('job-age').value='recent';
          if(get('filter-drawer').hidden)get('more-filters').click();
        }else{
          get('any-major').checked=true;
          get('major-state').value='open';
          get(key==='intern'?'only-intern':'campus-only').checked=true;
        }
        filter();
        goPage('discover');
      };
      host.append(btn);
    }
    host.hidden=!host.children.length;
  }
  window.addEventListener('offerpicks',()=>{
    const host=get('quick-picks');
    if(host)quickPicks(host);
  });

  get('import-job').onclick=()=>{if(get('kind').value!=='jobs'){
      if(get('incoming').value&&!confirm('切换到岗位导入将清空当前批量输入，继续吗？'))return;
      get('kind').value='jobs';get('kind').dispatchEvent(new Event('change'));
    }
    goPage('import');if(!get('incoming').value)get('quick').open=true;
    get('kind').scrollIntoView({block:'start'})};
  for(const id of searchButtons)get(id).onclick=()=>{set(id,!active(id));filter()};

  for(const id of searchInputs)get(id).oninput=()=>{
    clearTimeout(pendingSearch);
    if(id==='query'){pendingSearch=setTimeout(()=>filter(),140);return;}
    if(id==='any-major')get('major-state').value=get(id).checked?'open':'';
    if(id==='major-state')get('any-major').checked=get(id).value==='open';
    if(id==='campus-only'&&get(id).checked)get('only-intern').checked=false;
    if(id==='only-intern'&&get(id).checked)get('campus-only').checked=false;
    updateSalary();filter()
  };
  window.addEventListener('planchange',paintPlan);
  window.addEventListener('jobschange',()=>{
    refresh();
    const host=get('quick-picks');
    if(host)quickPicks(host);
  });
  window.addEventListener('offerpage',e=>{
    top.querySelector('.on')?.scrollIntoView({block:'nearest',inline:'nearest'});
    if(e.detail==='discover') paintPlan();
  });
  if(location.hash!=='#paid'&&bundled){
    get('any-major').checked=false;
    if(mode==='demo')set('qualified',false);
    get('order').value='fit';
  }
  if(location.hash==='#paid'){get('only-intern').checked=true;get('work-mode').value='remote';get('pay-filter').value='cash';updateSalary();get('checked-only').checked=true;}
  refresh();
})();

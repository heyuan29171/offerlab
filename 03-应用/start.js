(()=>{
 const el=id=>document.getElementById(id), h=cleanHTML, demo=mode==='demo';
 const doc=(page)=>el('page-'+page);
 const names={profile:'个人档案',projects:'项目经历',jobs:'岗位库'};
 const samples={
 profile:'学历：本科\n毕业年份：2028\n实习周数：12\n技能：Python:2, Git:2, MySQL:1\n简介：关注数据分析和后端开发。',
 projects:'项目名称：校园活动日历\n角色：独立开发\n时间：2026\n技术栈：Python、SQLite\n成果：实现按日期查询活动；支持导出报名清单',
 jobs:'公司：示例科技（虚构）\n岗位：后端开发实习生\n类型：日常实习\n城市：杭州\n远程：是\n要求：熟悉 Python\n了解 SQL\n加分项：使用过 Docker'
 };
 const csv={profile:'姓名,学校,专业,学历,毕业年份,实习周数,技能,简介,手机,邮箱,作品链接,荣誉\n,,,,,,,,,,,',projects:'项目名称,角色,时间,技术栈,成果\n校园活动日历,独立开发,2026,Python、SQLite,实现活动查询；支持导出清单',jobs:'公司,岗位,城市,类型,薪资,远程,届别,截止日期,链接,要求,加分项\n示例科技（虚构）,开发实习生,杭州,实习,面议,是,,,,熟悉 Python；了解 Git,Docker'};
 function save(filename,text){
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 }
 function write(k,v,page){
   if(!persistent){alert('当前环境禁止本地存储，请用普通浏览器打开文件。');return}
   try{vault.write(k,v);switchSpace(mode,page)}catch{alert('保存失败，请检查浏览器存储空间。')}
 }
 function header(title,subtitle){return '<div class="hd"><div><h2>'+title+'</h2><p>'+subtitle+'</p></div></div>'}
 const button=(key,label,primary=false)=>'<button class="btn '+(primary?'pri':'')+'" data-command="'+key+'">'+label+'</button>';
 const tools=k=>'<div class="start-actions">'+button('load-'+k,'批量导入')+button('export-'+k,'导出'+names[k])+'</div>';
 const latestCheck=PUBLIC_JOBS.reduce((last,j)=>j.statusChecked>last?j.statusChecked:last,'');
 const modeText=demo?'演示空间 · 虚构数据':'个人空间 · 本机保存';
 el('nav').insertAdjacentHTML('afterbegin','<button class="space-label" data-command="start">'+modeText+'</button>');
 doc('start').innerHTML=`
  <div class="intro"><div class="start-eyebrow">OFFERLAB　 /　求职工作台</div>
  <h2>先找岗位，再对照你的经历</h2>
  <p>${bundled?'收录 '+PUBLIC_JOBS.length.toLocaleString()+' 条公开岗位记录。'+(latestCheck?'最近一次分批复核在 '+h(latestCheck)+'。':''):'当前仅查看自己导入的岗位。'}</p>
  <div id="quick-picks" aria-label="快捷筛选"></div>
  <div class="start-actions">${button('demo',demo?'查看岗位':'切换到演示空间',true)}${button('mine',demo?(area('mine').getItem('profile')?'回到个人空间':'从零建立档案'):'继续完善档案')}</div>
  <p class="explain">${demo?'演示使用虚构档案。':''}招聘页可见时也可能已招满，请以投递入口为准。</p></div>
  <div class="space-title"><h3>${modeText}</h3><span>${persistent?'数据保存在当前浏览器，不自动上传':'存储不可用，请使用普通浏览器打开'}</span></div>
  <div class="setup-grid">${Object.entries(names).map(([k,n],i)=>`<section><small>0${i+1}</small><h3>${n}</h3><p>${[userProfile.grade?userProfile.degree+' · '+userProfile.grade+' 届 · '+Object.keys(userProfile.skills).length+' 项技能':'先填学历、毕业年份、可实习时间和技能。姓名可留空。',projects.length?projects.length+' 个项目，可独立编辑或迁移':'选填。补充技术栈和成果，为简历提供证据。',allJds().length+' 个岗位，可只使用你导入的数据'][i]}</p>${button(k==='jobs'?'import':k,['填写档案','管理项目','管理岗位'][i])}</section>`).join('')}</div>
  <div class="card"><div class="space-title"><h3>数据管理</h3>${button('clear','清空当前空间')}</div>
  <p>换电脑或浏览器时，请备份整个空间。备份含联系方式、项目、自建岗位、投递记录、简历和偏好，未加密，请勿公开。单项导出只保存对应资料。</p>
  <div class="start-actions"><button id="backup-space" class="btn pri">备份整个空间</button><button id="restore-space" class="btn">从备份恢复</button><input id="backup-input" type="file" accept=".json" hidden><output id="backup-message" role="status"></output></div>
  <div class="start-actions">${Object.keys(names).map(k=>button('export-'+k,'导出'+names[k])).join('')}${button('discover','打开岗位发现',true)}</div></div>`;
 window.dispatchEvent(new Event("offerpicks"));
 const fields=[['name','姓名'],['school','学校'],['major','专业'],['degree','学历 *'],['grade','毕业年份 *'],['weeks','可连续实习周数 *'],['phone','电话'],['email','邮箱'],['website','作品链接'],['summary','个人简介'],['awards','竞赛与荣誉'],['skills','技能自评 *']];
 const skillText=Object.entries(userProfile.skills).map(([k,v])=>k+':'+v).join(', ');
 doc('profile').innerHTML=header('个人档案',modeText+'。姓名和联系方式均可留空。')+tools('profile')+`
 <form class="card editgrid" id="profile-form">${fields.map(([key,label])=>{
 const value=h(key==='skills'?skillText:userProfile[key]);
 return '<label class="'+(['summary','skills','awards'].includes(key)?'wide':'')+'">'+label+
 (key==='degree'?'<select name="degree"><option value="">选择学历</option>'+['大专','本科','硕士','博士'].map(v=>'<option '+(v===userProfile.degree?'selected':'')+'>'+v+'</option>').join('')+'</select>':
 ['summary','skills','awards'].includes(key)?'<textarea rows="2" name="'+key+'" placeholder="'+(key==='skills'?'Python:2, Git:1':'选填')+'">'+value+'</textarea>':'<input name="'+key+'" value="'+value+'" type="'+(key==='email'?'email':['grade','weeks'].includes(key)?'number':'text')+'">')+'</label>'}).join('')}
 <div class="wide"><p>0 未接触　1 了解　2 做过项目　3 独立交付。选技能和等级可直接添加或更新。</p>
 <div class="start-actions"><select id="skill-key">${SKILLS.map(k=>'<option>'+h(k)+'</option>').join('')}</select><select id="skill-level"><option>2</option><option>1</option><option>3</option><option>0</option></select><button type="button" class="btn" id="add-skill">添加技能</button></div>
 <button class="btn pri">保存档案并重新匹配</button> <output role="status"></output></div></form>`;
 const form=el('profile-form');
 el('add-skill').onclick=()=>{
   const skill=el('skill-key').value;
   const box=form.elements.skills;
   box.value=[...splitList(box.value).filter(x=>x.split(/[:：=]/)[0].trim().toLowerCase()!==skill.toLowerCase()),skill+':'+el('skill-level').value].join(', ');
 };
 form.onsubmit=e=>{e.preventDefault();try{write('profile',profileData(Object.fromEntries(new FormData(form))),'start')}catch(err){form.querySelector('output').textContent=err.message}};
 doc('projects').innerHTML=header('项目经历','项目用于匹配证据和简历排序，不会替你提高技能自评。')+tools('projects')+`
 <form class="card editgrid" id="project-form"><label>项目名称 *<input name="name" required></label><label>担任角色<input name="role"></label><label>时间<input name="time"></label><label>技术栈 *<input name="stack" placeholder="Python、SQLite" required></label>
 <label class="wide">成果 *<textarea name="highlights" rows="3" required placeholder="每行一条，写清具体做了什么"></textarea></label><div class="wide"><button class="btn pri">保存项目</button> <button type="reset" class="btn">取消编辑</button> <output></output></div></form>
 ${projects.map((x,i)=>`<div class="card"><div class="space-title"><h3>${h(x.name)}</h3><div>${button('edit-'+i,'编辑')} ${button('delete-'+i,'删除')}</div></div><p>${h([x.role,x.time,...x.stack].filter(Boolean).join(' · '))}</p>${x.highlights.map(a=>'<p>'+h(a)+'</p>').join('')}</div>`).join('')||'<p>当前未添加项目。</p>'}`;
 let editing=-1;
 const pf=el('project-form');
 pf.onreset=()=>{editing=-1;pf.querySelector('output').textContent=''};
 pf.onsubmit=e=>{
   e.preventDefault();
   try{
     const item=projectData(Object.fromEntries(new FormData(pf)));
     if(projects.some((x,i)=>i!==editing&&x.name.toLowerCase()===item.name.toLowerCase()))throw Error('项目名称重复，请编辑原记录。');
     const list=projects.slice();list[editing<0?list.length:editing]=item;write('projects',list,'projects');
   }catch(err){pf.querySelector('output').textContent=err.message}
 };
 doc('import').innerHTML=header('数据导入','选择资料类型，上传文件或直接粘贴内容。先检查预览，再确认保存。')+`
 <div class="card"><div class="space-title"><h3>岗位来源</h3>${button('bundle',bundled?'仅使用自建岗位库':'启用内置岗位库')}</div>
 <p>内置 ${PUBLIC_JOBS.length} 份 · ${bundled?'已启用':'已停用'}　个人导入 ${window.JDS_IMPORTED.length} 份。切换来源不会删除记录。</p></div>
 <div class="card"><div class="start-actions"><select id="kind" aria-label="导入类型"><option value="jobs">岗位库</option><option value="projects">项目经历</option><option value="profile">个人档案</option></select>
 <input id="file-input" type="file" accept=".csv,.json,.txt,.tsv,.md">${button('sample','填入示例')}${button('csv','下载 CSV 模板')}</div>
 <p id="import-help"></p>
 <details id="quick"><summary>只有招聘原文？展开填写公司与岗位，再把要求粘到下方</summary>
 <div class="editgrid"><label>公司<input id="quick-company"></label><label>岗位名称<input id="quick-title"></label><label>城市<input id="quick-city"></label><label>薪资<input id="quick-pay"></label><label>原始链接<input id="quick-url"></label><label>支持远程<input type="checkbox" id="quick-remote"></label></div></details><textarea id="incoming" rows="9" aria-label="导入内容"></textarea>
 <div class="start-actions">${button('preview','检查并预览',true)}${button('erase','清空输入')}</div><div id="report" aria-live="polite"></div></div>
 <div class="card"><div class="space-title"><h3>自建岗位</h3>${button('export-jobs','导出自建岗位')}</div>
 ${window.JDS_IMPORTED.map((j,i)=>'<div class="space-title"><span>'+h(j.company+' · '+j.title)+'</span>'+button('drop-'+i,'移除')+'</div>').join('')||'<p>暂无导入记录。</p>'}</div>`;
 const kind=el('kind'),incoming=el('incoming'),report=el('report'),file=el('file-input');
 let pending=null;
 function invalidate(){pending=null;report.replaceChildren()}
 const quick=el('quick');
 quick.querySelector('summary').textContent='粘贴招聘网页文字，提取岗位信息';
 quick.querySelector('.editgrid').insertAdjacentHTML('beforeend','<label>岗位类型<input id="quick-type" placeholder="日常实习、校招等"></label><label>截止日期<input type="date" id="quick-end"></label><label>毕业届别<input id="quick-grade"></label>');
 quick.querySelector('.editgrid').insertAdjacentHTML('beforebegin','<div class="editgrid"><label class="wide">招聘页原文<textarea id="job-raw" rows="5" placeholder="粘贴公司、岗位、薪资、任职要求和招聘链接等内容"></textarea></label></div><div class="start-actions"><button class="btn" id="job-extract">提取并填入</button><span id="job-status" role="status"></span></div>');
 el('job-raw').oninput=()=>{el('job-status').textContent='请重新提取后核对下方字段。';invalidate()};
 el('job-extract').onclick=()=>{
  const raw=el('job-raw').value.trim();if(!raw){el('job-status').textContent='请先粘贴招聘页文字。';return}
  if((incoming.value.trim()||el('quick-title').value)&&!confirm('用提取结果替换当前未保存的岗位输入？'))return;
  invalidate();
  const lines=raw.split(/[\r\n]+/).map(t=>t.trim()).filter(Boolean);
  const grab=pattern=>raw.match(pattern)?.[1]?.trim()||'';
  const deadline=raw.match(/(?:截止日期|截止时间|投递截止|截止)\s*[:：]?\s*(20\d\d)[年.\/-](\d\d?)[月.\/-](\d\d?)/);
  const values={
   title:grab(/^(?:岗位名称|职位名称|招聘岗位|职位|岗位)\s*[:：]\s*([^\n|｜]+)/m)||lines.find(l=>l.length<50&&!/[：:]/.test(l)&&/实习生|工程师|产品经理|开发岗|设计师|分析师/.test(l))||'',
   company:grab(/^(?:企业名称|公司名称|公司|企业|招聘单位)\s*[:：]\s*([^\n|｜]+)/m)||lines.find(l=>l.length<50&&l.endsWith('有限公司'))||'',
   pay:grab(/^(?:薪资待遇|薪酬|日薪|薪资|报酬)\s*[:：]\s*([^\n|｜]+)/m)||grab(/(\d+(?:\s*[-至~—]\s*\d+)?\s*(?:元)?\s*\/\s*(?:天|日|月|小时)|面议|无薪)/),
   city:grab(/^(?:工作地点|工作城市|城市|地点)\s*[:：]\s*([^\n|｜]+)/m),
   url:grab(/(https?:\/\/[^\s。；，]+)/i),
   type:grab(/(日常实习|暑期实习|寒假实习|校园招聘|校招|社招)/)||(/实习/.test(raw)?'实习':''),
   grade:grab(/(?:毕业届别|届别|毕业要求)\s*[:：]\s*([^\n|｜]+)/)||grab(/(20\d\d\s*届(?:及以后)?)/),
   end:deadline?[deadline[1],deadline[2].padStart(2,'0'),deadline[3].padStart(2,'0')].join('-'):''
  };
  if(/^日薪\s*[:：]/m.test(raw)&&/^\d+([-~]\d+)?元?$/.test(values.pay))values.pay+='/天';
  for(const [key,value] of Object.entries(values))el('quick-'+key).value=value;
  el('quick-remote').checked=isReallyRemote({title:values.title,remoteNote:raw,city:values.city,reqs:[]})&&!/需协商|混合办公|部分远程/.test(raw);
  const start=lines.findIndex(t=>/^(工作职责|岗位职责|职位描述|岗位要求|任职要求|任职资格)/.test(t));
  incoming.value=lines.slice(Math.max(start,0)).filter(l=>!Object.values(values).includes(l)&&!/^(公司|企业|岗位名称|职位名称|工作地点|城市|薪资|地点|链接|网址|截止日期|届别|薪酬|工作城市|日薪|工作方式)\s*[:：]|https?:\/\//.test(l)).join('\n');
  el('job-status').textContent='请核对提取结果和下方要求，补齐公司、职位及要求后点击「检查并预览」。';
 };
 el('quick').oninput=invalidate;
 el('quick').querySelector('summary').onclick=invalidate;
 function cleanQuick(){el('job-raw').value='';el('job-status').textContent='';el('quick').open=false;el('quick').querySelectorAll('input').forEach(x=>{x.value='';x.checked=false})}
 function change(){cleanQuick();el('quick').hidden=kind.value!=='jobs';invalidate();file.value='';incoming.value='';incoming.placeholder=samples[kind.value];el('import-help').textContent='支持 UTF-8 文本、CSV、TSV、JSON。'+(kind.value==='profile'?'确认后只替换当前档案，项目不变。':'按示例字段分段，重复记录跳过。')}
 change();kind.onchange=change;incoming.oninput=invalidate;
 file.onchange=async()=>{
   invalidate();cleanQuick();const f=file.files[0];if(!f)return;
   incoming.value='';
   try{if(f.size>5000000)throw Error('文件超过 5 MB，请拆分。');const value=await f.text();if(file.files[0]!==f)return;incoming.value=value;preview()}catch(e){report.textContent=e.message}
 };
 function preview(){
   invalidate();
   try{
    let content=incoming.value;
    if(kind.value==='jobs'&&el('quick').open){
      const title=el('quick-title').value.trim();
      if(!title||!el('quick-company').value.trim()||!content.trim())throw Error('请补充公司、岗位名称和要求正文。');
      const lines=content.split(/[\n；]+/).map(s=>s.trim()).filter(Boolean);
      let level='必须';const reqs=[];
      for(let line of lines){
        const part=line.match(/^(工作职责|岗位职责|职位描述|岗位要求|任职要求|任职资格|加分项|优先条件)[：:]?\s*(.*)$/);
        if(part){level=/加分|优先/.test(part[1])?'加分':/职责|描述/.test(part[1])?'参考':'必须';line=part[2]}
        if(line)reqs.push({text:line,level});
      }
      content=JSON.stringify({company:el('quick-company').value.trim(),title,city:el('quick-city').value.trim(),url:el('quick-url').value.trim(),pay:el('quick-pay').value.trim(),type:el('quick-type').value,deadline:el('quick-end').value,graduateLimit:el('quick-grade').value,remote:el('quick-remote').checked,reqs});
    }
    const {good,errors,duplicates}=parseInputs(kind.value,content);
    const detail=good.slice(0,30).map(x=>{
      const text=kind.value==='jobs'?[x.company,x.title,x.city,x.type,x.remote?'可远程':'',x.pay,x.graduateLimit,x.deadline,x.url,...x.reqs.map(q=>q.level+' · '+q.text)]:kind.value==='projects'?[x.name,x.role,x.time,...x.stack,...x.highlights]:[x.name,x.school,x.major,x.degree,x.grade+' 届',x.weeks+' 周',x.phone,x.email,x.website,x.summary,x.awards,...Object.entries(x.skills).map(([k,v])=>k+' '+v+' 级')];
      return '<li>'+h(text.filter(Boolean).join(' ｜ '))+'</li>';
    }).join('');
    report.innerHTML='<h3>有效 '+good.length+' 条 · 重复 '+duplicates.length+' 条 · 错误 '+errors.length+' 条</h3>'+errors.map(x=>'<p class="error">'+h(x)+'</p>').join('')+(duplicates.length?'<p>已跳过 '+h(duplicates.join('、'))+'</p>':'')+'<ol>'+detail+'</ol>'+(good.length>30?'<p>仅展示前 30 条。</p>':'');
    if(kind.value==='jobs'&&good.length===1&&!errors.length){
      const job=normalizeJd(good[0],0), gate=eligibility(job);
      const skills=new Set(job.reqs.filter(q=>q.level!=='参考').flatMap(q=>q.keys));
      const gaps=[...new Set(gapsOf(job).filter(x=>x.key!=='_hard'&&x.level==='必须').map(x=>x.key))];
      const summary=document.createElement('p');
      summary.id='preview-score';
      summary.textContent='保存前试算 · '+(skills.size?'匹配 '+scoreJd(job).total+' 分':'缺少可评分技能')+
        ' · '+(gate.ok?gate.review||'未发现硬性冲突':gate.blocks[0]?.why||gate.reason)+
        (gaps.length?' · 必备技能待补充 '+gaps.join('、'):'')+'。请核对要求后再决定是否保存。';
      report.append(summary);
    }
    if(good.length&&!errors.length){pending=good;report.insertAdjacentHTML('beforeend',button('commit',kind.value==='profile'?'确认替换档案':'确认导入 '+good.length+' 条',true))}
    else if(errors.length)report.insertAdjacentHTML('beforeend','<p>请修改以上错误后重新预览，本次未写入数据。</p>');
   }catch(err){report.textContent=err.message}
 }
 document.addEventListener('click',e=>{
  const command=e.target.closest('[data-command]')?.dataset.command;if(!command)return;
  const [action,key]=command.split('-');
  if(action==='demo'||action==='mine'){
    if(mode===action)goPage(demo?'discover':'profile');
    else switchSpace(action,action==='demo'?'discover':area('mine').getItem('profile')?'start':'profile');
  }else if(action==='load'){kind.value=key;change();goPage('import')}
  else if(action==='export'){
    const data={profile:userProfile,projects,jobs:window.JDS_IMPORTED}[key];
    save('OfferLab-'+key+'.json',JSON.stringify({kind:key,version:1,data},null,2));
  }else if(action==='clear'){
    if(confirm('清空'+modeText+'的档案、项目、导入岗位、收藏、简历草稿、历史版本和投递记录？无法撤销。')){
      const root=prefix+mode+'.';
      Object.keys(storage).filter(k=>k.startsWith(root)).forEach(k=>storage.removeItem(k));
      switchSpace(mode);
    }
  }else if(action==='edit'){
    editing=Number(key);const item=projects[editing];
    for(const k of ['name','role','time','stack','highlights'])pf.elements[k].value=Array.isArray(item[k])?item[k].join(k==='stack'?'、':'\n'):item[k];
    pf.elements.name.focus();
  }else if(action==='delete'){if(confirm('删除此项目？'))write('projects',projects.filter((_,i)=>i!==Number(key)),'projects')}
  else if(action==='drop'){if(confirm('移除此岗位？'))write('offerlab.imported',window.JDS_IMPORTED.filter((_,i)=>i!==Number(key)),'import')}
  else if(action==='bundle')write('bundled',!bundled,'import');
  else if(action==='csv')save('OfferLab-'+kind.value+'.csv','\ufeff'+csv[kind.value]);
  else if(action==='sample'){cleanQuick();invalidate();incoming.value=samples[kind.value]}
  else if(action==='erase')change();
  else if(action==='preview')preview();
  else if(action==='commit'&&pending){
    if(kind.value==='profile'){if(vault.getItem('profile')&&!confirm('只替换当前个人档案，继续吗？'))return;write('profile',pending[0],'profile');}
    else if(kind.value==='projects')write('projects',projects.concat(pending),'projects');
    else {const result=importJds(pending);if(result.persisted)switchSpace(mode,'discover');else report.textContent='未能写入本地存储。'}
  }else goPage(action);
 });
 if(demo){
   const notice=document.createElement('div');notice.className='mode-notice';
   notice.innerHTML='演示空间 · 当前使用虚构档案 '+button('mine','切换到个人空间');
   document.querySelector('.main').prepend(notice);
 }
 if(!persistent){
   const warning=document.createElement('aside');
   warning.className='mode-notice no-print';
   warning.setAttribute('role','alert');
   warning.textContent='浏览器存储不可用。可以浏览岗位，刷新或关闭后本次改动会丢失。';
   document.querySelector('.main').prepend(warning);
 }
 if(location.protocol==='https:'||location.protocol==='http:'){
   const notice=document.createElement('aside');
   notice.id='online-notice';notice.className='no-print';
   notice.innerHTML='<span><b>在线演示请用虚构资料。</b>同域页面可能读取本地资料，请勿上传真实简历或恢复个人备份。</span>'+
     '<a id="download-offline" class="btn" download="OfferLab-Offline.html">下载离线版</a>';
   // Always download the pristine static file. Serializing the live DOM would
   // include profile and application records from the current browser.
   const source=new URL(document.currentScript?.src?'OfferLab-Contest.html':location.pathname,location.href);
   source.search='';source.hash='';
   notice.querySelector('a').href=source.href;
   document.querySelector('.main').prepend(notice);
   document.addEventListener('click',event=>{
     if(mode==='demo'&&event.target.closest('[data-command="mine"]')&&
        !confirm('网页版的个人空间也使用同域名存储。请仅用虚构资料测试，真实简历请下载离线版后在本机打开。继续体验？')){
       event.preventDefault();event.stopImmediatePropagation();
     }
   },true);
 }
 const page=storage.getItem(prefix+'next')||'start';storage.removeItem(prefix+'next');
 goPage(page);
})();

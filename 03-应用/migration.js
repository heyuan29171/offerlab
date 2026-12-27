// A backup contains only the selected space and the explicit application keys.
// Keep this list in sync with the validators below when adding a storage field.
(() => {
  const byId = id => document.getElementById(id);
  const fields = [
    'profile', 'projects', 'bundled', 'offerlab.imported', 'offerlab.saved',
    'offerlab.plan', 'offerlab.preferences.v1', 'offerlab.progress', 'targetDates',
    'practicePlan', 'cvDrafts', 'cvLayout', 'sentCopies', 'draftLibrary',
    'flowView', 'mySearch', 'jobChecks'
  ];
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const string = v => typeof v === 'string';
  const strings = v => Array.isArray(v) && v.every(string);
  const bundledIds = new Set(PUBLIC_JOBS.map(j=>j.id));
  // Only previously issued public ID formats may outlive the bundled catalogue.
  // They preserve history but never create new job records or application links.
  const historical = /^(?:jd-0[1-5]|jd-imp-\d{4}|sxs-[a-z0-9]{12}|am-[0-9a-f]{15}|job-[0-9a-f]{18})$/;
  const localId = v => string(v) && /^local-[a-f0-9-]+$/.test(v);
  const missingNote = count => count ? '有 '+count+' 个历史岗位已不在当前岗位库中，相关记录仍会保留。' : '';
  const date = v => string(v) && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v))
    && new Date(v).toISOString().slice(0,10) === v;
  function requireValid(ok, field) {
    if (!ok) throw Error('备份字段无效或缺少内容 · ' + field);
  }
  function validate(backup) {
    requireValid(backup?.kind === 'offerlab-space' && backup.version === 1 && object(backup.data), '格式或版本');
    if (backup.mode !== mode) throw Error('备份与当前空间不同。请先切换到对应的个人或演示空间。');
    const data = backup.data;
    requireValid(fields.every(k => Object.hasOwn(data,k)) && Object.keys(data).length === fields.length, '空间目录');
    // Only known field shapes are accepted. Reject incomplete exports, never
    // merge arbitrary objects into the active profile or into application state.
    const imported=data['offerlab.imported'];
    requireValid(Array.isArray(imported) && imported.every(j=>object(j)&&localId(j.id)), '自建岗位');
    const localIds=new Set(imported.map(j=>j.id));
    requireValid(localIds.size===imported.length, '自建岗位');
    const missing=new Set();
    const id = v => {
      if (!string(v)) return false;
      if (bundledIds.has(v) || localIds.has(v)) return true;
      if (!historical.test(v) && !localId(v)) return false;
      missing.add(v);
      return true;
    };
    const record = (value, check) => object(value) && Object.entries(value).every(([k,v]) => id(k) && check(v));
    const blocks = value => Array.isArray(value) && value.every(b => strings(b) && b.length === 2 &&
      ['SPAN','H2','H3','P','DIV','BR'].includes(b[0]));
    const draft = v => object(v) && Number.isFinite(v.at) && blocks(v.blocks);
    const copy = v => draft(v) && id(v.id) && strings(v.head) && strings(v.reqs) &&
      ['title','company','meta','label'].every(k => string(v[k])) &&
      (!v.source || (string(v.source) && /^https?:\/\//i.test(v.source)));
    const p = data.profile;
    requireValid(object(p) && object(p.skills) &&
      Object.entries(p.skills).every(([k,v]) => SKILLS.includes(k) && Number.isInteger(v) && v>=0 && v<=3) &&
      Object.entries(p).every(([k,v]) => k==='skills' || (['grade','weeks'].includes(k)
        ? Number.isInteger(v) : string(v))) &&
      (!p.degree || ['大专','本科','硕士','博士'].includes(p.degree)), '档案');
    requireValid(Array.isArray(data.projects) && data.projects.every(x => object(x) && string(x.name)
      && strings(x.highlights) && strings(x.stack) && string(x.role) && string(x.time)), '项目');
    requireValid(typeof data.bundled === 'boolean', '内置岗位');
    data['offerlab.imported'] = imported.map((j,i) => {
      requireValid(object(j) && id(j.id) && j.id.startsWith('local-') && date(j.collectedAt) &&
        Array.isArray(j.reqs) && (!j.cities || strings(j.cities)), '岗位编号或日期');
      const job = jobData(j);
      if (j.cities?.length) job.city=j.cities.join('、');
      return normalizeJd({...job,id:j.id,collectedAt:j.collectedAt},i);
    });
    for (const k of ['offerlab.saved','offerlab.plan']) {
      requireValid(Array.isArray(data[k]) && data[k].every(id), k);
      data[k] = [...new Set(data[k])];
    }
    const pref = data['offerlab.preferences.v1'];
    requireValid(pref === null || object(pref) && strings(pref.cities) && strings(pref.directions), '偏好');
    requireValid(record(data['offerlab.progress'], v => object(v) && progressSteps.includes(v.stage)
      && Number.isFinite(v.time) && ['task','note','when'].every(k=>v[k]===undefined || string(v[k]))
      && (!v.when || /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(v.when) && Number.isFinite(Date.parse(v.when)))), '投递记录');
    requireValid(record(data.cvDrafts,draft) && Array.isArray(data.sentCopies) && data.sentCopies.every(copy)
      && Array.isArray(data.draftLibrary) && data.draftLibrary.every(copy), '简历');
    requireValid(record(data.cvLayout, v=>object(v) && ['plain','ink','classic'].includes(v.theme) && typeof v.tight==='boolean'), '版式');
    requireValid(record(data.jobChecks,date), '核对日期');
    requireValid(object(data.targetDates) && Object.values(data.targetDates).every(v=>v===''||date(v)), '计划日期');
    requireValid(object(data.practicePlan) && Object.values(data.practicePlan).every(v=>object(v)&&Object.values(v).every(string)), '经历规划');
    requireValid(data.mySearch===null || object(data.mySearch) && Object.values(data.mySearch).every(v=>string(v)||typeof v==='boolean'), '筛选');
    requireValid([0,1,2,3].includes(data.flowView), '投递视图');
    return {data:Object.fromEntries(Object.entries(data).filter(([,v])=>v!==null)),missing:missing.size};
  }

  const status = byId('backup-message'), input = byId('backup-input');
  byId('backup-space').onclick = () => {
    try {
      saveResumeEdit();
      if (document.querySelector('.cv-content[data-changed]')) throw Error('请先保存草稿。');
      const defaults = {profile:userProfile,projects,bundled,'offerlab.imported':[],
        'offerlab.saved':[],'offerlab.plan':[],'offerlab.preferences.v1':null,
        'offerlab.progress':{},targetDates:{},practicePlan:{},cvDrafts:{},cvLayout:{},
        sentCopies:[],draftLibrary:[],flowView:0,mySearch:null,jobChecks:{}};
      const data = Object.fromEntries(fields.map(k => {
        const raw = vault.getItem(k);
        return [k,raw===null ? defaults[k] : JSON.parse(raw)];
      }));
      const backup = {kind:'offerlab-space',version:1,mode,created:new Date().toISOString(),data};
      const json = JSON.stringify(backup);
      const {missing}=validate(backup);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([json],{type:'application/json'}));
      link.download = 'OfferLab-space-'+mode+'-'+todayStr()+'.json';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),3000);
      status.textContent='已发起下载。'+missingNote(missing)+'请妥善保管备份，照片和未提交的表单不在其中。';
    } catch (err) { status.textContent='未导出。'+err.message; }
  };
  byId('restore-space').onclick = () => { input.value=''; input.click(); };
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      if (!persistent) throw Error('浏览器未开放本地存储。');
      if (file.size > 20*1024*1024) throw Error('文件超过 20 MB。');
      const raw=await file.text();
      if (input.files[0]!==file) return;
      const backup = JSON.parse(raw,(k,v)=>{
        if (['__proto__','constructor','prototype'].includes(k)) throw Error('文件包含异常字段。');
        return v;
      });
      const {data,missing}=validate(backup);
      const summary=[data.projects.length+' 个项目',data['offerlab.imported'].length+' 个自建岗位',
        Object.keys(data['offerlab.progress']).length+' 条投递记录',data.draftLibrary.length+' 份命名草稿',
        data.sentCopies.length+' 份投递版本'].join('、');
      if (!confirm('将恢复'+summary+'。'+missingNote(missing)+'这会替换当前'+(mode==='mine'?'个人':'演示')+'空间的全部已保存资料。请先备份当前空间并关闭其他标签页。确认恢复？')) return;
      vault.replace(data);
      location.reload();
    } catch (err) {
      status.textContent='未恢复。'+(err.name==='QuotaExceededError'?'存储空间不足，原有资料仍在。':err.message);
    }
  };
})();

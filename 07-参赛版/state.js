const cleanHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const prefix='OfferLab.contest.v1.';
let persistent=true;
try{localStorage.setItem(prefix+'test','1');localStorage.removeItem(prefix+'test')}catch{persistent=false}
const memory=new Map();
const storage=persistent?localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
const mode=storage.getItem(prefix+'mode')==='mine'?'mine':'demo';
function area(name){
 const key=k=>prefix+name+'.'+k;
 return {getItem:k=>storage.getItem(key(k)),setItem:(k,v)=>storage.setItem(key(k),v),removeItem:k=>storage.removeItem(key(k)),
 read(k,fallback){try{return JSON.parse(storage.getItem(key(k))||'null')??fallback}catch{return fallback}},
 write(k,v){storage.setItem(key(k),JSON.stringify(v))}};
}
const vault=area(mode);
const userProfile=vault.read('profile',mode==='demo'?DEMO_PROFILE:{skills:{}});
const projects=vault.read('projects',mode==='demo'?DEMO_PROJECTS:[]);
const CANDIDATE={...userProfile,metrics:[],gaps:[],projects:projects.map(x=>({...x,covers:x.stack,scale:''}))};
const PROFILE={degree:userProfile.degree||'',grade:userProfile.grade||0,major:userProfile.major||'',windows:[{name:'可连续实习',days:(userProfile.weeks||0)*7,weeks:userProfile.weeks||0}]};
const bundled=vault.read('bundled',true);
const JDS=bundled?PUBLIC_JOBS:[];
function switchSpace(next,page='start'){
 if(!persistent){alert('当前浏览器禁止存储。请用普通浏览器打开本地 HTML，以便保存和切换档案。');return}
 storage.setItem(prefix+'mode',next);
 storage.setItem(prefix+'next',page);
 location.reload();
}

const STOCK_EVAL=[
 ['实习','从投递计划挑选目标','选择职责相近的岗位，按可实习周期筛查。','一份标注到岗时间和要求的清单','核实资格后再安排投递。'],
 ['纯知识','用小项目补齐技能','优先选多份岗位重复要求的技能。','可运行的示例、测试记录和说明文档','完成后回到个人档案更新自评。'],
 ['科研','复现一个公开基线','关注评价指标、数据边界和可重复性。','实验记录与误差分析','只在简历中写入实际完成的部分。'],
 ['竞赛','整理解题复盘','选择与目标岗位相关的题型。','题解、复杂度分析和测试用例','说明自己做出的具体贡献。']
].map(([cat,name,why,evidence,verdict],i)=>({cat,name,why,evidence,verdict,stage:['现在开始','现在开始','等待时机','同步推进'][i]}));

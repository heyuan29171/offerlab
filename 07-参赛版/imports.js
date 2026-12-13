// 三种输入分别校验，文件之间不互相写入。
function parseTable(text){
 const sep=text.split('\n')[0].includes('\t')?'\t':',';
 const rows=[];let row=[],v='',quoted=false;
 for(let i=0;i<=text.length;i++){
   const c=text[i]??'\n';
   if(c==='"'){
     if(quoted&&text[i+1]==='"'){v+='"';i++}
     else quoted=!quoted;
   }else if(!quoted&&(c===sep||c==='\n')){
     row.push(v.trim());v='';
     if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
   }else v+=c;
 }
 if(quoted)throw Error('CSV 中存在未闭合的双引号。');
 const headings=rows.shift()||[];
 if(headings.some(x=>!x)||new Set(headings).size!==headings.length)throw Error('列名缺失或重复，请检查表头。');
 return rows.map((r,i)=>{
   if(r.length!==headings.length)throw Error('第 '+(i+2)+' 行列数与表头不符，含英文逗号的字段请用双引号包住。');
   return Object.fromEntries(headings.map((k,n)=>[k,r[n]]));
 });
}
const splitList=v=>(Array.isArray(v)?v:String(v||'').split(/[,，;；、|\n]+/)).map(s=>String(s).trim()).filter(Boolean);
function skillName(s){return SKILLS.find(k=>k.toLowerCase()===s.toLowerCase())||normKey(s)}
function profileData(o){
 const allowed=['name','school','major','degree','grade','weeks','summary','phone','email','website','awards'];
 const p=Object.fromEntries(allowed.map(k=>[k,String(o[k]??'').trim()]));
 p.grade=Number(p.grade);p.weeks=Number(p.weeks);
 if(!['大专','本科','硕士','博士'].includes(p.degree))throw Error('请选择学历。');
 if(!Number.isInteger(p.grade)||p.grade<2020||p.grade>2050)throw Error('毕业年份应在 2020–2050 之间。');
 if(!Number.isInteger(p.weeks)||p.weeks<1||p.weeks>104)throw Error('连续实习周数应为 1–104 的整数。');
 const entries=typeof o.skills==='string'?splitList(o.skills).map(x=>x.split(/[:：=]/)):Object.entries(o.skills||{});
 p.skills=Object.create(null);
 for(const [key,value] of entries){
   const name=skillName(key.trim());
   if(!SKILLS.includes(name)||!/^[0-3]$/.test(String(value).trim()))throw Error('请检查技能 '+key+'，使用下方技能表中的名称和 0–3 级。');
   p.skills[name]=Number(value);
 }
 if(!Object.keys(p.skills).length)throw Error('请至少填写一项技能和等级，例如 Python:2。');
 return p;
}
function projectData(o){
 const name=String(o.name||o['项目名称']||o['项目']||'').trim();
 const stack=splitList(o.stack||o['技术栈']).map(skillName);
 const content=o.highlights||o['成果']||o['项目成果']||'';
 const highlights=(Array.isArray(content)?content:String(content).split(/[；;\n]+/)).map(x=>String(x).trim()).filter(Boolean);
 if(!name||!stack.length||!highlights.length)throw Error('需填写项目名称、技术栈和至少一条成果。');
 return {name,role:String(o.role||o['角色']||''),time:String(o.time||o['时间']||''),stack,highlights};
}
function jobData(o){
 const str=(k,cn)=>String(o[k]||o[cn]||'').trim();
 const j={company:str('company','公司'),title:str('title','岗位')||str('title','职位'),city:str('city','城市'),type:str('type','类型'),pay:str('pay','薪资'),graduateLimit:str('graduateLimit','届别'),url:str('url','链接'),deadline:str('deadline','截止日期'),source:'个人导入'};
 const requirements=o.reqs||o['岗位要求']||o['要求']||'';
 const list=Array.isArray(requirements)?requirements:String(requirements).split(/[；;\n]+/);
 j.reqs=list.map(q=>({text:String(q?.text??q).trim(),level:q?.level==='加分'||/优先|加分项/.test(q?.text??q)?'加分':q?.level==='参考'?'参考':'必须'})).filter(q=>q.text);
 j.reqs.push(...splitList(o['加分项']).map(text=>({text,level:'加分'})));
 if(!j.company||!j.title||!j.reqs.length)throw Error('缺少公司、岗位或具体要求。');
 if(j.url&&!/^https?:\/\/[^/\s]+/i.test(j.url))throw Error('招聘链接应以 https:// 或 http:// 开头。');
 if(j.deadline&&(!/^\d{4}-\d\d-\d\d$/.test(j.deadline)||!Number.isFinite(Date.parse(j.deadline))||new Date(j.deadline).toISOString().slice(0,10)!==j.deadline))throw Error('截止日期格式应为 YYYY-MM-DD。');
 for(const q of j.reqs){
   q.match=/任选|任一|或者|或|至少一|其中一种/.test(q.text)?'any':'all';
   q.threshold=/了解|入门/.test(q.text)?1:2;
 }
 j.remote=/^(是|true|远程|可远程|1)$/i.test(String(o.remote??o['远程']??''));
 return j;
}
function labelled(s){
 const records=[]; let item={},last='';
 for(const line of s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)){
   const m=line.match(/^(公司|企业|职位|岗位|城市|地点|类型|薪资|届别|链接|网址|截止日期|远程|任职要求|岗位要求|要求|加分项|项目名称|项目|时间|角色|技术栈|成果|项目成果|姓名|学校|专业|学历|毕业年份|实习周数|技能|简介|手机|邮箱|作品链接|荣誉)\s*[:：]\s*(.*)$/);
   if(m){
     const k=({企业:'公司',职位:'岗位',网址:'链接',任职要求:'要求',岗位要求:'要求',地点:'城市',项目:'项目名称'})[m[1]]||m[1];
     if(['公司','项目名称'].includes(k)&&item[k]){records.push(item);item={}}
     item[k]=item[k]?item[k]+'\n'+m[2]:m[2];last=k;
   }else if(last)item[last]+='\n'+line;
 }
 if(last)records.push(item);
 return records;
}
function parseInputs(kind,raw){
 const s=raw.replace(/^\uFEFF/,'').trim();
 if(!s)throw Error('先粘贴内容或选择文件。');
 let records;
 if(/^[\[{]/.test(s)){
   let obj;try{obj=JSON.parse(s)}catch{throw Error('JSON 解析失败，请检查逗号、引号及括号。')}
   if(obj?.kind&&obj.kind!==kind)throw Error('文件类型不匹配，请在对应栏目导入。');
   if(obj?.kind)obj=obj.data;
   records=Array.isArray(obj)?obj:[obj];
 }else records=/^[^,\t\n:：]+[:：]/.test(s)?labelled(s):parseTable(s);
 if(!records.length)throw Error('没有识别到记录，请参考示例填写字段。');
 if(kind==='profile'&&records.length!==1)throw Error('个人档案一次只允许导入一人。');
 const good=[],errors=[],duplicates=[];
 const keys=new Set(projects.map(x=>x.name.toLowerCase()));
 const known=allJds();
 for(const [i,o] of records.entries()){
  try{
   if(kind==='profile'){
     const labels=['姓名','学校','专业','学历','毕业年份','实习周数','技能','简介','手机','邮箱','作品链接','荣誉'];
     const fields=['name','school','major','degree','grade','weeks','skills','summary','phone','email','website','awards'];
     good.push(profileData(Object.fromEntries(fields.map((k,n)=>[k,o[k]??o[labels[n]]]))));
   }else if(kind==='projects'){
     const p=projectData(o),key=p.name.toLowerCase();
     if(keys.has(key)){duplicates.push(p.name);continue}
     keys.add(key);good.push(p);
   }else{
     const j=jobData(o),normalized=normalizeJd(j,i);
     if(dedupeJds([...known,normalized]).length===known.length){duplicates.push(j.company+' · '+j.title);continue}
     known.push(normalized);good.push(j);
   }
  }catch(err){errors.push('第 '+(i+1)+' 条：'+err.message)}
 }
 return {good,errors,duplicates};
}


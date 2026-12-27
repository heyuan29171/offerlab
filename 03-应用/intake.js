(()=>{
const $=id=>document.getElementById(id), h=cleanHTML;
async function unpack(bytes,format){
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
 const reader=stream.getReader(),chunks=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;
 if((size+=value.length)>16000000){await reader.cancel();throw Error('展开内容过大，请粘贴正文。')}chunks.push(value)}
 return new Blob(chunks);
}
async function word(buf,odt){
 const d=new DataView(buf),u=i=>d.getUint16(i,true),l=i=>d.getUint32(i,true),dec=new TextDecoder();
 let end=d.byteLength-22;
 while(end>=0&&l(end)!==0x06054b50)end--;
 if(end<0)throw Error('文件损坏或已加密，请另存为普通 DOCX。');
 const parts=[];
 for(let i=0,p=l(end+16);i<u(end+10)&&i<3000;i++){
  if(l(p)!==0x02014b50)break;
  const name=dec.decode(new Uint8Array(buf,p+46,u(p+28)));
  if(odt?name==='content.xml':/^word\/(document|header\d+|footer\d+)\.xml$/.test(name)){
   const a=l(p+42),start=a+30+u(a+26)+u(a+28);
   const data=new Uint8Array(buf,start,l(p+20));
   const xml=u(p+10)===8?await(await unpack(data,'deflate-raw')).text():dec.decode(data);
   if(/<!DOCTYPE/i.test(xml))throw Error('不支持此文档结构。');
   const doc=new DOMParser().parseFromString(xml,'application/xml');
   const lines=[...doc.getElementsByTagNameNS('*','p')].map(n=>odt?n.textContent:[...n.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).filter(Boolean);
   parts.push(lines.join('\n'));
  }
  p+=46+u(p+28)+u(p+30)+u(p+32);
 }
 return parts.join('\n');
}
let pdfInit;
async function initPDF(){
 const urls=await Promise.all(window.cvPdfParts.map(async data=>{
 const raw=Uint8Array.from(atob(data),x=>x.charCodeAt(0));
 return URL.createObjectURL((await unpack(raw,'gzip')).slice(0,undefined,'application/javascript'));
 }));
 const script=document.createElement('script');
 await new Promise((resolve,reject)=>{script.src=urls[0];script.onload=resolve;script.onerror=reject;document.head.append(script)});
 pdfjsLib.GlobalWorkerOptions.workerSrc=urls[1];
}
async function pdf(buf){
 await (pdfInit??=initPDF());
 const task=pdfjsLib.getDocument({data:new Uint8Array(buf),isEvalSupported:false,disableFontFace:true,disableAutoFetch:true});
 try{
 const doc=await task.promise,parts=[];
 if(doc.numPages>25)throw Error('简历请控制在 25 页以内。');
 for(let i=1;i<=doc.numPages;i++){
 const page=await doc.getPage(i),data=await page.getTextContent();let y=null,right=0;
 for(const item of data.items){
 if(!item.str)continue;
 const [, , , ,x,top]=item.transform;
 parts.push(y!==null&&Math.abs(top-y)>3?'\n':x-right>3?' ':'',item.str);
 y=top;right=x+item.width;
 }
 parts.push('\n');
 }
 return parts.join('');
 }finally{await task.destroy()}
}
async function read(file){
 if(file.size>12*1024*1024)throw Error('文件超过 12 MB，请精简后导入。');
 const ext=file.name.toLowerCase().split('.').pop(),buf=await file.arrayBuffer();
 if(ext==='pdf')return pdf(buf);
 if(['docx','odt'].includes(ext))return word(buf,ext==='odt');
 if(!['txt','md','markdown','csv','tsv','json'].includes(ext))throw Error('请另存为 DOCX、文字版 PDF 或 TXT，图片请先提取文字。');
 let text=new TextDecoder().decode(buf);
 if(text.includes('\uFFFD'))text=new TextDecoder('gb18030').decode(buf);
 if(ext==='json'){
 const obj=JSON.parse(text);
 return Object.entries(obj).map(([k,v])=>({name:'姓名',school:'学校',major:'专业',degree:'学历',grade:'毕业年份',weeks:'实习周数',summary:'简介',awards:'荣誉',website:'作品链接'}[k]||k)+'：'+(typeof v==='object'?JSON.stringify(v):v)).join('\n');
 }
 if(ext==='csv'||ext==='tsv')return parseTable(text).map(row=>Object.entries(row).map(([k,v])=>k+'：'+v).join('\n')).join('\n');
 return text;
}
const fields={name:'姓名',school:'学校',major:'专业',degree:'学历',grade:'毕业年份',weeks:'可连续实习周数',phone:'电话',email:'邮箱',website:'作品链接',awards:'竞赛与荣誉',summary:'个人简介',skills:'技能与等级'};
function skills(t){
 return SKILLS.filter(k=>{
 const key=k.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
 return new RegExp('(?:^|[^a-z0-9_])'+key+'(?![a-z0-9_])','i').test(t);
 });
}
function parse(raw){
 const t=raw.normalize('NFKC').replace(/\r/g,'').replace(/开\n发了/g,'开发了').replace(/项\n目/g,'项目').replace(/毕\n业/g,'毕业').replace(/[ \t]+/g,' ').replace(/([\u4e00-\u9fff]) (?=[\u4e00-\u9fff] )/g,'$1').trim();
 const get=re=>t.match(re)?.[1]?.trim()||'';
 const name=get(/姓名 *: *([a-zA-Z]+(?: [a-zA-Z]+){0,3})/)||get(/(?:姓名|我叫|我的名字是|本人叫|名字叫)\s*:?\s*([\u4e00-\u9fff]{2,4}?)(?=,|。|、|\s|$|目前|就读|今年|在读|来自|是)/)||get(/^(?!我|本人|熟悉|掌握|擅长|就读|来自|目前|毕业|项目|技能|个人|教育|工作|实习|在读)([\u4e00-\u9fff]{2,4})(?=\s*(?:\n|[|]|1[3-9]\d{9}|$))/);
 const school=get(/(?:学校|院校|毕业于|就读于?|来自|我在|在读于|(?:^|[,\s。|])(?:就读于?|毕业于|来自|我在|在读于|在)?)\s*:?\s*([\u4e00-\u9fff]{2,16}?(?:大学|学院|职业技术学校))/m);
 const major=get(/专业\s*[:为是]\s*([\u4e00-\u9fffA-Za-z]{2,24})/)||get(/(?:大学|学院)\s*([\u4e00-\u9fff]{2,16}?)专业/)||get(/(?:[,\s。|])\s*([\u4e00-\u9fff]{2,16}?)专业/)||get(/(计算机科学与技术|软件工程|人工智能|信息安全|电子信息工程|数据科学与大数据技术|网络工程|数学与应用数学)/);
 const degree=get(/(本科|学士|硕士|博士|大专|专科|研究生)/);
 const grade=get(/(?:毕业年份|预计毕业|毕业时间|毕业于)\s*:?\s*(20\d\d)/)||get(/(20\d\d)\s*(?:年\s*)?(?:\d{1,2}月)?\s*(?:届|毕业)/)||get(/20\d\d[.\/年-]\d{1,2}月?\s*[-~至—–]+\s*(20\d\d)[.\/年-]\d{1,2}/);
 const weeks=get(/(?:实习周数|(?:连续)?实习(?:时间|时长)?|可工作)\s*:?\s*(\d{1,3})\s*(?:周|星期|(?=\n|$))/);
 const awards=get(/(?:荣誉|获奖情况|竞赛经历|曾获|获得)\s*:?\s*([^。\n]{2,150})/)||get(/([^,。\n]{0,42}(?:金牌|银牌|铜牌|[一二三]等奖))/);
 const summary=get(/(?:个人简介|自我评价|简介|自我介绍)\s*:?\s*([^\n]{2,600})/);
 const detected=skills(t);
 const profile={name:/^(个人简历|基本信息|教育背景|姓名|简历|求职简历)$/.test(name)?'':name,school,major,degree:({学士:'本科',专科:'大专',研究生:''}[degree]??degree),grade,weeks,awards,summary,
 email:get(/([\w.+-]+@[\w.-]+\.[a-z]{2,})/i),phone:get(/(?:^|\D)(1[3-9]\d[ -]?\d{4}[ -]?\d{4})(?!\d)/)?.replace(/\D/g,''),
 website:get(/((?:https?:\/\/|github\.com\/)[a-z0-9_./?=#%&-]+)/i),
 skills:detected.map(k=>k+':'+(userProfile.skills[k]??1)).join(', ')};
 const items=[];
 const re=/(?:项目名称\s*:?\s*|项目\s*:\s*|(?:开发了|做过|做了|搭建了|设计了|实现了)(?:一个|一款|一套)?[《「]?|(?:^|\n)项目经历[ :\n]+)([^,。;\n|:》」]{2,40})/g;
 const hits=[...t.matchAll(re)].slice(0,12);
 for(const [i,m] of hits.entries()){
 const text=t.slice(m.index,hits[i+1]?.index).split(/\n(?:教育背景|技能清单|专业技能|自我评价|获奖情况|实习经历)/)[0].trim();
 const stack=skills(text);
 items.push({name:m[1].trim(),stack:stack.join('、'),role:text.match(/(?:角色|担任)\s*:?\s*([^,。\n;]{2,18})/)?.[1]||'',time:text.match(/20\d\d[.\/年-]\d{1,2}\s*[-~至—–]+\s*(?:20\d\d[.\/年-]\d{1,2}|至今)/)?.[0]||'',highlights:text.slice(0,1800)});
 }
 return {profile,items};
}
const panel=document.createElement('section');
panel.className='card';panel.id='cv-intake';
const sample='我叫陆小雨，就读于示例大学计算机科学与技术专业，本科，预计2028年毕业，可连续实习12周。我会 Python、SQL 和 Git。曾获校级程序设计竞赛二等奖。开发了校园借阅系统，使用 Python 和 SQLite 实现预约和归还提醒。';
const personal=mode==='mine';
panel.innerHTML=`<div class="space-title"><h3>从简历或自述生成档案</h3><span>本机识别 · 确认后保存</span></div>
<p>上传 PDF（文字版）、DOCX、ODT、TXT、Markdown 或直接粘贴文字。也支持 CSV、TSV、JSON 档案。最多 12 MB。</p>
<div class="start-actions">${personal?'<label class="btn" style="cursor:pointer;position:relative;overflow:hidden">选择文件<input style="opacity:0;position:absolute;inset:0;width:100%;cursor:pointer" id="cv-file" type="file" accept=".pdf,.docx,.odt,.txt,.md,.markdown,.csv,.tsv,.json"></label>':'<button id="cv-mine" class="btn pri">切换到个人空间导入</button><span>演示空间只使用虚构示例</span>'}<button class="btn" id="cv-sample">填入示例</button></div>
<div class="editgrid"><label class="wide"><textarea id="cv-text" rows="4" maxlength="120000" aria-label="简历或自述" ${personal?'':'readonly'} placeholder="例如，${sample}"></textarea></label></div>
<div class="start-actions"><button class="btn pri" id="cv-parse">${personal?'识别并预览':'预览示例识别结果'}</button><button class="btn" id="cv-clear">清空</button><span id="cv-msg" role="status"></span></div>
<div id="cv-review"></div>`;
$('page-import').querySelector('.hd').after(panel);
const text=$('cv-text'),msg=$('cv-msg'),review=$('cv-review'),file=$('cv-file');
for(const key of ['profile','resume','projects','start']){
 const page=$('page-'+key),anchor=page?.querySelector('.hd,.intro')||page?.firstElementChild;
 if(!anchor)continue;
 const entry=document.createElement('div');entry.className='start-actions no-print';
 entry.innerHTML='<button class="btn" type="button">'+(personal?'从本机读取简历或粘贴自述':'用虚构简历试识别')+'</button>';
 entry.firstChild.onclick=()=>{goPage('import');panel.scrollIntoView({block:'start'})};
 anchor.after(entry);
}
if(!personal)$('cv-mine').onclick=()=>{
 if(/^https?:$/.test(location.protocol)&&!confirm('网页版请仅用虚构资料。使用真实简历时请下载离线版。继续体验？'))return;
 switchSpace('mine','import');
};
let seq=0;
function reset(){seq++;review.replaceChildren();msg.textContent='';if(file)file.value=''}
text.oninput=reset;
$('cv-clear').onclick=()=>{reset();text.value=''};
$('cv-sample').onclick=()=>{reset();text.value=sample};
if(file)file.onchange=async()=>{
 const f=file.files[0];if(!f)return;reset();const n=seq;text.value='';msg.textContent='正在读取…';
 try{
 const raw=(await read(f)).trim();if(n!==seq)return;
 if(raw.length<2||!/[a-zA-Z0-9一-龥]/.test(raw))throw Error('未读到正文。扫描件请先提取文字再粘贴。');
 if(raw.length>120000)throw Error('正文太长，请粘贴需要的部分。');
 text.value=raw;preview();
 }catch(e){if(n===seq)msg.textContent=e.name==='PasswordException'?'请先解除文档密码。':e.name==='Error'?e.message:'文件无法读取，请另存为 DOCX 或粘贴正文。'}
};
$('cv-parse').onclick=()=>{if(!personal&&!text.value)text.value=sample;preview()};
function preview(){
 review.replaceChildren();
 if(!text.value.trim()){msg.textContent='请先添加文字或选择文件。';return}
 const {profile,items}=parse(text.value),count=Object.values(profile).filter(Boolean).length;
 msg.textContent='识别到 '+count+' 项资料、'+items.length+' 个候选项目';
 const field=(k,label,v,old='')=>`<label class="${['skills','awards','summary','highlights'].includes(k)?'wide':''}">${label}${old&&v&&String(old)!==v?'<small>原值：'+h(old)+'</small>':''}${['skills','awards','summary','highlights'].includes(k)?'<textarea rows="2" name="'+k+'">'+h(v)+'</textarea>':'<input name="'+k+'" value="'+h(v)+'" placeholder="'+h(old?'保留 '+old:'未识别，可补填')+'">'}</label>`;
 review.innerHTML=`<hr><h3>核对个人资料</h3><p>留空保留原值。新技能暂按 1 级（了解），可改为 0–3 级。请核对原文，尤其是技能、日期和项目边界。</p>
 <form id="cv-form"><div class="editgrid">${Object.entries(fields).map(([k,l])=>field(k,l,profile[k],personal&&k!=='skills'?userProfile[k]:'')).join('')}</div>
 <details><summary style="cursor:pointer">可识别的技能</summary><p>${h(SKILLS.join('、'))}</p></details>
 <p><label><input type="checkbox" id="cv-profile" checked> 保存个人档案</label></p>
 <h3>项目经历</h3><p>仅追加勾选的项目。未识别的项目可手动添加。</p><div id="cv-list"></div>
 <div class="start-actions"><button type="button" class="btn" id="cv-add">添加项目</button>${personal?'<button class="btn pri" type="submit">确认保存并重新匹配</button>':'<span>演示预览不会写入档案</span>'}<output></output></div></form>`;
 function add(x){
 const div=document.createElement('div');div.className='card';
 div.innerHTML='<label><input type="checkbox" class="cv-use"> 导入此项目</label><div class="editgrid">'+Object.entries({name:'项目名称',role:'角色',time:'时间',stack:'技术栈',highlights:'具体工作与成果'}).map(([k,l])=>field(k,l,x[k]||'')).join('')+'</div>';
 $('cv-list').append(div);
 }
 items.forEach(add);$('cv-add').onclick=()=>add({});
 const form=$('cv-form');
 form.onsubmit=e=>{
 e.preventDefault();if(!personal)return;
 try{
 if(!persistent)throw Error('浏览器禁止存储，无法保存。');
 const chosen=$('cv-profile').checked,more=[],updates={};
 if(chosen){
 const data={...userProfile};
 for(const el of form.querySelectorAll(':scope > .editgrid [name]')){
 const v=el.value.trim();if(!v)continue;
 if(el.name==='skills'){
 const checked=profileData({degree:'本科',grade:2030,weeks:1,skills:v});
 data.skills={...userProfile.skills,...checked.skills};
 }else data[el.name]=v;
 }
 if(data.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))throw Error('请核对邮箱格式。');
 if(data.degree&&!['大专','本科','硕士','博士'].includes(data.degree))throw Error('学历请填写大专、本科、硕士或博士。');
 for(const [k,min,max] of [['grade',2020,2050],['weeks',1,104]])if(data[k]){
 data[k]=Number(data[k]);if(!Number.isInteger(data[k])||data[k]<min||data[k]>max)throw Error(fields[k]+'应为 '+min+'–'+max+' 的整数。');
 }
 if(JSON.stringify(data)!==JSON.stringify(userProfile))updates.profile=data;
 }
 for(const el of form.querySelectorAll('.cv-use:checked')){
 const x=projectData(Object.fromEntries([...el.closest('.card').querySelectorAll('[name]')].map(i=>[i.name,i.value])));
 if([...projects,...more].some(v=>v.name.toLowerCase()===x.name.toLowerCase()))throw Error('项目名称重复，请取消勾选或改名。');
 more.push(x);
 }
 if(more.length)updates.projects=projects.concat(more);
 if(!Object.keys(updates).length)throw Error('没有需要保存的改动，请核对字段或勾选项目。');
 const before=Object.entries(updates).map(([k])=>[k,vault.getItem(k)]);
 try{for(const [k,v] of Object.entries(updates))vault.write(k,v)}
 catch(err){for(const [k,v] of before)v===null?vault.removeItem(k):vault.setItem(k,v);throw err}
 switchSpace('mine',updates.profile?'profile':'projects');
 }catch(err){form.querySelector('output').textContent=err.message}
 };
}
})();
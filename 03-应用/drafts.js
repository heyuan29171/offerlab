// Named drafts are kept separate from the actual submission log.
(() => {
  const library = () => vault.read('draftLibrary',[]);
  function openLibrary() {
    saveResumeEdit();
    const now = currentCopy();
    if (!now) return;
    const copies = library();
    const options = copies.map((v,i) => '<option value="'+i+'">'+esc(v.label+' · '+v.title+' · '+localTime(v.at))+'</option>').join('');
    const current = '<option value="current">当前草稿</option>';
    cvModal('草稿版本与对比', jobAtTime(now)+
      '<p>给当前简历留一份快照，之后仍可继续编辑。保存草稿不会更新投递状态。</p>'+
      '<form id="draft-save"><label>版本名称<input id="draft-name" maxlength="60" required placeholder="例如，突出后端项目"></label>'+
      '<footer><button class="btn pri">另存草稿</button><output role="status"></output></footer></form>'+
      (copies.length?'<div class="editgrid"><label>基准版本<select id="draft-left">'+options+current+'</select></label>'+
        '<label>比较版本<select id="draft-right">'+current+options+'</select></label></div>'+
        '<p>减号表示仅基准版本有，加号表示仅比较版本有。比较文字时忽略顺序和排版。</p>'+
        '<div id="draft-diff"></div><details><summary>查看基准版本全文</summary><div id="draft-body"></div></details>'+
        '<footer><button class="btn" id="draft-reuse">将基准正文用于当前岗位</button>'+
        '<button class="btn" id="draft-delete">删除基准草稿</button></footer>':'<p>还没有命名草稿。保存后可与当前草稿或其他岗位的草稿比较。</p>'));
    const form=$('#draft-save'),status=form.querySelector('output');
    function save(next){
      try{vault.write('draftLibrary',next);openLibrary()}
      catch{status.textContent='保存失败，请检查本机空间。'}
    }
    form.onsubmit=e=>{
      e.preventDefault();
      const label=$('#draft-name').value.trim();
      if (!label) {status.textContent='请填写版本名称。';return}
      save([{...now,label,at:Date.now()},...copies]);
    };
    if (!copies.length) return;
    const left=$('#draft-left'),right=$('#draft-right');
    const selected=sel=>sel.value==='current'?now:copies[Number(sel.value)];
    function render(){
      const a=selected(left),b=selected(right);
      $('#draft-body').innerHTML=copyCard(a);
      $('#draft-diff').innerHTML=cvDiff(a,b);
      $('#draft-reuse').disabled=$('#draft-delete').disabled=a===now;
    }
    left.onchange=right.onchange=render;
    render();
    $('#draft-reuse').onclick=()=>{
      if(!confirm('替换当前岗位的草稿正文？页眉使用当前档案，已保存的命名草稿不变。'))return;
      cvDialog.close();
      const body=$('#resume-paper .cv-content');
      showBlocks(body,selected(left).blocks);
      body.dispatchEvent(new Event('input'));body.focus();
    };
    $('#draft-delete').onclick=()=>{
      if(confirm('删除该命名草稿？当前编辑和投递记录不变。'))save(copies.filter(v=>v!==selected(left)));
    };
  }
  document.addEventListener('click',e=>{if(e.target.closest('#draft-library'))openLibrary()});
})();

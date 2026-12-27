"""Run with python -B tests/storage.py. No live users, jobs, or network requests."""

import json
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright


APP = Path(__file__).resolve().parents[1] / "03-应用"
JOBS = r"""const PUBLIC_JOBS=[];
const CATALOGUE=Array.from({length:124},(_,i)=>({
  id:'job-'+String(i+1).padStart(18,'0'),title:'Python 后端开发实习生 '+i,company:'Fixture',source:'Fixture',remote:true,pay:'300元/天',
  type:'实习',city:'北京',openMajor:true,majorEvidence:'专业不限',collectedAt:'2026-12-26',
  closed:i===123,pastCycle:i===122,deadline:i===121?'2020-01-01':'2099-01-01',
  reqs:[{dim:'stack',text:'Python',level:'必须',keys:['Python'],threshold:1},
        {dim:'project',text:'FastAPI 项目经验',level:'必须',keys:['FastAPI'],threshold:1}]
}));"""


def fixture(folder):
    html = (APP / "index.html").read_text("utf8")
    html = html.replace("<head>", '<head><base href="' + APP.as_uri() + '/">')
    html = html.replace('<script src="jobs.js"></script>', "<script>" + JOBS + "</script>")
    assert 'src="jobs.js"' not in html and JOBS in html
    file = Path(folder) / "fixture.html"
    file.write_text(html, encoding="utf8")
    return file.as_uri()


def check(browser, entry, blocked):
    context = browser.new_context(offline=True, service_workers="block", viewport={"width":390,"height":844})
    page = context.new_page()
    page.set_default_timeout(10000)
    errors, network, prompts = [], [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("request", lambda req: network.append(req.url) if req.url.startswith(("https:", "http:")) else None)
    page.on("dialog", lambda dialog: (prompts.append(dialog.message), dialog.accept()))
    if blocked:
        page.add_init_script("""Object.defineProperty(window,'localStorage',{get(){
            throw new DOMException('disabled','SecurityError')
        }})""")
    page.goto(entry)
    page.locator('[data-command="demo"]').first.click()
    assert not errors, errors
    assert page.locator("#chunk-label").text_content() == "1–40 / 121"
    page.locator("#next-chunk").click()
    assert page.locator("#chunk-label").text_content() == "41–80 / 121"
    if blocked:
        assert page.evaluate("!persistent && vault.getItem('missing') === null")
        page.locator("#pick").click()
        assert page.evaluate("vault.read('offerlab.plan',[]).length===1")
        assert not errors and not network, (errors,network)
        context.close()
        return

    # Commit one pick, then make individual and bulk writes fail.
    page.locator("#pick").click()
    chosen = page.evaluate("vault.read('offerlab.plan',[])")
    assert len(chosen) == 1
    page.evaluate("""() => {
        const prev=Storage.prototype.setItem;
        Storage.prototype.setItem=function(key,v){
          if(key.endsWith('offerlab.plan')||key.endsWith('targetDates'))
            throw new DOMException('full','QuotaExceededError');
          return prev.call(this,key,v);
        }
    }""")
    for button in ("pick","rec-none","rec-all"):
        assert not page.locator('#'+button).is_disabled(),(button,page.locator('#rec-sub').text_content())
        previous=len(prompts)
        page.evaluate("id=>document.getElementById(id).click()",button)
        assert len(prompts)==previous+1,(button,prompts)
        assert "未保存" in prompts[-1]
        assert page.evaluate("vault.read('offerlab.plan',[])")==chosen
        assert page.evaluate("id=>offerPlan.has(id)",chosen[0])
        assert "已加入计划" in page.locator("#pick").text_content()
    old_date = page.evaluate("document.querySelector('#g-from').value")
    page.evaluate("""() => {
        const el=document.querySelector('#g-from');
        el.value='2032-05-01';el.dispatchEvent(new Event('change'));
    }""")
    assert page.evaluate("document.querySelector('#g-from').value")==old_date
    assert len(prompts)==4,prompts
    page.reload()
    assert page.evaluate("vault.read('offerlab.plan',[])")==chosen

    absent = ["job-"+"a"*18, "am-"+"b"*15, "jd-imp-1003", "jd-01", "sxs-0x9ugc9iaftu"]
    page.evaluate("""ids=>{
        vault.write('offerlab.saved',ids);
        vault.write('offerlab.plan',[...vault.read('offerlab.plan',[]),ids[0]]);
        vault.write('offerlab.progress',{[ids[0]]:{stage:'面试',time:100,note:'fixture'}});
        vault.write('cvDrafts',{[ids[1]]:{at:100,blocks:[['P','sample']]}});
        vault.write('jobChecks',{[ids[2]]:'2026-12-26'});
        goPage('start');
    }""",absent)
    with page.expect_download() as dl:
        page.locator("#backup-space").click()
    assert "5 个历史岗位" in page.locator("#backup-message").text_content()
    backup = json.loads(dl.value.path().read_text("utf8"))

    def restore(payload):
        page.set_input_files("#backup-input",{
            "name":"fixture.json","mimeType":"application/json","buffer":json.dumps(payload).encode()
        })

    for invalid in ["job-123", "job-"+"g"*18, "../jd-01", "jd-imp-123456", "<not an id>"]:
        page.evaluate("document.querySelector('#backup-message').textContent=''")
        data={**backup["data"],"offerlab.saved":[invalid]}
        restore({**backup,"data":data})
        page.wait_for_function("document.querySelector('#backup-message').textContent.includes('未恢复')")
        assert page.evaluate("vault.read('offerlab.saved',[])")==absent
    page.evaluate("vault.write('offerlab.saved',[])")
    with page.expect_navigation():
        restore(backup)
    assert "5 个历史岗位" in prompts[-1]
    assert page.evaluate("vault.read('offerlab.saved',[])")==absent
    assert page.evaluate("ids=>vault.read('offerlab.progress',{})[ids[0]].note",absent)=="fixture"
    assert page.evaluate("ids=>vault.read('cvDrafts',{})[ids[1]].at",absent)==100
    assert page.evaluate("vault.read('offerlab.plan',[])")==chosen+[absent[0]]
    assert page.evaluate("window.RESULTS.length")==124
    assert not errors and not network, (errors,network)
    context.close()


if __name__ == "__main__":
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        entry = fixture(folder)
        channel = "msedge" if sys.platform=="win32" else "chrome" if os.getenv("GITHUB_ACTIONS") else None
        browser = pw.chromium.launch(headless=True, channel=channel)
        for blocked in [True,False]:
            check(browser,entry,blocked)
            print("PASS", "blocked storage" if blocked else "quota rollback and historical backup")
        browser.close()

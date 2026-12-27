"""Offline browser tests. Always use a new browser context with fictional data."""
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / '03-应用'


def smoke(browser, site):
    ctx = browser.new_context(offline=True, viewport={"width":1380, "height":880})
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda err: errors.append(str(err)))
    p.on('dialog', lambda d: d.accept())
    p.set_default_timeout(30000)
    p.goto((APP/'index.html').as_uri())
    assert not errors, errors
    assert p.evaluate("mode==='demo' && PUBLIC_JOBS.length>=5000")
    assert p.locator('#online-notice').count()==0
    frames = []

    def capture():
        if '--capture' in sys.argv:
            p.wait_for_timeout(500)
            frames.append(p.screenshot())

    capture()
    p.click('[data-command="demo"]')
    p.wait_for_selector('#tailor')
    capture()
    if not p.is_visible('#filter-drawer'): p.click('#more-filters')
    p.select_option('#job-age', 'expired')
    assert p.locator('.choice').count()>0
    assert p.is_disabled('#qualified')
    p.click('#clear-filters')
    if not p.is_visible('#filter-drawer'): p.click('#more-filters')
    p.select_option('#job-age', 'unknown')
    n = int(p.locator('#count').inner_text().split()[0])
    p.click('#mark-checked')
    assert int(p.locator('#count').inner_text().split()[0])==n-1
    p.click('#clear-filters')
    p.locator('[data-save]').first.click()
    p.click('#pick')
    p.click('#tailor')
    p.click('#draft-library')
    p.fill('#draft-name','示例初稿')
    p.click('#draft-save button')
    p.wait_for_selector('#draft-left')
    p.click('#cv-close')
    p.locator('.cv-content').fill('测试简历第二版')
    p.click('#draft-library')
    assert '测试简历第二版' in p.locator('#draft-diff').inner_text()
    p.fill('#draft-name','示例二稿')
    p.click('#draft-save button')
    assert p.locator('#draft-left option').count()==3
    p.select_option('#draft-left','1')
    p.select_option('#draft-right','0')
    assert '测试简历第二版' in p.locator('#draft-diff').inner_text()
    p.click('#draft-reuse')
    assert '测试简历第二版' not in p.locator('.cv-content').inner_text()
    assert p.evaluate('Object.keys(progress).length===0')
    p.click('[data-act=record]')
    p.click('#cv-confirm')
    p.click('#cv-close')
    p.evaluate("goPage('ledger')")
    p.locator('[aria-label=跟进备注]').first.fill('这是一条测试记录')
    p.evaluate("goPage('discover')")
    p.click('#import-job')
    p.fill('#job-raw','公司：虚构示例科技\n岗位：自动化测试实习生\n城市：杭州\n岗位要求：\n熟悉 Python 和 Git\n了解 Docker')
    p.click('#job-extract')
    p.click('[data-command=preview]')
    assert '匹配' in p.locator('#preview-score').inner_text()
    assert p.evaluate('JDS_IMPORTED.length===0')
    with p.expect_navigation():
        p.click('[data-command=commit]')
    assert p.evaluate('JDS_IMPORTED.length===1')
    p.fill('#query','虚构示例科技')
    if not p.is_visible('#filter-drawer'): p.click('#more-filters')
    p.click('#save-search')
    assert p.locator('.choice').count()==1
    capture()
    if frames:
        from PIL import Image
        (ROOT/'docs'/'demo.png').write_bytes(frames[1])
        images=[Image.open(io.BytesIO(x)) for x in frames]
        images[0].save(ROOT/'docs'/'tour.gif', save_all=True, append_images=images[1:], duration=2100, loop=0)
    p.evaluate("goPage('start')")
    with p.expect_download() as result:
        p.click('#backup-space')
        assert '已发起下载' in p.locator('#backup-message').inner_text(),p.locator('#backup-message').inner_text()
    payload = json.loads(result.value.path().read_text(encoding='utf-8'))
    assert not errors, errors
    ctx.close()

    other = browser.new_context(offline=True)
    p = other.new_page()
    p.on('pageerror', lambda err: errors.append(str(err)))
    p.set_default_timeout(30000)
    p.goto(site.as_uri())
    assert p.evaluate("mode==='demo' && !Object.keys(progress).length")
    def restore(data):
        p.set_input_files('#backup-input',{'name':'test.json','mimeType':'application/json',
                                           'buffer':json.dumps(data).encode()})
    invalid = dict(payload, mode='mine')
    restore(invalid)
    p.wait_for_function("document.querySelector('#backup-message').textContent.includes('空间不同')")
    invalid = dict(payload, data={**payload['data'],'cvDrafts':{'bad':{}}})
    restore(invalid)
    p.wait_for_function("document.querySelector('#backup-message').textContent.includes('简历')")
    assert p.evaluate('!Object.keys(progress).length')
    p.on('dialog',lambda d: d.accept())
    p.evaluate("vault.write('offerlab.plan',['jd-01'])")
    p.evaluate("() => {Storage.prototype.setItem=function(){throw new DOMException('Quota','QuotaExceededError')}}")
    restore(payload)
    p.wait_for_function("document.querySelector('#backup-message').textContent.includes('空间不足')")
    assert p.evaluate("vault.read('offerlab.plan',[])[0]==='jd-01'")
    p.reload()
    p.evaluate("area('mine').write('projects',[{name:'sentinel'}])")
    for _ in range(2):
        with p.expect_navigation():
            restore(payload)
        assert p.evaluate("JDS_IMPORTED.length===1 && versions.length===1 && Object.keys(progress).length===1")
        assert p.evaluate("Object.values(progress)[0].note==='这是一条测试记录'")
        assert p.evaluate("vault.read('draftLibrary',[]).length===2 && vault.read('offerlab.saved',[]).length===1")
        assert p.evaluate("area('mine').read('projects',[])[0].name==='sentinel'")
        assert p.evaluate("vault.read('mySearch',{}).query==='虚构示例科技'")
    p.evaluate("vault.write('flowView',2)")
    p.reload()
    assert p.evaluate("vault.read('flowView',0)===2")
    assert not errors, errors
    other.close()


def check_online(browser, site):
    # Chromium's download service bypasses Playwright mock responses. Only serve
    # the anonymous artifact, on a temporary loopback socket, never the repo.
    from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
    from threading import Thread

    class Demo(BaseHTTPRequestHandler):
        def log_message(self,*args):
            pass

        def do_GET(self):
            if self.path.split('?')[0]!='/offerlab/':
                return self.send_error(404)
            data=site.read_bytes()
            self.send_response(200)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Content-Length',str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    with ThreadingHTTPServer(('127.0.0.1',0),Demo) as httpd:
        Thread(target=httpd.serve_forever,daemon=True).start()
        try:
            online_page(browser,site,'http://127.0.0.1:'+str(httpd.server_port)+'/offerlab/')
        finally:
            httpd.shutdown()


def online_page(browser,site,url):
    ctx=browser.new_context(viewport={'width':390,'height':844})
    p=ctx.new_page()
    p.set_default_timeout(6000)
    p.on('dialog',lambda d:d.dismiss())
    ctx.route('**/*', lambda route: route.continue_() if route.request.url.split('?')[0]==url else route.abort())
    p.goto(url+'?test=123#demo')
    notice=p.locator('#online-notice')
    assert notice.is_visible() and '虚构资料' in notice.inner_text()
    assert notice.evaluate('(el)=>el.scrollWidth<=el.clientWidth')
    p.locator('#page-start [data-command=mine]').click()
    assert p.evaluate("mode==='demo'")
    p.evaluate("document.body.dataset.privateText='fictional-private-sentinel'")
    assert p.locator('#download-offline').get_attribute('href')==url
    with p.expect_download() as result:
        p.click('#download-offline')
    assert result.value.suggested_filename=='OfferLab-Offline.html'
    assert result.value.path().read_bytes()==site.read_bytes()
    ctx.close()


with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    target=Path(temp)/'site'
    subprocess.run([sys.executable, str(APP/'build.py'),'--pages',str(target)],check=True)
    assert [f.name for f in target.iterdir()]==['index.html']
    assert (target/'index.html').read_text(encoding='utf8')==(APP/'OfferLab-Contest.html').read_text(encoding='utf8')
    browser=pw.chromium.launch(channel='msedge' if sys.platform=='win32' else 'chromium')
    check_online(browser,target/'index.html')
    smoke(browser,target/'index.html')
    browser.close()
    print('OfferLab offline browser checks passed')

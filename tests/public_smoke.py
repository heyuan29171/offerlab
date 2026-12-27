from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,**({'channel':'msedge'} if sys.platform=='win32' else ({'channel':'chrome'} if sys.platform=='linux' and __import__('os').getenv('GITHUB_ACTIONS') else {})))
    for width in (1360,390):
        p=browser.new_page(offline=True, viewport={'width':width,'height':850})
        errors=[]
        p.on('pageerror',lambda error:errors.append(str(error)))
        p.set_default_timeout(30000)
        p.goto(Path(sys.argv[1]).resolve().as_uri(),timeout=90000)
        for key,field in [('intern','#only-intern'),('campus','#campus-only'),('recent','#job-age')]:
            button=p.locator('[data-pick-jobs="'+key+'"]')
            if not button.count():continue
            expected=int(''.join(c for c in button.locator('strong').inner_text() if c.isdigit()))
            button.click()
            assert p.locator('#count').inner_text().startswith(str(expected)+' ')
            assert (p.locator(field).input_value()=='recent' if key=='recent' else p.locator(field).is_checked())
            p.locator('#clear-filters').click()
            p.evaluate("goPage('start')")
        p.locator('[data-command="demo"]').first.click()
        p.locator('.choice').first.wait_for()
        assert not errors,errors
        assert p.evaluate('PUBLIC_JOBS.length>=5000 && document.body.scrollWidth<=innerWidth+1')
        assert p.evaluate("new Set(PUBLIC_JOBS.map(x=>x.id)).size===PUBLIC_JOBS.length")
        assert p.locator('.choice').count()==40
        p.locator('#next-chunk').click()
        assert p.locator('.choice').first.get_attribute('data-row')=='40'
        # The comparison drawer must not render three copies of the whole catalogue.
        p.locator('#compare-list').click()
        assert p.locator('#job-compare option').count()<=3*81
        current=p.locator('[data-slot="0"]').input_value()
        assert p.locator('#dossier h3').inner_text()==p.evaluate("id=>PUBLIC_JOBS.find(j=>j.id===id).title",current)
        p.locator('[data-find="1"]').fill('unlikely-no-such-employer')
        assert p.locator('[data-slot="1"] option').count()==1
        p.locator('[data-find="1"]').fill('')
        other=p.locator('[data-slot="1"] option').nth(1)
        wanted=other.get_attribute('value')
        p.locator('[data-slot="1"]').select_option(wanted)
        p.locator('[data-view="1"]').click()
        assert p.locator('.choice[aria-pressed=true]').get_attribute('data-row')=='0'
        assert p.locator('#dossier h3').inner_text()==p.evaluate("id=>PUBLIC_JOBS.find(j=>j.id===id).title",wanted)
        if not p.locator('#filter-drawer').is_visible():p.locator('#more-filters').click()
        initial=p.locator('#count').inner_text()
        p.locator('#job-age').select_option('expired')
        p.locator('#job-age').select_option('')
        assert p.locator('#count').inner_text()==initial
        p.locator('#job-age').select_option('recent')
        visible=p.evaluate("""RESULTS.filter(({jd:j})=>j.checkState==='listed'&&j.statusChecked&&
            !j.closed&&!j.pastCycle&&(!j.deadline||j.deadline>=todayStr())&&j.statusChecked<=todayStr()&&
            Date.parse(todayStr())-Date.parse(j.statusChecked)<=6*86400000).length""")
        assert p.locator('#count').inner_text().startswith(str(visible)+' ')
        p.locator('#job-age').select_option('')
        assert p.evaluate("extractSkillKeys('MySQL JSON assets').join(',')==='MySQL'")
        assert p.evaluate("extractSkillKeys('Excel、英语、财务分析').length===3")
        assert p.evaluate("extractSkillKeys('Android').every(k=>SKILLS.includes(k)) && SKILLS.includes(normKey('LLM'))")
        assert p.evaluate("linkKind('https://example.org/jobs/1').kind==='other'")
        assert p.evaluate("linkKind('https://www.ncss.cn/student/jobs/').kind==='platform'")
        assert p.evaluate("normalizeJd({reqs:['技能要求：Python、Excel']},0).reqs[0].match==='all'")
        assert p.evaluate("parseDuration({reqs:[{text:'每周三至五天，实习三到六个月'}]}).months===3")
        assert p.evaluate("parseDuration({reqs:[{text:'每周三至五天，实习三到六个月'}]}).daysPerWeek===3")
        assert p.evaluate("parseDuration({reqs:[{text:'实习6个月优先'}]}).months===null")
        p.locator('#any-major').check()
        assert p.locator('.choice').count()>0
        assert p.evaluate("Array.from(document.querySelectorAll('.choice')).every(el=>el.textContent.includes('\u4e0d\u9650\u4e13\u4e1a'))")
        p.locator('#dated-only').check()
        p.locator('#only-intern').check()
        expected=p.evaluate("""RESULTS.filter(({jd:j})=>j.openMajor&&j.deadline&&!j.closed&&!j.pastCycle&&
            j.deadline>=todayStr()&&/实习/.test(j.majorEvidence?j.type:j.type+' '+j.title)).length""")
        assert p.locator('#count').inner_text().startswith(str(expected)+' ')
        assert p.locator('.choice').count()==min(40,expected)
        assert not errors,errors
        print(width,p.evaluate('PUBLIC_JOBS.length'),p.locator('#count').inner_text())
        p.close()
    browser.close()

"""Offline browser regression for the actual OfferLab inventory (requires Playwright + Edge).

Run from any directory: python -B tests/scale.py
Optional arguments: --entry NAME (in 03-\u5e94\u7528), --width 1360 --width 390.
No network, persistent profiles, screenshots, exports or external form submissions.
"""
import argparse
import json
from pathlib import Path
from time import perf_counter

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parents[1] / "03-\u5e94\u7528"
SIZE = 40


def measure(browser, entry, width):
    context = browser.new_context(offline=True, viewport={"width": width, "height": 860},
                                  reduced_motion="reduce", service_workers="block")
    page = context.new_page()
    page.set_default_timeout(30000)
    page.set_default_navigation_timeout(180000)
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)[:160]))
    page.on("request", lambda req: requests.append(req.resource_type)
            if req.url.startswith(("https:", "http:")) else None)
    page.on("dialog", lambda dialog: dialog.accept())
    results = {"entry": entry.name, "width": width}
    try:
        start = perf_counter()
        page.goto(entry.as_uri(), wait_until="load")
        results["navigation_ms"] = round((perf_counter() - start) * 1000)
        assert not errors, errors
        page.wait_for_function("Array.isArray(window.RESULTS) && document.querySelector('#count')?.textContent")
        page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))")
        results.update(page.evaluate("""() => {
            const nav=performance.getEntriesByType('navigation')[0];
            return {
                load_event_ms: Math.round(nav.loadEventEnd),
                dom_ready_ms: Math.round(nav.domContentLoadedEventEnd),
                fcp_ms: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0) || null,
                raw: PUBLIC_JOBS.length, total: window.RESULTS.length,
                qualified: window.RESULTS.filter(r=>r.gate.ok).length,
                distinct_ids: new Set(window.RESULTS.map(r=>r.jd.id)).size,
                active: window.RESULTS.filter(r=>!r.jd.closed&&!r.jd.pastCycle&&(!r.jd.deadline||r.jd.deadline>=todayStr())).length
            };
        }"""))
        total=results["total"]
        assert total == results["distinct_ids"] and total > SIZE*2, results
        assert page.evaluate("mode==='demo' && JDS_IMPORTED.length===0")
        print(json.dumps(results,ensure_ascii=False),flush=True)
        locator = page.locator
        def click(selector):
            button = locator(selector)
            button.scroll_into_view_if_needed()
            button.click()

        def drawer():
            if not locator("#major-state").is_visible():
                click("#more-filters")
            assert locator("#major-state").is_visible(), "hidden major filter"

        def count():
            return page.evaluate("""() => {
                const label=document.getElementById('count').textContent.replace(/[,\\s]/g,'');
                const found=label.match(/\\d+/);
                return found ? Number(found[0]) : null;
            }""")

        def check_page(expected, index=0):
            view=page.evaluate("""() => {
                const rows=[...document.querySelectorAll('#openings .choice')];
                const label=document.querySelector('#chunk-label');
                return {indexes:rows.map(row=>Number(row.dataset.row)),
                    label:label?.textContent || '', prev:document.querySelector('#prev-chunk')?.disabled,
                    next:document.querySelector('#next-chunk')?.disabled,
                    width:document.documentElement.scrollWidth};
            }""")
            first=index*SIZE
            observed=count()
            assert observed==expected, (observed,expected,view)
            assert view['indexes']==list(range(first,min(expected,first+SIZE))),view
            if expected>SIZE:
                assert view['prev']==(index==0) and view['next']==(expected<=first+SIZE),view
                expected_label=f"{first+1}–{min(expected,first+SIZE)} / {expected}"
                assert expected_label==view['label'].replace(',',''),view
            if view['width']>width+2:
                results["horizontal_overflow_px"]=max(results.get("horizontal_overflow_px",0),view["width"]-width)
            return view

        def base_count():
            if locator('#qualified').get_attribute('aria-pressed')=='true':
                return results['qualified']
            return results['active'] if locator('#hide-closed').is_checked() else total

        def all_jobs():
            click("#clear-filters")
            if locator("#qualified").get_attribute("aria-pressed")=="true":
                click("#qualified")
            if locator("#hide-closed").is_checked():
                if not locator("#hide-closed").is_visible():
                    drawer()
                locator("#hide-closed").uncheck()
            check_page(total)

        def first_pair():
            return page.evaluate("""() => {
                const b=document.querySelector('#openings .choice');
                return [b.querySelector('strong').textContent,b.querySelector('span').textContent
                        .replace(/ · \u4e0d\u9650\u4e13\u4e1a$/, '')];
            }""")

        def detail():
            return page.evaluate("""() => {
                const d=document.querySelector('#dossier');
                return [d.querySelector('h3')?.textContent,d.querySelector('.employer')?.textContent];
            }""")

        def open_discover():
            click('#page-start [data-command="demo"]')
            locator('#page-discover.on').wait_for()

        opened=perf_counter()
        open_discover()
        results['initial_count']=base_count()
        check_page(results['initial_count'])
        results["open_discover_ms"]=round((perf_counter()-opened)*1000)
        all_jobs()
        original=first_pair()
        click('#next-chunk')
        check_page(total,1)
        click('#openings .choice[data-row="40"]')
        target=first_pair()
        assert detail()==target,('second page opens wrong job',target,detail())
        click('#prev-chunk')
        check_page(total)
        assert first_pair()==original
        click('#next-chunk')
        check_page(total,1)
        click('#openings .opening:first-child [data-save]')
        saved_id=page.evaluate("vault.read('offerlab.saved',[])[0]")
        assert saved_id
        ref=page.evaluate("""id=>{const j=window.RESULTS.find(x=>x.jd.id===id).jd;return [j.title,j.company]}""",saved_id)
        assert target==ref,('bookmark maps to another row',target,ref)
        click('#saved')
        check_page(1)
        assert first_pair()==target==detail(),('saved detail differs',first_pair(),target,detail())
        click('#saved')
        check_page(total)

        page_data=page.evaluate("""() => {
            const jobs=window.RESULTS.map(x=>x.jd), src=new Map();
            for(const j of jobs) if(j.source)src.set(j.source,(src.get(j.source)||0)+1);
            const major=jobs.filter(j=>j.openMajor===true);
            const top=[...src].filter(v=>v[1]>40).sort((a,b)=>a[1]-b[1])[0] || [...src].sort((a,b)=>b[1]-a[1])[0];
            const chosen=major.find(j=>j.source && src.get(j.source)>1) || major[0];
            return {source:top[0],size:top[1],open:major.length,
                    picked:chosen?.source,matching:major.filter(j=>j.source===chosen?.source).length,
                    scorable:window.RESULTS.filter(r=>r.scorable).length,
                    limited:jobs.filter(j=>!j.openMajor&&j.majorEvidence&&!j.majorEvidence.startsWith('\u672a\u786e\u8ba4')).length};
        }""")
        results.update(page_data)
        assert 0<page_data['open']<total and page_data['picked'],page_data
        drawer()
        locator('#only-score').check()
        check_page(page_data['scorable'])
        locator('#only-score').uncheck()
        check_page(total)
        locator('#source-filter').select_option(page_data['source'])
        check_page(page_data['size'])
        if SIZE<page_data['size']<=SIZE*12:
            # Exhaust a real multi-page source to verify the partial final page.
            pages=(page_data['size']+SIZE-1)//SIZE
            for step in range(1,pages):
                page.evaluate("document.querySelector('#next-chunk').click()")
                check_page(page_data['size'],step)
            results["last_page_size"]=page_data['size']-(pages-1)*SIZE
        drawer()
        locator('#source-filter').select_option('')
        check_page(total)
        locator('#major-state').select_option('open')
        check_page(page_data['open'])
        assert locator('#any-major').is_checked()
        locator('#major-state').select_option('limited')
        assert not locator('#any-major').is_checked()
        restricted=count()
        locator('#major-state').select_option('unknown')
        unclassified=count()
        results.update(restricted=restricted,unclassified=unclassified)
        assert restricted==page_data['limited'],results
        assert restricted+unclassified+page_data['open']==total,results
        locator('#major-state').select_option('')
        check_page(total)
        locator('#any-major').check()
        assert locator('#major-state').input_value()=='open'
        check_page(page_data['open'])
        drawer()
        locator('#source-filter').select_option(page_data['picked'])
        check_page(page_data['matching'])
        click('#save-search')
        click('#clear-filters')
        results['reset_count']=base_count()
        check_page(results['reset_count'])
        drawer()
        click('#recall-search')
        check_page(page_data['matching'])
        assert locator('#any-major').is_checked()
        assert locator('#source-filter').input_value()==page_data['picked']
        results['saved_filters']='restored'

        # Isolate the mode change in a disposable context. No profile is filled.
        page.evaluate("goPage('start')")
        with page.expect_navigation(wait_until="load",timeout=180000):
            click('#page-start [data-command="mine"]')
        assert page.evaluate("mode==='mine' && !vault.read('offerlab.saved',[]).length && !vault.getItem('mySearch')")
        page.evaluate("goPage('start')")
        with page.expect_navigation(wait_until="load",timeout=180000):
            click('#page-start [data-command="demo"]')
        assert page.evaluate("mode==='demo'")
        assert page.evaluate("vault.read('offerlab.saved',[])")==[saved_id]
        drawer()
        click('#recall-search')
        check_page(page_data['matching'])
        all_jobs()
        click('#saved')
        check_page(1)
        assert first_pair()==target==detail()
        click('#openings .opening:first-child [data-save]')
        check_page(0)
        assert page.evaluate("vault.read('offerlab.saved',[]).length===0")
        results['space_switch']='isolated, restored'
        assert not errors and not requests,(errors,requests)
        results.update(result='PASS',requests=len(requests),errors=len(errors))
        print(json.dumps(results,ensure_ascii=False),flush=True)
        return results
    except Exception:
        print(json.dumps({'failed':results,'browser_errors':errors, 'external_requests':requests},
                         ensure_ascii=False),flush=True)
        raise
    finally:
        context.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--entry',choices=['index.html','OfferLab-Contest.html'],default='index.html')
    parser.add_argument('--width',type=int,action='append')
    args=parser.parse_args()
    failures=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge')
        try:
            for width in args.width or [1360,390]:
                try:
                    measure(browser,APP/args.entry,width)
                except Exception as error:
                    failures.append((width,error))
                    import traceback
                    traceback.print_exc()
        finally:
            browser.close()
    if failures:
        raise SystemExit('Failed widths: '+', '.join(str(w) for w,_ in failures))


if __name__=='__main__':
    main()

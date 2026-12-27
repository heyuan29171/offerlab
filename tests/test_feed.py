import datetime as dt
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from catalogue import canonical, major, record
from refresh import merge,expired,classify,apply_check,review_queue,load_catalog,check,serialize

class FeedTests(unittest.TestCase):
    def test_closures_with_missing_fields(self):
        from refresh import closures_on
        day='2026-12-26'
        rows=[{}, {'closed':None}, {'closed':False,'statusChecked':day},
              {'closed':True,'statusChecked':'2026-12-25'}, {'closed':True,'statusChecked':day}]
        self.assertEqual(closures_on(rows,day),1)

    def test_titles_and_source_details(self):
        from refresh import review_state,campus_state
        role={'url':'https://www.ncss.cn/student/jobs/fixture/detail.html','title':'线下活动实习'}
        self.assertEqual(review_state(role,200,'其他岗位 招聘已结束'),'pending')
        self.assertEqual(review_state(role,200,'线下活动实习 该职位已下线'),'closed')
        self.assertEqual(review_state(role,200,'线下活动实习 投递简历'),'pending')
        self.assertEqual(review_state(role,200,'线下活动实习 分享给朋友 职位详情 投递简历'),'listed')
        jd=dict(role,url='https://jobs.bytedance.com/campus/position/123/detail')
        body='线下活动实习 职位描述 职位要求 投递'
        self.assertEqual(campus_state(jd,200,body,True),'listed')
        self.assertEqual(campus_state(jd,200,body,False),'pending')
        self.assertEqual(campus_state(jd,200,body+' 访问验证',True),'pending')
        self.assertEqual(campus_state(jd,403,body,True),'pending')
        self.assertEqual(campus_state(jd,410,'',False),'missing')
        self.assertEqual(campus_state(jd,200,body.replace('实习','校招'),True),'pending')

    def test_closed_button_and_wrong_page(self):
        from refresh import review_state
        role={'url':'https://www.nowcoder.com/jobs/detail/123','title':'市场策划'}
        self.assertEqual(review_state(role,200,'市场策划 职位详情 已结束 说明'),'closed')
        self.assertEqual(review_state(role,200,'其他岗位 职位详情 已结束 说明'),'pending')
        self.assertEqual(review_state(role,200,'市场策划 立即申请 已结束'),'pending')
        self.assertEqual(review_state(role,200,'市场策划 立即申请 职位详情 '+('无'*550)+' 已结束'),'listed')

    def test_active_listing_clears_old_missing_signal(self):
        j=record('Example','Role','X','实习','','','','https://www.nowcoder.com/jobs/detail/123',True,'专业不限','',[])
        old=dict(j,closed=True,missingDate='2026-12-24')
        shared=dict(j,id='other',title='Another role',checkState='pending')
        merge([],[old,shared],[j],'2026-12-26')
        self.assertFalse(old['closed'])
        self.assertNotIn('missingDate',old)
        self.assertEqual(shared['checkState'],'pending')
        apply_check(old,'missing','2026-12-27')
        self.assertFalse(old['closed'])

    def test_dates_major_conflicts_and_skill_tokens(self):
        from catalogue import dateval,cohort_label,obsolete_cycle,facts
        self.assertFalse(dateval('20261212'))
        self.assertFalse(dateval('2026-02-29'))
        self.assertFalse(canonical('https://www.ncss.cn:abc/'))
        self.assertFalse(canonical('https://[bad-host'))
        self.assertFalse(major('专业不限，但必须为财务相关专业')[0])
        self.assertTrue(major('专业不限，财务相关专业优先')[0])
        self.assertFalse(major('并非不限专业')[0])
        self.assertTrue(major('专业：不限专业，无需英语专业背景')[0])
        self.assertTrue(major('学历与专业背景：本科及以上学历，专业不限，营销相关专业优先')[0])
        self.assertFalse(major('经济学相关专业优先，须为法律专业','不限')[0])
        self.assertEqual(cohort_label('2028届市场调研',''),'2028届')
        self.assertEqual(cohort_label('27/26届市场调研',''),'')
        self.assertEqual(cohort_label('2028届优先',''),'')
        self.assertTrue(obsolete_cycle('2024全球校园招聘正式启动','2026-12-26'))
        self.assertFalse(obsolete_cycle('27/26届管培生','2026-12-26'))
        self.assertIn('技能要求：C++',facts('','','掌握C++','实习')[0])
        reqs=facts('','','熟悉 Python/C++/Java 中至少一门语言','校招')[0]
        self.assertEqual(len(reqs),1)
        self.assertIn('任选其一',reqs[0])
        self.assertIn('C++',reqs[0])
        self.assertNotIn('技能要求',reqs[0])
        self.assertFalse(any(t.startswith('技能要求') for t in facts('','','熟练掌握Excel或Word','实习')[0]))

    def test_full_refresh_report_and_preservation(self):
        import io,json,os,refresh,tempfile
        from contextlib import redirect_stdout
        from unittest.mock import patch
        def vacancy(i):
            return record('Company','Role '+str(i),'X','实习','','','',
                          'https://www.nowcoder.com/jobs/detail/'+str(i),
                          True,'专业不限','',[],today='2026-12-20')
        def close(group):
            for j in group:
                apply_check(j,'closed',refresh.TODAY)
        with tempfile.TemporaryDirectory() as folder, redirect_stdout(io.StringIO()):
            data=Path(folder)/'jobs.js'
            summary=Path(folder)/'summary.txt'
            with patch.object(refresh,'CATALOG',data), patch.object(refresh,'TODAY','2026-12-26'), \
                 patch.dict(os.environ,{'GITHUB_STEP_SUMMARY':str(summary)}), \
                 patch.object(refresh,'review',side_effect=close), patch.object(refresh,'collect_feed') as collect:
                data.write_text(serialize([],[vacancy(1)]),encoding='utf8')
                collect.return_value=[vacancy(2)]
                refresh.main()
                report=json.loads(summary.read_text('utf8').split(' ',1)[1])
                self.assertEqual(report['feeds'],{'www.nowcoder.com':1})
                self.assertEqual(report['total'],2)
                self.assertEqual(report['newly_closed'],1)
                self.assertEqual(report['reviewed_this_run'],1)
                rows=load_catalog(data)[1]
                self.assertTrue(rows[0]['closed'])
                self.assertEqual(rows[1]['checkState'],'listed')
                # A source outage or a mass closure must not overwrite the catalogue.
                data.write_text(serialize([],[vacancy(i) for i in range(3,35)]),encoding='utf8')
                original=data.read_bytes()
                for feed,reason in [([], 'No sources'),([vacancy(2)],'mass closure')]:
                    collect.return_value=feed
                    with self.assertRaisesRegex(SystemExit,reason):
                        refresh.main()
                    self.assertEqual(data.read_bytes(),original)
                self.assertEqual(len(summary.read_text('utf8').splitlines()),1)

    def test_deadline_inclusive(self):
        r={'deadline':'2026-12-26'}
        self.assertFalse(expired(r,'2026-12-26'))
        self.assertTrue(expired(r,'2026-12-27'))
        self.assertFalse(expired({},'2026-12-27'))

    def test_transient_failure_does_not_close(self):
        self.assertEqual(classify(403,'expired'),'pending')
        r={'id':'a'}
        apply_check(r,'pending','2026-12-26')
        self.assertFalse(r.get('closed'))
        apply_check(r,'missing','2026-12-27')
        apply_check(r,'missing','2026-12-27')
        self.assertFalse(r.get('closed'))
        apply_check(r,'missing','2026-12-28')
        self.assertTrue(r['closed'])
        apply_check(r,'listed','2026-12-29')
        self.assertFalse(r['closed'])

    def test_strict_major(self):
        self.assertFalse(major('')[0])
        self.assertTrue(major('\u4e13\u4e1a\u4e0d\u9650')[0])
        self.assertFalse(major('\u673a\u68b0\u76f8\u5173\u4e13\u4e1a','\u4e0d\u9650')[0])
        self.assertFalse(major('\u91d1\u878d\u76f8\u5173\u4e13\u4e1a\u4f18\u5148')[0])
        self.assertFalse(major('\u4e13\u4e1a\u4e0d\u9650','\u836f\u5b66')[0])

    def test_merge(self):
        j=record('Company','Example','X','\u5b9e\u4e60','','','','https://www.shixiseng.com/intern/inn_example?pcm=pc',False,'\u672a\u786e\u8ba4\u4e13\u4e1a\u9650\u5236','',[])
        self.assertIsNotNone(j)
        data=[]
        stats=merge([],data,[j,dict(j,url=j['url'].split('?')[0]),dict(j,id='test42',city='Y',url='https://www.shixiseng.com/intern/inn_abc')],'2026-12-27')
        self.assertEqual(len(data),1)
        self.assertEqual(stats['added'],1)
        self.assertFalse(list(review_queue(data,'2026-12-27')))
        self.assertTrue(list(review_queue(data,'2026-12-28')))

    def test_catalogue_and_escaping(self):
        old,rows=load_catalog()
        self.assertGreaterEqual(check(old,rows),5000)
        self.assertNotIn('</script',serialize([], [{'title':'</script>'}]))
        self.assertFalse(canonical('javascript:alert(1)'))
        self.assertFalse(canonical('https://u:p@example.org'))

if __name__=='__main__':unittest.main()

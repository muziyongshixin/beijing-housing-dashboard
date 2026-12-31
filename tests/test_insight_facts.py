import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
try:
    from build_insights import metrics, match
finally:
    sys.path.pop(0)


class EvidenceTest(unittest.TestCase):
    def test_coverage_and_samples(self):
        rows=[(f'2026-0{i+1}',50000+i*1000,90,2,None,None) for i in range(6)]
        actual=metrics(rows,'2026-01','2026-06',6)
        self.assertEqual(actual[:7],[6,6,52500,5.88,None,None,90])
        self.assertIsNone(metrics(rows[:5],'2026-01','2026-06',6)[3])
        self.assertIsNone(metrics(rows[:2],'2026-01','2026-06',6)[2])

    def test_comparable_pool_requires_anonymous_group_and_excludes_own_prices(self):
        rows=[('2026-01',45000,90,2,5,55)]*6
        facts=metrics(rows,'2026-01','2026-06',6)
        groups={2: [(90,45000,'a')]*6+[(90,50000,'b')]*10+[(120,71000,'c')]*4}
        match('a',rows,groups,facts)
        self.assertEqual(facts[7:],[None,None])
        groups[2]=sorted(groups[2]+[(90,50000,'c')]*4+[(90,50000,'d')]*3)
        match('a',rows,groups,facts)
        self.assertEqual(facts[7:],[-10.0,[2,6,17,3]])

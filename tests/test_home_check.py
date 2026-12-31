"""Independent cases for the skill checks, no actual houses or market prices."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
try:
    from home_check import transaction, compare, assessment, quantiles, windows, alternatives, typical
finally:
    sys.path.pop(0)


def sold(y, area, unit, rooms='2室', floor='中楼层', days=None):
    amount = unit*area/10000
    return transaction(f'{y}-03-12', area, unit, amount, amount+10, days, rooms, floor, rooms+'1厅')


class CheckSkill(unittest.TestCase):
    def test_calendar_windows_are_disjoint_and_align_months(self):
        self.assertEqual(windows('2026-05','2026-10',6), ('2025-05','2025-10','2026-05','2026-10'))
        self.assertEqual(windows('2025-11','2026-10',12), ('2024-11','2025-10','2025-11','2026-10'))
        self.assertEqual(windows('2023-11','2026-10',36), ('2023-11','2024-10','2025-11','2026-10'))
        self.assertEqual(windows('2018-05','2026-10',0), ('2018-11','2019-10','2025-11','2026-10'))
        self.assertEqual(windows('2018-04','2025-07',0)[0], '2018-08')

    def test_mix_can_raise_unadjusted_median_even_when_every_common_cell_falls(self):
        a=[sold(2025,62,40000)]*8+[sold(2025,79.99,80000)]*2
        b=[sold(2026,69,36000)]*2+[sold(2026,70,72000)]*6
        b.extend([sold(2026,69,120000,'3室'),sold(2026,69,120000,'3室')])
        t=compare(a+b,windows('2025-11','2026-10',12))
        self.assertGreater(t['raw'],0)
        self.assertEqual(t['match']['groups'],2)
        self.assertEqual(t['match']['down'],2)
        self.assertEqual(t['match']['before'],10)
        self.assertEqual(t['match']['after'],8)
        self.assertEqual(t['match']['change'],-10)
        self.assertEqual(t['floor']['change'],-10)
        self.assertEqual(t['match']['examples'][1][:2],[2,70])

    def test_floor_control_distinguishes_high_and_top(self):
        a=[sold(2025,90,40000,floor='高楼层 (共7层)')]*3
        b=[sold(2026,90,36000,floor='顶层 (共7层)')]*3
        t=compare(a+b,windows('2025-11','2026-10',12))
        self.assertEqual(t['match']['groups'],1)
        self.assertNotIn('floor',t)
        self.assertFalse(sold(2025,90,40000,floor='地下室')[10])
        self.assertFalse(transaction('2025-03-01',90,89000,320,330,8,'2室','顶层','2室1厅')[10])

    def test_insufficient_support_is_not_a_price_band(self):
        self.assertEqual(quantiles([10,15]),[None,None,None])
        self.assertEqual(quantiles([50,10,20,30]),[None,25,None])
        self.assertEqual(quantiles([50,10,20,30,500]),[20,30,50])
        b=[sold(2026,70,40000,days=91)]*3+[sold(2026,70,41000,days=0)]
        d=assessment(b,b,windows('2025-11','2026-10',12))
        self.assertNotIn('match',d['trend'])
        self.assertEqual(d['typical']['months'],1)
        self.assertEqual(d['terms']['slow'],3)
        self.assertEqual(d['terms']['listed'],4)
        self.assertEqual(d['terms']['days'],3)
        self.assertEqual(d['terms']['discount'][1],10)

    def test_alternatives_stay_in_same_room_and_size_band_and_exclude_self(self):
        group=typical([sold(2026,80,51000)]*5+[sold(2026,140,70000,'3室')]*3)
        self.assertEqual([group[k] for k in ['rooms','lo','hi']],[2,68,92])
        peers={2:sorted([(81,52000,'a',421)]*7+[(80,54000,'b',432)]*3+[(92,49000,'c',450)]*2+
                        [(92.01,39000,'d',370)]*9),3:[(80,55000,'e',440)]*8}
        self.assertEqual([p['id'] for p in alternatives('a',peers,group)],['b'])
        self.assertEqual(alternatives('a',peers,None),[])

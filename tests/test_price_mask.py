import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts.audit_price_mask import audit
from scripts.export_pages_site import copy_full_source
from scripts.price_mask import load_price_key, mask_ppm, mask_prices

TEST_KEY = bytes(range(32))


class PriceMaskTests(unittest.TestCase):
    def test_stable_transaction_key_and_matched_amounts(self):
        self.assertEqual(mask_prices(TEST_KEY, "bj", 42, 312.54, 349, 62340),
                         (313.6511, 350.2407, 62562))
        self.assertNotEqual(mask_ppm(TEST_KEY, "sh", 42), mask_ppm(TEST_KEY, "bj", 42))
        self.assertNotEqual(mask_ppm(TEST_KEY[::-1], "bj", 42), mask_ppm(TEST_KEY, "bj", 42))
        self.assertIsNone(mask_prices(TEST_KEY, "bj", 9, 10, None, 3000)[1])
        offsets = [mask_ppm(TEST_KEY, "bj", n) for n in range(1, 501)]
        self.assertTrue(min(offsets) < 0 < max(offsets))
        self.assertTrue(all(2000 <= abs(v) <= 6000 for v in offsets))
        for n in range(1, 501):
            sale, listing, unit = mask_prices(TEST_KEY, "bj", n, 10, 12.35, 3000)
            for old, new in [(10, sale), (12.35, listing), (3000, unit)]:
                self.assertTrue(0 < abs(new / old - 1) < .01)
            self.assertLess(abs(sale / listing - 10 / 12.35), .00001)

    def test_require_private_key(self):
        with tempfile.TemporaryDirectory() as folder:
            key = Path(folder) / "key"
            with patch.dict(os.environ, {"PAGES_PRICE_KEY_FILE": str(key)}):
                with self.assertRaises(ValueError):
                    load_price_key()
                key.write_bytes(TEST_KEY)
                key.chmod(0o644)
                with self.assertRaises(ValueError):
                    load_price_key()
                key.chmod(0o600)
                self.assertEqual(load_price_key(), TEST_KEY)
                key.write_bytes(b"short")
                with self.assertRaises(ValueError):
                    load_price_key()

    def test_public_copy_filters_dates_strips_ids_and_rejects_repeat(self):
        with sqlite3.connect(":memory:") as source, sqlite3.connect(":memory:") as public:
            source.executescript("""
                CREATE TABLE transactions (id INTEGER PRIMARY KEY, sale_date, sale_month, district,
                  business_area, community, layout, rooms, orientation, floor, area, listing_price,
                  sale_price, unit_price, cycle_days, url);
                INSERT INTO transactions VALUES
                  (1, '2026-01-02','2026-01','乙','乙','付费','二居','2','东','低',81,490,477,58889,40,'private'),
                  (42,'2026-01-01','2026-01','甲','甲','免费','二居','2','东','低',50.13,349,312.54,62340,40,'source');
            """)
            copy_full_source(source, public, TEST_KEY)
            self.assertEqual(public.execute("SELECT name FROM communities").fetchall(), [("免费",)])
            self.assertEqual(public.execute("SELECT sale_price,listing_price,unit_price,source_code FROM transactions").fetchall(),
                             [(31365.11, 35024.07, 62562, None)])
            self.assertEqual(audit(source, public, TEST_KEY)["rows"], 1)
            with self.assertRaises(ValueError):
                copy_full_source(public, source, TEST_KEY)
            public.execute("UPDATE transactions SET unit_price=62340")
            with self.assertRaises(ValueError):
                audit(source, public, TEST_KEY)

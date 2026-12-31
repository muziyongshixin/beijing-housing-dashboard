import gzip
import json
import tempfile
import unittest
from pathlib import Path

from scripts.check_public_release import ROOT, _check_explorer_city, check_explorer


class ExplorerReleaseTests(unittest.TestCase):
    def test_legacy_without_explorer_assets(self):
        with tempfile.TemporaryDirectory() as directory:
            self.assertEqual(check_explorer(Path(directory), {}), set())

    def test_reject_detail_columns_invalid_stats_and_wrong_version(self):
        root = ROOT / "docs/data"
        meta = json.loads((root / "meta.json").read_text())
        bj = json.loads(gzip.decompress((root / "bj-explorer.json.gz").read_bytes()))
        _check_explorer_city(bj, "bj", meta)
        for extra in ({"sales": []}, {"source": "other"}, {"last": "2026-01-02"}):
            with self.assertRaises(AssertionError):
                _check_explorer_city({**bj, **extra}, "bj", meta)
        row = bj["homes"][0]
        row.append({"profile": {}})
        with self.assertRaises(AssertionError):
            _check_explorer_city(bj, "bj", meta)
        row.pop()
        row[6][-1] = "private record"
        with self.assertRaises(AssertionError):
            _check_explorer_city(bj, "bj", meta)

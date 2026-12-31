"""Apply a reproducible display adjustment to a private source transaction.

Keep the 32-byte key outside the web tree and back it up privately. The key and
the original IDs never belong in public snapshots. This is a display policy,
not a guarantee of anonymity. Generate once, for example with
`umask 077 && openssl rand -out .private/pages-prices-v1.key 32` in a new
installation. Do not regenerate the key when refreshing the data.
"""
from __future__ import annotations

import hmac
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRICE_MASK = {"version": 1, "min_ppm": 2000, "max_ppm": 6000, "precision_yuan": 1}


def load_price_key() -> bytes:
    path = Path(os.environ.get("PAGES_PRICE_KEY_FILE", ROOT / ".private/pages-prices-v1.key"))
    path = path.expanduser().resolve()
    if path.is_relative_to(ROOT / "docs") or not path.is_file() or path.stat().st_mode & 0o077:
        raise ValueError("请通过 PAGES_PRICE_KEY_FILE 指定私有价格密钥，文件权限须为 0600 或 0400")
    key = path.read_bytes()
    if len(key) != 32:
        raise ValueError("价格密钥必须为 32 个原始字节")
    return key


def mask_ppm(key: bytes, city: str, identity: int) -> int:
    """Signed parts per million for one stable source ID, separated by city."""
    if len(key) != 32 or city not in ("bj", "sh") or identity <= 0:
        raise ValueError("缺少价格扰动所需的密钥、城市或稳定成交编号")
    prefix = hmac.digest(key, f"{city}:{identity}".encode("ascii"), "sha256")[:4]
    n = int.from_bytes(prefix, "big")
    return (1 if n % 2 else -1) * (2000 + (n // 2) % 4001)


def mask_prices(key: bytes, city: str, identity: int, sold: float, ask: float | None,
                unit: int) -> tuple[float, float | None, int]:
    """Totals in 万元, unit price in 元/㎡. Matches the SQL display function."""
    multiplier = 1_000_000 + mask_ppm(key, city, identity)

    def adjust(price, scale):
        # Source totals are precise to one yuan or coarser. Integer arithmetic
        # gives identical half-up rounding in Python and PostgreSQL.
        raw = price * scale
        base = round(raw)
        if base <= 0 or abs(raw - base) > 1e-5:
            raise ValueError("原价不是正整数元，请先核对源数据精度")
        masked = (base * multiplier + 500_000) // 1_000_000
        if masked == base or abs(masked - base) * 100 >= base:
            raise ValueError("价格调整超出允许范围，拒绝发布")
        return masked

    sale = adjust(sold, 10_000) / 10_000
    listing = None if ask is None else adjust(ask, 10_000) / 10_000
    if ask is not None and (sold > ask, sold < ask) != (sale > listing, sale < listing):
        raise ValueError("溢价方向发生变化，拒绝发布")
    return sale, listing, adjust(unit, 1)

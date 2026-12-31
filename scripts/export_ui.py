"""Refresh just the versioned Pages UI. Leave the audited snapshot untouched."""
from export_pages_site import OUTPUT, reset_output, version_assets

if __name__ == '__main__':
    reset_output()
    version_assets(OUTPUT)

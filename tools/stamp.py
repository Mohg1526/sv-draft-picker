"""Stamp a new version into index.html before publishing.

Browsers keep GitHub Pages files for up to 10 minutes, so a plain refresh can run an old
app.js. Giving each file a ?v=<version> makes every update load fresh.
Usage: python -I tools/stamp.py   (run from the draft-picker folder)
"""
import re, datetime, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
index = root / 'index.html'
ver = datetime.datetime.now().strftime('%Y.%m.%d-%H%M')
html = index.read_text(encoding='utf-8')
html = re.sub(r'(href="style\.css|src="data\.js|src="app\.js)(\?v=[^"]*)?"', lambda m: f'{m.group(1)}?v={ver}"', html)
html = re.sub(r'<span id="app-version">[^<]*</span>', f'<span id="app-version">v{ver}</span>', html)
index.write_text(html, encoding='utf-8')
print(ver)

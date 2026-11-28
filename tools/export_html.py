"""Export a single HTML for hosts that disallow an external base URI."""
from pathlib import Path
from urllib.parse import urljoin
import json
import re

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://ayw79237-sys.github.io/luoshenfu/site/'
html = (ROOT / 'site/index.html').read_text(encoding='utf-8-sig')

def stylesheet(match):
    path = match[1].split('?')[0]
    css = (ROOT / 'site' / path).read_text(encoding='utf-8-sig')
    def resource(url):
        value = url[1].strip('\'" ')
        if value.startswith(('#', 'data:', 'http')):
            return url[0]
        return 'url("' + urljoin(BASE + path, value) + '")'
    return '<style>' + re.sub(r'url\(([^)]+)\)', resource, css) + '</style>'

html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', stylesheet, html)
data = {p.stem: json.loads(p.read_text(encoding='utf-8')) for p in (ROOT / 'data').glob('*.json')}
embedded = '<script>window.__atlasData=' + json.dumps(data, ensure_ascii=False).replace('<', '\\u003c') + ';</script>'
html = html.replace('<script src=', embedded + '\n<script src=', 1)

def script(match):
    code = (ROOT / 'site' / match[1].split('?')[0]).read_text(encoding='utf-8-sig')
    code = re.sub(r"fetch\('\.\./data/' \+ f \+ '\.json\?v=\d+'\)",
                  'Promise.resolve({ok:true,json:function(){return Promise.resolve(window.__atlasData[f]);}})', code)
    return '<script>' + code.replace('</script', '<\\/script') + '</script>'

html = re.sub(r'<script src="([^"]+)"></script>', script, html)
# Match actual files only: MIME strings such as video/mp4 are not asset paths.
assets = [p.relative_to(ROOT / 'site').as_posix() for folder in ('img', 'fonts', 'video')
          for p in (ROOT / 'site' / folder).rglob('*') if p.is_file()]
pattern = r'''(["'(])(''' + '|'.join(re.escape(p) for p in sorted(assets, key=len, reverse=True)) + ')'
html = re.sub(pattern, lambda m: m[1] + BASE + m[2], html)
assert '<base ' not in html and BASE + 'video/mp4' not in html
for name in ('洛神赋图.html', '洛神赋图_OpenSite修正版.html', '洛神赋图_OpenSite加速版.html'):
    (ROOT / name).write_text(html, encoding='utf-8')
print(f'Exported OpenSite-compatible HTML: {len(html.encode("utf-8"))} bytes')

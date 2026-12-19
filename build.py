"""Build the self-contained Sweetie card and a reproducible source archive."""
import base64
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'dist'
OUT.mkdir(exist_ok=True)
assets = ['assets/' + name + '.webp' for name in ('cake', 'sweetie', 'plush', 'velvet')]


assets += ['assets/' + name + '.jpg' for name in ('chicken', 'apple', 'spray')]


def read(name):
    return (ROOT / name).read_text(encoding='utf-8')


html = read('index.html')
html = html.replace('<link rel="stylesheet" href="styles.css">', '<style>\n' + read('styles.css') + '\n</style>')
scripts = ['config.js', 'app.js']
for script in scripts:
    html = html.replace(f'<script defer src="{script}"></script>', '')
html = html.replace('</body>', '<script>\n' + '\n'.join(map(read, scripts)) + '\n</script>\n</body>')
for asset in assets:
    assert html.count(asset) == 1, asset
    mime = 'image/jpeg' if asset.endswith('.jpg') else 'image/webp'
    uri = f'data:{mime};base64,' + base64.b64encode((ROOT / asset).read_bytes()).decode('ascii')
    html = html.replace(asset, uri)
target = OUT / 'birthday-preview.html'
target.write_text(html, encoding='utf-8')
print(f'Built {target.name} ({target.stat().st_size:,} bytes)')
with zipfile.ZipFile(OUT / 'sweetie-source.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
    for name in ['.gitignore', 'server/build.py', 'server/card.mjs',
                 'server/init.mjs', 'server/selfhost.mjs', 'server/selfhost.test.mjs',
                 'server/inbox.html', 'server/test.mjs', 'drizzle/0000_deliveries.sql', 'index.html', 'styles.css', *scripts, 'package.json', 'PLAN.md', 'README.md', 'build.py', *assets]:
        archive.write(ROOT / name, 'gift/' + name)
print('Built sweetie-source.zip')

"""Build the two worker modules without bundling any server credentials."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
def render(name, token, html):
    code = (ROOT / 'server' / (name + '.mjs')).read_text(encoding='utf-8')
    assert code.count(token) == 1
    (DIST / (name + '.mjs')).write_text(code.replace(token, json.dumps(html, ensure_ascii=False)), encoding='utf-8')

card = (DIST / 'birthday-preview.html').read_text(encoding='utf-8')
assert '<html lang="zh-CN">' in card
render('card','__CARD_HTML__',card.replace('<html lang="zh-CN">','<html lang="zh-CN" data-delivery="enabled">'))
render('inbox','__ADMIN_HTML__',(ROOT/'server/inbox.html').read_text(encoding='utf-8'))

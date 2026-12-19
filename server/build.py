"""Build the hosted card and owner-only inbox without embedding any secrets."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
card = (DIST / 'birthday-preview.html').read_text(encoding='utf-8')
assert '<html lang="zh-CN">' in card
card = card.replace('<html lang="zh-CN">', '<html lang="zh-CN" data-delivery="enabled">')
inbox = (ROOT/'server/inbox.html').read_text(encoding='utf-8')
code = (ROOT/'server/card.mjs').read_text(encoding='utf-8')
code = code.replace('/*__CARD_HTML__*/null',json.dumps(card,ensure_ascii=False))
code = code.replace('/*__ADMIN_HTML__*/null',json.dumps(inbox,ensure_ascii=False))
(DIST/'card.mjs').write_text(code, encoding='utf-8')

#!/usr/bin/env python3
"""有列在 PAGES 的頁載自己的程式和樣式時，網址後面帶「那個檔的內容算出來的八個字」：內容一變網址就變，新舊檔不會混著用。

  python3 scripts/stamp.py          重蓋一次（改了 docs/ 底下任何 .js、.css，或合併別人的改動之後都要跑）
  python3 scripts/stamp.py --check  只比對：有檔案改了沒重蓋就回錯

為什麼要有：GitHub Pages 叫瀏覽器把每個檔留十分鐘，index.html 和各個 .js 各留各的。上線後十分鐘內重新整理，會拿到新的 index.html 配
手上舊的 game.js（或新的 game.js 配別頁留下的舊 lobby.js），對不起來就永遠停在「載入中」，再按重新整理也一樣（2026-12-28 覆核讀出來的）。

首頁 docs/index.html 先不在名單裡：它還沒有 importmap，也沒有自己的 .js、.css 要載，放進去會停在「找不到 importmap」。等選單那一版給它加上了，把 "index.html" 放回 PAGES 最前面。
11-up-and-down 那一頁在名單裡，但它的程式全寫在頁面裡，現在沒有檔要蓋，跑完原封不動。

怎麼蓋：每頁本來就有的 importmap（three 那兩行）底下多一行，把這一頁走得到的每個檔指到帶版本的網址。importmap 管的是整串 import，
所以 .js 裡面照舊寫 "./lobby.js"，不必逐檔改。<script src>、<link> 不歸它管，直接改網址。
管不到的：直接用書籤或連結開、手上那一頁還在十分鐘內的人，拿到的是舊的那一頁，剛好有檔案過期時還是會混到，重新整理一次就好；Worker 裡面自己的 import（brush_worker.js → brush.js；載錯了 show_call.js 會退回主線畫）、圖和 json。"""
import hashlib, json, os, pathlib, re, sys
DOCS = pathlib.Path(__file__).resolve().parents[1] / "docs"
PAGES = ["11-up-and-down/index.html", "mahjong/index.html", "sevens/index.html"]
STATIC = re.compile(r"""^\s*(?:import|export)\b[^"'`;]*?["'](\.\.?/[^"']+)["']""", re.M)
DYNAMIC = re.compile(r"""\bimport\(\s*["'](\.\.?/[^"']+)["']\s*\)""")
ENTRY = re.compile(r'(<script type="module" src=")([^":?]+\.js)(?:\?v=\w+)?(")')
SHEET = re.compile(r'(<link rel="stylesheet" href=")([^":?]+\.css)(?:\?v=\w+)?(")')
MAP = re.compile(r'(<script type="importmap">\n)(.*?)(\n</script>)', re.S)
LOOSE, ALONE = re.compile(r"""["'`](\.\.?/[\w./-]+\.js)[?"'`]"""), {"brush_worker.js"}      # 寬鬆的掃法：抓得到上面兩條認不出來的寫法；Worker 的入口不歸 importmap 管
ver = lambda f: hashlib.sha256(f.read_bytes()).hexdigest()[:8]

def stamp(page):
    html = page.read_text(); here = page.parent; seen, loose = {}, set()          # (檔, "?menu" 那種尾巴) → 有沒有走過
    def walk(text, base):
        for spec in STATIC.findall(text) + DYNAMIC.findall(text): visit(base / spec.split("?")[0], spec.partition("?")[2])
    def visit(f, tail=""):
        f = pathlib.Path(os.path.normpath(f))
        if (f, tail) in seen: return
        if not f.is_file(): sys.exit(f"{page.relative_to(DOCS)} 走得到一個不存在的檔：{f}")
        seen[(f, tail)] = 1; walk(f.read_text(), f.parent); loose.update(pathlib.Path(os.path.normpath(f.parent / x)) for x in LOOSE.findall(re.sub(r"/\*.*?\*/", "", f.read_text(), flags=re.S)))
    for m in ENTRY.finditer(html): visit(here / m[2])
    walk(html, here)
    miss = sorted(f.name for f in loose - {f for f, _ in seen} if f.name not in ALONE)
    if miss: sys.exit(f"{page.relative_to(DOCS)} 用到、可是認不出怎麼 import 的檔（改成一行一個 import …from \"./x.js\"）：" + "、".join(miss))
    rel = lambda f: (lambda r: r if r.startswith("../") else "./" + r)(os.path.relpath(f, here).replace(os.sep, "/"))
    own = {rel(f) + ("?" + t if t else ""): rel(f) + "?" + (t + "&" if t else "") + "v=" + ver(f) for f, t in seen}
    m = MAP.search(html)
    if not m: sys.exit(f"{page.relative_to(DOCS)} 找不到 importmap")
    far = {k: v for k, v in json.loads(m[2])["imports"].items() if not k.startswith(".")}
    line = lambda d: ",".join(json.dumps(k) + ":" + json.dumps(d[k]) for k in sorted(d))
    body = '{"imports":{\n' + ",\n".join(f"  {json.dumps(k)}:{json.dumps(v)}" for k, v in far.items()) + (",\n  " + line(own) if own else "") + "\n}}"
    html = html[:m.start(2)] + body + html[m.end(2):]
    fix = lambda x: x[1] + x[2] + "?v=" + ver(here / x[2]) + x[3]
    return SHEET.sub(fix, ENTRY.sub(fix, html)), len(own)

bad = []
for p in PAGES:
    f = DOCS / p; new, n = stamp(f)
    if new == f.read_text(): continue
    if "--check" in sys.argv: bad.append(p)
    else: f.write_text(new); print(f"蓋好 {p}（{n} 個檔）")
if bad: sys.exit("✗ 改了程式沒有重蓋版本，跑一次 python3 scripts/stamp.py：" + "、".join(bad))
if "--check" in sys.argv: print("✓ 三頁的版本都跟檔案一致")

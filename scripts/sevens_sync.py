#!/usr/bin/env python3
"""把排七的規則與遮牌複製進伺服器函式的資料夾（supabase/functions/sevens/）。跟 mahjong_sync.py 同一招，理由寫在那支。

  python3 scripts/sevens_sync.py          重抄一次（改了 docs/sevens/engine.js 或 veil.js、部署之前跑）
  python3 scripts/sevens_sync.py --check  只比對：兩份不一樣就回錯（sevens_server_test 會跑）

順便比對排七跟 11 用的是同一個專案、同一把公開金鑰、同一版 supabase-js；共用樣式要的顏色都在。"""
import pathlib, re, sys
R = pathlib.Path(__file__).resolve().parents[1]
bad = []
for n in ("engine.js", "veil.js"):
    src = "// ⚠️ 由 scripts/sevens_sync.py 從 docs/sevens/%s 複製，不要手改\n" % n + (R / "docs/sevens" / n).read_text()
    out = R / "supabase/functions/sevens" / n
    if "--check" in sys.argv:
        if not out.exists() or out.read_text() != src: bad.append(n)
    else: out.write_text(src)
a, b, h = ((R / "docs" / n).read_text() for n in ("11-up-and-down/index.html", "sevens/game.js", "sevens/index.html"))
for what, rx, y in (("SB_URL", r'const SB_URL ?= ?"([^"]+)"', b), ("SB_KEY", r'const SB_KEY ?= ?"([^"]+)"', b), ("supabase-js", r'supabase-js@([\d.]+)', h)):
    m, n = re.search(rx, a), re.search(rx, y)
    if not m or not n or m[1] != n[1]: bad.append(what)
# 大廳、房間、聊天用的是麻將那三份樣式：它們要的顏色變數排七也要有，而且同一個值（漏了不會報錯，只會安靜地少一塊底、少一條線）
css = lambda p: re.sub(r"/\*.*?\*/", "", (R / "docs" / p).read_text(), flags=re.S)
names = lambda t: {k: v.strip() for k, v in re.findall(r"(--[\w-]+)\s*:\s*([^;}]+)", t)}
shared = "".join(css("mahjong/%s.css" % n) for n in ("room11", "lobby", "chat")); base, ours = names(css("mahjong/mahjong.css")), names(css("sevens/sevens.css") + css("sevens/room.css"))
for v in sorted(set(re.findall(r"var\((--[\w-]+)", shared)) & set(base)):
    if ours.get(v) != base[v]: bad.append("顏色 " + v)
if bad: sys.exit("✗ 排七的伺服器那份、或跟 11 共用的設定對不上：%s。前兩個檔跑一次 python3 scripts/sevens_sync.py" % "、".join(bad))
print("✓ 排七的伺服器跟網頁是同一份規則" if "--check" in sys.argv else "複製好了")

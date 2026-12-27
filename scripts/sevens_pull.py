#!/usr/bin/env python3
"""把 11 的撲克牌（幾何、亞麻紙）與圓桌抄給排七用 → docs/sevens/card11.js。書房直接用麻將那份 stage11.js，不抄第二份。

  python3 scripts/sevens_pull.py          重抄一次
  python3 scripts/sevens_pull.py --check  只比對：11 改了、這裡沒跟上就回錯

跟 scripts/mahjong_pull.py 同一招（理由寫在那支的檔頭）：靠函式名找邊界、不寫行號，找不到就停。"""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = (ROOT / "docs/11-up-and-down/index.html").read_text()
OUT = ROOT / "docs/sevens/card11.js"
def cut(a, b):
    if SRC.count(a) != 1: sys.exit(f"「{a}」在 11 那一頁找到 {SRC.count(a)} 處，要剛好一處——邊界要跟著改")
    i = SRC.find(a); j = SRC.find(b, i + 1)
    if j < 0: sys.exit(f"抄不到「{b}」——docs/11-up-and-down/index.html 改過了，邊界要跟著改")
    return SRC[i:j].rstrip()
geo, linen, paper, felt = cut("const geoCache = new Map();", "/* 拱多少。"), cut("function linenHeight(", "\n}\n") + "\n}", cut("/* 紙：粗糙、幾乎沒有鏡面反射。", "/* ================= 牌 ================= */"), cut("  /* 桌布：絨。sheen 給布料", "  /* 房間：地板、牆、書櫃、壁爐")
r = cut("const FELT_R = ", "\n")
text = f'''/* ⚠️ 由 scripts/sevens_pull.py 從 docs/11-up-and-down/index.html 抄出來，不要手改——改 11 那邊，再跑一次腳本。 */
import * as THREE from "three";
import {{ feltTex, woodTex, heightToNormal, napHeight, poreHeight, hcv, TABLE_H }} from "../mahjong/stage11.js";
const CARD_W = 1, CARD_H = 1.4146; let S = null;
{r}
export const bindCard = s => {{ S = s; }};

{geo}

{linen}

{paper}

/* 圓桌：桌布、木沿、銅線、桌腳 */
export function roundTable(r, table){{
{felt}
  return {{felt, feltMat, rim, woodMat}};
}}
export {{ cardGeo, paper, CARD_W, CARD_H, FELT_R }};
'''
if "--check" in sys.argv:
    if not OUT.exists() or OUT.read_text() != text: sys.exit("✗ docs/sevens/card11.js 跟 11 對不上：跑一次 python3 scripts/sevens_pull.py")
    print("✓ 牌與圓桌跟 11 是同一份"); sys.exit(0)
OUT.write_text(text); print(f"{OUT.name}  {text.count(chr(10))} 行")

/* ⚠️ 由 scripts/sevens_pull.py 從 docs/11-up-and-down/index.html 抄出來，不要手改——改 11 那邊，再跑一次腳本。 */
import * as THREE from "three";
import { feltTex, woodTex, heightToNormal, napHeight, poreHeight, hcv, TABLE_H } from "../mahjong/stage11.js";
const CARD_W = 1, CARD_H = 1.4146; let S = null;
const FELT_R = 4.46;
export const bindCard = s => { S = s; };

const geoCache = new Map();
/* bow：真牌拿久了會彎，中間拱起來一點。整疊都是完全平的是塑膠感的來源之一。
   只有握在手上的牌用得到——躺在桌上、疊在牌庫裡的牌拱起來會戳穿上面那張。
   分組必須在拱之前算完：拱過之後 z 已經分不出正面／背面／側邊。 */
function cardGeo(depth, bow){
  const key = depth.toFixed(4) + ":" + (bow || 0);
  if(geoCache.has(key)) return geoCache.get(key);
  const w = CARD_W, h = CARD_H, r = .058;
  const x = -w/2, y = -h/2;
  const sh = new THREE.Shape();
  sh.moveTo(x + r, y);
  sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r);
  sh.lineTo(x + w, y + h - r); sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  sh.lineTo(x + r, y + h); sh.quadraticCurveTo(x, y + h, x, y + h - r);
  sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y);

  const g = new THREE.ExtrudeGeometry(sh, {depth, bevelEnabled:false, curveSegments:bow ? 12 : 5, steps:1});
  g.translate(0, 0, -depth/2);

  const pos = g.attributes.position, uv = g.attributes.uv, z0 = [];
  for(let i = 0; i < pos.count; i++){
    z0.push(pos.getZ(i));
    const u = (pos.getX(i) - x) / w, v = (pos.getY(i) - y) / h;
    uv.setXY(i, pos.getZ(i) < 0 ? 1 - u : u, v);   /* 背面左右鏡射 */
  }
  uv.needsUpdate = true;

  /* 三角形依 z 分成正面(0)／背面(1)／側邊(2)，同類是連續的，直接切成幾段群組。
     讀的是 z0（拱之前的 z）——拱過之後就分不出來了 */
  const kind = t => {
    const a = z0[t], b = z0[t+1], c = z0[t+2];
    if(a !== b || b !== c) return 2;
    return a > 0 ? 0 : 1;
  };
  g.clearGroups();
  let start = 0, cur = kind(0);
  for(let t = 3; t <= pos.count; t += 3){
    const k = t < pos.count ? kind(t) : -1;
    if(k !== cur){ g.addGroup(start, t - start, cur); start = t; cur = k; }
  }
  if(bow){
    for(let i = 0; i < pos.count; i++){
      const u = (pos.getX(i) - x) / w - .5;
      pos.setZ(i, pos.getZ(i) + (1 - 4 * u * u) * bow);
    }
    pos.needsUpdate = true;
  }
  g.computeVertexNormals();
  geoCache.set(key, g);
  return g;
}

function linenHeight(){
  const n = 512, [cv, g] = hcv(n, n);
  g.fillStyle = "#808080"; g.fillRect(0, 0, n, n);
  g.lineWidth = 1.6;
  for(let i = 0; i < n; i += 4){
    g.strokeStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.moveTo(i, 0); g.lineTo(i, n); g.stroke();
    g.strokeStyle = "rgba(0,0,0,.42)";       g.beginPath(); g.moveTo(i + 2, 0); g.lineTo(i + 2, n); g.stroke();
  }
  for(let i = 0; i < n; i += 4){
    g.strokeStyle = "rgba(255,255,255,.30)"; g.beginPath(); g.moveTo(0, i); g.lineTo(n, i); g.stroke();
    g.strokeStyle = "rgba(0,0,0,.24)";       g.beginPath(); g.moveTo(0, i + 2); g.lineTo(n, i + 2); g.stroke();
  }
  return cv;
}

/* 紙：粗糙、幾乎沒有鏡面反射。關鍵是把 specularIntensity 壓低——
   一般材質的介電質反射固定是 4%，頂燈一打，牌面就泛一層白光，點數讀不清 */
function paper(map, o){
  return new THREE.MeshPhysicalMaterial(Object.assign(
    {map:map, roughness:.78, metalness:0, specularIntensity:.42, envMapIntensity:.9,
     /* 亞麻壓紋（cambric finish）：真牌表面一層交叉的細凸紋。
        只給 normalMap 是看不見的——紙很粗糙、鏡面反射又壓得很低，漫射光把起伏吃掉了。
        看得到織理是因為表面那層極薄的塗佈：掠射角會沿著紋路反一道光，那是 clearcoat 在做的事。 */
     normalMap:linenNormal(), normalScale:new THREE.Vector2(.40, .40),
     clearcoat:.34, clearcoatRoughness:.30, clearcoatNormalMap:linenNormal(),
     clearcoatNormalScale:new THREE.Vector2(.60, .60),
     sheen:.14, sheenRoughness:.45}, o || {}));
}
/* 壓紋的節距要挑過：一張牌寬 200 格時近拍剛好一格兩個畫素，正好落在取樣極限上，
   會冒出摩爾紋（看起來像數位髒污，不像布）。收到約 100 格就乾淨了。 */
let LINEN_N = null;
function linenNormal(){
  if(LINEN_N) return LINEN_N;
  LINEN_N = heightToNormal(linenHeight(), 1.9);
  LINEN_N.repeat.set(.8, 1.13);
  LINEN_N.anisotropy = (S && S.maxAniso) || 4;
  return LINEN_N;
}

/* 圓桌：桌布、木沿、銅線、桌腳 */
export function roundTable(r, table){
  /* 桌布：絨。sheen 給布料在側光下那層淡淡的回光；細雜訊當絨面的顆粒 */
  /* 絨：毛是有方向的，所以高光沿著毛拉成一道，不是一個點——那道方向性的光就是
     「絨布」與「一塊有雜訊的深色紙」的差別。anisotropy 給方向、法線圖給毛。
     sheenColor 由 sync() 跟著王牌的顏色換，這裡不寫死。 */
  const nap = heightToNormal(napHeight(), 2.2); nap.repeat.set(9, 9);
  const feltMat = new THREE.MeshPhysicalMaterial({map:feltTex(), roughness:.97, metalness:0,
    normalMap:nap, normalScale:new THREE.Vector2(.55, .55), specularIntensity:.18,
    sheen:.46, sheenRoughness:.62, anisotropy:.45, anisotropyRotation:Math.PI/2});
  const felt = new THREE.Mesh(new THREE.CircleGeometry(FELT_R, 128), feltMat);
  felt.rotation.x = -Math.PI/2;
  felt.receiveShadow = true;
  table.add(felt);

  /* 桌沿：胡桃木、圓弧收邊、整塊有厚度，上了一層薄漆。桌布比木沿低一點，交界處有一道細細的邊。
     LatheGeometry 的法線跟走向有關：由外底往上、沿頂面往內、再下到桌布，法線才朝外。 */
  const LIP = .016, EDGE = .46, DEPTH = .30, R0 = .13;
  const prof = [];
  prof.push(new THREE.Vector2(FELT_R - .30, -DEPTH));
  prof.push(new THREE.Vector2(FELT_R + EDGE - .04, -DEPTH));
  prof.push(new THREE.Vector2(FELT_R + EDGE, -DEPTH + .04));
  for(let i = 7; i >= 0; i--){
    const a = i / 7 * Math.PI / 2;
    prof.push(new THREE.Vector2(FELT_R + EDGE - R0 + Math.sin(a) * R0, LIP + .004 - R0 + Math.cos(a) * R0));
  }
  prof.push(new THREE.Vector2(FELT_R + .06, LIP + .004));
  prof.push(new THREE.Vector2(FELT_R - .01, LIP));
  prof.push(new THREE.Vector2(FELT_R - .01, -.02));
  const wood = woodTex();
  wood.anisotropy = r.capabilities.getMaxAnisotropy();
  /* 導管孔：胡桃木的表面不是平的，是一顆一顆細長的凹孔。孔同時給漆層（clearcoatNormalMap），
     所以那層薄漆的高光會被孔打斷成一條一條——木頭與「咖啡色塑膠」的差別就在這裡 */
  const pore = heightToNormal(poreHeight(), 1.5); pore.repeat.set(3, 1);
  pore.anisotropy = r.capabilities.getMaxAnisotropy();
  const woodMat = new THREE.MeshPhysicalMaterial({map:wood, roughness:.40, metalness:0,
    normalMap:pore, normalScale:new THREE.Vector2(.7, .7), envMapIntensity:1.15,
    clearcoat:.62, clearcoatRoughness:.16, clearcoatNormalMap:pore,
    clearcoatNormalScale:new THREE.Vector2(.25, .25)});
  const rim = new THREE.Mesh(new THREE.LatheGeometry(prof, 220), woodMat);
  rim.receiveShadow = true; rim.castShadow = true;
  table.add(rim);

  /* 銅鑲線：木沿與桌布之間一圈細銅線（家具上叫 stringing）。古董牌桌都有這一道——
     少了它，木頭與布的交界只是一條裂縫。半徑刻意比桌布小 .005、高度壓在木沿的唇下面，
     跟兩片面都不共平面（共平面會冒出一圈亮邊，見 agent 的 3D 筆記） */
  const inlay = new THREE.Mesh(new THREE.TorusGeometry(FELT_R - .005, .012, 8, 260),
    new THREE.MeshStandardMaterial({color:0xC9A552, metalness:.92, roughness:.26}));
  inlay.rotation.x = Math.PI/2; inlay.position.y = LIP - .004;
  table.add(inlay);

  /* 桌腳：一根粗矮的深色圓柱，藏在桌子底下，為了在地板上留一塊影子 */
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.7, TABLE_H - DEPTH, 48),
    new THREE.MeshStandardMaterial({color:0x17140f, roughness:.85, metalness:0}));
  leg.position.y = -DEPTH - (TABLE_H - DEPTH) / 2;
  leg.castShadow = true; leg.receiveShadow = true;
  table.add(leg);
  return {felt, feltMat, rim, woodMat};
}
export { cardGeo, paper, CARD_W, CARD_H, FELT_R };

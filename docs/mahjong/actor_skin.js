/* 人的外表：把定稿的臉投上去、給人自己的光。動作在 actor.js，這裡不管他怎麼動。
   模型、貼圖從 people_store.js 來（那邊已經載好、解好），這裡只做材質：同一位在房間和牌桌各做各的，互不干擾 */
import * as THREE from "three";

/* 人不吃房間的燈。書房是一盞暖燈照桌子，打在人身上膚色變橘、黑髮變棕，跟定稿的畫就不像了；貼圖本身已經畫好棚燈的明暗，
   再打一次是第二次上光。所以照貼圖原色出，只加一點自己的光：左前上方亮一點、背面和朝下的面暗一點，才有立體感。
   ROOM＝融進書房的那一點點暖，太多就又變橘。形狀和貼圖分兩個檔：包在模型裡的圖要用 fetch(blob:) 解，示範頁的安全規則不一定放行 */
export const LIGHT = {room:new THREE.Color(1, .965, .915), gain:{value:.94}, key:{value:new THREE.Vector3(-.35, .62, .70).normalize()}, low:{value:.66}};
/* 牌桌在畫質「高」時會再疊一層環境陰影（stage11.js 的 GTAOPass）：兩樣東西靠得近就壓黑。桌椅和牌要這層，人不要：領口、耳後、袖口的縫會被壓成一點一點的黑斑，
   而且手機沒有這一層，同一個人在電腦上就比較髒。那一層先把場景的「朝向」畫成一張圖再算，朝向是零的地方它自己跳過。
   所以畫那張圖的時候（scene.overrideMaterial 有東西）人照樣畫出深度、朝向寫成零：人身上乾淨，人投在桌椅上的陰影還在 */
const flat = {value:0};
const clean = n => { n.material.allowOverride = false; n.onBeforeRender = (r, scene) => { flat.value = scene.overrideMaterial ? 1 : 0; }; };
const lit = face => s => { if(face) face(s); s.uniforms.uFlat = flat; s.uniforms.uKey = LIGHT.key; s.uniforms.uLow = LIGHT.low; s.uniforms.uGain = LIGHT.gain; s.uniforms.uRoom = {value:LIGHT.room};
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vN;").replace("#include <project_vertex>", "#include <project_vertex>\nvN = normalize(transformedNormal);");
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vN; uniform vec3 uKey, uRoom; uniform float uLow, uGain, uFlat;").replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif(uFlat > .5) gl_FragColor = vec4(.5, .5, .5, 1.);").replace("#include <opaque_fragment>", `{ vec3 n = normalize(vN); float w = dot(n, uKey) * .5 + .5; outgoingLight *= mix(uLow, 1.06, smoothstep(.12, .86, w)) * uGain * uRoom;
    /* 髮絲的反光：貼圖上只有正面照得到的地方有畫，頭頂和後腦是一塊平的黑，而牌桌的鏡頭看到的正是頭頂。暗的地方照形狀補一道亮 */
    float dk = 1. - smoothstep(.02, .12, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))), sp = pow(max(dot(n, normalize(uKey + vec3(0., 0., 1.))), 0.), 26.); outgoingLight += dk * sp * vec3(.036, .038, .042);
    /* 牌桌的色調映射（Khronos Neutral）會從每個顏色扣掉一截，越暗扣越多，黑髮的髮絲就糊成一塊黑。先加回去，出來才等於貼圖 */
    float lo = min(outgoingLight.r, min(outgoingLight.g, outgoingLight.b)); outgoingLight += lo < .04 ? sqrt(max(lo, 0.) / 6.25) - lo : .04; outgoingLight /= .92; }\n#include <opaque_fragment>`); };
/* 臉：全身共用一張貼圖，分到臉上只剩幾十個點，五官會糊。另外拿那位的大頭像從正前方投上去（左半是顏色、右半是濃淡），
   框記在模型檔裡，單位是身高：左右從中線算、上下從頭頂算。只投在朝前的面，轉到側面就淡回原本的貼圖 */
const project = (geo, f, [x0, y1, x1, y0, zb = -1e3, zf = -999]) => { geo.computeBoundingBox(); const b = geo.boundingBox, H = b.max.y - b.min.y, U = {faceMap:{value:f}, faceAt:{value:new THREE.Vector4((b.min.x + b.max.x) / 2 + x0 * H, b.max.y - y0 * H, (x1 - x0) * H, (y1 - y0) * H)}, faceZ:{value:new THREE.Vector2(zb, zf)}};
  return s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform vec4 faceAt; uniform vec2 faceZ; varying vec3 vFace;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFace = vec3((position.x - faceAt.x) / faceAt.z, (faceAt.y - position.y) / faceAt.w, normal.z * smoothstep(faceZ.x, faceZ.y, position.z));");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D faceMap; varying vec3 vFace;").replace("#include <map_fragment>", `#include <map_fragment>
      vec2 fq = clamp(vFace.xy, .01, .99), fe = smoothstep(0., .05, vFace.xy) * smoothstep(0., .05, 1. - vFace.xy);      /* 邊緣自己收到零：縮小的版本會把旁邊那一半混進來，框邊就冒出亮線 */
      diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(faceMap, vec2(fq.x * .5, fq.y)).rgb, texture2D(faceMap, vec2(.5 + fq.x * .5, fq.y)).r * fe.x * fe.y * smoothstep(.0, .25, vFace.z));`); }; };
/* m＝people_store.js 的 model()。替這一份（clone 出來的）身體的每一塊做材質，回傳那幾個材質（丟掉時用） */
export const dress = (m, body) => { const L = []; body.traverse(n => { if(!n.isMesh) return; const t = new THREE.MeshBasicMaterial({map:m.skin}), face = m.head && m.box ? project(n.geometry, m.head, m.box) : null; t.onBeforeCompile = lit(face); t.customProgramCacheKey = () => "person" + +!!face; n.material = t; clean(n); L.push(t); }); return L; };

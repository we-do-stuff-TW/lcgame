/* 細邊上的光（椅子、桌子的木頭和布）。背著火的那張椅子，滾邊、縫線、釘扣上會冒出一粒一粒的橘點，像虛線。
   病根不是影子、不是牆角陰影，也不是漏光：火在椅子後面，光擦著邊過去。擦邊的反光不是慢慢暗下去的，是一刀切——朝火轉過去一點點就全亮，差一點點就全沒有。
   滾邊只有兩公分粗，遠一點看，亮的那一條比一個畫素還窄。顯示卡一個畫素只問一次「這裡朝哪」，問到就整點橘，問不到就整點綠，於是斷成一粒一粒。
   畫面靜下來疊二十四格會疊平，可是有人坐著呼吸的時候不會往下疊，看到的一直是第一格。
   所以不能只問一個方向，要問「這一個畫素裡，方向從哪轉到哪」：
   一、方向在零件真的蓋到的地方取（centroid）。照原本的在畫素正中央取，零件只蓋到一角的時候，拿到的是往外推出去、根本不存在的方向，常常正好朝著火。
   二、看過去的角度，至少留一個畫素轉過的那麼多。邊邊剛好側到底的那一刻，反光的算式會衝到最大，那是一條沒有寬度的線，不該佔滿一整點。
   三、一盞燈只照得到這個畫素的一部分，就照那個比例亮，方向用照得到那一段的平均。一刀切變成一道緩坡，暖邊還在，是連著的一條。
   平的面一個畫素裡方向沒有在轉，三樣都等於沒做，算出來跟原本一樣。
   three 升版、下面哪一段對不上，就整套不做、照原本的畫：只換一半會編不過，椅子和桌子整個不見。mahjong_show.ts 的 rim 那一段會紅
   WIDE＝那道緩坡最多多寬。太寬（.4 以上）連背著火的那一面都會被拖亮，扶手又開始一節一節 */
import { ShaderChunk } from "three";
const WIDE = .3;
const swap = (s, a, b) => { if(!s.includes(a)) throw new Error("對不上：" + a); return s.replaceAll(a, () => b); };
/* 換掉 three 的一小段。拿的是當下的那一份，table.js 那一道「照不到就跳過」還在 */
const part = (s, name, a, b) => { const t = `#include <${name}>`; return swap(s, t, a === null ? ShaderChunk[name] + b : swap(ShaderChunk[name], a, b)); };
export function rim(m){
  const was = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); try{ patch(s); }catch(e){ console.warn("細邊的光 " + e.message); } };
  m.customProgramCacheKey = () => "rim" + key; return m;
}
function patch(s){
  const v = swap(swap(s.vertexShader, "#include <normal_pars_vertex>", "#include <normal_pars_vertex>\ncentroid varying vec3 vOn;"), "#include <normal_vertex>", "#include <normal_vertex>\nvOn = vNormal;");
  let f = swap(s.fragmentShader, "#include <normal_pars_fragment>", "#include <normal_pars_fragment>\ncentroid varying vec3 vOn;");
  f = part(f, "normal_fragment_begin", "normalize( vNormal )", "normalize( vOn )");
  /* 轉多快照正中央的算：vOn 每一點取的地方不一樣，兩點相減不準 */
  f = part(f, "normal_fragment_maps", null, `
    vec3 turnX = dFdx( normalize( vNormal ) ), turnY = dFdy( normalize( vNormal ) );
    { float turn = sqrt( max( dot( turnX, turnX ), dot( turnY, turnY ) ) ), least = min( .999, turn ); vec3 eye = normalize( vViewPosition ); half_ = min( ${WIDE.toFixed(2)}, turn );
      float a = least - dot( normal, eye ), b = least - dot( nonPerturbedNormal, eye ); if( a > 0. ) normal = normalize( normal + eye * a ); if( b > 0. ) nonPerturbedNormal = normalize( nonPerturbedNormal + eye * b ); }`);
  f = part(f, "lights_physical_fragment", "max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) )", "max( abs( turnX ), abs( turnY ) )");
  f = swap(f, "#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>
    float half_ = 0.;
    /* 回要往燈那邊扳多少 */
    float rimLit( inout IncidentLight l, const in vec3 n ){ float x = dot( n, l.direction ); if( x >= half_ ) return 0.; float k = saturate( ( x + half_ ) / ( 2. * half_ + 1e-4 ) ); l.color *= k; l.visible = k > 0.; return ( half_ - x ) * .5; }
    vec3 rimTo( const in vec3 n, const in vec3 l, const in float up ){ return up > 0. ? normalize( n + l * up ) : n; }`);
  f = part(f, "lights_fragment_begin", "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );",
    "{ float up = rimLit( directLight, nonPerturbedNormal ); if( directLight.visible ) RE_Direct( directLight, geometryPosition, rimTo( geometryNormal, directLight.direction, up ), geometryViewDir, rimTo( geometryClearcoatNormal, directLight.direction, up ), material, reflectedLight ); }");
  s.vertexShader = v; s.fragmentShader = f;
}

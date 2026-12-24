import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * 半月斗鱼 2 款真实观赏品种配色目录（默认皇家孔雀蓝）
 */
export const BETTA_PALETTES = {
  royalBlue: {
    id: 'royalBlue',
    index: 0,
    name: '皇家孔雀蓝',
    desc: '清透淡蓝身 · 天青薄纱大鳍',
    swatch: 'linear-gradient(135deg, #5da8e8 0%, #89d3eb 100%)',
  },
  pearlGlacier: {
    id: 'pearlGlacier',
    index: 1,
    name: '珍珠冰青',
    desc: '暖乳白珍珠身 · 雾冰青薄纱鳍',
    swatch: 'linear-gradient(135deg, #efe0d6 0%, #bfd9e2 58%, #79acc2 100%)',
  },
};

/**
 * 当前展示的 4 种 50k + 2K WebP 去光写实 3D 鱼类目录（models/low）
 */
export const FISH_SPECIES = {
  betta: {
    id: 'betta',
    name: '半月斗鱼',
    desc: '写实 3D 模型 · 丝绸半月大尾鳍',
    baseScale: 1.08,
    glbScale: 2.35,
    glbUrl: './models/low/Halfmoon_Betta_Fish.glb',
    solitary: true,
    defaultCount: { low: 1, medium: 1, high: 2 },
  },
  angelfish: {
    id: 'angelfish',
    name: '黄金神仙鱼',
    baseScale: 0.72,
    glbScale: 1.35,
    glbUrl: './models/low/Gold_Angelfish.glb',
    glbStraighten: true,
    solitary: false,
    defaultCount: { low: 1, medium: 2, high: 3 },
  },
  blueTang: {
    id: 'blueTang',
    name: '蓝吊鱼',
    baseScale: 0.65,
    glbScale: 1.15,
    glbUrl: './models/low/landiao.glb',
    solitary: false,
    defaultCount: { low: 1, medium: 2, high: 3 },
  },
  neonTetra: {
    id: 'neonTetra',
    name: '红绿灯鱼',
    desc: '写实 3D 模型 · 金属青蓝霓虹带与鲜红尾',
    baseScale: 0.52,
    glbScale: 0.98,
    glbUrl: './models/low/Neon_Tetra.glb',
    glbStraighten: true,
    solitary: false,
    defaultCount: { low: 2, medium: 4, high: 6 },
  },
};

/**
 * 为写实 .glb 斗鱼模型注入“8 步微元等弧长柔性脊柱 + 全状态 S 型行波 + 上下鱼鳍绸带波”着色器：
 * 1. 鳃盖后方（progress > 0.16）整条鱼躯干与大尾鳍采用 8 步微元等弧长积分，结合前躯干 uTurnBend 与尾部滞后 uTurnLag：
 *    转弯时鱼身柔韧弯出 40°~48° 流线弧度，入弯/出弯自然带出 S 型过渡，且弧长 100% 严格守恒（零拉伸、零剪切）
 * 2. 脊柱切线内置完整 1 波长（波数 6.2）连续 S 型行波，游动、静止悬停、转身全程保持丝滑柔美的 S 型尾鳍律动
 * 3. 基于模型实测剖面精准分离上鱼鳍（背鳍 y > 0.142）与下鱼鳍（腹鳍+臀鳍 y < -0.106），独立驱动自然的 S 型绸带飘拂
 */
function injectGlbBettaShader(material, swimUniforms, boundsInfo) {
  material.side = THREE.DoubleSide;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSwimPhase = swimUniforms.uSwimPhase;
    shader.uniforms.uSwimAmp = swimUniforms.uSwimAmp;
    shader.uniforms.uTurnBend = swimUniforms.uTurnBend;
    shader.uniforms.uTurnLag = swimUniforms.uTurnLag;
    shader.uniforms.uMouthOpen = swimUniforms.uMouthOpen;
    shader.uniforms.uSpeed = swimUniforms.uSpeed;
    shader.uniforms.uTime = swimUniforms.uTime;
    shader.uniforms.uBettaPalette = swimUniforms.uBettaPalette;
    shader.uniforms.uHeadX = { value: boundsInfo.headX };
    shader.uniforms.uTailX = { value: boundsInfo.tailX };
    shader.uniforms.uHalfHeight = { value: boundsInfo.halfHeight };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         attribute float aJawWeight;
         attribute float aMouthInner;
         uniform float uSwimPhase;
         uniform float uSwimAmp;
         uniform float uTurnBend;
         uniform float uTurnLag;
         uniform float uMouthOpen;
         uniform float uSpeed;
         uniform float uTime;
         uniform float uHeadX;
         uniform float uTailX;
         uniform float uHalfHeight;
         varying float vFinMask;
         varying float vMouthOpenAmt;
         varying float vMouthInner;
         varying float vProgress;
         varying float vLocalY;
         varying float vLocalZ;

         float evalBettaSpineTheta(float u) {
           float effTurn = mix(uTurnBend, uTurnLag, smoothstep(0.22, 0.85, u));
           float thTurn = -effTurn * 0.92 * pow(u, 1.15);
           float thSwim = uSwimAmp * pow(u, 1.20) * sin(uSwimPhase - 6.2 * u);
           return clamp(thTurn + thSwim, -1.35, 1.35);
         }`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
         {
           float lenN = max(uHeadX - uTailX, 0.001);
           float pivotXN = uHeadX - lenN * 0.16;
           if (position.x < pivotXN) {
             float spineFlexLenN = max(lenN * 0.84, 0.1);
             float uEndN = clamp((pivotXN - position.x) / spineFlexLenN, 0.0, 1.05);
             float thN = evalBettaSpineTheta(uEndN);
             float cN = cos(thN);
             float sN = sin(thN);
             objectNormal.xyz = vec3(
               objectNormal.x * cN + objectNormal.z * sN,
               objectNormal.y,
               -objectNormal.x * sN + objectNormal.z * cN
             );
           }
         }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float len = max(uHeadX - uTailX, 0.001);
         float progress = clamp((uHeadX - transformed.x) / len, 0.0, 1.0);
         vProgress = progress;
         vLocalY = transformed.y;
         vLocalZ = transformed.z;
         float normY = transformed.y / max(uHalfHeight, 0.001);
         float absZ = abs(transformed.z);
         float side = transformed.z >= 0.0 ? 1.0 : -1.0;
         float speedNorm = clamp(uSpeed / 0.65, 0.0, 1.0);

         // 0. 悠闲柔和的真实呼吸周期（约 3.0 秒/次，下嘴唇与鳃盖柔顺协调）
         float breathCycle = uTime * 2.1;
         float breathMouth = pow(0.5 - 0.5 * cos(breathCycle), 1.5);
         float breathGill = pow(0.5 - 0.5 * cos(breathCycle - 1.65), 1.5);

         // 0a. 斗鱼上位口真实分离张合：加载期已物理切除上下唇之间的 22 个粘连三角形并内折为水密口腔袋，
         // 此处直接按精确预计算的 aJawWeight 驱动整块下嘴唇绕嘴角关节干净利落地旋转张开，彻底零粘连！
         float totalMouth = clamp(breathMouth * (0.72 + 0.14 * speedNorm) + uMouthOpen * 0.95, 0.0, 1.28);
         vMouthOpenAmt = totalMouth;
         vMouthInner = aMouthInner;

         if (totalMouth > 0.001 && aJawWeight > 0.001) {
           float hingeX = uHeadX - len * 0.025;
           float hingeY = 0.003;
           float dxM = transformed.x - hingeX;
           float dyM = transformed.y - hingeY;
           float openAngle = -totalMouth * 0.36 * aJawWeight;
           float cm = cos(openAngle);
           float sm = sin(openAngle);
           transformed.x = hingeX + dxM * cm - dyM * sm;
           transformed.y = hingeY + dxM * sm + dyM * cm;
         }

         // 0b. 两侧鳃盖柔顺呼吸微鼓
         float gillXMask = smoothstep(0.105, 0.165, progress) * (1.0 - smoothstep(0.18, 0.24, progress));
         float gillYMask = smoothstep(-0.15, -0.055, transformed.y) * (1.0 - smoothstep(0.015, 0.075, transformed.y));
         float gillZMask = smoothstep(0.042, 0.076, absZ);
         float gillMask = gillXMask * gillYMask * gillZMask;
         if (gillMask > 0.001) {
           transformed.z += side * breathGill * 0.013 * gillMask;
           transformed.x -= breathGill * 0.007 * gillMask;
           transformed.y -= breathGill * 0.003 * gillMask;
         }

         // 1. 两侧胸鳍镜像划水：悬停与慢游时轻盈扇动保持平衡，快速滑行时自然微收减阻
         float pecXMask = smoothstep(0.215, 0.255, progress) * (1.0 - smoothstep(0.325, 0.360, progress));
         float pecYMask = smoothstep(-0.16, -0.09, transformed.y) * (1.0 - smoothstep(0.02, 0.09, transformed.y));
         float pecZMask = smoothstep(0.068, 0.104, absZ);
         float pecMask = pecXMask * pecYMask * pecZMask;
         if (pecMask > 0.001) {
           float pecActivity = 1.0 - speedNorm * 0.48;
           float paddle = sin(uTime * 3.8);
           float paddleLag = cos(uTime * 3.8);
           transformed.z += side * (0.032 * paddle * pecActivity + 0.008) * pecMask;
           transformed.x += (0.024 * paddleLag * pecActivity - speedNorm * 0.015) * pecMask;
           transformed.y += (0.010 * paddle * pecActivity) * pecMask;
         }

         // 2. 上鱼鳍（宽大背鳍 Dorsal Fin）：实测鱼背肉身顶界 ~0.140，其上纯背鳍独立产生从前向后的 S 型绸带波
         float dorsalRootY = mix(0.142, 0.095, clamp((progress - 0.32) / 0.35, 0.0, 1.0));
         float dorsalDist = clamp((transformed.y - dorsalRootY) / 0.33, 0.0, 1.0);
         float dorsalSpan = smoothstep(0.32, 0.38, progress) * (1.0 - smoothstep(0.70, 0.86, progress));
         float dorsalWeight = pow(dorsalDist, 1.32) * dorsalSpan;
         float dorsalPhase = uSwimPhase * 0.95 - progress * 8.2 - dorsalDist * 2.8;
         float dorsalAmp = 0.052 + 0.034 * speedNorm;
         float dorsalWaveZ = sin(dorsalPhase) * dorsalAmp * dorsalWeight;
         float dorsalWaveY = cos(dorsalPhase * 0.8) * 0.015 * dorsalWeight;

         // 3. 下鱼鳍（修长腹鳍 Ventral Fins + 宽大裙摆臀鳍 Anal Fin）：实测鱼腹肉身底界 ~-0.105，其下独立产生 S 型裙摆波
         float analRootY = mix(-0.106, -0.076, clamp((progress - 0.14) / 0.50, 0.0, 1.0));
         float lowerDist = clamp((analRootY - transformed.y) / 0.36, 0.0, 1.0);
         float lowerSpan = smoothstep(0.13, 0.18, progress) * (1.0 - smoothstep(0.74, 0.88, progress));
         float lowerWeight = pow(lowerDist, 1.32) * lowerSpan;
         float lowerPhase = uSwimPhase * 0.95 - progress * 8.5 - lowerDist * 3.0 + 0.9;
         float lowerAmp = 0.058 + 0.038 * speedNorm;
         float lowerWaveZ = sin(lowerPhase) * lowerAmp * lowerWeight;
         // 前方修长腹鳍在游动时顺着迎面水流自然向后轻掠
         float ventralFront = 1.0 - smoothstep(0.30, 0.44, progress);
         float lowerSweepX = -speedNorm * 0.068 * lowerDist * lowerSpan * ventralFront;
         float lowerWaveY = sin(lowerPhase * 0.75) * 0.014 * lowerWeight + abs(lowerSweepX) * 0.24;

         // 4. 半月大尾鳍扇面的垂直错相立体丝绸 S 涟漪
         float tailFanMask = smoothstep(0.52, 0.92, progress);
         vFinMask = clamp(max(tailFanMask, max(dorsalDist * dorsalSpan, lowerDist * lowerSpan)), 0.0, 1.0);

         float fanSilkPhase = uSwimPhase * 0.90 - progress * 6.8 + normY * 3.8;
         float fanSilkAmp = (0.038 + 0.024 * speedNorm) * tailFanMask;
         float fanSilkZ = sin(fanSilkPhase) * fanSilkAmp + cos(uTime * 1.8 - normY * 5.0) * 0.016 * tailFanMask;
         float fanSilkY = cos(fanSilkPhase * 0.85) * 0.018 * tailFanMask;

         float xPre = transformed.x + lowerSweepX;
         float finExtraZ = dorsalWaveZ + lowerWaveZ + fanSilkZ;
         float finVerticalShrink = 0.35 * (dorsalWaveZ * dorsalWaveZ - lowerWaveZ * lowerWaveZ);
         transformed.y += dorsalWaveY + lowerWaveY + fanSilkY - finVerticalShrink;
         float zOffset = transformed.z + finExtraZ;

         // 5. 8 步微元等弧长柔性脊柱积分
         float pStart = 0.16;
         float pivotX = uHeadX - len * pStart;
         float spineFlexLen = max(len * (1.0 - pStart), 0.1);
         if (xPre < pivotX) {
           float sTotal = pivotX - xPre;
           float ds = sTotal * 0.125;
           float curX = pivotX;
           float curZ = 0.0;
           for (int i = 0; i < 8; i++) {
             float sMid = (float(i) + 0.5) * ds;
             float u = clamp(sMid / spineFlexLen, 0.0, 1.05);
             float th = evalBettaSpineTheta(u);
             curX -= cos(th) * ds;
             curZ += sin(th) * ds;
           }
           float uEnd = clamp(sTotal / spineFlexLen, 0.0, 1.05);
           float endTheta = evalBettaSpineTheta(uEnd);
           transformed.x = curX + zOffset * sin(endTheta);
           transformed.z = curZ + zOffset * cos(endTheta);
         } else {
           transformed.x = xPre;
           transformed.z = zOffset;
         }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uBettaPalette;
         varying float vFinMask;
         varying float vMouthOpenAmt;
         varying float vMouthInner;
         varying float vProgress;
         varying float vLocalY;
         varying float vLocalZ;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float bettaMouthHole = 0.0;
         {
           // 基于解剖分区与原贴图微结构明暗，执行物理级真实活体反照率重映射（消除强光 ACES 冲白，100% 保留鳞片网纹、黑瞳与放射鳍条）
           float p = clamp(vProgress, 0.0, 1.0);
           float ly = vLocalY;
           float az = abs(vLocalZ);

           // 仅对内折进咽喉深处的口腔内袋面片平滑压暗吸光，外露上下嘴唇 aMouthInner=0 保持 100% 原色不沾黑
           float mAmt = clamp(vMouthOpenAmt, 0.0, 1.0);
           bettaMouthHole = clamp(smoothstep(0.08, 0.72, vMouthInner) * smoothstep(0.04, 0.24, mAmt), 0.0, 1.0);

           float topBody = p < 0.32 ? 0.155 : (0.142 - 0.088 * clamp((p - 0.32) / 0.32, 0.0, 1.0));
           float botBody = p < 0.16 ? -0.105 : (-0.106 + 0.052 * clamp((p - 0.16) / 0.48, 0.0, 1.0));
           float upFin = clamp((ly - topBody) / 0.34, 0.0, 1.0) * smoothstep(0.30, 0.37, p);
           float lowFin = clamp((botBody - ly) / 0.37, 0.0, 1.0) * smoothstep(0.13, 0.19, p);
           float tailFin = smoothstep(0.54, 0.96, p);
           float peduncleCore = (1.0 - smoothstep(0.52, 0.67, p)) * (1.0 - smoothstep(0.035, 0.095, abs(ly)));
           float finRadial = clamp(max(max(upFin, lowFin), tailFin * (1.0 - 0.78 * peduncleCore)), 0.0, 1.0);
           float isFin = smoothstep(0.02, 0.22, finRadial);

           float pecZone = smoothstep(0.21, 0.25, p) * (1.0 - smoothstep(0.33, 0.37, p)) *
                           smoothstep(-0.16, -0.10, ly) * (1.0 - smoothstep(0.01, 0.07, ly)) *
                           smoothstep(0.066, 0.088, az);
           isFin = clamp(max(isFin, pecZone * 0.34), 0.0, 1.0);
           finRadial = max(finRadial, pecZone * 0.26);

           float texLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
           float eyeSpatial = smoothstep(0.064, 0.073, p) * (1.0 - smoothstep(0.097, 0.106, p)) *
                              smoothstep(-0.010, -0.002, ly) * (1.0 - smoothstep(0.022, 0.030, ly)) *
                              smoothstep(0.062, 0.071, az);
           float eyeMask = clamp(eyeSpatial * (1.0 - smoothstep(0.06, 0.26, texLuma)), 0.0, 1.0);

           float detailPower = uBettaPalette < 0.5 ? 1.48 : 1.20;
           float detail = pow(clamp(texLuma / 0.54, 0.02, 1.32), detailPower);
           float dorsalShade = smoothstep(0.01, 0.13, ly) * (1.0 - isFin);
           float headDark = (1.0 - smoothstep(0.03, 0.25, p)) * (1.0 - isFin);
           float gillWarm = smoothstep(0.08, 0.14, p) * (1.0 - smoothstep(0.20, 0.28, p)) *
                            (1.0 - smoothstep(-0.01, 0.06, ly)) * (1.0 - isFin);
           float flankIri = smoothstep(0.18, 0.35, p) * (1.0 - smoothstep(0.55, 0.72, p)) *
                            (1.0 - smoothstep(0.02, 0.11, abs(ly))) * (1.0 - isFin);
           float tailBaseWarm = smoothstep(0.46, 0.58, p) * (1.0 - smoothstep(0.62, 0.74, p)) *
                                (1.0 - smoothstep(0.02, 0.10, abs(ly)));
           float coolTint = clamp((diffuseColor.b - diffuseColor.r) * 3.2 + 0.45, 0.0, 1.0);

           vec3 bodyCol;
           vec3 fInner;
           vec3 fMid;
           vec3 fOuter;
           float rimDarkStrength = 0.18;

           if (uBettaPalette < 0.5) {
             // 0: 皇家孔雀蓝（默认：清透淡蓝鳞身 + 柔和天青冰蓝半月大鳍）
             bodyCol = vec3(0.052, 0.142, 0.248) * (1.0 - 0.26 * headDark - 0.22 * dorsalShade)
                     + vec3(0.024, 0.062, 0.072) * flankIri
                     + vec3(0.016, 0.012, 0.020) * gillWarm;
             fInner = vec3(0.044, 0.128, 0.248);
             fMid   = vec3(0.064, 0.182, 0.278);
             fOuter = vec3(0.095, 0.218, 0.292);
           } else {
             // 1: 珍珠冰青（清亮温润暖乳白珍珠身 + 象牙鳍骨与明净冰青薄纱大鳍）
             bodyCol = vec3(0.43, 0.35, 0.315) * (1.0 - 0.06 * headDark - 0.08 * dorsalShade)
                     + vec3(0.036, 0.012, 0.015) * gillWarm
                     + vec3(0.038, 0.010, 0.024) * tailBaseWarm;
             vec3 ivoryRay = vec3(0.40, 0.345, 0.31);
             vec3 mistIce  = vec3(0.21, 0.34, 0.39);
             fInner = mix(ivoryRay, vec3(0.29, 0.35, 0.365), coolTint * 0.42);
             fMid   = mix(ivoryRay * 0.98, mistIce, clamp(0.32 + coolTint * 0.56, 0.0, 1.0));
             fOuter = mix(vec3(0.25, 0.345, 0.385), vec3(0.165, 0.295, 0.365), clamp(0.28 + coolTint * 0.60, 0.0, 1.0));
             rimDarkStrength = 0.15;
           }

           vec3 finCol = mix(fInner, fMid, smoothstep(0.06, 0.48, finRadial));
           finCol = mix(finCol, fOuter, smoothstep(0.45, 0.88, finRadial));
           float rimDark = 1.0 - rimDarkStrength * smoothstep(0.88, 1.0, finRadial);

           vec3 naturalAlbedo = mix(bodyCol, finCol * rimDark, isFin) * detail;
           diffuseColor.rgb = mix(naturalAlbedo, diffuseColor.rgb * 0.28, eyeMask);
           // 嘴缝凹谷内壁随张嘴自然压暗，与自身品种色调柔和融合
           diffuseColor.rgb *= (1.0 - 0.84 * bettaMouthHole);
         }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         roughnessFactor = mix(roughnessFactor, 1.0, bettaMouthHole);`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 viewDir = normalize(vViewPosition);
         float fresnel = pow(1.0 - abs(dot(normalize(normal), viewDir)), 2.5);
         vec3 rimTint = uBettaPalette < 0.5
           ? vec3(0.06, 0.18, 0.26)
           : vec3(0.18, 0.28, 0.33);
         float rimStrength = uBettaPalette < 0.5 ? 0.16 : 0.22;
         gl_FragColor.rgb += rimTint * (fresnel * rimStrength * vFinMask * (1.0 - bettaMouthHole));
         if (bettaMouthHole > 0.01) {
           gl_FragColor.rgb *= (1.0 - 0.72 * bettaMouthHole);
         }
         #include <dithering_fragment>`
      );
  };
}

/**
 * 小型写实鱼（红绿灯鱼 / 火焰灯鱼 / 小丑鱼 / 蓝吊鱼）逐物种实测解剖参数（着色器局部坐标，与模型单位一致）
 * 数据来源：对各 .glb 顶点逐段扫描得到的吻端中线轮廓、侧面厚度图与厚度台阶
 * - mouth：[嘴缝高度, 下颌深度, 嘴角铰链 progress, 呼吸频率]
 * - gill：[鳃盖后缘 progress, 鳃盖长度, 开合幅度]，gillY：鳃盖上下范围
 * - pec：[胸鳍根部 progress, 胸鳍梢部 progress, 划动幅度(弧度), 频率]，pecYZ：[上下范围, 躯干包络 |z| 阈值]
 * - dorsal / anal：[起点 progress, 终点 progress, 前根高度, 后根高度]，finH：[背鳍高度, 臀鳍高度]
 * - style：[躯干摆动系数, 是否胸鳍划水型]（小丑鱼、蓝吊以胸鳍为主要巡游推进，灯鱼以尾鳍推进）
 */
const SMALL_FISH_ANATOMY = {
  neonTetra: {
    mouth: [-0.025, 0.044, 0.045, 4.8],
    gill: [0.215, 0.10, 0.014], gillY: [-0.135, 0.050],
    pec: [0.215, 0.360, 0.50, 9.5], pecYZ: [-0.170, -0.098, 0.056, 0.064],
    dorsal: [0.40, 0.60, 0.150, 0.105], anal: [0.40, 0.76, -0.165, -0.058], finH: [0.125, 0.115],
    style: [1.0, 0.0],
  },
  emberTetra: {
    mouth: [-0.004, 0.040, 0.040, 6.2],
    gill: [0.215, 0.10, 0.014], gillY: [-0.125, 0.060],
    pec: [0.205, 0.360, 0.50, 10.5], pecYZ: [-0.175, -0.105, 0.054, 0.062],
    dorsal: [0.38, 0.60, 0.150, 0.105], anal: [0.40, 0.76, -0.160, -0.058], finH: [0.120, 0.110],
    style: [1.0, 0.0],
  },
  clownfish: {
    mouth: [-0.012, 0.055, 0.055, 3.6],
    gill: [0.235, 0.12, 0.022], gillY: [-0.150, 0.110],
    pec: [0.260, 0.425, 0.60, 5.2], pecYZ: [-0.168, 0.075, 0.128, 0.142],
    dorsal: [0.20, 0.78, 0.190, 0.170], anal: [0.25, 0.78, -0.175, -0.160], finH: [0.080, 0.120],
    style: [0.58, 1.0],
  },
  blueTang: {
    mouth: [-0.054, 0.038, 0.036, 3.2],
    gill: [0.255, 0.12, 0.013], gillY: [-0.120, 0.085],
    pec: [0.295, 0.405, 0.020, 5.2], pecYZ: [-0.120, 0.080, 0.066, 0.078],
    dorsal: [0.12, 0.64, 0.210, 0.170], anal: [0.15, 0.64, -0.210, -0.170], finH: [0.060, 0.055],
    style: [0.68, 1.0],
  },
};

/**
 * 为写实 .glb 小型鱼注入逐物种解剖游动着色器（所有物种差异均走 Uniform，共用同一份着色器程序）：
 * 1. 下颌绕嘴角铰链真实旋转开合（呼吸微张 + 吃食大张），嘴缝处渲染口腔内腔阴影
 * 2. 鳃盖以前缘为轴向外掀开、后缘翘起，与嘴部呼吸错相联动（张嘴进水 -> 闭嘴掀鳃排水），后缘渲染鳃裂阴影
 * 3. 胸鳍绕鳍根竖直铰链整片旋转划水（不再平移躯干表皮），左右镜像同步；
 *    小丑鱼 / 蓝吊为胸鳍划水型：巡游时持续有力划动、游得越快划得越大；灯鱼：悬停时轻扇、蹿游时贴身收拢
 * 4. 背鳍 / 臀鳍按各物种实测鳍根高度独立顺流微漾
 * 5. 4 步微元等弧长柔性脊柱积分 + 同步旋转顶点法线
 */
function injectGlbTetraShader(material, swimUniforms, boundsInfo, speciesId) {
  material.side = THREE.DoubleSide;
  const ana = SMALL_FISH_ANATOMY[speciesId] || SMALL_FISH_ANATOMY.neonTetra;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSwimPhase = swimUniforms.uSwimPhase;
    shader.uniforms.uSwimAmp = swimUniforms.uSwimAmp;
    shader.uniforms.uTurnBend = swimUniforms.uTurnBend;
    shader.uniforms.uTurnLag = swimUniforms.uTurnLag;
    shader.uniforms.uMouthOpen = swimUniforms.uMouthOpen;
    shader.uniforms.uSpeed = swimUniforms.uSpeed;
    shader.uniforms.uTime = swimUniforms.uTime;
    shader.uniforms.uHeadX = { value: boundsInfo.headX };
    shader.uniforms.uTailX = { value: boundsInfo.tailX };
    shader.uniforms.uMouth = { value: new THREE.Vector4(...ana.mouth) };
    shader.uniforms.uGill = { value: new THREE.Vector3(...ana.gill) };
    shader.uniforms.uGillY = { value: new THREE.Vector2(...ana.gillY) };
    shader.uniforms.uPec = { value: new THREE.Vector4(...ana.pec) };
    shader.uniforms.uPecYZ = { value: new THREE.Vector4(...ana.pecYZ) };
    shader.uniforms.uDorsal = { value: new THREE.Vector4(...ana.dorsal) };
    shader.uniforms.uAnal = { value: new THREE.Vector4(...ana.anal) };
    shader.uniforms.uFinH = { value: new THREE.Vector2(...ana.finH) };
    shader.uniforms.uStyle = { value: new THREE.Vector2(...ana.style) };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uSwimPhase;
         uniform float uSwimAmp;
         uniform float uTurnBend;
         uniform float uTurnLag;
         uniform float uMouthOpen;
         uniform float uSpeed;
         uniform float uTime;
         uniform float uHeadX;
         uniform float uTailX;
         uniform vec4 uMouth;
         uniform vec3 uGill;
         uniform vec2 uGillY;
         uniform vec4 uPec;
         uniform vec4 uPecYZ;
         uniform vec4 uDorsal;
         uniform vec4 uAnal;
         uniform vec2 uFinH;
         uniform vec2 uStyle;
         varying float vMouthCavity;

         float evalTetraSpineTheta(float u) {
           float effTurn = mix(uTurnBend, uTurnLag, smoothstep(0.18, 0.86, u));
           float thTurn = -effTurn * 0.72 * pow(u, 1.15);
           // 亚鲹科推进曲线：前躯干挺拔，后 1/3 尾柄与尾鳍摆动；胸鳍划水型鱼躯干摆幅更克制
           float thSwim = uSwimAmp * uStyle.x * pow(u, 2.05) * sin(uSwimPhase - 3.85 * u);
           return clamp(thTurn + thSwim, -1.15, 1.15);
         }`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
         {
           float lenN = max(uHeadX - uTailX, 0.001);
           float pivotXN = uHeadX - lenN * 0.24;
           if (position.x < pivotXN) {
             float spineFlexLenN = max(lenN * 0.76, 0.1);
             float uEndN = clamp((pivotXN - position.x) / spineFlexLenN, 0.0, 1.05);
             float thN = evalTetraSpineTheta(uEndN);
             float cN = cos(thN);
             float sN = sin(thN);
             objectNormal.xyz = vec3(
               objectNormal.x * cN + objectNormal.z * sN,
               objectNormal.y,
               -objectNormal.x * sN + objectNormal.z * cN
             );
           }
         }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float len = max(uHeadX - uTailX, 0.001);
         float progress = clamp((uHeadX - transformed.x) / len, 0.0, 1.0);
         float absZ = abs(transformed.z);
         float side = transformed.z >= 0.0 ? 1.0 : -1.0;
         float speedNorm = clamp(uSpeed / 1.55, 0.0, 1.0);

         // 0. 呼吸节律：张嘴进水 -> 闭嘴同时掀开鳃盖排水（错相约 110°）
         float breathCycle = uTime * uMouth.w;
         float breathMouth = pow(0.5 - 0.5 * cos(breathCycle), 1.5);
         float breathGill = pow(0.5 - 0.5 * cos(breathCycle - 1.9), 1.6);
         float mouthOpenAmt = clamp(breathMouth * (0.72 + 0.18 * speedNorm) + uMouthOpen, 0.0, 1.35);
         float gillOpenAmt = clamp(breathGill * 0.78 + uMouthOpen * 0.55, 0.0, 1.3);

         // 1. 下颌绕嘴角铰链旋转开合（只动嘴缝以下的下颌，上唇与眼睛保持不动）
         float mouthY = uMouth.x;
         float jawDepth = uMouth.y;
         float hingeP = uMouth.z;
         float jawFront = 1.0 - smoothstep(hingeP - 0.010, hingeP + 0.004, progress);
         float belowCleft = 1.0 - smoothstep(mouthY - 0.004, mouthY + 0.002, transformed.y);
         float chinFade = smoothstep(mouthY - jawDepth, mouthY - jawDepth * 0.45, transformed.y);
         float jawMask = jawFront * belowCleft * chinFade;
         float seam = (1.0 - smoothstep(0.0, 0.0095, abs(transformed.y - mouthY))) *
                      (1.0 - smoothstep(hingeP * 0.65, hingeP, progress));
         vMouthCavity = seam * clamp(mouthOpenAmt * 1.1, 0.0, 1.0);
         if (mouthOpenAmt > 0.001 && jawMask > 0.001) {
           float hingeX = uHeadX - len * hingeP;
           float dxM = transformed.x - hingeX;
           float dyM = transformed.y - mouthY;
           float ang = -mouthOpenAmt * 0.60 * jawMask;
           float cm = cos(ang);
           float sm = sin(ang);
           transformed.x = hingeX + dxM * cm - dyM * sm;
           transformed.y = mouthY + dxM * sm + dyM * cm - mouthOpenAmt * 0.009 * jawMask;
         }
         if (vMouthCavity > 0.01) {
           transformed.z *= 1.0 - 0.30 * vMouthCavity;
         }

         // 2. 鳃盖：沿真实的向后凸出半月圆弧轮廓柔和微鼓（彻底告别生硬垂直竖线）
         float gillCenterY = 0.5 * (uGillY.x + uGillY.y);
         float gillHalfH = max(0.5 * (uGillY.y - uGillY.x), 0.02);
         float normGY = clamp((transformed.y - gillCenterY) / gillHalfH, -1.0, 1.0);
         float gillArcEdge = uGill.x + 0.020 * (1.0 - normGY * normGY);
         float bodySurf = smoothstep(uPecYZ.z * 0.52, uPecYZ.z * 0.82, absZ);
         float gillY = 1.0 - smoothstep(0.65, 1.0, abs(normGY));
         float gillRamp = smoothstep(gillArcEdge - uGill.y, gillArcEdge - 0.018, progress) *
                          (1.0 - smoothstep(gillArcEdge - 0.004, gillArcEdge + 0.024, progress));
         float gillMask = gillRamp * gillY * bodySurf;
         if (gillMask > 0.001) {
           transformed.z += side * gillOpenAmt * uGill.z * gillMask;
           transformed.x -= gillOpenAmt * uGill.z * 0.25 * gillMask;
         }

         // 3. 胸鳍：前端鳍根零位移贴合躯干，仅向后外凸的鳍叶末梢做柔和划水波动，任何视角绝不拉扯鱼鳞表皮
         float pecTip = smoothstep(uPec.x, mix(uPec.x, uPec.y, 0.72), progress) *
                        (1.0 - smoothstep(uPec.y - 0.010, uPec.y + 0.018, progress));
         float pecYMask = smoothstep(uPecYZ.x, uPecYZ.x + 0.022, transformed.y) *
                          (1.0 - smoothstep(uPecYZ.y - 0.022, uPecYZ.y, transformed.y));
         float pecOut = smoothstep(uPecYZ.z, uPecYZ.w, absZ);
         float pecMask = pecTip * pecYMask * pecOut;
         if (pecMask > 0.001) {
           float beat = sin(uTime * uPec.w - progress * 5.0);
           float activity = mix(1.0 - speedNorm * 0.72, 0.62 + speedNorm * 0.38, uStyle.y);
           float ampZ = mix(0.014, 0.022, uStyle.y) * activity;
           transformed.z += side * (ampZ * beat + ampZ * 0.28) * pecMask;
           transformed.x += ampZ * 0.55 * cos(uTime * uPec.w) * pecMask;
           transformed.y += ampZ * 0.32 * beat * pecMask;
         }

         // 4. 背鳍 / 臀鳍：按实测鳍根高度精准分离，绝不卷入鱼背与鱼腹肉身
         float dorsalRootY = mix(uDorsal.z, uDorsal.w, clamp((progress - uDorsal.x) / max(uDorsal.y - uDorsal.x, 0.01), 0.0, 1.0));
         float dorsalDist = clamp((transformed.y - dorsalRootY) / uFinH.x, 0.0, 1.0);
         float dorsalSpan = smoothstep(uDorsal.x, uDorsal.x + 0.03, progress) * (1.0 - smoothstep(uDorsal.y - 0.03, uDorsal.y + 0.02, progress));
         float dorsalMask = dorsalDist * dorsalSpan;

         float lowerRootY = mix(uAnal.z, uAnal.w, clamp((progress - uAnal.x) / max(uAnal.y - uAnal.x, 0.01), 0.0, 1.0));
         float lowerDist = clamp((lowerRootY - transformed.y) / uFinH.y, 0.0, 1.0);
         float lowerSpan = smoothstep(uAnal.x, uAnal.x + 0.03, progress) * (1.0 - smoothstep(uAnal.y - 0.03, uAnal.y + 0.02, progress));
         float analMask = lowerDist * lowerSpan;

         // 快游时背鳍/臀鳍轻微顺流后掠，滑行驻停时自然舒展微漾
         transformed.y -= speedNorm * 0.10 * uFinH.x * dorsalMask;
         transformed.x -= speedNorm * 0.10 * (uFinH.x * dorsalMask + uFinH.y * analMask * 0.7);
         float finWaveAmp = 0.010 + 0.014 * clamp(uSwimAmp / 0.32, 0.0, 1.0);
         float finExtraZ =
           sin(uSwimPhase * 0.92 - progress * 6.5) * finWaveAmp * dorsalMask +
           sin(uSwimPhase * 0.92 - progress * 6.8 + 0.7) * finWaveAmp * analMask;
         float zOffset = transformed.z + finExtraZ;

         // 5. 鱼头极轻微自然反冲（Head Recoil）+ 4 步微元等弧长柔性脊柱积分
         float headRecoil = (1.0 - smoothstep(0.0, 0.28, progress)) * sin(uSwimPhase + 0.45) * uSwimAmp * uStyle.x * 0.022;
         float pStart = 0.24;
         float pivotX = uHeadX - len * pStart;
         float spineFlexLen = max(len * (1.0 - pStart), 0.1);
         if (transformed.x < pivotX) {
           float sTotal = pivotX - transformed.x;
           float ds = sTotal * 0.25;
           float curX = pivotX;
           float curZ = headRecoil;
           for (int i = 0; i < 4; i++) {
             float sMid = (float(i) + 0.5) * ds;
             float u = clamp(sMid / spineFlexLen, 0.0, 1.05);
             float th = evalTetraSpineTheta(u);
             curX -= cos(th) * ds;
             curZ += sin(th) * ds;
           }
           float uEnd = clamp(sTotal / spineFlexLen, 0.0, 1.05);
           float endTheta = evalTetraSpineTheta(uEnd);
           transformed.x = curX + zOffset * sin(endTheta);
           transformed.z = curZ + zOffset * cos(endTheta);
         } else {
           transformed.z = zOffset + headRecoil;
         }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying float vMouthCavity;`
      )
      .replace(
        '#include <dithering_fragment>',
        `// 张嘴时嘴缝处显出深色口腔，闭合时完全恢复原贴图
         if (vMouthCavity > 0.01) {
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.06, 0.03, 0.03), clamp(vMouthCavity * 0.9, 0.0, 0.9));
         }
         #include <dithering_fragment>`
      );
  };
}

/**
 * 为写实 .glb 黄金神仙鱼（Gold_Angelfish.glb）注入高帆圆盘慈鲷专属解剖游动着色器：
 * 1. 严格保护菱形圆盘躯干鱼鳞零拉扯，鳃盖沿真实半月形圆弧柔和呼吸起伏（彻底消除垂直竖线）
 * 2. 两侧胸鳍采用贴根渐强柔性水波轻划（前端鳍根零位移无缝衔接躯干，任何视角都不扯鱼鳞表皮）
 * 3. 高挑帆状背鳍、修长臀鳍与胸下双长腹鳍丝各自呈现柔美连绵的丝带 S 型流波
 * 4. 6 步微元等弧长柔性脊柱积分 + 全程连续 S 型燕尾推进波，向前游动、悬停、转身均灵动优雅零僵硬
 */
function injectGlbAngelfishShader(material, swimUniforms, boundsInfo) {
  material.side = THREE.DoubleSide;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSwimPhase = swimUniforms.uSwimPhase;
    shader.uniforms.uSwimAmp = swimUniforms.uSwimAmp;
    shader.uniforms.uTurnBend = swimUniforms.uTurnBend;
    shader.uniforms.uTurnLag = swimUniforms.uTurnLag;
    shader.uniforms.uMouthOpen = swimUniforms.uMouthOpen;
    shader.uniforms.uSpeed = swimUniforms.uSpeed;
    shader.uniforms.uTime = swimUniforms.uTime;
    shader.uniforms.uHeadX = { value: boundsInfo.headX };
    shader.uniforms.uTailX = { value: boundsInfo.tailX };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uSwimPhase;
         uniform float uSwimAmp;
         uniform float uTurnBend;
         uniform float uTurnLag;
         uniform float uMouthOpen;
         uniform float uSpeed;
         uniform float uTime;
         uniform float uHeadX;
         uniform float uTailX;
         varying float vMouthCavity;

         float evalAngelSpineTheta(float u) {
           float effTurn = mix(uTurnBend, uTurnLag, smoothstep(0.20, 0.85, u));
           float thTurn = -effTurn * 0.82 * pow(u, 1.18);
           // 圆盘前胸端庄稳重，尾柄与后方燕尾鳍（u > 0.45）在游动、悬停、转身全程保持清晰丝滑的 S 型推进摆动
           float thSwim = uSwimAmp * pow(u, 1.50) * sin(uSwimPhase - 5.6 * u);
           return clamp(thTurn + thSwim, -1.25, 1.25);
         }`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
         {
           float lenN = max(uHeadX - uTailX, 0.001);
           float pivotXN = uHeadX - lenN * 0.22;
           if (position.x < pivotXN) {
             float spineFlexLenN = max(lenN * 0.78, 0.1);
             float uEndN = clamp((pivotXN - position.x) / spineFlexLenN, 0.0, 1.05);
             float thN = evalAngelSpineTheta(uEndN);
             float cN = cos(thN);
             float sN = sin(thN);
             objectNormal.xyz = vec3(
               objectNormal.x * cN + objectNormal.z * sN,
               objectNormal.y,
               -objectNormal.x * sN + objectNormal.z * cN
             );
           }
         }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float len = max(uHeadX - uTailX, 0.001);
         float progress = clamp((uHeadX - transformed.x) / len, 0.0, 1.0);
         float absZ = abs(transformed.z);
         float side = transformed.z >= 0.0 ? 1.0 : -1.0;
         float speedNorm = clamp(uSpeed / 0.55, 0.0, 1.0);

         // 0. 从容优雅的慢呼吸节律（约 2.8 秒/次，嘴唇与圆弧鳃盖错相呼吸）
         float breathCycle = uTime * 2.25;
         float breathMouth = pow(0.5 - 0.5 * cos(breathCycle), 1.45);
         float breathGill = pow(0.5 - 0.5 * cos(breathCycle - 1.75), 1.55);
         float mouthOpenAmt = clamp(breathMouth * (0.70 + 0.16 * speedNorm) + uMouthOpen, 0.0, 1.35);

         // 1. 神仙鱼微翘上位小嘴（实测嘴缝 y = 0.056）下颌开合
         float mouthY = 0.056;
         float hingeP = 0.042;
         float jawMask = (1.0 - smoothstep(0.028, hingeP + 0.004, progress)) *
                         (1.0 - smoothstep(mouthY - 0.004, mouthY + 0.002, transformed.y)) *
                         smoothstep(mouthY - 0.048, mouthY - 0.022, transformed.y);
         float seam = (1.0 - smoothstep(0.0, 0.0075, abs(transformed.y - mouthY))) *
                      (1.0 - smoothstep(0.024, hingeP, progress));
         vMouthCavity = seam * clamp(mouthOpenAmt, 0.0, 1.0);
         if (mouthOpenAmt > 0.001 && jawMask > 0.001) {
           float hingeX = uHeadX - len * hingeP;
           float dxM = transformed.x - hingeX;
           float dyM = transformed.y - mouthY;
           float ang = -mouthOpenAmt * 0.56 * jawMask;
           float cm = cos(ang);
           float sm = sin(ang);
           transformed.x = hingeX + dxM * cm - dyM * sm;
           transformed.y = mouthY + dxM * sm + dyM * cm - mouthOpenAmt * 0.009 * jawMask;
         }

         // 2. 向后凸出的半月圆弧形鳃盖呼吸微鼓（无任何垂直黑竖线或断崖折痕）
         float normGY = clamp((transformed.y - 0.005) / 0.105, -1.0, 1.0);
         float gillArcEdge = 0.236 + 0.024 * (1.0 - normGY * normGY);
         float gillYMask = 1.0 - smoothstep(0.62, 1.0, abs(normGY));
         float gillZMask = smoothstep(0.042, 0.068, absZ);
         float gillRamp = smoothstep(gillArcEdge - 0.11, gillArcEdge - 0.022, progress) *
                          (1.0 - smoothstep(gillArcEdge - 0.004, gillArcEdge + 0.026, progress));
         float gillMask = gillRamp * gillYMask * gillZMask;
         if (gillMask > 0.001) {
           transformed.z += side * breathGill * 0.011 * gillMask;
           transformed.x -= breathGill * 0.004 * gillMask;
         }

         // 3. 两侧胸鳍：前端鳍根零位移无缝贴合鱼身，仅向后外凸的鳍梢做轻盈水波划动（彻底消除任何角度扯鱼鳞）
         float pecTip = smoothstep(0.295, 0.400, progress) * (1.0 - smoothstep(0.425, 0.455, progress));
         float pecY = smoothstep(-0.120, -0.075, transformed.y) * (1.0 - smoothstep(0.015, 0.050, transformed.y));
         float pecZ = smoothstep(0.068, 0.086, absZ);
         float pecMask = pecTip * pecY * pecZ;
         if (pecMask > 0.001) {
           float paddle = sin(uTime * 4.2 - progress * 6.0);
           float pecAct = 0.72 + 0.28 * (1.0 - speedNorm);
           transformed.z += side * (0.018 * paddle * pecAct + 0.005) * pecMask;
           transformed.x += 0.011 * cos(uTime * 4.2) * pecAct * pecMask;
           transformed.y += 0.006 * paddle * pecAct * pecMask;
         }

         // 4. 精确包络圆盘鱼身轮廓，仅在纯高帆背鳍、长臀鳍、双长腹鳍丝与燕尾鳍上驱动柔美丝带 S 型流波
         float topBodyY = progress < 0.42
           ? mix(0.105, 0.244, clamp(progress / 0.42, 0.0, 1.0))
           : mix(0.244, 0.095, clamp((progress - 0.42) / 0.26, 0.0, 1.0));
         float dorsalDist = clamp((transformed.y - (topBodyY + 0.012)) / 0.28, 0.0, 1.0);
         float dorsalSpan = smoothstep(0.24, 0.32, progress) * (1.0 - smoothstep(0.76, 0.84, progress));
         float dorsalWeight = pow(dorsalDist, 1.35) * dorsalSpan;
         float dorsalPhase = uSwimPhase * 0.88 - progress * 6.4 - dorsalDist * 2.6;
         float dorsalWaveZ = sin(dorsalPhase) * (0.038 + 0.022 * speedNorm) * dorsalWeight;
         float dorsalSweepX = -speedNorm * 0.028 * dorsalWeight;

         float botBodyY = progress < 0.36
           ? mix(-0.055, -0.208, clamp(progress / 0.36, 0.0, 1.0))
           : mix(-0.208, -0.090, clamp((progress - 0.36) / 0.30, 0.0, 1.0));
         float lowerDist = clamp(((botBodyY - 0.012) - transformed.y) / 0.31, 0.0, 1.0);
         float lowerSpan = smoothstep(0.20, 0.27, progress) * (1.0 - smoothstep(0.84, 0.92, progress));
         float lowerWeight = pow(lowerDist, 1.35) * lowerSpan;
         float lowerPhase = uSwimPhase * 0.88 - progress * 6.8 - lowerDist * 2.8 + 0.85;
         float lowerWaveZ = sin(lowerPhase) * (0.042 + 0.024 * speedNorm) * lowerWeight;
         // 前下侧两根飘逸长腹鳍丝随游动水流自然向后轻掠
         float pelvicFront = 1.0 - smoothstep(0.36, 0.52, progress);
         float lowerSweepX = -speedNorm * (0.032 + 0.042 * pelvicFront) * lowerWeight;

         // 后方透明燕尾鳍扇面（progress > 0.62）叠加柔和上下错相薄纱水波
         float tailFan = smoothstep(0.62, 0.96, progress) * (1.0 - smoothstep(0.17, 0.26, abs(transformed.y)));
         float tailSilkZ = sin(uSwimPhase * 0.95 - progress * 7.2 + transformed.y * 8.0) * (0.026 + 0.018 * speedNorm) * tailFan;

         float xPre = transformed.x + dorsalSweepX + lowerSweepX;
         float zOffset = transformed.z + dorsalWaveZ + lowerWaveZ + tailSilkZ;
         transformed.y -= 0.30 * (dorsalWaveZ * dorsalWaveZ - lowerWaveZ * lowerWaveZ);

         // 5. 6 步微元等弧长柔性脊柱积分（圆盘腰身至燕尾柔韧弯身 + 全程连续 S 型摆尾推进，零拉伸）
         float pStart = 0.22;
         float pivotX = uHeadX - len * pStart;
         float spineFlexLen = max(len * (1.0 - pStart), 0.1);
         if (xPre < pivotX) {
           float sTotal = pivotX - xPre;
           float ds = sTotal / 6.0;
           float curX = pivotX;
           float curZ = 0.0;
           for (int i = 0; i < 6; i++) {
             float sMid = (float(i) + 0.5) * ds;
             float u = clamp(sMid / spineFlexLen, 0.0, 1.05);
             float th = evalAngelSpineTheta(u);
             curX -= cos(th) * ds;
             curZ += sin(th) * ds;
           }
           float uEnd = clamp(sTotal / spineFlexLen, 0.0, 1.05);
           float endTheta = evalAngelSpineTheta(uEnd);
           transformed.x = curX + zOffset * sin(endTheta);
           transformed.z = curZ + zOffset * cos(endTheta);
         } else {
           transformed.x = xPre;
           transformed.z = zOffset;
         }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying float vMouthCavity;`
      )
      .replace(
        '#include <dithering_fragment>',
        `if (vMouthCavity > 0.01) {
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.06, 0.03, 0.025), clamp(vMouthCavity * 0.88, 0.0, 0.88));
         }
         #include <dithering_fragment>`
      );
  };
}

/**
 * 为写实 .glb 水滴鱼（shuidi.glb）注入深海软胶质慢漂与慵懒摆尾着色器：
 * - 柔和深海胶质呼吸起伏（约 3.4 秒/次）与标志性大嘴缓慢微张/吃食吞咽
 * - 两侧圆润胸鳍慢悠悠划水保持水中悬浮平衡
 * - 4 步微元等弧长柔性脊柱积分 + 同步旋转法线 objectNormal，转弯与摆尾零拉伸且受光自然
 */
function injectGlbBlobfishShader(material, swimUniforms, boundsInfo) {
  material.side = THREE.DoubleSide;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSwimPhase = swimUniforms.uSwimPhase;
    shader.uniforms.uSwimAmp = swimUniforms.uSwimAmp;
    shader.uniforms.uTurnBend = swimUniforms.uTurnBend;
    shader.uniforms.uTurnLag = swimUniforms.uTurnLag;
    shader.uniforms.uMouthOpen = swimUniforms.uMouthOpen;
    shader.uniforms.uSpeed = swimUniforms.uSpeed;
    shader.uniforms.uTime = swimUniforms.uTime;
    shader.uniforms.uHeadX = { value: boundsInfo.headX };
    shader.uniforms.uTailX = { value: boundsInfo.tailX };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uSwimPhase;
         uniform float uSwimAmp;
         uniform float uTurnBend;
         uniform float uTurnLag;
         uniform float uMouthOpen;
         uniform float uSpeed;
         uniform float uTime;
         uniform float uHeadX;
         uniform float uTailX;

         float evalBlobSpineTheta(float u) {
           float effTurn = mix(uTurnBend, uTurnLag, smoothstep(0.20, 0.85, u));
           float thTurn = -effTurn * 0.65 * pow(u, 1.25);
           float thSwim = uSwimAmp * pow(u, 1.75) * sin(uSwimPhase - 3.6 * u);
           return clamp(thTurn + thSwim, -1.05, 1.05);
         }`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
         {
           float lenN = max(uHeadX - uTailX, 0.001);
           float pivotXN = uHeadX - lenN * 0.34;
           if (position.x < pivotXN) {
             float spineFlexLenN = max(lenN * 0.66, 0.1);
             float uEndN = clamp((pivotXN - position.x) / spineFlexLenN, 0.0, 1.05);
             float thN = evalBlobSpineTheta(uEndN);
             float cN = cos(thN);
             float sN = sin(thN);
             objectNormal.xyz = vec3(
               objectNormal.x * cN + objectNormal.z * sN,
               objectNormal.y,
               -objectNormal.x * sN + objectNormal.z * cN
             );
           }
         }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float len = max(uHeadX - uTailX, 0.001);
         float progress = clamp((uHeadX - transformed.x) / len, 0.0, 1.0);
         float absZ = abs(transformed.z);
         float side = transformed.z >= 0.0 ? 1.0 : -1.0;

         // 1. 悠闲慢呼吸与深海胶质微幅柔弹起伏
         float breathCycle = uTime * 1.85;
         float breath = pow(0.5 - 0.5 * cos(breathCycle), 1.4);
         float jellyMask = smoothstep(0.14, 0.32, progress) * (1.0 - smoothstep(0.58, 0.78, progress));
         transformed.y += sin(uTime * 1.85 - progress * 2.4) * 0.006 * jellyMask;
         transformed.z += side * breath * 0.008 * jellyMask;

         // 2. 下垂大嘴柔和呼吸与吃食张嘴
         float totalMouth = clamp(breath * 0.52 + uMouthOpen * 0.95, 0.0, 1.25);
         float jawMask = (1.0 - smoothstep(0.06, 0.14, progress)) *
                         (1.0 - smoothstep(-0.065, -0.025, transformed.y)) *
                         smoothstep(-0.175, -0.115, transformed.y);
         if (totalMouth > 0.001 && jawMask > 0.001) {
           transformed.y -= totalMouth * 0.032 * jawMask;
           transformed.x -= totalMouth * 0.010 * jawMask;
         }

         // 3. 两侧小胖胸鳍慢悠悠划水维持悬浮平衡
         float pecMask = smoothstep(0.22, 0.30, progress) * (1.0 - smoothstep(0.46, 0.54, progress)) *
                         smoothstep(-0.20, -0.10, transformed.y) * (1.0 - smoothstep(-0.02, 0.06, transformed.y)) *
                         smoothstep(0.18, 0.25, absZ);
         if (pecMask > 0.001) {
           float paddle = sin(uTime * 2.8);
           transformed.z += side * 0.022 * paddle * pecMask;
           transformed.x += 0.018 * cos(uTime * 2.8) * pecMask;
           transformed.y += 0.010 * paddle * pecMask;
         }

         // 4. 4 步微元等弧长柔性脊柱摆尾（从圆润躯干后段平滑展开至扇形小尾鳍）
         float pStart = 0.34;
         float pivotX = uHeadX - len * pStart;
         float spineFlexLen = max(len * (1.0 - pStart), 0.1);
         if (transformed.x < pivotX) {
           float sTotal = pivotX - transformed.x;
           float ds = sTotal * 0.25;
           float curX = pivotX;
           float curZ = 0.0;
           for (int i = 0; i < 4; i++) {
             float sMid = (float(i) + 0.5) * ds;
             float u = clamp(sMid / spineFlexLen, 0.0, 1.05);
             float th = evalBlobSpineTheta(u);
             curX -= cos(th) * ds;
             curZ += sin(th) * ds;
           }
           float uEnd = clamp(sTotal / spineFlexLen, 0.0, 1.05);
           float endTheta = evalBlobSpineTheta(uEnd);
           float zOff = transformed.z;
           transformed.x = curX + zOff * sin(endTheta);
           transformed.z = curZ + zOff * cos(endTheta);
         }`
      );
  };
}

/**
 * 对带有静态 C 形弯曲的 .glb 鱼模型执行加载期一次性脊柱拉直预处理：
 * 1. 沿 X 轴（鱼头 -> 鱼尾）拟合光滑二次抛物线脊柱中心线 z_c(u) = c0 + c1*u + c2*u^2
 * 2. 将所有顶点相对中心线正交展平至 Z = 0 直线，并同步反向旋转顶点法线，保证光照与左右摆尾完全对称
 */
function straightenFishMeshRoot(root) {
  const box = new THREE.Box3().setFromObject(root);
  const len = box.max.x - box.min.x;
  if (len < 1e-4) return;

  // 1. 沿 X 轴分 24 桶仅统计躯干与尾柄中轴核心高度带（屏蔽上下高帆长鳍与叉开腹鳍丝，确保中心线拟合精准）
  const centerY = (box.min.y + box.max.y) * 0.5;
  const coreHalfH = Math.max((box.max.y - box.min.y) * 0.20, 0.05);
  const N = 24;
  const sumZ = new Float64Array(N);
  const cnt = new Uint32Array(N);
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
    const pos = obj.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (Math.abs(y - centerY) > coreHalfH) continue;
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const u = Math.min(0.9999, Math.max(0, (box.max.x - x) / len));
      const idx = Math.floor(u * N);
      sumZ[idx] += z;
      cnt[idx]++;
    }
  });

  // 2. 最小二乘法拟合光滑二次中心线 z_c(u) = c0 + c1*u + c2*u^2
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < N; i++) {
    if (cnt[i] === 0) continue;
    const u = (i + 0.5) / N;
    const zMean = sumZ[i] / cnt[i];
    const u2 = u * u;
    s0 += 1; s1 += u; s2 += u2; s3 += u2 * u; s4 += u2 * u2;
    b0 += zMean; b1 += zMean * u; b2 += zMean * u2;
  }
  // 3x3 线性方程组克莱姆法则求解
  const det = (a00, a01, a02, a10, a11, a12, a20, a21, a22) =>
    a00 * (a11 * a22 - a12 * a21) -
    a01 * (a10 * a22 - a12 * a20) +
    a02 * (a10 * a21 - a11 * a20);
  const D = det(s0, s1, s2, s1, s2, s3, s2, s3, s4);
  if (Math.abs(D) < 1e-10) return;
  const c0 = det(b0, s1, s2, b1, s2, s3, b2, s3, s4) / D;
  const c1 = det(s0, b0, s2, s1, b1, s3, s2, b2, s4) / D;
  const c2 = det(s0, s1, b0, s1, s2, b1, s2, s3, b2) / D;

  // 3. 对每个顶点与法线执行正交展平拉直
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
    const pos = obj.geometry.attributes.position;
    const norm = obj.geometry.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const u = Math.min(1.0, Math.max(0.0, (box.max.x - x) / len));
      const zc = c0 + c1 * u + c2 * u * u;
      // 脊柱在 (x, z) 平面的切线倾角 alpha = atan(dzc / dx)
      const dzdx = -(c1 + 2.0 * c2 * u) / len;
      const alpha = Math.atan(dzdx);
      const cosA = Math.cos(alpha);
      const sinA = Math.sin(alpha);
      const zRel = z - zc;

      pos.setX(i, x + zRel * sinA);
      pos.setZ(i, zRel * cosA);

      if (norm) {
        const nx = norm.getX(i);
        const nz = norm.getZ(i);
        norm.setX(i, nx * cosA + nz * sinA);
        norm.setZ(i, -nx * sinA + nz * cosA);
      }
    }
    pos.needsUpdate = true;
    if (norm) norm.needsUpdate = true;
    obj.geometry.computeBoundingBox();
    obj.geometry.computeBoundingSphere();
  });
}

/**
 * 加载期一次性物理切开斗鱼封闭网格的嘴缝粘连三角形，并向咽喉深处构建水密立体口腔内袋：
 * - 拆除前端把上鼻尖 (p≈0.8%) 与前翘下唇尖 (p≈0.0%) 直接粘连在一起的 22 个跨缝三角形，彻底消除张嘴粘连拉丝
 * - 将切口闭合边界环分别连向静止上颚喉点与随动下颚舌根点，保持网格 100% 严格水密无破洞
 * - 烘焙精确顶点级下唇旋转权重 aJawWeight 与口腔内袋深度属性 aMouthInner
 */
function carveBettaMouthPocket(root, headX, tailX) {
  const len = Math.max(headX - tailX, 0.001);
  const smooth = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry?.index || !obj.geometry?.attributes?.position) return;
    const geo = obj.geometry;
    const pos = geo.attributes.position;
    const vCount = pos.count;
    const idxAttr = geo.index;

    const isLowerLip = (v) => {
      const x = pos.getX(v);
      const y = pos.getY(v);
      const p = (headX - x) / len;
      if (p > 0.024 || y < -0.034) return false;
      const cleftY = p <= 0.011 ? 0.0155 : (0.0155 - 0.83 * (p - 0.011));
      return y < cleftY;
    };

    const removed = [];
    const keptIndices = [];
    const directedEdges = new Set();

    for (let k = 0; k < idxAttr.count; k += 3) {
      const a = idxAttr.getX(k);
      const b = idxAttr.getX(k + 1);
      const c = idxAttr.getX(k + 2);
      const ya = pos.getY(a), yb = pos.getY(b), yc = pos.getY(c);
      const pa = (headX - pos.getX(a)) / len;
      const pb = (headX - pos.getX(b)) / len;
      const pc = (headX - pos.getX(c)) / len;
      const la = isLowerLip(a), lb = isLowerLip(b), lc = isLowerLip(c);

      if (Math.max(pa, pb, pc) <= 0.025 && Math.min(ya, yb, yc) >= 0.002 && (la || lb || lc) && !(la && lb && lc)) {
        removed.push([a, b, c]);
        directedEdges.add(`${a}_${b}`);
        directedEdges.add(`${b}_${c}`);
        directedEdges.add(`${c}_${a}`);
      } else {
        keptIndices.push(a, b, c);
      }
    }

    if (removed.length === 0) return;

    // 扩充全部既有顶点属性，在末尾追加 2 个咽喉内壁顶点（idxU = 上颚喉点，idxL = 下颚舌根点）
    const idxU = vCount;
    const idxL = vCount + 1;
    const newCount = vCount + 2;

    for (const [name, attr] of Object.entries(geo.attributes)) {
      const itemSize = attr.itemSize;
      const ArrType = attr.array.constructor;
      const nextArr = new ArrType(newCount * itemSize);
      nextArr.set(attr.array);
      if (name === 'position') {
        // 上颚静止咽喉点与下颚随动舌根点（靠近旋转关节，确保喉底无缝交汇）
        const throatX = headX - len * 0.024;
        nextArr[idxU * 3] = throatX;
        nextArr[idxU * 3 + 1] = 0.0062;
        nextArr[idxU * 3 + 2] = 0.0;
        nextArr[idxL * 3] = throatX;
        nextArr[idxL * 3 + 1] = 0.0032;
        nextArr[idxL * 3 + 2] = 0.0;
      } else if (name === 'normal') {
        nextArr[idxU * 3] = 0.6; nextArr[idxU * 3 + 1] = -0.8; nextArr[idxU * 3 + 2] = 0.0;
        nextArr[idxL * 3] = 0.6; nextArr[idxL * 3 + 1] = 0.8; nextArr[idxL * 3 + 2] = 0.0;
      } else if (name === 'uv') {
        // 取移除三角形第 1 个顶点的合法 UV 兜底
        const refV = removed[0][0];
        for (const dst of [idxU, idxL]) {
          nextArr[dst * 2] = attr.getX(refV);
          nextArr[dst * 2 + 1] = attr.getY(refV);
        }
      }
      geo.setAttribute(name, new THREE.BufferAttribute(nextArr, itemSize, attr.normalized));
    }

    // 预计算精确下唇旋转权重 aJawWeight 与口腔内袋深度属性 aMouthInner
    const jawWeights = new Float32Array(newCount);
    const mouthInner = new Float32Array(newCount);
    const newPos = geo.attributes.position;
    for (let v = 0; v < vCount; v++) {
      if (!isLowerLip(v)) continue;
      const p = (headX - newPos.getX(v)) / len;
      const y = newPos.getY(v);
      const backFade = 1.0 - smooth(0.020, 0.024, p);
      const chinFade = smooth(-0.034, -0.018, y);
      jawWeights[v] = backFade * chinFade;
    }
    jawWeights[idxU] = 0.0;
    jawWeights[idxL] = 1.0;
    mouthInner[idxU] = 1.0;
    mouthInner[idxL] = 1.0;

    geo.setAttribute('aJawWeight', new THREE.BufferAttribute(jawWeights, 1));
    geo.setAttribute('aMouthInner', new THREE.BufferAttribute(mouthInner, 1));

    // 沿切口有向闭合边界环向咽喉深处缝合水密上颚顶壁、下舌面底壁与嘴角颊壁
    for (const [a, b, c] of removed) {
      for (const [u, v] of [[a, b], [b, c], [c, a]]) {
        if (directedEdges.has(`${v}_${u}`)) continue;
        const lu = isLowerLip(u);
        const lv = isLowerLip(v);
        if (!lu && !lv) {
          keptIndices.push(u, v, idxU);
        } else if (lu && lv) {
          keptIndices.push(u, v, idxL);
        } else if (!lu && lv) {
          keptIndices.push(u, v, idxL);
          keptIndices.push(u, idxL, idxU);
        } else {
          keptIndices.push(u, v, idxU);
          keptIndices.push(u, idxU, idxL);
        }
      }
    }

    geo.setIndex(new THREE.Uint32BufferAttribute(keptIndices, 1));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  });
}

/**
 * 3D 写实鱼类工厂（纯 .glb 写实模型按需加载与缓存）
 */
export class FishFactory {
  constructor() {
    this.glbCache = new Map();
    this.loadingPromises = new Map();
    this.gltfLoader = new GLTFLoader();
    this.bettaPalette = 'royalBlue';
  }

  isModelLoaded(speciesId) {
    return this.glbCache.has(speciesId);
  }

  isModelLoading(speciesId) {
    return this.loadingPromises.has(speciesId);
  }

  setBettaPalette(paletteId) {
    if (BETTA_PALETTES[paletteId]) {
      this.bettaPalette = paletteId;
    }
  }

  /**
   * 按需懒加载指定鱼种的写实 .glb 模型（已缓存或加载中自动去重）
   * @param {string[]} speciesIds
   * @param {Function|{onStart?:Function, onLoaded?:Function, onError?:Function}} callbacks
   */
  async loadSpeciesModels(speciesIds, callbacks) {
    const onStart = typeof callbacks === 'object' ? callbacks?.onStart : null;
    const onLoaded = typeof callbacks === 'function' ? callbacks : callbacks?.onLoaded;
    const onError = typeof callbacks === 'object' ? callbacks?.onError : null;

    const ids = Array.isArray(speciesIds) ? speciesIds : Object.keys(FISH_SPECIES);
    const tasks = ids
      .map((id) => FISH_SPECIES[id])
      .filter((s) => Boolean(s?.glbUrl))
      .map((spec) => {
        if (this.glbCache.has(spec.id)) return Promise.resolve();
        if (this.loadingPromises.has(spec.id)) return this.loadingPromises.get(spec.id);

        onStart?.(spec.id);
        const job = (async () => {
          try {
            const gltf = await this.gltfLoader.loadAsync(spec.glbUrl);
            const root = gltf.scene;
            root.updateMatrixWorld(true);

            // 若模型原始朝向偏离 +X 轴，先绕 Y 轴校正后再计算包围盒与重心偏移
            if (spec.glbRotateY) {
              root.traverse((obj) => {
                if (obj.isMesh && obj.geometry) {
                  obj.geometry.rotateY(spec.glbRotateY);
                }
              });
              root.updateMatrixWorld(true);
            }

            // 若模型自身带有静态 C 形弯曲，加载期一次性拉直脊柱至 Z = 0 直线
            if (spec.glbStraighten) {
              straightenFishMeshRoot(root);
              root.updateMatrixWorld(true);
            }

            // 将旋转原点放在鱼的前胸重心（斗鱼 28%，水滴鱼 34%，其余 30%），避免转弯时鱼尾反向横甩
            const box = new THREE.Box3().setFromObject(root);
            const center = box.getCenter(new THREE.Vector3());
            const size = box.getSize(new THREE.Vector3());
            const pivotRatio = spec.id === 'betta' ? 0.28 : (spec.id === 'blobfish' ? 0.34 : 0.30);
            const pivotOriginX = box.max.x - size.x * pivotRatio;

            // 若已执行脊柱拉直，鱼体中心线已精确归零到 Z=0，不再用易受鳍梢极值偏移的 box.center.z 破坏左右对称
            const offsetZ = spec.glbStraighten ? 0 : -center.z;
            root.traverse((obj) => {
              if (obj.isMesh && obj.geometry) {
                obj.geometry.translate(-pivotOriginX, -center.y, offsetZ);
              }
            });

            const boundsInfo = {
              headX: box.max.x - pivotOriginX,
              tailX: box.min.x - pivotOriginX,
              halfHeight: size.y * 0.5,
            };

            // 物理切开斗鱼封闭嘴缝的 22 个粘连三角形并构建水密口腔内袋，彻底根除张嘴粘连拉丝
            if (spec.id === 'betta') {
              carveBettaMouthPocket(root, boundsInfo.headX, boundsInfo.tailX);
            }

            this.glbCache.set(spec.id, { scene: root, boundsInfo });
            onLoaded?.(spec.id);
          } catch (err) {
            console.warn(`[FishFactory] 加载 ${spec.glbUrl} 失败:`, err);
            onError?.(spec.id, err);
          } finally {
            this.loadingPromises.delete(spec.id);
          }
        })();

        this.loadingPromises.set(spec.id, job);
        return job;
      });

    await Promise.all(tasks);
  }

  /**
   * 兼容旧入口：全量预加载所有鱼种模型
   */
  async preloadModels(onSpeciesReady) {
    return this.loadSpeciesModels(Object.keys(FISH_SPECIES), onSpeciesReady);
  }

  /**
   * 创建一条带独立游动着色器 Uniform 的 3D 鱼实例（若已加载写实 .glb 则优先使用）
   */
  createFish(speciesId, scaleJitter = 1.0) {
    const spec = FISH_SPECIES[speciesId] || FISH_SPECIES.neonTetra;
    const paletteInfo = BETTA_PALETTES[this.bettaPalette] || BETTA_PALETTES.royalBlue;

    const swimUniforms = {
      uSwimPhase: { value: Math.random() * Math.PI * 2 },
      uSwimAmp: { value: 0.24 },
      uTurnBend: { value: 0.0 },
      uTurnLag: { value: 0.0 },
      uMouthOpen: { value: 0.0 },
      uSpeed: { value: 0.0 },
      uTime: { value: 0.0 },
      uBettaPalette: { value: paletteInfo.index },
    };

    // 优先使用已预加载完成的真实写实 .glb 鱼模型
    if (this.glbCache.has(spec.id)) {
      const { scene: template, boundsInfo } = this.glbCache.get(spec.id);
      const clone = template.clone(true);
      const clonedMaterials = [];

      clone.traverse((obj) => {
        if (!obj.isMesh) return;
        const srcMats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const nextMats = srcMats.map((m) => {
          const mat = m.clone();
          if (spec.id === 'betta') {
            // 半月斗鱼在着色器中执行物理级品种反照率重映射，压低金属度与环境白光叠加
            if ('metalness' in mat && typeof mat.metalness === 'number') {
              mat.metalness = Math.min(mat.metalness, 0.16);
            }
            if ('roughness' in mat && typeof mat.roughness === 'number') {
              mat.roughness = Math.min(mat.roughness, 0.68);
            }
            if ('envMapIntensity' in mat) {
              mat.envMapIntensity = 0.35;
            }
            injectGlbBettaShader(mat, swimUniforms, boundsInfo);
          } else if (spec.id === 'blobfish') {
            // 水滴鱼压实偏亮的粉肉反照率，保留深海胶质皮肤湿润质感，避免强光 ACES 泛白
            if ('metalness' in mat && typeof mat.metalness === 'number') {
              mat.metalness = Math.min(mat.metalness, 0.08);
            }
            if ('roughness' in mat && typeof mat.roughness === 'number') {
              mat.roughness = Math.min(Math.max(mat.roughness, 0.42), 0.62);
            }
            if ('envMapIntensity' in mat) {
              mat.envMapIntensity = 0.40;
            }
            if (mat.color && typeof mat.color.multiplyScalar === 'function') {
              mat.color.multiplyScalar(0.68);
            }
            injectGlbBlobfishShader(mat, swimUniforms, boundsInfo);
          } else if (spec.id === 'angelfish') {
            // 黄金神仙鱼专属高帆圆盘慈鲷着色器 + 温润金鳞光泽
            if ('metalness' in mat && typeof mat.metalness === 'number') {
              mat.metalness = Math.min(mat.metalness, 0.28);
            }
            if ('roughness' in mat && typeof mat.roughness === 'number') {
              mat.roughness = Math.min(mat.roughness, 0.58);
            }
            if ('envMapIntensity' in mat) {
              mat.envMapIntensity = 1.05;
            }
            if (mat.color && typeof mat.color.multiplyScalar === 'function') {
              mat.color.multiplyScalar(1.08);
            }
            injectGlbAngelfishShader(mat, swimUniforms, boundsInfo);
          } else {
            // 适度提亮灯鱼 .glb 写实模型，保留鲜明色彩层次与水下通透质感
            if ('metalness' in mat && typeof mat.metalness === 'number') {
              mat.metalness = Math.min(mat.metalness, 0.35);
            }
            if ('roughness' in mat && typeof mat.roughness === 'number') {
              mat.roughness = Math.min(mat.roughness, 0.60);
            }
            if ('envMapIntensity' in mat) {
              mat.envMapIntensity = 1.2;
            }
            if (mat.color && typeof mat.color.multiplyScalar === 'function') {
              mat.color.multiplyScalar(1.14);
            }
            injectGlbTetraShader(mat, swimUniforms, boundsInfo, spec.id);
          }
          clonedMaterials.push(mat);
          return mat;
        });
        obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
      });

      const finalScale = (spec.glbScale || spec.baseScale) * scaleJitter;
      clone.scale.setScalar(finalScale);

      return {
        speciesId: spec.id,
        isGlb: true,
        mesh: clone,
        leftPec: null,
        rightPec: null,
        swimUniforms,
        materials: clonedMaterials,
        extraGeos: [],
      };
    }

    return null;
  }

  dispose() {
    for (const { scene } of this.glbCache.values()) {
      scene.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          m?.map?.dispose();
          m?.normalMap?.dispose();
          m?.roughnessMap?.dispose();
          m?.metalnessMap?.dispose();
          m?.emissiveMap?.dispose();
          m?.dispose();
        }
      });
    }
    this.glbCache.clear();
  }
}

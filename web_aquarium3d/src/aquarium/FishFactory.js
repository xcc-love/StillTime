import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * 3 种可勾选加入鱼缸的写实 3D 鱼类目录
 */
export const FISH_SPECIES = {
  betta: {
    id: 'betta',
    name: '半月斗鱼',
    desc: '写实 3D 模型 · 蓝绿发光薄纱大尾鳍',
    baseScale: 1.08,
    glbScale: 2.35,
    glbUrl: './models/Halfmoon_Betta_Fish.glb',
    solitary: true,
    defaultCount: { low: 1, medium: 1, high: 2 },
  },
  neonTetra: {
    id: 'neonTetra',
    name: '红绿灯鱼',
    desc: '写实 3D 模型 · 金属青蓝霓虹带与鲜红尾',
    baseScale: 0.52,
    glbScale: 0.98,
    glbUrl: './models/Neon_Tetra.glb',
    solitary: false,
    defaultCount: { low: 2, medium: 4, high: 6 },
  },
  emberTetra: {
    id: 'emberTetra',
    name: '火焰灯鱼',
    desc: '写实 3D 模型 · 琥珀橙红通透体色',
    baseScale: 0.46,
    glbScale: 0.90,
    glbUrl: './models/Ember_Tetra.glb',
    solitary: false,
    defaultCount: { low: 2, medium: 3, high: 5 },
  },
};

/**
 * 构造流线型解剖学 3D 鱼体网格
 * 坐标系约定：鱼头朝 +X，鱼尾朝 -X，鱼背朝 +Y，鱼腹朝 -Y，侧面宽沿 Z 轴
 */
function buildAnatomicalBodyGeometry({
  length = 1.15,
  maxHeight = 0.34,
  maxWidth = 0.16,
  bellyBias = -0.02,
  segmentsX = 28,
  segmentsR = 20,
}) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segmentsX; i++) {
    // u = 0 为嘴尖 (+X)，u = 1 为尾柄末端 (-X)
    const u = i / segmentsX;
    const x = (0.5 - u) * length;

    // 真实鱼体侧视轮廓：吻部圆润张开，前 32% 处最丰满，随后流线收细至纤细尾柄
    let hProfile;
    if (u < 0.32) {
      hProfile = Math.pow(Math.sin((u / 0.32) * (Math.PI / 2)), 0.72);
    } else {
      const t = (u - 0.32) / 0.68;
      hProfile = Math.pow(Math.cos(t * (Math.PI / 2)), 1.28) * 0.88 + 0.12 * (1 - t);
    }
    // 嘴尖闭合成一点
    if (i === 0) hProfile = 0.015;
    if (i === segmentsX) hProfile = 0.08;

    // 鱼体横截面厚度轮廓（俯视：鳃部最宽，向尾柄收窄）
    let wProfile;
    if (u < 0.28) {
      wProfile = Math.pow(Math.sin((u / 0.28) * (Math.PI / 2)), 0.78);
    } else {
      const t = (u - 0.28) / 0.72;
      wProfile = Math.pow(1 - t, 1.35) * 0.92 + 0.08;
    }
    if (i === 0) wProfile = 0.015;

    const halfH = maxHeight * 0.5 * hProfile;
    const halfW = maxWidth * 0.5 * wProfile;
    const yCenter = bellyBias * Math.sin(u * Math.PI);

    for (let j = 0; j <= segmentsR; j++) {
      const v = j / segmentsR;
      const theta = v * Math.PI * 2;
      // 背部略尖、腹部略圆润的真实鱼体截面
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const y = yCenter + cosT * halfH;
      const pinch = cosT > 0 ? 0.88 : 1.0;
      const z = sinT * halfW * pinch;

      positions.push(x, y, z);
      // UV 映射：U 从鱼头(0)到鱼尾(1)，V 从鱼背(0)到鱼腹(1)（左右对称映射）
      const vSym = Math.abs(v - 0.5) * 2.0; // 0=背, 1=腹（实际 cos(0)=+1背, cos(pi)=-1腹）
      const vBody = 0.5 - cosT * 0.5;
      uvs.push(u, 1.0 - vBody);
      void vSym;
    }
  }

  const ring = segmentsR + 1;
  for (let i = 0; i < segmentsX; i++) {
    for (let j = 0; j < segmentsR; j++) {
      const a = i * ring + j;
      const b = (i + 1) * ring + j;
      const c = (i + 1) * ring + (j + 1);
      const d = i * ring + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 构造高细分半月扇形尾鳍（供半月斗鱼丝绸波浪飘动使用）
 */
function buildBettaFanTailGeometry() {
  const radialSegs = 22;
  const arcSegs = 26;
  const positions = [];
  const uvs = [];
  const indices = [];

  const innerR = 0.06;
  const outerR = 0.92;
  const rootX = -0.48;

  for (let r = 0; r <= radialSegs; r++) {
    const u = r / radialSegs; // 0=尾柄根部, 1=飘逸外缘
    const radius = innerR + (outerR - innerR) * u;
    for (let a = 0; a <= arcSegs; a++) {
      const v = a / arcSegs;
      // 172° 展开的饱满半月扇形，边缘微带自然波浪褶皱
      const angle = (v - 0.5) * Math.PI * 0.96;
      const ruffle = Math.sin(v * Math.PI * 10) * 0.032 * u * u;
      const x = rootX - Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius * 0.96;
      const z = ruffle;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const cols = arcSegs + 1;
  for (let r = 0; r < radialSegs; r++) {
    for (let a = 0; a < arcSegs; a++) {
      const p0 = r * cols + a;
      const p1 = (r + 1) * cols + a;
      const p2 = (r + 1) * cols + (a + 1);
      const p3 = r * cols + (a + 1);
      indices.push(p0, p1, p3);
      indices.push(p1, p2, p3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 构造剪刀状分叉尾鳍（红绿灯鱼 / 火焰灯鱼 / 珍珠银鱼）
 */
function buildForkedTailGeometry(length = 0.42, spread = 0.34) {
  const segX = 10;
  const segY = 12;
  const positions = [];
  const uvs = [];
  const indices = [];
  const rootX = -0.52;

  for (let i = 0; i <= segX; i++) {
    const u = i / segX;
    for (let j = 0; j <= segY; j++) {
      const v = j / segY; // 0=下叶, 0.5=中间凹口, 1=上叶
      const centered = (v - 0.5) * 2.0; // -1..1
      // 中间向内凹陷形成真实分叉燕尾
      const notch = 1.0 - 0.42 * Math.exp(-centered * centered * 6.0);
      const x = rootX - u * length * notch;
      const halfSpan = 0.045 + u * spread;
      const y = centered * halfSpan;
      positions.push(x, y, 0);
      uvs.push(u, v);
    }
  }

  const cols = segY + 1;
  for (let i = 0; i < segX; i++) {
    for (let j = 0; j < segY; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 构造任意轮廓的高细分鳍片（背鳍 / 臀鳍 / 胸鳍）
 */
function buildCustomFinGeometry(points, subX = 10, subY = 8) {
  // points: [x0,y0, x1,y1, x2,y2, x3,y3] 四角双线性插值（0=前根, 1=后根, 2=后梢, 3=前梢）
  const [x0, y0, x1, y1, x2, y2, x3, y3] = points;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= subX; i++) {
    const u = i / subX;
    for (let j = 0; j <= subY; j++) {
      const v = j / subY; // 0=贴身根部, 1=自由外缘
      const bx = x0 + (x1 - x0) * u;
      const by = y0 + (y1 - y0) * u;
      const tx = x3 + (x2 - x3) * u;
      const ty = y3 + (y2 - y3) * u;
      // 柔和圆弧外缘
      const arch = Math.sin(u * Math.PI) * 0.04 * v;
      const x = bx + (tx - bx) * v;
      const y = by + (ty - by) * v + (ty >= by ? arch : -arch);
      const z = Math.sin(u * Math.PI * 5) * 0.012 * v * v;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const cols = subY + 1;
  for (let i = 0; i < subX; i++) {
    for (let j = 0; j < subY; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 程序化绘制精细鳞片凹凸贴图（Bump Map）
 */
function createScaleBumpTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 256);

  const r = 10;
  for (let row = 0; row < 28; row++) {
    for (let col = 0; col < 38; col++) {
      const cx = col * 14 + (row % 2) * 7;
      const cy = row * 10;
      const grad = ctx.createRadialGradient(cx - 2, cy, 1, cx, cy, r);
      grad.addColorStop(0, '#c8c8c8');
      grad.addColorStop(0.75, '#909090');
      grad.addColorStop(1, '#585858');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 为每种鱼绘制写实 PBR 颜色贴图 + 自发光贴图 + 鳍片放射条纹贴图
 */
function createSpeciesTextures(speciesId) {
  const bodyCanvas = document.createElement('canvas');
  bodyCanvas.width = 512;
  bodyCanvas.height = 256;
  const bCtx = bodyCanvas.getContext('2d');

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = 512;
  emissiveCanvas.height = 256;
  const eCtx = emissiveCanvas.getContext('2d');
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 256);

  const finCanvas = document.createElement('canvas');
  finCanvas.width = 512;
  finCanvas.height = 512;
  const fCtx = finCanvas.getContext('2d');

  if (speciesId === 'betta') {
    // 图 1：珍珠白/淡暖肉粉身体，向尾柄柔和过渡青绿微光
    const bg = bCtx.createLinearGradient(0, 0, 512, 0);
    bg.addColorStop(0, '#f3dfd6');
    bg.addColorStop(0.42, '#f5e8de');
    bg.addColorStop(0.74, '#cbece2');
    bg.addColorStop(1, '#7ce0dc');
    bCtx.fillStyle = bg;
    bCtx.fillRect(0, 0, 512, 256);

    // 轻微粉白鱼鳃红晕
    const gill = bCtx.createRadialGradient(105, 145, 6, 105, 145, 42);
    gill.addColorStop(0, 'rgba(235, 140, 148, 0.45)');
    gill.addColorStop(1, 'rgba(235, 140, 148, 0)');
    bCtx.fillStyle = gill;
    bCtx.fillRect(50, 90, 120, 120);

    // 身体尾段微弱自发光
    const eg = eCtx.createLinearGradient(220, 0, 512, 0);
    eg.addColorStop(0, '#000000');
    eg.addColorStop(0.55, '#193538');
    eg.addColorStop(1, '#2f828a');
    eCtx.fillStyle = eg;
    eCtx.fillRect(0, 0, 512, 256);

    // 半月薄纱尾鳍贴图：根部乳黄白 -> 中段梦幻青绿 -> 外缘荧光天蓝 + 细腻放射鳍条
    const fg = fCtx.createLinearGradient(0, 256, 512, 256);
    fg.addColorStop(0, 'rgba(248, 224, 198, 0.94)');
    fg.addColorStop(0.28, 'rgba(155, 240, 212, 0.86)');
    fg.addColorStop(0.68, 'rgba(66, 206, 255, 0.78)');
    fg.addColorStop(0.92, 'rgba(110, 232, 255, 0.62)');
    fg.addColorStop(1, 'rgba(205, 248, 255, 0.08)');
    fCtx.fillStyle = fg;
    fCtx.fillRect(0, 0, 512, 512);

    // 细腻丝绸放射鳍条
    for (let i = 0; i < 68; i++) {
      const y = (i / 67) * 512;
      fCtx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.34)' : 'rgba(20,115,155,0.18)';
      fCtx.lineWidth = i % 3 === 0 ? 2.2 : 1.4;
      fCtx.beginPath();
      fCtx.moveTo(0, y);
      fCtx.bezierCurveTo(180, y + Math.sin(i) * 4, 340, y - Math.cos(i) * 5, 512, y);
      fCtx.stroke();
    }
  } else if (speciesId === 'neonTetra') {
    // 图 3：极度写实的红绿灯鱼（顶部橄榄银鳞 + 耀眼电光青蓝霓虹带 + 后下半身鲜红宝石色 + 银白腹）
    const topGrad = bCtx.createLinearGradient(0, 0, 0, 256);
    topGrad.addColorStop(0, '#3a4f59');
    topGrad.addColorStop(0.22, '#8faab3');
    topGrad.addColorStop(0.45, '#d5e6eb');
    topGrad.addColorStop(1, '#eef5f7');
    bCtx.fillStyle = topGrad;
    bCtx.fillRect(0, 0, 512, 256);

    // 背部银色闪鳞斑点
    for (let i = 0; i < 240; i++) {
      const sx = 60 + Math.random() * 380;
      const sy = 12 + Math.random() * 68;
      bCtx.fillStyle = Math.random() > 0.4 ? 'rgba(220,240,248,0.55)' : 'rgba(40,65,75,0.45)';
      bCtx.beginPath();
      bCtx.arc(sx, sy, 2.2 + Math.random() * 2.5, 0, Math.PI * 2);
      bCtx.fill();
    }

    // 标志性电光青蓝霓虹纵带（从眼眶后贯通至尾柄）
    const neonGrad = bCtx.createLinearGradient(35, 0, 490, 0);
    neonGrad.addColorStop(0, '#5df4ff');
    neonGrad.addColorStop(0.55, '#00d8ff');
    neonGrad.addColorStop(1, '#12a4ff');
    bCtx.fillStyle = neonGrad;
    bCtx.beginPath();
    bCtx.moveTo(28, 108);
    bCtx.quadraticCurveTo(220, 74, 495, 104);
    bCtx.lineTo(495, 134);
    bCtx.quadraticCurveTo(220, 114, 34, 132);
    bCtx.closePath();
    bCtx.fill();

    // 后下半身鲜艳红宝石红带（延伸至尾柄）
    const redGrad = bCtx.createLinearGradient(165, 128, 512, 160);
    redGrad.addColorStop(0, 'rgba(255, 42, 32, 0)');
    redGrad.addColorStop(0.18, '#ff2620');
    redGrad.addColorStop(0.7, '#ff1212');
    redGrad.addColorStop(1, '#e60e14');
    bCtx.fillStyle = redGrad;
    bCtx.beginPath();
    bCtx.moveTo(165, 132);
    bCtx.quadraticCurveTo(320, 118, 512, 112);
    bCtx.lineTo(512, 232);
    bCtx.quadraticCurveTo(320, 224, 185, 195);
    bCtx.closePath();
    bCtx.fill();

    // 霓虹带与红尾自发光贴图（暗黑背景下自带电光质感）
    eCtx.fillStyle = '#009ec2';
    eCtx.beginPath();
    eCtx.moveTo(28, 108);
    eCtx.quadraticCurveTo(220, 76, 495, 104);
    eCtx.lineTo(495, 132);
    eCtx.quadraticCurveTo(220, 114, 34, 130);
    eCtx.closePath();
    eCtx.fill();

    eCtx.fillStyle = '#9e1010';
    eCtx.beginPath();
    eCtx.moveTo(200, 132);
    eCtx.quadraticCurveTo(340, 120, 512, 114);
    eCtx.lineTo(512, 225);
    eCtx.quadraticCurveTo(340, 215, 215, 185);
    eCtx.closePath();
    eCtx.fill();

    // 半透明带红根的燕尾鳍
    const fg = fCtx.createLinearGradient(0, 256, 512, 256);
    fg.addColorStop(0, 'rgba(255, 36, 30, 0.82)');
    fg.addColorStop(0.32, 'rgba(235, 165, 165, 0.42)');
    fg.addColorStop(0.75, 'rgba(205, 225, 235, 0.25)');
    fg.addColorStop(1, 'rgba(205, 225, 235, 0.04)');
    fCtx.fillStyle = fg;
    fCtx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 36; i++) {
      const y = (i / 35) * 512;
      fCtx.strokeStyle = 'rgba(255,255,255,0.22)';
      fCtx.lineWidth = 1.6;
      fCtx.beginPath();
      fCtx.moveTo(0, y);
      fCtx.lineTo(512, y);
      fCtx.stroke();
    }
  } else if (speciesId === 'emberTetra') {
    // 火焰灯鱼：琥珀橙红通透感
    const bg = bCtx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#c43e10');
    bg.addColorStop(0.4, '#ff6d1f');
    bg.addColorStop(0.72, '#ff9c42');
    bg.addColorStop(1, '#ffd9a6');
    bCtx.fillStyle = bg;
    bCtx.fillRect(0, 0, 512, 256);

    eCtx.fillStyle = '#5e2208';
    eCtx.fillRect(0, 40, 512, 160);

    const fg = fCtx.createLinearGradient(0, 256, 512, 256);
    fg.addColorStop(0, 'rgba(255, 118, 36, 0.82)');
    fg.addColorStop(0.6, 'rgba(255, 178, 92, 0.42)');
    fg.addColorStop(1, 'rgba(255, 220, 160, 0.08)');
    fCtx.fillStyle = fg;
    fCtx.fillRect(0, 0, 512, 512);
  } else {
    // 珍珠银鱼（红鼻剪刀 / 银灯鱼风）
    const bg = bCtx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#7c949e');
    bg.addColorStop(0.38, '#e3eef2');
    bg.addColorStop(0.72, '#f4f9fb');
    bg.addColorStop(1, '#cfdce2');
    bCtx.fillStyle = bg;
    bCtx.fillRect(0, 0, 512, 256);

    // 吻部淡淡红晕
    const nose = bCtx.createRadialGradient(45, 130, 8, 55, 130, 75);
    nose.addColorStop(0, 'rgba(255, 62, 62, 0.92)');
    nose.addColorStop(1, 'rgba(255, 62, 62, 0)');
    bCtx.fillStyle = nose;
    bCtx.fillRect(0, 40, 140, 180);

    eCtx.fillStyle = '#24333b';
    eCtx.fillRect(40, 60, 440, 130);

    // 标志性黑白条纹透明尾鳍
    const fg = fCtx.createLinearGradient(0, 256, 512, 256);
    fg.addColorStop(0, 'rgba(240, 248, 252, 0.72)');
    fg.addColorStop(0.75, 'rgba(225, 240, 248, 0.35)');
    fg.addColorStop(1, 'rgba(225, 240, 248, 0.06)');
    fCtx.fillStyle = fg;
    fCtx.fillRect(0, 0, 512, 512);
    // 经典三道黑纹
    fCtx.fillStyle = 'rgba(22, 28, 34, 0.78)';
    fCtx.fillRect(40, 232, 420, 48);
    fCtx.fillRect(80, 96, 360, 34);
    fCtx.fillRect(80, 382, 360, 34);
  }

  const bodyTex = new THREE.CanvasTexture(bodyCanvas);
  bodyTex.colorSpace = THREE.SRGBColorSpace;
  const emissiveTex = new THREE.CanvasTexture(emissiveCanvas);
  emissiveTex.colorSpace = THREE.SRGBColorSpace;
  const finTex = new THREE.CanvasTexture(finCanvas);
  finTex.colorSpace = THREE.SRGBColorSpace;

  return { bodyTex, emissiveTex, finTex };
}

/**
 * 为材质注入 GLSL 脊柱相位波浪游动着色器（头部稳定、尾部大幅滞后甩动 + 斗鱼薄纱飘动）
 */
function injectSwimShader(material, swimUniforms, { isSilkyFin = false, fresnelGlow = false } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSwimPhase = swimUniforms.uSwimPhase;
    shader.uniforms.uSwimAmp = swimUniforms.uSwimAmp;
    shader.uniforms.uTurnBend = swimUniforms.uTurnBend;
    shader.uniforms.uTurnLag = swimUniforms.uTurnLag;
    shader.uniforms.uMouthOpen = swimUniforms.uMouthOpen;
    shader.uniforms.uTime = swimUniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uSwimPhase;
         uniform float uSwimAmp;
         uniform float uTurnBend;
         uniform float uTurnLag;
         uniform float uMouthOpen;
         uniform float uTime;
         varying float vFinEdge;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         // 啄食张嘴微动（嘴尖区域）
         float mouthMask = smoothstep(0.36, 0.54, transformed.x);
         if (uMouthOpen > 0.001 && mouthMask > 0.001) {
           float jawDir = transformed.y < 0.0 ? -1.0 : 0.4;
           transformed.y += jawDir * uMouthOpen * 0.045 * mouthMask;
           transformed.x += uMouthOpen * 0.025 * mouthMask;
         }
         // 沿鱼身 X 轴计算 S 型波浪与相位滞后柔性转向弯曲
         float tailProgress = clamp((0.46 - transformed.x) / 1.45, 0.0, 1.4);
         float bendWeight = tailProgress * tailProgress;
         float primaryWave = sin(uSwimPhase - tailProgress * 5.2) * uSwimAmp * bendWeight;
         float effTurn = mix(uTurnBend, uTurnLag, clamp(tailProgress * 0.85, 0.0, 1.0));
         float turnCurve = -effTurn * bendWeight * 0.42;
         ${
           isSilkyFin
             ? `float silkWave = sin(uTime * 2.0 - tailProgress * 4.8 + transformed.y * 4.5) * 0.12 * pow(tailProgress, 1.3);
                float silkWave2 = cos(uTime * 1.4 + transformed.y * 6.0) * 0.05 * tailProgress;
                transformed.z += primaryWave + turnCurve + silkWave + silkWave2;
                vFinEdge = clamp(tailProgress, 0.0, 1.0);`
             : `transformed.z += primaryWave + turnCurve;
                vFinEdge = 0.0;`
         }`
      );

    if (fresnelGlow) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           varying float vFinEdge;`
        )
        .replace(
          '#include <dithering_fragment>',
          `vec3 viewDir = normalize(vViewPosition);
           float fresnel = pow(1.0 - abs(dot(normalize(normal), viewDir)), 2.0);
           gl_FragColor.rgb += vec3(0.18, 0.72, 0.96) * (fresnel * 0.45 + vFinEdge * 0.14);
           #include <dithering_fragment>`
        );
    }
  };
}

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
    shader.uniforms.uHeadX = { value: boundsInfo.headX };
    shader.uniforms.uTailX = { value: boundsInfo.tailX };
    shader.uniforms.uHalfHeight = { value: boundsInfo.halfHeight };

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
         uniform float uHalfHeight;
         varying float vFinMask;
         varying float vMouthCavity;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float len = max(uHeadX - uTailX, 0.001);
         float progress = clamp((uHeadX - transformed.x) / len, 0.0, 1.0);
         float normY = transformed.y / max(uHalfHeight, 0.001);
         float absZ = abs(transformed.z);
         float side = transformed.z >= 0.0 ? 1.0 : -1.0;
         float speedNorm = clamp(uSpeed / 0.65, 0.0, 1.0);

         // 0. 悠闲柔和的真实呼吸周期（约 3.0 秒/次，下嘴唇与鳃盖柔顺协调）
         float breathCycle = uTime * 2.1;
         float breathMouth = pow(0.5 - 0.5 * cos(breathCycle), 1.5);
         float breathGill = pow(0.5 - 0.5 * cos(breathCycle - 1.65), 1.5);

         // 0a. 斗鱼上位口（斜向嘴缝 y_cleft = 0.024 - 0.78 * p）下唇上下开合 + 口腔开口内凹
         float totalMouth = clamp(breathMouth * 0.38 + uMouthOpen * 1.0, 0.0, 1.25);
         float cleftY = 0.024 - 0.78 * progress;
         float signedCleft = transformed.y - cleftY;
         float frontMouthMask = 1.0 - smoothstep(0.022, 0.036, progress);
         float lowerLipSelect = 1.0 - smoothstep(-0.0032, 0.0012, signedCleft);
         float chinBottomFade = smoothstep(-0.044, -0.022, transformed.y);
         float lowerLipMask = frontMouthMask * lowerLipSelect * chinBottomFade;

         float seamBand = (1.0 - smoothstep(0.0, 0.0042, abs(signedCleft))) *
                          smoothstep(0.003, 0.008, progress) *
                          (1.0 - smoothstep(0.022, 0.030, progress));
         vMouthCavity = seamBand * clamp(totalMouth * 0.95, 0.0, 1.0);

         if (totalMouth > 0.001 && lowerLipMask > 0.001) {
           float hingeX = uHeadX - len * 0.028;
           float hingeY = 0.002;
           float dxM = transformed.x - hingeX;
           float dyM = transformed.y - hingeY;
           float openAngle = -totalMouth * 0.42 * lowerLipMask;
           float cm = cos(openAngle);
           float sm = sin(openAngle);
           transformed.x = hingeX + dxM * cm - dyM * sm;
           transformed.y = hingeY + dxM * sm + dyM * cm - totalMouth * 0.007 * lowerLipMask;
         }
         if (vMouthCavity > 0.01) {
           transformed.z *= (1.0 - 0.36 * vMouthCavity);
           transformed.x -= 0.005 * vMouthCavity;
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

         // 4. 半月大尾鳍扇面的垂直错相立体丝绸 S 涟漪（让尾鳍上下扇叶之间也呈现灵动薄纱起伏）
         float tailFanMask = smoothstep(0.52, 0.92, progress);
         vFinMask = clamp(max(tailFanMask, max(dorsalDist * dorsalSpan, lowerDist * lowerSpan)), 0.0, 1.0);

         float fanSilkPhase = uSwimPhase * 0.90 - progress * 6.8 + normY * 3.8;
         float fanSilkAmp = (0.038 + 0.024 * speedNorm) * tailFanMask;
         float fanSilkZ = sin(fanSilkPhase) * fanSilkAmp + cos(uTime * 1.8 - normY * 5.0) * 0.016 * tailFanMask;
         float fanSilkY = cos(fanSilkPhase * 0.85) * 0.018 * tailFanMask;

         float xPre = transformed.x + lowerSweepX;
         float finExtraZ = dorsalWaveZ + lowerWaveZ + fanSilkZ;
         // 上下鱼鳍横向摇曳时梢部轻微弧长内收，保持鳍条长度恒定自然
         float finVerticalShrink = 0.35 * (dorsalWaveZ * dorsalWaveZ - lowerWaveZ * lowerWaveZ);
         transformed.y += dorsalWaveY + lowerWaveY + fanSilkY - finVerticalShrink;
         float zOffset = transformed.z + finExtraZ;

         // 5. 8 步微元等弧长柔性脊柱积分（8-Step Inextensible Flexible Spine Integration）：
         // 从鳃盖后方（pStart = 0.16）起，同时积分“双阶滞后转向曲率”与“1 波长连续 S 型游动摆尾切线角”：
         // - 转弯时整条鱼腰与大尾鳍柔韧弯出饱满流线弧度，入弯/出弯因 uTurnLag 滞后自动形成活鱼 S 型甩尾过渡；
         // - 游动、静止悬停、转弯全程保持绵延丝滑的 S 型尾鳍推进波；
         // - 每步微元满足 cos^2 + sin^2 === 1，截面严格正交于切线，数学上 100% 零拉伸、零剪切！
         float pStart = 0.16;
         float pivotX = uHeadX - len * pStart;
         float spineFlexLen = max(len * (1.0 - pStart), 0.1);
         if (xPre < pivotX) {
           float sTotal = pivotX - xPre;
           float ds = sTotal * 0.125; // sTotal / 8.0
           float curX = pivotX;
           float curZ = 0.0;
           for (int i = 0; i < 8; i++) {
             float sMid = (float(i) + 0.5) * ds;
             float u = clamp(sMid / spineFlexLen, 0.0, 1.05);
             float effTurn = mix(uTurnBend, uTurnLag, smoothstep(0.22, 0.85, u));
             float thTurn = -effTurn * 0.92 * pow(u, 1.15);
             float thSwim = uSwimAmp * pow(u, 1.20) * sin(uSwimPhase - 6.2 * u);
             float th = clamp(thTurn + thSwim, -1.35, 1.35);
             curX -= cos(th) * ds;
             curZ += sin(th) * ds;
           }
           float uEnd = clamp(sTotal / spineFlexLen, 0.0, 1.05);
           float effTurnEnd = mix(uTurnBend, uTurnLag, smoothstep(0.22, 0.85, uEnd));
           float endTheta = clamp(
             -effTurnEnd * 0.92 * pow(uEnd, 1.15) + uSwimAmp * pow(uEnd, 1.20) * sin(uSwimPhase - 6.2 * uEnd),
             -1.35,
             1.35
           );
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
         varying float vFinMask;
         varying float vMouthCavity;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 viewDir = normalize(vViewPosition);
         float fresnel = pow(1.0 - abs(dot(normalize(normal), viewDir)), 2.2);
         gl_FragColor.rgb += vec3(0.14, 0.62, 0.88) * (fresnel * 0.28 * vFinMask + vFinMask * 0.05);
         // 张嘴时在上下唇裂开处渲染深色口腔内腔阴影，闭合时完全恢复原贴图
         if (vMouthCavity > 0.01) {
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.07, 0.035, 0.04), clamp(vMouthCavity * 0.92, 0.0, 0.92));
         }
         #include <dithering_fragment>`
      );
  };
}

/**
 * 为写实 .glb 群游灯鱼（红绿灯鱼 / 火焰灯鱼）注入轻量高效的 4 步等弧长柔性脊柱 S 型游动着色器：
 * - 鱼头与大眼（progress < 0.22）保持稳固，嘴尖支持柔和呼吸与吃食微张
 * - 背鳍（y > 0.115）与臀鳍/腹鳍（y < -0.115）顺流轻柔 S 型摇曳
 * - 4 步微元等弧长积分：转弯柔韧弯身零拉伸，高频轻快 S 型摆尾推进自然灵动
 */
function injectGlbTetraShader(material, swimUniforms, boundsInfo) {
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
         uniform float uTailX;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float len = max(uHeadX - uTailX, 0.001);
         float progress = clamp((uHeadX - transformed.x) / len, 0.0, 1.0);
         float speedNorm = clamp(uSpeed / 1.8, 0.0, 1.0);

         // 1. 嘴尖柔和呼吸与吃食微张合（避开眼睛区域）
         float breath = pow(0.5 - 0.5 * cos(uTime * 3.2), 1.5);
         float totalMouth = clamp(breath * 0.25 + uMouthOpen * 0.9, 0.0, 1.1);
         float mouthMask = (1.0 - smoothstep(0.025, 0.055, progress)) * (1.0 - smoothstep(-0.015, 0.015, transformed.y));
         if (totalMouth > 0.001 && mouthMask > 0.001) {
           transformed.y -= totalMouth * 0.014 * mouthMask;
           transformed.x -= totalMouth * 0.006 * mouthMask;
         }

         // 2. 上下鱼鳍（背鳍 y > 0.115 与臀鳍/腹鳍 y < -0.115）顺流轻柔 S 型摇曳
         float dorsalMask = smoothstep(0.115, 0.25, transformed.y) * smoothstep(0.32, 0.44, progress) * (1.0 - smoothstep(0.68, 0.80, progress));
         float analMask = smoothstep(-0.115, -0.25, transformed.y) * smoothstep(0.28, 0.42, progress) * (1.0 - smoothstep(0.72, 0.84, progress));
         float finExtraZ =
           sin(uSwimPhase * 0.9 - progress * 8.0) * 0.026 * dorsalMask +
           sin(uSwimPhase * 0.9 - progress * 8.2 + 0.8) * 0.028 * analMask;
         float zOffset = transformed.z + finExtraZ;

         // 3. 4 步微元等弧长柔性脊柱积分（兼顾群游高帧率与零拉伸自然弯身 S 型摆尾）
         float pStart = 0.22;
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
             float effTurn = mix(uTurnBend, uTurnLag, smoothstep(0.20, 0.85, u));
             float thTurn = -effTurn * 0.78 * pow(u, 1.15);
             float thSwim = uSwimAmp * pow(u, 1.30) * sin(uSwimPhase - 5.6 * u);
             float th = clamp(thTurn + thSwim, -1.25, 1.25);
             curX -= cos(th) * ds;
             curZ += sin(th) * ds;
           }
           float uEnd = clamp(sTotal / spineFlexLen, 0.0, 1.05);
           float effTurnEnd = mix(uTurnBend, uTurnLag, smoothstep(0.20, 0.85, uEnd));
           float endTheta = clamp(
             -effTurnEnd * 0.78 * pow(uEnd, 1.15) + uSwimAmp * pow(uEnd, 1.30) * sin(uSwimPhase - 5.6 * uEnd),
             -1.25,
             1.25
           );
           transformed.x = curX + zOffset * sin(endTheta);
           transformed.z = curZ + zOffset * cos(endTheta);
         } else {
           transformed.z = zOffset;
         }`
      );
  };
}

/**
 * 3D 写实鱼类工厂（支持真实 .glb 模型预加载 + 程序化模型兜底）
 */
export class FishFactory {
  constructor() {
    this.bumpTex = createScaleBumpTexture();
    this.cache = new Map();
    this.glbCache = new Map();
    this.gltfLoader = new GLTFLoader();
  }

  /**
   * 异步预加载外部写实 .glb 模型（居中归一化包围盒并缓存）
   */
  async preloadModels(onSpeciesReady) {
    const tasks = Object.values(FISH_SPECIES)
      .filter((s) => Boolean(s.glbUrl))
      .map(async (spec) => {
        try {
          const gltf = await this.gltfLoader.loadAsync(spec.glbUrl);
          const root = gltf.scene;
          root.updateMatrixWorld(true);

          // 将旋转原点放在鱼的前胸重心（斗鱼 28%，灯鱼 30%），避免转弯时鱼尾反向横甩
          const box = new THREE.Box3().setFromObject(root);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const pivotRatio = spec.id === 'betta' ? 0.28 : 0.30;
          const pivotOriginX = box.max.x - size.x * pivotRatio;

          root.traverse((obj) => {
            if (obj.isMesh && obj.geometry) {
              obj.geometry.translate(-pivotOriginX, -center.y, -center.z);
            }
          });

          const boundsInfo = {
            headX: box.max.x - pivotOriginX,
            tailX: box.min.x - pivotOriginX,
            halfHeight: size.y * 0.5,
          };

          this.glbCache.set(spec.id, { scene: root, boundsInfo });
          onSpeciesReady?.(spec.id);
        } catch (err) {
          console.warn(`[FishFactory] 加载 ${spec.glbUrl} 失败，已回退程序化模型:`, err);
        }
      });

    await Promise.all(tasks);
  }

  _getSpeciesResources(speciesId) {
    if (this.cache.has(speciesId)) return this.cache.get(speciesId);

    const textures = createSpeciesTextures(speciesId);
    let bodyGeo;
    let tailGeo;
    let dorsalGeo;
    let analGeo;
    let pecGeo;

    if (speciesId === 'betta') {
      bodyGeo = buildAnatomicalBodyGeometry({
        length: 1.08,
        maxHeight: 0.3,
        maxWidth: 0.16,
        bellyBias: -0.01,
      });
      tailGeo = buildBettaFanTailGeometry();
      // 斗鱼宽大飘逸背鳍
      dorsalGeo = buildCustomFinGeometry([0.05, 0.11, -0.44, 0.05, -0.68, 0.56, -0.14, 0.48], 14, 10);
      // 斗鱼修长飘逸臀鳍
      analGeo = buildCustomFinGeometry([0.08, -0.11, -0.45, -0.05, -0.68, -0.54, -0.06, -0.44], 14, 10);
      // 透明胸鳍
      pecGeo = buildCustomFinGeometry([0.16, -0.04, 0.02, -0.06, -0.22, -0.18, -0.06, -0.1], 6, 6);
    } else if (speciesId === 'neonTetra') {
      bodyGeo = buildAnatomicalBodyGeometry({
        length: 1.12,
        maxHeight: 0.34,
        maxWidth: 0.15,
        bellyBias: -0.015,
      });
      tailGeo = buildForkedTailGeometry(0.42, 0.32);
      dorsalGeo = buildCustomFinGeometry([0.04, 0.14, -0.22, 0.1, -0.32, 0.36, -0.08, 0.35], 8, 6);
      analGeo = buildCustomFinGeometry([-0.08, -0.13, -0.36, -0.07, -0.42, -0.24, -0.16, -0.25], 8, 6);
      pecGeo = buildCustomFinGeometry([0.18, -0.05, 0.06, -0.07, -0.14, -0.22, 0.02, -0.15], 6, 6);
    } else if (speciesId === 'emberTetra') {
      bodyGeo = buildAnatomicalBodyGeometry({
        length: 1.02,
        maxHeight: 0.36,
        maxWidth: 0.15,
        bellyBias: -0.02,
      });
      tailGeo = buildForkedTailGeometry(0.36, 0.28);
      dorsalGeo = buildCustomFinGeometry([0.05, 0.15, -0.18, 0.11, -0.26, 0.35, -0.04, 0.34], 8, 6);
      analGeo = buildCustomFinGeometry([-0.05, -0.14, -0.34, -0.08, -0.4, -0.24, -0.12, -0.24], 8, 6);
      pecGeo = buildCustomFinGeometry([0.16, -0.06, 0.04, -0.08, -0.12, -0.2, 0.02, -0.14], 6, 6);
    } else {
      bodyGeo = buildAnatomicalBodyGeometry({
        length: 1.18,
        maxHeight: 0.3,
        maxWidth: 0.14,
        bellyBias: -0.01,
      });
      tailGeo = buildForkedTailGeometry(0.44, 0.32);
      dorsalGeo = buildCustomFinGeometry([0.04, 0.13, -0.2, 0.09, -0.28, 0.32, -0.06, 0.31], 8, 6);
      analGeo = buildCustomFinGeometry([-0.08, -0.11, -0.35, -0.06, -0.4, -0.21, -0.14, -0.21], 8, 6);
      pecGeo = buildCustomFinGeometry([0.18, -0.04, 0.06, -0.06, -0.14, -0.2, 0.02, -0.13], 6, 6);
    }

    const res = { ...textures, bodyGeo, tailGeo, dorsalGeo, analGeo, pecGeo };
    this.cache.set(speciesId, res);
    return res;
  }

  /**
   * 创建一条带独立游动着色器 Uniform 的 3D 鱼实例（若已加载写实 .glb 则优先使用）
   */
  createFish(speciesId, scaleJitter = 1.0) {
    const spec = FISH_SPECIES[speciesId] || FISH_SPECIES.neonTetra;

    const swimUniforms = {
      uSwimPhase: { value: Math.random() * Math.PI * 2 },
      uSwimAmp: { value: 0.24 },
      uTurnBend: { value: 0.0 },
      uTurnLag: { value: 0.0 },
      uMouthOpen: { value: 0.0 },
      uSpeed: { value: 0.0 },
      uTime: { value: 0.0 },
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
            // 半月斗鱼完全保留原始 .glb 材质色彩，降低环境反射叠加以免发白
            if ('envMapIntensity' in mat) {
              mat.envMapIntensity = 0.45;
            }
            injectGlbBettaShader(mat, swimUniforms, boundsInfo);
          } else {
            // 适度提亮灯鱼 .glb 写实模型，保留鲜明色彩层次与水下通透质感
            if ('metalness' in mat && typeof mat.metalness === 'number') {
              mat.metalness = Math.min(mat.metalness, 0.35);
            }
            if ('roughness' in mat && typeof mat.roughness === 'number') {
              mat.roughness = Math.min(mat.roughness, 0.62);
            }
            if ('envMapIntensity' in mat) {
              mat.envMapIntensity = 1.25;
            }
            if (mat.color && typeof mat.color.multiplyScalar === 'function') {
              mat.color.multiplyScalar(1.18);
            }
            injectGlbTetraShader(mat, swimUniforms, boundsInfo);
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

    const res = this._getSpeciesResources(spec.id);

    const isBetta = spec.id === 'betta';

    // 1. 鱼身 PBR 材质
    const bodyMat = new THREE.MeshStandardMaterial({
      map: res.bodyTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: res.emissiveTex,
      emissiveIntensity: spec.id === 'neonTetra' ? 0.95 : (isBetta ? 0.55 : 0.35),
      bumpMap: this.bumpTex,
      bumpScale: isBetta ? 0.008 : 0.016,
      roughness: spec.id === 'neonTetra' ? 0.24 : 0.32,
      metalness: spec.id === 'neonTetra' ? 0.42 : (spec.id === 'silverTip' ? 0.48 : 0.14),
    });
    injectSwimShader(bodyMat, swimUniforms);

    // 2. 鱼鳍半透明材质（斗鱼开启丝绸软体波浪 + 边缘菲涅尔发光）
    const finMat = new THREE.MeshStandardMaterial({
      map: res.finTex,
      emissive: new THREE.Color(isBetta ? 0x3ec8e8 : 0x222222),
      emissiveIntensity: isBetta ? 0.38 : 0.12,
      transparent: true,
      opacity: isBetta ? 0.92 : 0.82,
      roughness: 0.28,
      metalness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    injectSwimShader(finMat, swimUniforms, {
      isSilkyFin: isBetta,
      fresnelGlow: isBetta,
    });

    const group = new THREE.Group();
    const bodyMesh = new THREE.Mesh(res.bodyGeo, bodyMat);
    const tailMesh = new THREE.Mesh(res.tailGeo, finMat);
    const dorsalMesh = new THREE.Mesh(res.dorsalGeo, finMat);
    const analMesh = new THREE.Mesh(res.analGeo, finMat);

    // 左右透明胸鳍（独立挂载以便游动时像划桨一样微摆）
    const pecMat = new THREE.MeshStandardMaterial({
      color: isBetta ? 0xd9f7ff : 0xd8ecf5,
      transparent: true,
      opacity: 0.36,
      roughness: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const leftPec = new THREE.Mesh(res.pecGeo, pecMat);
    leftPec.position.set(0, 0, 0.055);
    leftPec.rotation.y = 0.42;
    const rightPec = new THREE.Mesh(res.pecGeo, pecMat);
    rightPec.position.set(0, 0, -0.055);
    rightPec.rotation.y = -0.42;

    // 3. 立体双层大眼（虹膜金属环 + 深黑瞳孔 + 角膜反光点）
    const eyeRadius = spec.id === 'neonTetra' ? 0.058 : (isBetta ? 0.044 : 0.05);
    const eyeGeo = new THREE.SphereGeometry(eyeRadius, 14, 12);
    const irisColor = spec.id === 'neonTetra' ? 0x3bf0ff : (isBetta ? 0x283440 : 0xdbe9f0);
    const irisMat = new THREE.MeshStandardMaterial({
      color: irisColor,
      emissive: new THREE.Color(spec.id === 'neonTetra' ? 0x1ac8e0 : 0x000000),
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.35,
    });
    const pupilGeo = new THREE.SphereGeometry(eyeRadius * 0.62, 10, 10);
    const pupilMat = new THREE.MeshStandardMaterial({
      color: 0x05070a,
      roughness: 0.05,
      metalness: 0.1,
    });

    const eyeX = isBetta ? 0.37 : 0.38;
    const eyeY = isBetta ? 0.035 : 0.032;
    const eyeZ = isBetta ? 0.048 : 0.046;
    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(eyeX, eyeY, side * eyeZ);
      const iris = new THREE.Mesh(eyeGeo, irisMat);
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(eyeRadius * 0.25, 0, side * eyeRadius * 0.56);
      eyeGroup.add(iris, pupil);
      group.add(eyeGroup);
    }

    group.add(bodyMesh, tailMesh, dorsalMesh, analMesh, leftPec, rightPec);

    const finalScale = spec.baseScale * scaleJitter;
    group.scale.setScalar(finalScale);

    return {
      speciesId: spec.id,
      mesh: group,
      leftPec,
      rightPec,
      swimUniforms,
      materials: [bodyMat, finMat, pecMat, irisMat, pupilMat],
      extraGeos: [eyeGeo, pupilGeo],
    };
  }

  dispose() {
    this.bumpTex.dispose();
    for (const res of this.cache.values()) {
      res.bodyTex.dispose();
      res.emissiveTex.dispose();
      res.finTex.dispose();
      res.bodyGeo.dispose();
      res.tailGeo.dispose();
      res.dorsalGeo.dispose();
      res.analGeo.dispose();
      res.pecGeo.dispose();
    }
    this.cache.clear();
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

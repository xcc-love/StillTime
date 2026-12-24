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
    baseScale: 0.85,
    glbScale: 1.95,
    glbUrl: './models/low/Gold_Angelfish.glb',
    glbStraighten: true,
    solitary: false,
    defaultCount: { low: 1, medium: 2, high: 3 },
  },
  blueTang: {
    id: 'blueTang',
    name: '蓝吊鱼',
    baseScale: 0.78,
    glbScale: 1.55,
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
    shader.uniforms.uBettaPalette = swimUniforms.uBettaPalette;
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
         varying float vMouthCavity;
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

         // 0a. 斗鱼上位口（对齐 low/Halfmoon_Betta_Fish.glb 实测斜向嘴缝）下唇上下开合 + 口腔开口内凹
         float totalMouth = clamp(breathMouth * 0.38 + uMouthOpen * 1.0, 0.0, 1.25);
         float cleftY = 0.017 - 0.72 * progress;
         float signedCleft = transformed.y - cleftY;
         float frontMouthMask = 1.0 - smoothstep(0.022, 0.036, progress);
         float lowerLipSelect = 1.0 - smoothstep(-0.0032, 0.0012, signedCleft);
         float chinBottomFade = smoothstep(-0.046, -0.024, transformed.y);
         float lowerLipMask = frontMouthMask * lowerLipSelect * chinBottomFade;

         float seamBand = (1.0 - smoothstep(0.0, 0.0042, abs(signedCleft))) *
                          smoothstep(0.003, 0.008, progress) *
                          (1.0 - smoothstep(0.022, 0.030, progress));
         vMouthCavity = seamBand * clamp(totalMouth * 0.95, 0.0, 1.0);

         if (totalMouth > 0.001 && lowerLipMask > 0.001) {
           float hingeX = uHeadX - len * 0.028;
           float hingeY = -0.003;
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
         varying float vMouthCavity;
         varying float vProgress;
         varying float vLocalY;
         varying float vLocalZ;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         {
           // 基于解剖分区与原贴图微结构明暗，执行物理级真实活体反照率重映射（消除强光 ACES 冲白，100% 保留鳞片网纹、黑瞳与放射鳍条）
           float p = clamp(vProgress, 0.0, 1.0);
           float ly = vLocalY;
           float az = abs(vLocalZ);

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
         }`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 viewDir = normalize(vViewPosition);
         float fresnel = pow(1.0 - abs(dot(normalize(normal), viewDir)), 2.5);
         vec3 rimTint = uBettaPalette < 0.5
           ? vec3(0.06, 0.18, 0.26)
           : vec3(0.18, 0.28, 0.33);
         float rimStrength = uBettaPalette < 0.5 ? 0.16 : 0.22;
         gl_FragColor.rgb += rimTint * (fresnel * rimStrength * vFinMask);
         if (vMouthCavity > 0.01) {
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.05, 0.022, 0.026), clamp(vMouthCavity * 0.92, 0.0, 0.92));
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
    gill: [0.255, 0.12, 0.016], gillY: [-0.130, 0.090],
    pec: [0.290, 0.400, 0.56, 4.6], pecYZ: [-0.125, 0.085, 0.066, 0.074],
    dorsal: [0.12, 0.64, 0.210, 0.170], anal: [0.15, 0.64, -0.210, -0.170], finH: [0.060, 0.055],
    style: [0.62, 1.0],
  },
  angelfish: {
    mouth: [0.056, 0.048, 0.042, 3.0],
    gill: [0.245, 0.12, 0.017], gillY: [-0.120, 0.120],
    pec: [0.280, 0.435, 0.54, 4.2], pecYZ: [-0.145, 0.085, 0.078, 0.090],
    dorsal: [0.28, 0.85, 0.175, 0.155], anal: [0.26, 0.88, -0.155, -0.135], finH: [0.350, 0.370],
    style: [0.55, 1.0],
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
         varying float vGillSlit;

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
         float breathMouth = pow(0.5 - 0.5 * cos(breathCycle), 1.6);
         float breathGill = pow(0.5 - 0.5 * cos(breathCycle - 1.9), 1.6);
         float mouthOpenAmt = clamp(breathMouth * 0.32 + uMouthOpen, 0.0, 1.2);
         float gillOpenAmt = clamp(breathGill * 0.75 + uMouthOpen * 0.55, 0.0, 1.3);

         // 1. 下颌绕嘴角铰链旋转开合（只动嘴缝以下的下颌，上唇与眼睛保持不动）
         float mouthY = uMouth.x;
         float jawDepth = uMouth.y;
         float hingeP = uMouth.z;
         float jawFront = 1.0 - smoothstep(hingeP - 0.010, hingeP + 0.004, progress);
         float belowCleft = 1.0 - smoothstep(mouthY - 0.004, mouthY + 0.002, transformed.y);
         float chinFade = smoothstep(mouthY - jawDepth, mouthY - jawDepth * 0.45, transformed.y);
         float jawMask = jawFront * belowCleft * chinFade;
         float seam = (1.0 - smoothstep(0.0, 0.007, abs(transformed.y - mouthY))) *
                      (1.0 - smoothstep(hingeP * 0.65, hingeP, progress));
         vMouthCavity = seam * clamp(mouthOpenAmt * 1.1, 0.0, 1.0);
         if (mouthOpenAmt > 0.001 && jawMask > 0.001) {
           float hingeX = uHeadX - len * hingeP;
           float dxM = transformed.x - hingeX;
           float dyM = transformed.y - mouthY;
           float ang = -mouthOpenAmt * 0.42 * jawMask;
           float cm = cos(ang);
           float sm = sin(ang);
           transformed.x = hingeX + dxM * cm - dyM * sm;
           transformed.y = mouthY + dxM * sm + dyM * cm;
         }
         if (vMouthCavity > 0.01) {
           transformed.z *= 1.0 - 0.30 * vMouthCavity;
         }

         // 2. 鳃盖：以前缘为轴向外掀开，越靠近后缘掀得越高
         float gillEdge = uGill.x;
         float bodySurf = smoothstep(uPecYZ.z * 0.50, uPecYZ.z * 0.78, absZ);
         float gillY = smoothstep(uGillY.x, uGillY.x + 0.03, transformed.y) *
                       (1.0 - smoothstep(uGillY.y - 0.03, uGillY.y, transformed.y));
         float gillRamp = smoothstep(gillEdge - uGill.y, gillEdge - 0.010, progress) *
                          (1.0 - smoothstep(gillEdge - 0.003, gillEdge + 0.010, progress));
         float gillMask = gillRamp * gillY * bodySurf;
         if (gillMask > 0.001) {
           transformed.z += side * gillOpenAmt * uGill.z * gillMask;
           transformed.x -= gillOpenAmt * uGill.z * 0.35 * gillMask;
         }
         vGillSlit = (1.0 - smoothstep(0.0, 0.012, abs(progress - gillEdge))) * gillY * bodySurf * gillOpenAmt;

         // 3. 胸鳍：仅选中伸出躯干包络之外的鳍面，绕鳍根竖直铰链整片旋转划水（左右镜像同步）
         float pecSpan = smoothstep(uPec.x - 0.010, uPec.x + 0.015, progress) *
                         (1.0 - smoothstep(uPec.y - 0.015, uPec.y + 0.010, progress));
         float pecYMask = smoothstep(uPecYZ.x, uPecYZ.x + 0.018, transformed.y) *
                          (1.0 - smoothstep(uPecYZ.y - 0.018, uPecYZ.y, transformed.y));
         float pecOut = smoothstep(uPecYZ.z, uPecYZ.w, absZ);
         float pecMask = pecSpan * pecYMask * pecOut;
         if (pecMask > 0.001) {
           float beat = sin(uTime * uPec.w);
           // 划水型：巡游持续有力划动、越快越大；尾鳍推进型：悬停轻扇、蹿游贴身收拢
           float activity = mix(1.0 - speedNorm * 0.75, 0.60 + speedNorm * 0.40, uStyle.y);
           float phi = uPec.z * activity * (0.30 + 0.70 * beat);
           float rootX = uHeadX - len * uPec.x;
           float d = rootX - transformed.x;
           float l = absZ - uPecYZ.z;
           float cphi = cos(phi);
           float sphi = sin(phi);
           float lNew = l * cphi + d * sphi;
           float dNew = d * cphi - l * sphi;
           transformed.x = mix(transformed.x, rootX - dNew, pecMask);
           transformed.z = mix(transformed.z, side * (uPecYZ.z + max(lNew, 0.0)), pecMask);
           // 划水时鳍面轻微上下扭转（羽化），更像真实的桨式划水
           transformed.y += d * 0.22 * cos(uTime * uPec.w) * uPec.z * activity * pecMask;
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
         varying float vMouthCavity;
         varying float vGillSlit;`
      )
      .replace(
        '#include <dithering_fragment>',
        `// 张嘴时嘴缝处显出深色口腔，鳃盖掀开时后缘显出鳃裂阴影，闭合时完全恢复原贴图
         if (vMouthCavity > 0.01) {
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.06, 0.03, 0.03), clamp(vMouthCavity * 0.9, 0.0, 0.9));
         }
         gl_FragColor.rgb *= 1.0 - clamp(vGillSlit * 0.45, 0.0, 0.45);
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
         float totalMouth = clamp(breath * 0.22 + uMouthOpen * 0.95, 0.0, 1.15);
         float jawMask = (1.0 - smoothstep(0.06, 0.14, progress)) *
                         (1.0 - smoothstep(-0.065, -0.025, transformed.y)) *
                         smoothstep(-0.175, -0.115, transformed.y);
         if (totalMouth > 0.001 && jawMask > 0.001) {
           transformed.y -= totalMouth * 0.024 * jawMask;
           transformed.x -= totalMouth * 0.008 * jawMask;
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

  // 1. 沿 X 轴分 24 桶统计脊柱截面 Z 均值（屏蔽极端外展鳍梢，稳健提取躯干中心线）
  const N = 24;
  const sumZ = new Float64Array(N);
  const cnt = new Uint32Array(N);
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
    const pos = obj.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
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
 * 3D 写实鱼类工厂（支持真实 .glb 模型预加载 + 程序化模型兜底）
 */
export class FishFactory {
  constructor() {
    this.bumpTex = createScaleBumpTexture();
    this.cache = new Map();
    this.glbCache = new Map();
    this.loadingPromises = new Map();
    this.gltfLoader = new GLTFLoader();
    this.bettaPalette = 'royalBlue';
  }

  setBettaPalette(paletteId) {
    if (BETTA_PALETTES[paletteId]) {
      this.bettaPalette = paletteId;
    }
  }

  /**
   * 按需懒加载指定鱼种的写实 .glb 模型（已缓存或加载中自动去重，就绪后触发回调无缝替换）
   */
  async loadSpeciesModels(speciesIds, onSpeciesReady) {
    const ids = Array.isArray(speciesIds) ? speciesIds : Object.keys(FISH_SPECIES);
    const tasks = ids
      .map((id) => FISH_SPECIES[id])
      .filter((s) => Boolean(s?.glbUrl))
      .map((spec) => {
        if (this.glbCache.has(spec.id)) return Promise.resolve();
        if (this.loadingPromises.has(spec.id)) return this.loadingPromises.get(spec.id);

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

            this.glbCache.set(spec.id, { scene: root, boundsInfo });
            onSpeciesReady?.(spec.id);
          } catch (err) {
            console.warn(`[FishFactory] 加载 ${spec.glbUrl} 失败，已回退程序化模型:`, err);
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

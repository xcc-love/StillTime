import * as THREE from 'three';

/**
 * 2 套电影级 3D 实时 GLSL 水下光学鱼缸背景预设（赛博极黑 / 幽蓝深海）
 * - 采用实时 3D 波动水面 + 流动水波焦散（Caustics）+ 体积丁达尔光束 + 立体折射气泡 + 柔焦光斑
 */
export const BACKGROUND_PRESETS = {
  darkVoid: {
    id: 'darkVoid',
    name: '赛博极黑',
    desc: 'OLED 暗黑全息 · 底部微光焦散涟漪',
    bgColor: 0x010306,
    fogColor: 0x010306,
    fogDensity: 0.042,
    domeTop: 0x071b2e,
    domeMid: 0x02060c,
    domeBot: 0x010204,
    ambientColor: 0x6b829e,
    ambientIntensity: 1.35,
    keyLightColor: 0xf0f9ff,
    keyLightIntensity: 3.15,
    rimLightColor: 0x6be2ff,
    rimLightIntensity: 1.9,
    fillLightColor: 0xd8f0ff,
    fillLightIntensity: 1.45,
    // 光学水效参数
    waterColor: 0x38bdf8,
    waterOpacity: 0.24,
    floorBaseColor: 0x02070d,
    causticColor: 0x38d6ff,
    causticStrength: 0.42,
    sandRipples: 0.0,
    rayColor: 0x38bdf8,
    rayStrength: 0.14,
    rayAngle: -0.18,
    dustColor: 0x8be9ff,
  },
  deepReef: {
    id: 'deepReef',
    name: '幽蓝深海',
    desc: '蒂芙尼波光海面 · 体积丁达尔光束',
    bgColor: 0x031426,
    fogColor: 0x04182e,
    fogDensity: 0.046,
    domeTop: 0x12668f,
    domeMid: 0x05223d,
    domeBot: 0x020b17,
    ambientColor: 0x5b8cb8,
    ambientIntensity: 1.45,
    keyLightColor: 0xd8f3ff,
    keyLightIntensity: 3.15,
    rimLightColor: 0x66d2ff,
    rimLightIntensity: 1.8,
    fillLightColor: 0xbde6ff,
    fillLightIntensity: 1.4,
    waterColor: 0x7de8ff,
    waterOpacity: 0.56,
    floorBaseColor: 0x0a253d,
    causticColor: 0x6ce8ff,
    causticStrength: 0.85,
    sandRipples: 0.14,
    rayColor: 0x7ce4ff,
    rayStrength: 0.36,
    rayAngle: -0.22,
    dustColor: 0xb8f3ff,
  },
  naturalReef: {
    id: 'naturalReef',
    name: '生态水草',
    desc: '青龙石沉木 · 扭兰水榕、红绿宫廷与前景草',
    bgColor: 0x051c24,
    fogColor: 0x072630,
    fogDensity: 0.040,
    domeTop: 0x1e8896,
    domeMid: 0x0a3b45,
    domeBot: 0x05191f,
    ambientColor: 0x86b8a8,
    ambientIntensity: 1.52,
    keyLightColor: 0xfff6e0,
    keyLightIntensity: 3.18,
    rimLightColor: 0x82f0c8,
    rimLightIntensity: 1.75,
    fillLightColor: 0xd6f4eb,
    fillLightIntensity: 1.4,
    waterColor: 0x9cf2e8,
    waterOpacity: 0.52,
    floorBaseColor: 0x928164,
    causticColor: 0xd9f7d4,
    causticStrength: 0.74,
    sandRipples: 0.24,
    rayColor: 0xb8f7e4,
    rayStrength: 0.34,
    rayAngle: -0.20,
    dustColor: 0xd9fce8,
    hasAquascape: true,
  },
};

/**
 * 公共 GLSL 水波焦散函数（双层迭代干涉算法，实时生成逼真水下流动光网）
 */
const GLSL_CAUSTICS_FUNC = `
float underwaterCaustics(vec2 uv, float time) {
  vec2 p = mod(uv * 6.2831853, 6.2831853) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float t = time * (1.0 - (3.2 / float(n + 1)));
    i = p + vec2(
      cos(t - i.x) + sin(t + i.y),
      sin(t - i.y) + cos(t + i.x)
    );
    c += 1.0 / length(vec2(
      p.x / (sin(i.x + t) / inten),
      p.y / (cos(i.y + t) / inten)
    ));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 1.8);
}
`;

/**
 * 绘制细腻柔和的浮游光尘贴图
 */
function createDustTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 程序化生成写实青龙石（Seiryu Stone）表面贴图与凹凸贴图
 * 包含青灰岩层理褶皱、细裂隙暗纹与天然白色方解石矿脉
 */
function createSeiryuRockTextures() {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // 基底青灰岩色
  cCtx.fillStyle = '#4e585d';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // 伪随机发生器，保证每次纹理稳定美观
  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // 1. 岩石斜向层理色斑（深浅青灰/褐灰交替）
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 18 + rand() * 88;
    const h = 4 + rand() * 18;
    const ang = -0.35 + (rand() - 0.5) * 0.25;
    const shade = Math.floor(52 + rand() * 58);
    const blueShift = Math.floor(shade + 6 + rand() * 10);
    const greenShift = Math.floor(shade + 3 + rand() * 8);
    cCtx.save();
    cCtx.translate(x, y);
    cCtx.rotate(ang);
    cCtx.fillStyle = `rgba(${shade}, ${greenShift}, ${blueShift}, ${0.14 + rand() * 0.22})`;
    cCtx.fillRect(-w * 0.5, -h * 0.5, w, h);
    cCtx.restore();

    const bVal = Math.floor(75 + rand() * 115);
    bCtx.save();
    bCtx.translate(x, y);
    bCtx.rotate(ang);
    bCtx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.26)`;
    bCtx.fillRect(-w * 0.5, -h * 0.5, w, h);
    bCtx.restore();
  }

  // 2. 锐利岩石裂隙暗沟（雕刻感来源）
  for (let i = 0; i < 65; i++) {
    let x = rand() * size;
    let y = rand() * size;
    const steps = 6 + Math.floor(rand() * 10);
    const lw = 0.8 + rand() * 2.2;
    cCtx.strokeStyle = `rgba(22, 28, 32, ${0.32 + rand() * 0.36})`;
    cCtx.lineWidth = lw;
    bCtx.strokeStyle = `rgba(18, 18, 18, ${0.55 + rand() * 0.35})`;
    bCtx.lineWidth = lw * 1.4;
    cCtx.beginPath();
    bCtx.beginPath();
    cCtx.moveTo(x, y);
    bCtx.moveTo(x, y);
    for (let k = 0; k < steps; k++) {
      x += 12 + rand() * 26;
      y += -8 + rand() * 14;
      cCtx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    cCtx.stroke();
    bCtx.stroke();
  }

  // 3. 青龙石标志性细白色方解石矿脉（克制而自然）
  for (let i = 0; i < 24; i++) {
    let x = rand() * size;
    let y = rand() * size;
    const steps = 5 + Math.floor(rand() * 8);
    cCtx.strokeStyle = `rgba(196, 208, 212, ${0.18 + rand() * 0.24})`;
    cCtx.lineWidth = 0.6 + rand() * 1.5;
    bCtx.strokeStyle = 'rgba(215, 215, 215, 0.35)';
    bCtx.lineWidth = 1.1;
    cCtx.beginPath();
    bCtx.beginPath();
    cCtx.moveTo(x, y);
    bCtx.moveTo(x, y);
    for (let k = 0; k < steps; k++) {
      x += 14 + rand() * 24;
      y += -11 + rand() * 12;
      cCtx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    cCtx.stroke();
    bCtx.stroke();
  }

  // 4. 矿物细颗粒噪点
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = rand() > 0.5 ? 165 : 35;
    cCtx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 6}, 0.14)`;
    cCtx.fillRect(x, y, 2, 2);
    bCtx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.18)`;
    bCtx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(2.2, 2.2);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.2, 2.2);

  return { map, bumpMap };
}

/**
 * 程序化生成水浸沉木 / 杜鹃根纵向木纹树皮贴图与凹凸贴图
 */
function createDriftwoodTextures() {
  const w = 256;
  const h = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d');

  cCtx.fillStyle = '#3d281a';
  cCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  let s = 4242;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // 纵向纤维丝缕（沉木经水流冲刷后的自然拉丝木纹）
  for (let i = 0; i < 240; i++) {
    const x = rand() * w;
    const lw = 0.8 + rand() * 3.4;
    const dark = rand() > 0.42;
    cCtx.strokeStyle = dark
      ? `rgba(26, 15, 9, ${0.28 + rand() * 0.38})`
      : `rgba(104, 72, 46, ${0.20 + rand() * 0.28})`;
    cCtx.lineWidth = lw;
    bCtx.strokeStyle = dark ? 'rgba(32, 32, 32, 0.55)' : 'rgba(205, 205, 205, 0.42)';
    bCtx.lineWidth = lw;

    cCtx.beginPath();
    bCtx.beginPath();
    let cx = x;
    cCtx.moveTo(cx, 0);
    bCtx.moveTo(cx, 0);
    for (let y = 32; y <= h; y += 32) {
      cx += (rand() - 0.5) * 6.5;
      cCtx.lineTo(cx, y);
      bCtx.lineTo(cx, y);
    }
    cCtx.stroke();
    bCtx.stroke();
  }

  // 偶发节疤与水流微藓痕迹
  for (let i = 0; i < 16; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const rx = 4 + rand() * 9;
    const ry = 10 + rand() * 24;
    cCtx.fillStyle = 'rgba(22, 13, 8, 0.42)';
    cCtx.beginPath();
    cCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    cCtx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(1.5, 3.0);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.5, 3.0);

  return { map, bumpMap };
}

/**
 * 电影级 3D 实时水下光学背景管理器
 */
export class AquariumBackgroundManager {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.sharedUniforms = {
      uTime: { value: 0 },
      uRipple0: { value: new THREE.Vector3(0, 0, -99) },
      uRipple1: { value: new THREE.Vector3(0, 0, -99) },
      uRipple2: { value: new THREE.Vector3(0, 0, -99) },
      // 最多同步 6 条鱼的 3D 位置（xyz + 影响半径），供水草着色器实现鱼群穿行时的水流轻拨交互
      uFishPos: {
        value: Array.from({ length: 6 }, () => new THREE.Vector4(99, 99, 99, 0.5)),
      },
    };
    this._rippleSlot = 0;
    this.disposables = [];
    this.rayMeshes = [];
    this.hardscapeObstacles = [];

    // 灯光系统（前上方主光 + 正面柔光补亮鱼身 + 背后轮廓光勾勒薄纱鱼鳍）
    this.ambientLight = new THREE.AmbientLight(0xffffff, 1.35);
    this.keyLight = new THREE.DirectionalLight(0xffffff, 3.15);
    this.keyLight.position.set(2.5, 5.5, 5.8);

    this.rimLight = new THREE.DirectionalLight(0x6be2ff, 1.85);
    this.rimLight.position.set(-4.0, 2.2, -4.5);

    this.fillLight = new THREE.DirectionalLight(0xd8f0ff, 1.4);
    this.fillLight.position.set(-1.5, 0.8, 7.2);

    this.scene.add(this.ambientLight, this.keyLight, this.rimLight, this.fillLight);

    // 持久粒子：3D 晶莹折射立体水泡（InstancedMesh）+ 裸眼 3D 景深浮游光尘
    this.dustTex = createDustTexture();
    this._initGlassBubbles();
    this._initDust();

    this.currentPresetId = null;
  }

  /**
   * 3D 晶莹玻璃感立体上升水泡（带菲涅尔边缘高光与顶部反光点）
   */
  _initGlassBubbles() {
    this.bubbleCount = 34;
    this.bubbleGeo = new THREE.SphereGeometry(1.0, 16, 12);
    this.bubbleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTint: { value: new THREE.Color(0x9beeff) },
      },
      vertexShader: `
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uTint;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vec3 n = normalize(vNormalView);
          vec3 v = normalize(vViewDir);
          float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
          float fresnel = pow(1.0 - ndv, 2.4);
          vec3 lightDir = normalize(vec3(0.35, 0.82, 0.45));
          float spec = pow(max(dot(reflect(-lightDir, n), v), 0.0), 36.0);
          vec3 col = uTint * (0.35 + fresnel * 0.95) + vec3(1.0) * spec * 1.35;
          float alpha = clamp(fresnel * 0.62 + spec * 0.85 + 0.04, 0.0, 0.88);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.bubbleMesh = new THREE.InstancedMesh(this.bubbleGeo, this.bubbleMat, this.bubbleCount);
    this.bubbleMesh.frustumCulled = false;
    this.bubbleMeta = [];
    this._dummy = new THREE.Object3D();

    for (let i = 0; i < this.bubbleCount; i++) {
      this.bubbleMeta.push({
        x: (Math.random() - 0.5) * 16.5,
        y: (Math.random() - 0.5) * 5.8,
        z: -2.6 + Math.random() * 4.0,
        radius: 0.022 + Math.random() * 0.042,
        speed: 0.24 + Math.random() * 0.42,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleAmp: 0.06 + Math.random() * 0.12,
      });
    }
    this.scene.add(this.bubbleMesh);
  }

  /**
   * 裸眼 3D 纵深浮游微尘
   */
  _initDust() {
    const dustCount = 95;
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(dustCount * 3);
    this.dustMeta = [];
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 18.5;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 6.5;
      dustPos[i * 3 + 2] = -3.8 + Math.random() * 5.2;
      this.dustMeta.push({
        vx: (Math.random() - 0.5) * 0.06,
        vy: 0.015 + Math.random() * 0.045,
        phase: Math.random() * Math.PI * 2,
      });
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dustMat = new THREE.PointsMaterial({
      size: 0.085,
      map: this.dustTex,
      color: 0x8be9ff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.scene.add(this.dustPoints);
  }

  applyPreset(presetId) {
    const preset = BACKGROUND_PRESETS[presetId] || BACKGROUND_PRESETS.darkVoid;
    if (this.currentPresetId === preset.id) return;
    this.currentPresetId = preset.id;

    this._clearProps();

    // 更新场景背景、水雾与三点打光
    this.scene.background = new THREE.Color(preset.bgColor);
    this.scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);

    this.ambientLight.color.setHex(preset.ambientColor);
    this.ambientLight.intensity = preset.ambientIntensity;
    this.keyLight.color.setHex(preset.keyLightColor);
    this.keyLight.intensity = preset.keyLightIntensity;
    this.rimLight.color.setHex(preset.rimLightColor);
    this.rimLight.intensity = preset.rimLightIntensity;
    this.fillLight.color.setHex(preset.fillLightColor);
    this.fillLight.intensity = preset.fillLightIntensity;

    // 同步持久粒子色调
    this.bubbleMat.uniforms.uTint.value.setHex(preset.waterColor);
    this.dustMat.color.setHex(preset.dustColor);

    // 1. 全景水下大气渐变穹顶
    this._buildUnderwaterDome(preset);

    // 2. 顶部真实 3D 动态波动水面（折射波光与菲涅尔透光）
    this._buildWaterSurface(preset);

    // 3. 底部 3D 波纹沙床 / 镜面底板 + 实时双层流动水波焦散
    this._buildCausticsFloor(preset);

    // 4. 实时 GLSL 体积丁达尔光束（丝滑羽化，无硬边）
    this._buildVolumetricGodRays(preset);

    // 5. ADA 级三层全屏生态水草造景：青龙石群与碎石 + 沉木枝干 + 莫斯苔藓 + 扭兰/水榕/红绿宫廷/前景牛毛草
    if (preset.hasAquascape) {
      const placedRocks = this._buildSandRocks(preset);
      const woodMounts = this._buildDriftwood(preset);
      this._buildSpiralVallisneria(preset, placedRocks);
      this._buildStemPlants(preset, placedRocks);
      this._buildAnubiasOnRocks(preset, placedRocks, woodMounts);
      this._buildForegroundGrass(preset, placedRocks);
      this._buildMossClumps(preset, placedRocks, woodMounts);
    }
  }

  /**
   * 导出当前背景的 3D 硬景避障碰撞体（青龙石与沉木主干椭球包络），供鱼群避障防穿模
   */
  getHardscapeObstacles() {
    return this.hardscapeObstacles;
  }

  /**
   * 检测点 (x, z) 是否落入任意一块青龙石的水平投影包络内；
   * 若落入则自动沿径向推到石头外侧石缝沙地（最多尝试 3 轮），彻底杜绝水草从石头底部/肚子穿模长出
   */
  _pushOutsideRocks(x, z, placedRocks, margin = 0.16) {
    if (!placedRocks || placedRocks.length === 0) return { x, z, ok: true };
    let px = x;
    let pz = z;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const r of placedRocks) {
        const rx = r.sx * 1.06 + margin;
        const rz = r.sz * 0.98 + margin;
        const dx = px - r.x;
        const dz = pz - r.z;
        const normSq = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
        if (normSq < 1.0) {
          const norm = Math.sqrt(Math.max(normSq, 0.0001));
          const pushRatio = 1.04 / norm;
          if (norm < 0.05) {
            const ang = Math.random() * Math.PI * 2;
            px = r.x + Math.cos(ang) * rx * 1.06;
            pz = r.z + Math.sin(ang) * rz * 1.06;
          } else {
            px = r.x + dx * pushRatio;
            pz = r.z + dz * pushRatio;
          }
          moved = true;
        }
      }
      if (!moved) return { x: px, z: pz, ok: true };
    }
    // 最终复核：若推完仍卡在石堆夹缝内部则放弃该株，绝不穿石
    for (const r of placedRocks) {
      const rx = r.sx * 1.02 + margin * 0.6;
      const rz = r.sz * 0.94 + margin * 0.6;
      const dx = px - r.x;
      const dz = pz - r.z;
      if ((dx * dx) / (rx * rx) + (dz * dz) / (rz * rz) < 1.0) {
        return { x: px, z: pz, ok: false };
      }
    }
    return { x: px, z: pz, ok: true };
  }

  /**
   * 同步场上鱼群 3D 坐标至水草着色器，实现鱼儿穿行海草时的真实柔顺拨动
   */
  setFishPositions(agents = []) {
    const arr = this.sharedUniforms.uFishPos.value;
    for (let i = 0; i < arr.length; i++) {
      if (i < agents.length) {
        const a = agents[i];
        const r = a.isBetta ? 1.15 : (a.isBlobfish ? 0.95 : 0.62);
        arr[i].set(a.pos.x, a.pos.y, a.pos.z, r);
      } else {
        arr[i].set(99, 99, 99, 0.5);
      }
    }
  }

  /**
   * 计算沙床在 (x, z) 处的真实高度（与 _buildCausticsFloor 的沙丘公式严格一致，确保石头与水草根部严丝合缝埋入沙中）
   */
  _getSandHeight(x, z, sandRipples) {
    const floorY = -2.92;
    if (!sandRipples || sandRipples <= 0.001) return floorY;
    const localZ = z + 0.9;
    const dune =
      Math.sin(x * 0.45 + localZ * 0.25) * sandRipples +
      Math.cos(x * 1.15 - localZ * 0.85) * sandRipples * 0.42 +
      Math.sin(localZ * 1.9 + x * 0.4) * sandRipples * 0.18;
    return floorY + dune;
  }

  /**
   * 为水下硬景（青龙石、碎石、沉木）注入真实光学细节：
   * 1) 与沙床完全同步的实时水波焦散（Caustics）洒落在朝上表面；
   * 2) 靠近底床沙面时的接触阴影（Contact AO），消除“悬空贴图感”；
   * 3) 朝上缝隙处微弱的湿润水下青苔色晕。
   */
  _applyUnderwaterHardscapeShader(mat, preset, { causticGain = 0.52, mossGain = 0.22, cacheKey = 'hardscape' } = {}) {
    mat.customProgramCacheKey = () => `underwater_${cacheKey}_${preset.id}`;
    const sharedTime = this.sharedUniforms.uTime;
    const causticColor = new THREE.Color(preset.causticColor);
    const causticStrength = preset.causticStrength * causticGain;

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = sharedTime;
      shader.uniforms.uCausticColor = { value: causticColor };
      shader.uniforms.uCausticStrength = { value: causticStrength };
      shader.uniforms.uMossGain = { value: mossGain };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vHardWorldPos;
          varying vec3 vHardWorldNormal;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 hwPos = vec4(transformed, 1.0);
          vec3 hwNor = objectNormal;
          #ifdef USE_INSTANCING
            hwPos = instanceMatrix * hwPos;
            hwNor = mat3(instanceMatrix) * hwNor;
          #endif
          hwPos = modelMatrix * hwPos;
          vHardWorldPos = hwPos.xyz;
          vHardWorldNormal = normalize(mat3(modelMatrix) * hwNor);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform vec3 uCausticColor;
          uniform float uCausticStrength;
          uniform float uMossGain;
          varying vec3 vHardWorldPos;
          varying vec3 vHardWorldNormal;
          ${GLSL_CAUSTICS_FUNC}`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 wn = normalize(vHardWorldNormal);
          float upMask = smoothstep(0.18, 0.85, wn.y);
          // 靠近沙床底部自然压暗（接触阴影 Contact AO）
          float groundAo = smoothstep(-3.08, -2.18, vHardWorldPos.y);
          diffuseColor.rgb *= mix(0.56, 1.0, groundAo);
          // 顶部朝光岩面与树皮节疤带一丝湿润橄榄青苔微晕
          float mossNoise = 0.5 + 0.5 * sin(vHardWorldPos.x * 3.7 + vHardWorldPos.z * 4.3) * cos(vHardWorldPos.y * 5.2);
          float mossMask = upMask * smoothstep(0.32, 0.88, mossNoise) * uMossGain * groundAo;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.24, 0.11), mossMask);`
        )
        .replace(
          '#include <dithering_fragment>',
          `// 实时水波焦散投射到石头与沉木朝上受光面
          vec3 wnC = normalize(vHardWorldNormal);
          float cUp = smoothstep(0.05, 0.78, wnC.y);
          float cDepth = smoothstep(-5.8, -0.4, vHardWorldPos.z);
          float c1 = underwaterCaustics(vHardWorldPos.xz * 0.17, uTime * 0.48);
          float c2 = underwaterCaustics(vHardWorldPos.xz * 0.24 + vec2(1.4, -0.7), uTime * 0.36);
          float cVal = (c1 * 0.68 + c2 * 0.40) * cUp * (0.45 + 0.55 * cDepth) * uCausticStrength;
          gl_FragColor.rgb += uCausticColor * cVal;
          #include <dithering_fragment>`
        );
    };
  }

  /**
   * 5a. 写实青龙石（Seiryu Stone）三层全屏山峦叠石 + 碎石过渡带
   * - 使用锐利岩脊 FBM（Ridged Noise）+ 倾斜层理阶梯雕刻 5 种真实青龙石造型
   * - 全屏覆盖左侧高耸主峰（至 x=-8.0）、右侧主峰（至 x=+8.0）与后景阶梯叠石脊线（至 z=-4.8）
   * - 配合 135 颗自然碎石子（InstancedMesh）消除大石与细沙的生硬接缝
   */
  _buildSandRocks(preset) {
    const { map: rockMap, bumpMap: rockBump } = createSeiryuRockTextures();
    this.disposables.push(rockMap, rockBump);

    // 构造 5 种带锐利棱面、倾斜层理与凹槽的写实青龙石几何体
    // 0: 高耸斜峰主石, 1: 宽厚斜脊主石, 2: 层理阶梯副石, 3: 尖角侧翼岩, 4: 溪流圆润卧石
    const rockArchetypes = [
      { seed: 1.3, ridge: 0.24, strata: 0.10, peakY: 1.25, tiltX: 0.32, squashBot: 0.48 },
      { seed: 4.7, ridge: 0.22, strata: 0.12, peakY: 0.96, tiltX: -0.26, squashBot: 0.52 },
      { seed: 8.9, ridge: 0.19, strata: 0.14, peakY: 0.78, tiltX: 0.18, squashBot: 0.46 },
      { seed: 13.4, ridge: 0.26, strata: 0.09, peakY: 1.15, tiltX: -0.35, squashBot: 0.50 },
      { seed: 19.2, ridge: 0.12, strata: 0.05, peakY: 0.64, tiltX: 0.06, squashBot: 0.44 },
    ];

    const rockGeos = [];
    for (const cfg of rockArchetypes) {
      const geo = new THREE.IcosahedronGeometry(1.0, 4);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      const colors = new Float32Array(pos.count * 3);

      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);

        // 倾斜层理坐标系，还原青龙石斜向岩脉纹理与断裂棱角
        const sx = vx + vy * cfg.tiltX;
        const sy = vy;
        const sz = vz + vy * cfg.tiltX * 0.4;

        // Ridged Noise（锐利岩脊）+ 多倍频岩面凹凸
        const r1 = 1.0 - Math.abs(Math.sin(sx * 2.8 + cfg.seed) * Math.cos(sz * 2.5 - sy * 1.9));
        const r2 = 1.0 - Math.abs(Math.sin((sx - sz) * 5.2 - cfg.seed * 1.3) * Math.cos(sy * 4.4 + sx * 2.7));
        const strataWave = Math.sin((sy * 6.8 + sx * 2.9) + Math.sin(sz * 3.1 + cfg.seed) * 0.8);
        const strataStep = Math.sign(strataWave) * Math.pow(Math.abs(strataWave), 0.65);

        let disp = 0.78 + r1 * cfg.ridge + r2 * (cfg.ridge * 0.42) + strataStep * cfg.strata;

        // 顶部向山峰尖脊略微收窄，底部宽厚稳重
        const topTaper = vy > 0 ? (1.0 - vy * 0.28) : (1.0 + Math.abs(vy) * 0.14);
        const yScale = vy < 0 ? cfg.squashBot : cfg.peakY;

        vx = vx * disp * topTaper + Math.max(0, vy) * cfg.tiltX * 0.42;
        vy = vy * disp * yScale;
        vz = vz * disp * (0.86 * topTaper);
        pos.setXYZ(i, vx, vy, vz);

        // 三平面近似 UV，避免球极点拉伸岩石纹理
        uv.setXY(i, (vx + vz) * 0.62 + 0.5, vy * 0.72 + (vx - vz) * 0.22 + 0.5);

        // 顶点色：岩缝凹陷处深青黑、棱脊高光处浅青灰、顶部一丝青苔暖绿
        const crevice = THREE.MathUtils.clamp(r1 * 0.65 + r2 * 0.35, 0, 1);
        const topBias = THREE.MathUtils.clamp((vy + 0.2) * 0.85, 0, 1);
        const lum = THREE.MathUtils.lerp(0.46, 0.96, crevice) * THREE.MathUtils.lerp(0.76, 1.08, topBias);
        colors[i * 3] = lum * 0.88;
        colors[i * 3 + 1] = lum * (0.93 + topBias * 0.04);
        colors[i * 3 + 2] = lum * 0.96;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      rockGeos.push(geo);
      this.disposables.push(geo);
    }

    const rockMat = new THREE.MeshStandardMaterial({
      map: rockMap,
      bumpMap: rockBump,
      bumpScale: 0.085,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.05,
    });
    this._applyUnderwaterHardscapeShader(rockMat, preset, {
      causticGain: 0.58,
      mossGain: 0.30,
      cacheKey: 'seiryu_rock',
    });
    this.disposables.push(rockMat);

    // 经典 ADA 凹型峡谷三层全屏青龙石骨架：左右高耸入画框外缘 + 后景连绵阶梯石脊 + 前景引导溪石
    const rockSpecs = [
      // —— 左侧远/中/前景高耸主峰群（覆盖至 x = -8.0，彻底填满宽屏左侧） ——
      { x: -7.55, z: -3.55, sx: 2.05, sy: 2.25, sz: 1.65, ry: 0.35, rx: 0.06, rz: -0.14, g: 0 },
      { x: -6.15, z: -3.05, sx: 1.75, sy: 1.85, sz: 1.45, ry: 1.15, rx: -0.05, rz: -0.10, g: 3 },
      { x: -4.85, z: -2.45, sx: 1.62, sy: 1.52, sz: 1.28, ry: 0.55, rx: 0.04, rz: -0.12, g: 0 },
      { x: -3.65, z: -2.65, sx: 1.25, sy: 1.05, sz: 1.05, ry: 2.05, rx: 0.05, rz: -0.06, g: 1 },
      { x: -6.75, z: -1.65, sx: 1.48, sy: 1.18, sz: 1.18, ry: 0.82, rx: -0.04, rz: -0.08, g: 1 },
      { x: -5.35, z: -1.15, sx: 1.12, sy: 0.82, sz: 0.96, ry: 2.35, rx: 0.06, rz: -0.05, g: 2 },
      { x: -3.95, z: -1.25, sx: 0.92, sy: 0.62, sz: 0.82, ry: 1.45, rx: 0.02, rz: -0.04, g: 2 },
      { x: -5.85, z: 0.15, sx: 1.05, sy: 0.68, sz: 0.88, ry: 0.45, rx: 0.05, rz: 0.04, g: 1 },
      { x: -4.45, z: 0.48, sx: 0.76, sy: 0.44, sz: 0.68, ry: 1.95, rx: -0.04, rz: 0.02, g: 4 },
      { x: -2.85, z: -0.65, sx: 0.58, sy: 0.34, sz: 0.52, ry: 1.10, rx: 0.02, rz: 0.03, g: 4 },
      { x: -3.25, z: 0.78, sx: 0.54, sy: 0.30, sz: 0.46, ry: 2.45, rx: 0.01, rz: -0.02, g: 4 },

      // —— 右侧远/中/前景主峰群（整体前移更贴近前景，同时在石群后方留出宽敞通道供小鱼穿行躲藏） ——
      { x: 7.35, z: -2.35, sx: 2.15, sy: 2.38, sz: 1.65, ry: 2.65, rx: -0.05, rz: 0.15, g: 3 },
      { x: 5.85, z: -1.75, sx: 1.82, sy: 1.78, sz: 1.38, ry: 1.85, rx: 0.06, rz: 0.11, g: 0 },
      { x: 4.55, z: -1.25, sx: 1.56, sy: 1.42, sz: 1.20, ry: 2.25, rx: -0.04, rz: 0.10, g: 1 },
      { x: 3.35, z: -1.55, sx: 1.18, sy: 0.95, sz: 0.96, ry: 0.72, rx: 0.05, rz: 0.06, g: 2 },
      { x: 6.55, z: -0.45, sx: 1.42, sy: 1.12, sz: 1.12, ry: 2.95, rx: 0.04, rz: 0.09, g: 1 },
      { x: 5.15, z: 0.05,  sx: 1.08, sy: 0.78, sz: 0.90, ry: 1.12, rx: -0.03, rz: 0.06, g: 2 },
      { x: 3.75, z: -0.10, sx: 0.86, sy: 0.56, sz: 0.74, ry: 0.55, rx: 0.04, rz: 0.05, g: 2 },
      { x: 5.75, z: 0.92,  sx: 0.98, sy: 0.62, sz: 0.82, ry: 2.55, rx: -0.05, rz: -0.03, g: 1 },
      { x: 4.35, z: 0.98,  sx: 0.74, sy: 0.42, sz: 0.64, ry: 0.95, rx: 0.02, rz: -0.02, g: 4 },
      { x: 2.85, z: 0.15,  sx: 0.56, sy: 0.32, sz: 0.50, ry: 1.85, rx: -0.02, rz: 0.02, g: 4 },
      { x: 3.25, z: 1.05,  sx: 0.48, sy: 0.26, sz: 0.42, ry: 0.35, rx: 0.01, rz: 0.02, g: 4 },

      // —— 后景阶梯叠石脊线（z = -4.6 ~ -2.8，自然隐入蓝绿水雾拉开远山纵深） ——
      { x: -2.45, z: -3.95, sx: 1.55, sy: 1.35, sz: 1.25, ry: 1.40, rx: 0.05, rz: -0.08, g: 0 },
      { x: -1.10, z: -4.45, sx: 1.65, sy: 1.48, sz: 1.32, ry: 2.75, rx: -0.04, rz: 0.06, g: 3 },
      { x: 0.55, z: -4.25, sx: 1.52, sy: 1.28, sz: 1.22, ry: 0.95, rx: 0.04, rz: -0.05, g: 1 },
      { x: 2.05, z: -3.85, sx: 1.48, sy: 1.32, sz: 1.18, ry: 2.15, rx: -0.05, rz: 0.09, g: 0 },
      { x: -1.65, z: -2.95, sx: 0.95, sy: 0.66, sz: 0.82, ry: 0.65, rx: 0.03, rz: -0.04, g: 2 },
      { x: 0.15, z: -3.05, sx: 1.05, sy: 0.72, sz: 0.86, ry: 2.40, rx: -0.02, rz: 0.03, g: 2 },
      { x: 1.45, z: -2.75, sx: 0.84, sy: 0.54, sz: 0.74, ry: 1.35, rx: 0.02, rz: 0.04, g: 4 },

      // —— 中前景溪流砂道点缀鹅卵石（引导视觉纵深，不阻碍鱼群畅游） ——
      { x: -1.55, z: 0.35, sx: 0.42, sy: 0.22, sz: 0.36, ry: 1.55, rx: 0.02, rz: 0.01, g: 4 },
      { x: 1.35, z: 0.45, sx: 0.38, sy: 0.20, sz: 0.34, ry: 2.25, rx: -0.01, rz: 0.02, g: 4 },
      { x: -0.35, z: -1.45, sx: 0.48, sy: 0.26, sz: 0.42, ry: 0.55, rx: 0.02, rz: -0.02, g: 4 },
    ];

    const placedRocks = [];
    for (const s of rockSpecs) {
      const mesh = new THREE.Mesh(rockGeos[s.g], rockMat);
      const groundY = this._getSandHeight(s.x, s.z, preset.sandRipples);
      const centerY = groundY + s.sy * 0.22;
      mesh.scale.set(s.sx, s.sy, s.sz);
      mesh.rotation.set(s.rx || 0, s.ry, s.rz || 0);
      mesh.position.set(s.x, centerY, s.z);
      this.root.add(mesh);
      placedRocks.push({ ...s, groundY, centerY, topY: centerY + s.sy * 0.68 });

      // 注册精确 3D 椭球碰撞体，供鱼群提前绕行与防穿模
      const peakFactor = s.g === 0 ? 1.24 : (s.g === 3 ? 1.15 : (s.g === 1 ? 0.96 : 0.80));
      this.hardscapeObstacles.push({
        x: s.x,
        y: centerY + s.sy * 0.14,
        z: s.z,
        rx: s.sx * 1.08,
        ry: s.sy * peakFactor * 0.88,
        rz: s.sz * 1.02,
      });
    }

    // 围绕主石根部与砂道边缘铺设 140 颗自然碎石子（InstancedMesh），彻底消除“大石头硬插在沙上”的生硬感
    const pebbleGeo = new THREE.DodecahedronGeometry(0.11, 1);
    const pPos = pebbleGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      const py = pPos.getY(i);
      const pz = pPos.getZ(i);
      const jitter = 0.85 + 0.24 * Math.sin(px * 22.0 + pz * 19.0);
      pPos.setXYZ(i, px * jitter, py * 0.58 * jitter, pz * jitter * 0.92);
    }
    pebbleGeo.computeVertexNormals();

    const pebbleMat = new THREE.MeshStandardMaterial({
      color: 0x6f7674,
      roughness: 0.88,
      metalness: 0.04,
    });
    this._applyUnderwaterHardscapeShader(pebbleMat, preset, {
      causticGain: 0.48,
      mossGain: 0.14,
      cacheKey: 'pebbles',
    });
    this.disposables.push(pebbleGeo, pebbleMat);

    const pebbleCount = 140;
    const pebbleMesh = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
    pebbleMesh.frustumCulled = false;
    const dummy = new THREE.Object3D();
    const pCol = new THREE.Color();

    for (let i = 0; i < pebbleCount; i++) {
      let px;
      let pz;
      if (i < 105) {
        // 围绕大青龙石脚下自然滚落散布
        const host = placedRocks[i % placedRocks.length];
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.max(host.sx, host.sz) * (0.68 + Math.random() * 0.72);
        px = host.x + Math.cos(ang) * rad;
        pz = host.z + Math.sin(ang) * rad * 0.85;
      } else {
        // 溪流细沙通道边缘自然零散小卵石
        px = (Math.random() - 0.5) * 14.5;
        pz = -3.8 + Math.random() * 4.9;
      }
      const py = this._getSandHeight(px, pz, preset.sandRipples) + 0.01;
      const sc = 0.45 + Math.random() * 1.35;
      dummy.position.set(px, py, pz);
      dummy.rotation.set(
        (Math.random() - 0.5) * 0.5,
        Math.random() * Math.PI * 2,
        (Math.random() - 0.5) * 0.5
      );
      dummy.scale.set(sc * (0.85 + Math.random() * 0.45), sc * (0.55 + Math.random() * 0.45), sc * (0.85 + Math.random() * 0.45));
      dummy.updateMatrix();
      pebbleMesh.setMatrixAt(i, dummy.matrix);

      // 碎石自然色差（深灰青、暖沙褐、浅灰石交替）
      const shade = 0.55 + Math.random() * 0.55;
      const warm = (Math.random() - 0.5) * 0.12;
      pCol.setRGB(shade * (0.76 + warm), shade * 0.78, shade * (0.76 - warm));
      pebbleMesh.setColorAt(i, pCol);
    }
    pebbleMesh.instanceMatrix.needsUpdate = true;
    if (pebbleMesh.instanceColor) pebbleMesh.instanceColor.needsUpdate = true;
    this.root.add(pebbleMesh);

    return placedRocks;
  }

  /**
   * 构造沿 3D 曲线自然渐细并带有机树干扭曲的沉木枝干几何体
   */
  _createTaperedBranchGeometry(points, rStart, rEnd, tubularSegments = 22, radialSegments = 9) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const frames = curve.computeFrenetFrames(tubularSegments, false);
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= tubularSegments; i++) {
      const t = i / tubularSegments;
      const center = curve.getPointAt(t);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      // 根部略微外扩，向梢端自然流畅渐细
      const baseR = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78)) * (1.0 + 0.16 * Math.exp(-t * 9.0));

      for (let j = 0; j <= radialSegments; j++) {
        const u = j / radialSegments;
        const theta = u * Math.PI * 2;
        // 树皮纵向棱纹微起伏，告别光滑塑料管
        const barkRipple = 1.0 + 0.11 * Math.sin(theta * 3.0 + t * 7.5) + 0.06 * Math.cos(theta * 5.0 - t * 11.0);
        const rad = baseR * barkRipple;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const nx = cosT * N.x + sinT * B.x;
        const ny = cosT * N.y + sinT * B.y;
        const nz = cosT * N.z + sinT * B.z;

        positions.push(center.x + rad * nx, center.y + rad * ny, center.z + rad * nz);
        normals.push(nx, ny, nz);
        uvs.push(u, t * 2.4);
      }
    }

    const row = radialSegments + 1;
    for (let i = 0; i < tubularSegments; i++) {
      for (let j = 0; j < radialSegments; j++) {
        const a = i * row + j;
        const b = (i + 1) * row + j;
        const c = (i + 1) * row + (j + 1);
        const d = i * row + (j + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * 5b. 新增写实水下沉木 / 杜鹃根（Driftwood）主景装饰
   * - 左右两侧各布置一组从青龙石缝优雅探出的多级分叉枯木，形成自然斜向视觉引导线
   * - 避开中央鱼群主要游道，并返回若干枝杈附着点供小水榕与莫斯苔藓自然寄生
   */
  _buildDriftwood(preset) {
    const { map: woodMap, bumpMap: woodBump } = createDriftwoodTextures();
    this.disposables.push(woodMap, woodBump);

    const woodMat = new THREE.MeshStandardMaterial({
      map: woodMap,
      bumpMap: woodBump,
      bumpScale: 0.06,
      color: 0xb89c84,
      roughness: 0.78,
      metalness: 0.04,
    });
    this._applyUnderwaterHardscapeShader(woodMat, preset, {
      causticGain: 0.46,
      mossGain: 0.28,
      cacheKey: 'driftwood',
    });
    this.disposables.push(woodMat);

    // 多组自然分叉的杜鹃根沉木（左侧主景斜向右上方舒展 + 右侧后景斜向左上方呼应）
    const branches = [
      // —— 左侧杜鹃根主干与 4 根优雅分枝 ——
      {
        r0: 0.28, r1: 0.032, seg: 26,
        pts: [
          [-6.4, -3.15, -2.95],
          [-5.4, -2.15, -2.45],
          [-4.2, -1.25, -1.95],
          [-2.9, -0.58, -1.55],
          [-1.75, 0.18, -1.35],
        ],
      },
      {
        r0: 0.15, r1: 0.022, seg: 18,
        pts: [
          [-4.8, -1.65, -2.20],
          [-4.25, -0.75, -1.65],
          [-3.75, 0.22, -1.20],
          [-3.15, 1.05, -0.95],
        ],
      },
      {
        r0: 0.13, r1: 0.020, seg: 16,
        pts: [
          [-3.55, -0.92, -1.75],
          [-2.65, -0.62, -1.10],
          [-1.95, -0.45, -0.55],
        ],
      },
      {
        r0: 0.11, r1: 0.018, seg: 14,
        pts: [
          [-5.25, -2.05, -2.35],
          [-5.85, -1.15, -1.45],
          [-6.35, -0.15, -0.85],
        ],
      },
      {
        r0: 0.16, r1: 0.028, seg: 14,
        pts: [
          [-5.35, -2.25, -2.30],
          [-4.65, -2.65, -1.35],
          [-4.05, -2.95, -0.65],
        ],
      },

      // —— 右侧中前景沉木主干与 3 根分枝（同步前移以紧嵌右侧青龙石缝） ——
      {
        r0: 0.26, r1: 0.030, seg: 24,
        pts: [
          [6.35, -3.10, -2.05],
          [5.35, -2.05, -1.65],
          [4.20, -1.12, -1.30],
          [2.95, -0.35, -1.10],
          [1.95, 0.35, -1.00],
        ],
      },
      {
        r0: 0.14, r1: 0.022, seg: 18,
        pts: [
          [4.80, -1.55, -1.48],
          [4.42, -0.55, -1.05],
          [3.92, 0.45, -0.82],
          [3.52, 1.25, -0.68],
        ],
      },
      {
        r0: 0.12, r1: 0.018, seg: 14,
        pts: [
          [3.65, -0.78, -1.20],
          [2.85, -0.72, -0.68],
          [2.25, -0.82, -0.25],
        ],
      },
      {
        r0: 0.15, r1: 0.026, seg: 14,
        pts: [
          [5.35, -2.18, -1.58],
          [4.80, -2.65, -0.75],
          [4.32, -2.96, -0.15],
        ],
      },
    ];

    for (const b of branches) {
      const geo = this._createTaperedBranchGeometry(b.pts, b.r0, b.r1, b.seg, 9);
      const mesh = new THREE.Mesh(geo, woodMat);
      this.root.add(mesh);
      this.disposables.push(geo);

      // 沿沉木粗干采样轻量级避障球，防止鱼直接穿透粗沉木主干
      if (b.r0 >= 0.14) {
        const curve = new THREE.CatmullRomCurve3(b.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
        const samples = 4;
        for (let k = 1; k < samples; k++) {
          const t = k / samples;
          const pt = curve.getPointAt(t);
          const rad = THREE.MathUtils.lerp(b.r0, b.r1, t) + 0.14;
          this.hardscapeObstacles.push({ x: pt.x, y: pt.y, z: pt.z, rx: rad, ry: rad, rz: rad });
        }
      }
    }

    // 返回沉木枝杈节点，用于自然附着小水榕与莫斯苔藓
    return [
      { x: -4.85, y: -1.62, z: -2.18, scale: 0.78 },
      { x: -3.55, y: -0.90, z: -1.72, scale: 0.66 },
      { x: -4.25, y: -0.72, z: -1.62, scale: 0.58 },
      { x: 4.80, y: -1.52, z: -1.48, scale: 0.76 },
      { x: 3.65, y: -0.76, z: -1.18, scale: 0.64 },
      { x: 4.42, y: -0.52, z: -1.04, scale: 0.56 },
    ];
  }

  /**
   * 5b. 写实螺旋扭兰 / 苦草（Vallisneria spiralis）：
   * - 高细分修长丝带叶片配合每株独立的螺旋扭转（aTwist），受光面随水流摇曳交替明暗闪烁
   * - 还原纵向平行叶脉与半透嫩绿网格纹，完整写入深度缓冲，支持鱼群穿行与实时水流轻拨
   */
  _buildSpiralVallisneria(preset, placedRocks = []) {
    const segY = 18;
    const segX = 4;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    for (let j = 0; j <= segY; j++) {
      const v = j / segY; // 0=根部, 1=叶尖
      // 扭兰经典修长丝带轮廓：根部收窄、中段匀称舒展、顶端柔尖
      const halfW = 0.082 * Math.sin(Math.pow(v, 0.62) * Math.PI * 0.90 + 0.20) * (1.0 - 0.82 * Math.pow(v, 3.0));
      const archZ = Math.pow(v, 1.85) * 0.16;
      for (let i = 0; i <= segX; i++) {
        const u = i / segX;
        const side = (u - 0.5) * 2.0;
        const cupZ = (1.0 - side * side) * 0.015 * (1.0 - v * 0.5);
        positions.push(side * halfW, v, archZ + cupZ);
        normals.push(side * 0.22, 0.06, 1.0);
        uvs.push(u, v);
      }
    }

    const row = segX + 1;
    for (let j = 0; j < segY; j++) {
      for (let i = 0; i < segX; i++) {
        const a = j * row + i;
        const b = j * row + (i + 1);
        const c = (j + 1) * row + (i + 1);
        const d = (j + 1) * row + i;
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    const bladeGeo = new THREE.BufferGeometry();
    bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    bladeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    bladeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    bladeGeo.setIndex(indices);
    bladeGeo.computeVertexNormals();

    // 多层次全屏覆盖扭兰丛（覆盖左右两侧至 ±8.1 与后景深处至 z=-4.9，形成前中后饱满景深）
    const clusters = [
      // —— 左侧远/中/前景高屏扭兰林 ——
      { x: -7.85, z: -3.85, count: 22, radius: 0.95, hMin: 3.1, hMax: 5.0, wScale: 1.24 },
      { x: -6.55, z: -3.35, count: 22, radius: 0.90, hMin: 2.9, hMax: 4.8, wScale: 1.20 },
      { x: -5.45, z: -2.65, count: 20, radius: 0.82, hMin: 2.6, hMax: 4.4, wScale: 1.18 },
      { x: -6.85, z: -1.15, count: 16, radius: 0.72, hMin: 2.2, hMax: 3.7, wScale: 1.10 },
      { x: -5.55, z: -0.35, count: 14, radius: 0.62, hMin: 1.7, hMax: 3.0, wScale: 1.04 },
      { x: -3.85, z: -2.15, count: 18, radius: 0.75, hMin: 2.3, hMax: 3.9, wScale: 1.14 },
      { x: -2.75, z: -0.65, count: 12, radius: 0.54, hMin: 1.6, hMax: 2.75, wScale: 1.00 }, // 中景穿行区
      { x: -4.85, z: 0.65, count: 12, radius: 0.52, hMin: 1.4, hMax: 2.35, wScale: 0.96 },  // 前景左侧框景

      // —— 后景深水连续扭兰林（z = -4.9 ~ -3.2，隐入蓝绿水雾拉开层次） ——
      { x: -3.15, z: -4.45, count: 20, radius: 0.92, hMin: 2.9, hMax: 4.7, wScale: 1.20 },
      { x: -1.45, z: -4.65, count: 20, radius: 0.92, hMin: 2.8, hMax: 4.6, wScale: 1.18 },
      { x: 0.35, z: -4.75, count: 20, radius: 0.95, hMin: 2.8, hMax: 4.6, wScale: 1.18 },
      { x: 2.15, z: -4.55, count: 20, radius: 0.92, hMin: 2.9, hMax: 4.7, wScale: 1.20 },
      { x: -1.15, z: -2.55, count: 14, radius: 0.64, hMin: 1.9, hMax: 3.2, wScale: 1.06 },
      { x: 0.85, z: -2.65, count: 14, radius: 0.64, hMin: 1.9, hMax: 3.2, wScale: 1.06 },

      // —— 右侧远/中/前景高屏扭兰林 ——
      { x: 7.75, z: -3.95, count: 22, radius: 0.95, hMin: 3.1, hMax: 5.0, wScale: 1.24 },
      { x: 6.45, z: -3.25, count: 22, radius: 0.90, hMin: 2.9, hMax: 4.8, wScale: 1.20 },
      { x: 5.25, z: -2.55, count: 20, radius: 0.82, hMin: 2.6, hMax: 4.4, wScale: 1.18 },
      { x: 6.75, z: -1.05, count: 16, radius: 0.72, hMin: 2.2, hMax: 3.7, wScale: 1.10 },
      { x: 5.35, z: -0.25, count: 14, radius: 0.62, hMin: 1.7, hMax: 3.0, wScale: 1.04 },
      { x: 3.75, z: -2.05, count: 18, radius: 0.75, hMin: 2.3, hMax: 3.9, wScale: 1.14 },
      { x: 2.85, z: -0.55, count: 12, radius: 0.54, hMin: 1.6, hMax: 2.75, wScale: 1.00 }, // 中景穿行区
      { x: 4.75, z: 0.72, count: 12, radius: 0.52, hMin: 1.4, hMax: 2.35, wScale: 0.96 },  // 前景右侧框景
    ];

    const totalBlades = clusters.reduce((sum, c) => sum + c.count, 0);
    const phaseArr = new Float32Array(totalBlades);
    const tintArr = new Float32Array(totalBlades);
    const twistArr = new Float32Array(totalBlades);

    const bladeMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uFishPos: this.sharedUniforms.uFishPos,
        uFogColor: { value: new THREE.Color(preset.fogColor) },
        uFogDensity: { value: preset.fogDensity },
        uCausticColor: { value: new THREE.Color(preset.causticColor) },
      },
      vertexShader: `
        attribute float aPhase;
        attribute float aTint;
        attribute float aTwist;
        uniform float uTime;
        uniform vec4 uFishPos[6];
        varying vec2 vUv;
        varying float vTint;
        varying float vFogDepth;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;

        void main() {
          vUv = uv;
          vTint = aTint;

          // 1. 局部螺旋扭转（还原扭兰标志性的优雅波浪螺旋丝带结构）
          float h = uv.y;
          float twistAngle = aTwist * pow(h, 1.12);
          float ct = cos(twistAngle);
          float st = sin(twistAngle);
          vec3 localPos = position;
          localPos.x = position.x * ct - position.z * st;
          localPos.z = position.x * st + position.z * ct;
          vec3 localNor = normal;
          localNor.x = normal.x * ct - normal.z * st;
          localNor.z = normal.x * st + normal.z * ct;

          vec4 worldPos = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
          float flex = pow(h, 1.62);

          // 2. 柔和连贯的水下洋流摇曳（主慢波 + 涡流微颤）
          float flowPhase = uTime * 1.05 + worldPos.x * 0.38 + worldPos.z * 0.32 + aPhase;
          float swayX = sin(flowPhase) * 0.28 + sin(flowPhase * 2.1 + 1.2) * 0.065;
          float swayZ = cos(flowPhase * 0.82 + aPhase * 0.7) * 0.14;
          worldPos.x += swayX * flex;
          worldPos.z += swayZ * flex;
          worldPos.y -= (swayX * swayX + swayZ * swayZ) * 0.22 * flex;

          // 3. 鱼儿穿行经过草丛时的实时水流轻拨交互
          for (int k = 0; k < 6; k++) {
            vec4 fp = uFishPos[k];
            vec3 diff = worldPos.xyz - fp.xyz;
            float dist = length(diff);
            float rad = fp.w;
            if (dist < rad && dist > 0.001) {
              float push = (1.0 - dist / rad);
              push = push * push * 0.36 * flex;
              vec2 pushXZ = normalize(diff.xz + vec2(0.0001, 0.0001));
              worldPos.x += pushXZ.x * push;
              worldPos.z += pushXZ.y * push;
            }
          }

          vWorldPos = worldPos.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * localNor);
          vec4 mvPos = viewMatrix * worldPos;
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uCausticColor;
        varying vec2 vUv;
        varying float vTint;
        varying float vFogDepth;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        ${GLSL_CAUSTICS_FUNC}

        void main() {
          // 写实沉水扭兰色阶：压低过艳荧光感，还原自然深橄榄绿 -> 饱满翡翠绿 -> 顶梢柔嫩黄绿
          vec3 rootCol = mix(vec3(0.04, 0.13, 0.04), vec3(0.06, 0.16, 0.05), vTint);
          vec3 midCol  = mix(vec3(0.06, 0.24, 0.07), vec3(0.11, 0.29, 0.08), vTint);
          vec3 tipCol  = mix(vec3(0.16, 0.39, 0.10), vec3(0.24, 0.44, 0.12), vTint);

          vec3 baseCol = mix(rootCol, midCol, smoothstep(0.0, 0.45, vUv.y));
          baseCol = mix(baseCol, tipCol, smoothstep(0.45, 1.0, vUv.y));

          // 根部接触阴影（Contact AO），让水草自然扎根沙中
          float rootAo = smoothstep(0.0, 0.24, vUv.y);
          baseCol *= mix(0.42, 1.0, rootAo);

          // 扭兰特有的精细纵向平行叶脉 + 极细横向薄叶格纹
          float paraVeins = pow(0.5 + 0.5 * cos((vUv.x - 0.5) * 31.4159), 4.0) * 0.16;
          float centerRib = exp(-pow((vUv.x - 0.5) * 9.0, 2.0)) * 0.12;
          float crossCell = (0.5 + 0.5 * sin(vUv.y * 140.0)) * 0.035;

          vec3 n = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
          vec3 lightDir = normalize(vec3(0.28, 0.90, 0.36));
          float diff = 0.38 + 0.62 * abs(dot(n, lightDir));

          // 克制自然的薄叶次表面透光（顶部迎光微透，不发塑料荧光）
          float backLight = pow(1.0 - abs(dot(n, normalize(vec3(0.0, 0.1, 1.0)))), 1.8);
          float translucency = (0.10 + 0.22 * pow(vUv.y, 1.35)) * (0.55 + 0.45 * backLight);
          vec3 col = baseCol * (diff + paraVeins + centerRib + crossCell) + vec3(0.09, 0.26, 0.06) * translucency;

          // 叶片实时接收顶部水波焦散斑驳光影
          float cVal = underwaterCaustics(vWorldPos.xz * 0.18 + vec2(vWorldPos.y * 0.06, 0.0), uTime * 0.46);
          col += uCausticColor * cVal * 0.11 * smoothstep(0.15, 0.95, vUv.y);

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const seagrassMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, totalBlades);
    seagrassMesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const c of clusters) {
      for (let i = 0; i < c.count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.sqrt(Math.random()) * c.radius;
        const rawX = c.x + Math.cos(ang) * dist;
        const rawZ = c.z + Math.sin(ang) * dist * 0.78;
        // 严格避开所有青龙石投影范围，保证扭兰全部从石缝与沙地自然长出，绝不穿石
        const safePt = this._pushOutsideRocks(rawX, rawZ, placedRocks, 0.16);
        if (!safePt.ok) continue;

        const bx = safePt.x;
        const bz = safePt.z;
        const by = this._getSandHeight(bx, bz, preset.sandRipples) - 0.06;
        const height = THREE.MathUtils.lerp(c.hMin, c.hMax, Math.random());
        const widthScale = c.wScale * (0.82 + Math.random() * 0.36);

        // 丛生中心略直、外围叶片略向外舒展倾角
        const lean = (dist / Math.max(c.radius, 0.1)) * 0.22;
        dummy.position.set(bx, by, bz);
        dummy.rotation.set(
          Math.sin(ang) * lean + (Math.random() - 0.5) * 0.12,
          Math.random() * Math.PI * 2,
          -Math.cos(ang) * lean + (Math.random() - 0.5) * 0.12
        );
        dummy.scale.set(widthScale, height, widthScale);
        dummy.updateMatrix();
        seagrassMesh.setMatrixAt(idx, dummy.matrix);

        phaseArr[idx] = Math.random() * Math.PI * 2;
        tintArr[idx] = Math.random();
        // 每片扭兰带 1.1 ~ 2.1 圈左旋或右旋自然螺旋扭转
        const dir = Math.random() > 0.5 ? 1 : -1;
        twistArr[idx] = dir * (6.8 + Math.random() * 5.8);
        idx++;
      }
    }
    seagrassMesh.count = idx;
    seagrassMesh.instanceMatrix.needsUpdate = true;

    bladeGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phaseArr, 1));
    bladeGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tintArr, 1));
    bladeGeo.setAttribute('aTwist', new THREE.InstancedBufferAttribute(twistArr, 1));

    this.root.add(seagrassMesh);
    this.disposables.push(bladeGeo, bladeMat);
  }

  /**
   * 5c. 写实附石/附木小水榕（Anubias barteri var. nana）：
   * - 匍匐根茎紧贴附着于青龙石顶面、石缝以及沉木枝杈，向上放射伸展出厚实革质的卵圆/心形宽叶片
   * - 程序化羽状叶脉 + 湿润革质高光 + 实时水波焦散斑驳 + 稳重小幅水流微摆
   */
  _buildAnubiasOnRocks(preset, placedRocks, woodMounts = []) {
    // 1. 构造“叶柄 + 饱满革质宽叶”一体化高细分网格（根部原点 y=0，向上外展至 y≈1.0, z≈0.68）
    const segL = 14;
    const segW = 8;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let j = 0; j <= segL; j++) {
      const v = j / segL; // 0..0.32 为细叶柄，0.32..1.0 为宽大心形/卵圆叶片
      let halfW;
      let y;
      let z;
      let cupDepth;

      if (v < 0.30) {
        const pt = v / 0.30;
        halfW = 0.018 * (1.0 - 0.18 * pt);
        y = pt * 0.34;
        z = pt * pt * 0.09;
        cupDepth = 0.008;
      } else {
        const lt = (v - 0.30) / 0.70; // 0=叶基, 1=叶尖
        // 水榕经典厚实宽卵圆形轮廓（叶基圆润微心形，中段丰满，叶尖柔和收钝尖）
        halfW = 0.255 * Math.sin(Math.pow(lt, 0.76) * Math.PI) * (1.0 + 0.16 * Math.sin(lt * Math.PI * 2.0) * (1.0 - lt));
        if (lt < 0.06) halfW = Math.max(halfW, 0.016);
        // 叶片舒展外翘并微微下垂的真实弧线
        y = 0.34 + Math.sin(lt * Math.PI * 0.78) * 0.38 - Math.pow(lt, 2.2) * 0.14;
        z = 0.09 + lt * 0.62;
        cupDepth = 0.048 * Math.sin(lt * Math.PI);
      }

      for (let i = 0; i <= segW; i++) {
        const u = i / segW;
        const side = (u - 0.5) * 2.0; // -1..1
        // 沿中央主叶脉形成自然浅 V 凹槽，叶缘微带波浪起伏
        const vGroove = Math.abs(side) * cupDepth;
        const edgeRipple = v >= 0.30 ? Math.sin((v - 0.30) * 19.0) * 0.011 * side * side : 0.0;
        positions.push(side * halfW, y + vGroove + edgeRipple, z);
        uvs.push(u, v);
      }
    }

    const row = segW + 1;
    for (let j = 0; j < segL; j++) {
      for (let i = 0; i < segW; i++) {
        const a = j * row + i;
        const b = j * row + (i + 1);
        const c = (j + 1) * row + (i + 1);
        const d = (j + 1) * row + i;
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    const leafGeo = new THREE.BufferGeometry();
    leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    leafGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    leafGeo.setIndex(indices);
    leafGeo.computeVertexNormals();

    // 挑选左、中、右及后景共 12 块青龙石 + 沉木枝杈节点附着小水榕，形成自然错落的革质宽叶层次
    const hostIndices = [1, 2, 5, 6, 8, 9, 12, 13, 16, 17, 19, 26];
    const leafInstances = [];

    // 同步用柔和深绿短圆柱表示紧贴石面与树皮的匍匐根茎（Rhizome）
    const rhizomeGeo = new THREE.CapsuleGeometry(0.036, 0.24, 4, 8);
    rhizomeGeo.rotateZ(Math.PI / 2);
    const rhizomeMat = new THREE.MeshStandardMaterial({
      color: 0x1b421f,
      roughness: 0.78,
      metalness: 0.04,
    });
    this.disposables.push(rhizomeGeo, rhizomeMat);

    const addAnubiasClump = (mountX, mountY, mountZ, clumpScale, leafCount) => {
      const rhizome = new THREE.Mesh(rhizomeGeo, rhizomeMat);
      rhizome.position.set(mountX, mountY + 0.02, mountZ);
      rhizome.rotation.y = Math.random() * Math.PI;
      rhizome.scale.setScalar(clumpScale);
      this.root.add(rhizome);

      for (let i = 0; i < leafCount; i++) {
        // 黄金角放射排列，确保叶片错落舒展、互不死板重叠
        const isInnerNew = i < 3;
        const yaw = i * 2.39996 + Math.random() * 0.35;
        const radialOff = isInnerNew ? 0.03 : 0.06 + Math.random() * 0.09;
        const sizeScale = clumpScale * (isInnerNew ? 0.58 + Math.random() * 0.16 : 0.78 + Math.random() * 0.30);
        const tiltPitch = isInnerNew ? -0.18 + Math.random() * 0.14 : 0.12 + Math.random() * 0.28;

        leafInstances.push({
          x: mountX + Math.cos(yaw) * radialOff * clumpScale,
          y: mountY,
          z: mountZ + Math.sin(yaw) * radialOff * clumpScale,
          yaw,
          pitch: tiltPitch,
          roll: (Math.random() - 0.5) * 0.22,
          scale: sizeScale,
          phase: Math.random() * Math.PI * 2,
          // 内圈新芽嫩绿，外圈老叶深翠厚实
          age: isInnerNew ? 0.1 + Math.random() * 0.25 : 0.55 + Math.random() * 0.45,
        });
      }
    };

    for (const rIdx of hostIndices) {
      const rock = placedRocks[rIdx];
      if (!rock) continue;
      const mountX = rock.x + (Math.random() - 0.5) * rock.sx * 0.22;
      const mountZ = rock.z + (Math.random() - 0.5) * rock.sz * 0.18;
      const mountY = rock.topY - 0.08;
      const clumpScale = THREE.MathUtils.clamp(0.52 + rock.sx * 0.28, 0.56, 0.96);
      addAnubiasClump(mountX, mountY, mountZ, clumpScale, 10 + Math.floor(Math.random() * 4));
    }

    // 沉木枝杈节点附生迷你小水榕（草缸经典“绑木水榕”造景手法）
    for (const wm of woodMounts) {
      addAnubiasClump(wm.x, wm.y + 0.04, wm.z, wm.scale, 8 + Math.floor(Math.random() * 3));
    }

    const totalLeaves = leafInstances.length;
    const phaseArr = new Float32Array(totalLeaves);
    const ageArr = new Float32Array(totalLeaves);

    const leafMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uFishPos: this.sharedUniforms.uFishPos,
        uFogColor: { value: new THREE.Color(preset.fogColor) },
        uFogDensity: { value: preset.fogDensity },
        uCausticColor: { value: new THREE.Color(preset.causticColor) },
      },
      vertexShader: `
        attribute float aPhase;
        attribute float aAge;
        uniform float uTime;
        uniform vec4 uFishPos[6];
        varying vec2 vUv;
        varying float vAge;
        varying float vFogDepth;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;

        void main() {
          vUv = uv;
          vAge = aAge;

          vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
          // 革质宽叶较厚实稳重，随水流产生温和舒缓的小幅点头微摆
          float flex = pow(uv.y, 1.8);
          float sway = sin(uTime * 1.35 + worldPos.x * 0.65 + aPhase);
          worldPos.x += sway * 0.042 * flex;
          worldPos.y += cos(uTime * 1.15 + aPhase) * 0.022 * flex;
          worldPos.z += sin(uTime * 0.95 + aPhase * 1.3) * 0.028 * flex;

          // 鱼群贴近石面游过时的柔和微拂动
          for (int k = 0; k < 6; k++) {
            vec4 fp = uFishPos[k];
            vec3 diff = worldPos.xyz - fp.xyz;
            float dist = length(diff);
            float rad = fp.w * 0.85;
            if (dist < rad && dist > 0.001) {
              float push = (1.0 - dist / rad);
              push = push * push * 0.14 * flex;
              vec2 pushXZ = normalize(diff.xz + vec2(0.0001, 0.0001));
              worldPos.x += pushXZ.x * push;
              worldPos.z += pushXZ.y * push;
            }
          }

          vWorldPos = worldPos.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vec4 mvPos = viewMatrix * worldPos;
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uCausticColor;
        varying vec2 vUv;
        varying float vAge;
        varying float vFogDepth;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        ${GLSL_CAUSTICS_FUNC}

        void main() {
          float isBlade = smoothstep(0.28, 0.34, vUv.y);
          float lt = clamp((vUv.y - 0.30) / 0.70, 0.0, 1.0);
          float sx = abs(vUv.x - 0.5) * 2.0; // 0=中央主叶脉, 1=叶缘

          // 老叶深墨绿厚实革质，内圈嫩芽清新明绿
          vec3 stemCol  = vec3(0.08, 0.22, 0.06);
          vec3 youngCol = vec3(0.11, 0.35, 0.09);
          vec3 oldCol   = vec3(0.03, 0.17, 0.06);
          vec3 leafCol  = mix(youngCol, oldCol, vAge);

          // 还原水榕标志性的清晰中央主脉 + 对称弧形羽状侧脉
          float midrib = exp(-pow(sx * 16.0, 2.0)) * (1.0 - lt * 0.45);
          float lateralCoord = lt * 9.5 - sx * 3.8;
          float lateralVeins = pow(max(0.0, cos(lateralCoord * 6.28318)), 10.0) * (1.0 - sx * 0.55) * smoothstep(0.05, 0.2, lt);
          float veinMask = clamp(midrib * 0.85 + lateralVeins * 0.42, 0.0, 1.0) * isBlade;

          vec3 baseCol = mix(stemCol, leafCol, isBlade);
          baseCol = mix(baseCol, baseCol * 1.48 + vec3(0.04, 0.09, 0.02), veinMask * 0.72);
          // 叶缘略深增加厚实立体感
          baseCol *= (1.0 - 0.16 * sx * sx * isBlade);

          vec3 n = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
          vec3 lightDir = normalize(vec3(0.30, 0.90, 0.42));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float diff = 0.36 + 0.64 * max(dot(n, lightDir), 0.0);

          // 水榕革质叶片特有的柔润顶光高光（Blinn-Phong）+ 流动水波焦散斑驳
          vec3 halfDir = normalize(lightDir + viewDir);
          float spec = pow(max(dot(n, halfDir), 0.0), 28.0) * 0.24 * isBlade;
          float cVal = underwaterCaustics(vWorldPos.xz * 0.18, uTime * 0.48);
          vec3 col = baseCol * diff + vec3(0.75, 0.95, 0.80) * spec + uCausticColor * cVal * 0.12 * isBlade * max(n.y, 0.1);

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const anubiasMesh = new THREE.InstancedMesh(leafGeo, leafMat, totalLeaves);
    anubiasMesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < totalLeaves; i++) {
      const lf = leafInstances[i];
      dummy.position.set(lf.x, lf.y, lf.z);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(lf.pitch, lf.yaw, lf.roll);
      dummy.scale.setScalar(lf.scale);
      dummy.updateMatrix();
      anubiasMesh.setMatrixAt(i, dummy.matrix);
      phaseArr[i] = lf.phase;
      ageArr[i] = lf.age;
    }
    anubiasMesh.instanceMatrix.needsUpdate = true;

    leafGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phaseArr, 1));
    leafGeo.setAttribute('aAge', new THREE.InstancedBufferAttribute(ageArr, 1));

    this.root.add(anubiasMesh);
    this.disposables.push(leafGeo, leafMat);
  }

  /**
   * 5d. 新增常见后景茎类水草森林：红宫廷 / 绿宫廷（Rotala rotundifolia）
   * - 单株包含纤细中茎 + 11 层沿茎交错轮生的小叶片，通过单个 InstancedMesh 渲染 210 株
   * - 沿着后景全宽（x ∈ [-8.4, +8.4], z ∈ [-5.3, -2.5]）密植成林，绿宫廷衬底、红宫廷点缀暖红顶芽，
   *   瞬间拉满 ADA 草缸标志性的丰盈后景层次与色彩对比
   */
  _buildStemPlants(preset, placedRocks = []) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    let vOff = 0;

    // 1. 中心细茎（4 棱微弯细杆，y 从 0 到 1）
    const stemSeg = 8;
    const stemR = 0.011;
    for (let j = 0; j <= stemSeg; j++) {
      const t = j / stemSeg;
      const swayX = Math.sin(t * 2.2) * 0.022;
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2;
        positions.push(swayX + Math.cos(ang) * stemR, t, Math.sin(ang) * stemR);
        normals.push(Math.cos(ang), 0, Math.sin(ang));
        uvs.push(0.05, t);
      }
    }
    for (let j = 0; j < stemSeg; j++) {
      for (let i = 0; i < 4; i++) {
        const ni = (i + 1) % 4;
        const a = vOff + j * 4 + i;
        const b = vOff + j * 4 + ni;
        const c = vOff + (j + 1) * 4 + ni;
        const d = vOff + (j + 1) * 4 + i;
        indices.push(a, b, d, b, c, d);
      }
    }
    vOff += (stemSeg + 1) * 4;

    // 2. 沿茎 11 层四叶轮生/对生小叶（中段丰满舒展，顶梢嫩芽紧凑略上翘）
    const layers = 11;
    for (let l = 0; l < layers; l++) {
      const h = 0.14 + (l / (layers - 1)) * 0.84;
      const stemX = Math.sin(h * 2.2) * 0.022;
      const leavesInLayer = l >= layers - 2 ? 4 : 3;
      const leafLen = (0.14 + 0.07 * Math.sin(h * Math.PI)) * (1.0 - 0.35 * Math.pow(h, 3.0));
      const leafW = leafLen * 0.44;
      const tiltUp = 0.22 + h * 0.42;

      for (let k = 0; k < leavesInLayer; k++) {
        const yaw = (k / leavesInLayer) * Math.PI * 2 + l * 1.18;
        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);
        const sx = -sy;
        const sz = cy;

        // 4 顶点菱形微弧小叶（叶基、左翼、右翼、叶尖）
        const p0 = [stemX, h, 0];
        const pL = [
          stemX + cy * leafLen * 0.48 + sx * leafW,
          h + leafLen * 0.48 * tiltUp + 0.014,
          sy * leafLen * 0.48 + sz * leafW,
        ];
        const pR = [
          stemX + cy * leafLen * 0.48 - sx * leafW,
          h + leafLen * 0.48 * tiltUp + 0.014,
          sy * leafLen * 0.48 - sz * leafW,
        ];
        const pTip = [
          stemX + cy * leafLen,
          h + leafLen * (tiltUp - 0.08),
          sy * leafLen,
        ];

        const nx = cy * 0.25;
        const ny = 0.92;
        const nz = sy * 0.25;

        positions.push(...p0, ...pL, ...pR, ...pTip);
        normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
        // u=0.5 区分叶片，v 存高度用于红宫廷顶梢发色渐变
        uvs.push(0.5, h, 0.2, h, 0.8, h, 0.5, Math.min(1.0, h + 0.04));
        indices.push(vOff, vOff + 1, vOff + 3, vOff, vOff + 3, vOff + 2);
        vOff += 4;
      }
    }

    const stemGeo = new THREE.BufferGeometry();
    stemGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    stemGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    stemGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    stemGeo.setIndex(indices);
    stemGeo.computeVertexNormals();

    // 打破整齐绿化带：后景采用高低剧烈起伏、前后波浪错落的野生群落；中前景增设低矮红/绿宫廷丛交错衔接
    const patches = [
      // —— 后景高低起伏的自然群落（高耸主峰 4.8~5.2 与低矮山谷 1.7~2.8 交替，z 从 -5.5 到 -2.7 错落） ——
      { x: -8.15, z: -4.85, count: 16, rad: 1.15, hMin: 2.9, hMax: 5.1, redRatio: 0.15 },
      { x: -6.35, z: -5.35, count: 22, rad: 1.25, hMin: 3.1, hMax: 5.0, redRatio: 0.88 }, // 左侧高耸红宫廷山头
      { x: -4.55, z: -3.65, count: 15, rad: 0.92, hMin: 1.8, hMax: 3.2, redRatio: 0.30 }, // 中后景低矮过渡谷
      { x: -3.35, z: -5.15, count: 18, rad: 1.10, hMin: 2.6, hMax: 4.4, redRatio: 0.12 },
      { x: -1.65, z: -5.45, count: 14, rad: 0.95, hMin: 1.7, hMax: 3.1, redRatio: 0.25 }, // 中央远景低谷（留出天际线呼吸感）
      { x: 0.05,  z: -4.75, count: 17, rad: 1.05, hMin: 2.2, hMax: 3.9, redRatio: 0.18 },
      { x: 1.85,  z: -5.30, count: 22, rad: 1.20, hMin: 3.0, hMax: 4.9, redRatio: 0.82 }, // 中右后景高耸红宫廷群
      { x: 3.75,  z: -3.95, count: 14, rad: 0.88, hMin: 1.8, hMax: 3.1, redRatio: 0.15 }, // 右后景低谷
      { x: 5.45,  z: -5.05, count: 20, rad: 1.18, hMin: 2.9, hMax: 4.9, redRatio: 0.78 }, // 右侧红宫廷高群
      { x: 7.45,  z: -4.45, count: 18, rad: 1.12, hMin: 2.8, hMax: 5.0, redRatio: 0.14 },

      // —— 中景石缝旁中矮错落宫廷簇（前后呼应，打破前空后满的断层） ——
      { x: -6.95, z: -2.25, count: 12, rad: 0.75, hMin: 1.35, hMax: 2.45, redRatio: 0.35 },
      { x: -4.65, z: -1.55, count: 11, rad: 0.65, hMin: 1.05, hMax: 1.95, redRatio: 0.80 }, // 左侧中景矮红宫廷
      { x: 4.55,  z: -1.45, count: 11, rad: 0.65, hMin: 1.05, hMax: 1.95, redRatio: 0.25 }, // 右侧中景矮绿宫廷
      { x: 6.85,  z: -2.15, count: 12, rad: 0.75, hMin: 1.35, hMax: 2.50, redRatio: 0.75 }, // 右翼中景红宫廷

      // —— 前景石群边缘低矮修剪迷你红/绿宫廷簇（与小水榕、前景牛毛草自然交错） ——
      { x: -5.35, z: 0.55,  count: 10, rad: 0.52, hMin: 0.68, hMax: 1.35, redRatio: 0.85 }, // 前左矮红宫廷
      { x: -3.65, z: 0.25,  count: 9,  rad: 0.48, hMin: 0.62, hMax: 1.20, redRatio: 0.20 }, // 前左内侧矮绿宫廷
      { x: -2.15, z: -0.95, count: 8,  rad: 0.45, hMin: 0.72, hMax: 1.35, redRatio: 0.75 }, // 左前石缝点缀矮红宫廷
      { x: 2.25,  z: -0.85, count: 8,  rad: 0.45, hMin: 0.72, hMax: 1.32, redRatio: 0.25 }, // 右前石缝点缀矮绿宫廷
      { x: 3.75,  z: 0.35,  count: 9,  rad: 0.48, hMin: 0.65, hMax: 1.25, redRatio: 0.85 }, // 前右内侧矮红宫廷
      { x: 5.25,  z: 0.65,  count: 10, rad: 0.52, hMin: 0.68, hMax: 1.38, redRatio: 0.20 }, // 前右矮绿宫廷
    ];

    const totalStems = patches.reduce((sum, p) => sum + p.count, 0);
    const phaseArr = new Float32Array(totalStems);
    const redArr = new Float32Array(totalStems);

    const stemMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uFishPos: this.sharedUniforms.uFishPos,
        uFogColor: { value: new THREE.Color(preset.fogColor) },
        uFogDensity: { value: preset.fogDensity },
        uCausticColor: { value: new THREE.Color(preset.causticColor) },
      },
      vertexShader: `
        attribute float aPhase;
        attribute float aRedness;
        uniform float uTime;
        uniform vec4 uFishPos[6];
        varying vec2 vUv;
        varying float vRedness;
        varying float vFogDepth;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;

        void main() {
          vUv = uv;
          vRedness = aRedness;
          vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
          float flex = pow(clamp(uv.y, 0.0, 1.0), 1.55);

          float flow = uTime * 0.96 + worldPos.x * 0.36 + worldPos.z * 0.30 + aPhase;
          float sx = sin(flow) * 0.22 + sin(flow * 2.0 + 0.8) * 0.05;
          float sz = cos(flow * 0.85 + aPhase) * 0.11;
          worldPos.x += sx * flex;
          worldPos.z += sz * flex;
          worldPos.y -= (sx * sx + sz * sz) * 0.16 * flex;

          for (int k = 0; k < 6; k++) {
            vec4 fp = uFishPos[k];
            vec3 diff = worldPos.xyz - fp.xyz;
            float dist = length(diff);
            float rad = fp.w;
            if (dist < rad && dist > 0.001) {
              float push = (1.0 - dist / rad);
              push = push * push * 0.28 * flex;
              vec2 pushXZ = normalize(diff.xz + vec2(0.0001, 0.0001));
              worldPos.x += pushXZ.x * push;
              worldPos.z += pushXZ.y * push;
            }
          }

          vWorldPos = worldPos.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vec4 mvPos = viewMatrix * worldPos;
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uCausticColor;
        varying vec2 vUv;
        varying float vRedness;
        varying float vFogDepth;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        ${GLSL_CAUSTICS_FUNC}

        void main() {
          float h = clamp(vUv.y, 0.0, 1.0);
          // 绿宫廷色阶：底叶深墨绿 -> 中段清新翠绿 -> 顶梢嫩黄绿
          vec3 gLow = vec3(0.04, 0.14, 0.05);
          vec3 gMid = vec3(0.08, 0.29, 0.08);
          vec3 gTop = vec3(0.22, 0.45, 0.12);
          vec3 greenCol = mix(mix(gLow, gMid, smoothstep(0.0, 0.52, h)), gTop, smoothstep(0.52, 1.0, h));

          // 红宫廷（Rotala H'ra）真实光照发色：底叶橄榄绿 -> 中段暖橙褐 -> 顶梢温润砖红/粉橙
          vec3 rLow = vec3(0.08, 0.16, 0.06);
          vec3 rMid = vec3(0.32, 0.22, 0.10);
          vec3 rTop = vec3(0.56, 0.21, 0.14);
          vec3 redCol = mix(mix(rLow, rMid, smoothstep(0.18, 0.62, h)), rTop, smoothstep(0.58, 1.0, h));

          vec3 baseCol = mix(greenCol, redCol, vRedness);
          // 根部压暗增加层次
          baseCol *= mix(0.45, 1.0, smoothstep(0.0, 0.26, h));

          vec3 n = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
          vec3 lightDir = normalize(vec3(0.25, 0.92, 0.34));
          float diff = 0.42 + 0.58 * abs(dot(n, lightDir));
          float cVal = underwaterCaustics(vWorldPos.xz * 0.17, uTime * 0.46);
          vec3 col = baseCol * diff + uCausticColor * cVal * 0.09 * smoothstep(0.25, 1.0, h);

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, totalStems);
    stemMesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const p of patches) {
      for (let i = 0; i < p.count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rNorm = Math.sqrt(Math.random());
        const dist = rNorm * p.rad;
        const rawX = p.x + Math.cos(ang) * dist;
        const rawZ = p.z + Math.sin(ang) * dist * 0.78;
        // 严格避开青龙石，确保所有宫廷草从石缝外侧沙地长出，绝不穿石
        const safePt = this._pushOutsideRocks(rawX, rawZ, placedRocks, 0.18);
        if (!safePt.ok) continue;

        const sx = safePt.x;
        const sz = safePt.z;
        const sy = this._getSandHeight(sx, sz, preset.sandRipples) - 0.08;
        // 丛心自然拔高、外围呈丘状阶梯变矮，彻底告别平头整齐感
        const domeFactor = 1.0 - rNorm * 0.34;
        const h = THREE.MathUtils.lerp(p.hMin, p.hMax, Math.pow(Math.random(), 0.82)) * domeFactor;
        const xzScale = (0.78 + Math.random() * 0.52) * (h < 1.5 ? 0.84 : 1.0);
        const lean = rNorm * 0.24;

        dummy.position.set(sx, sy, sz);
        dummy.rotation.set(
          Math.sin(ang) * lean + (Math.random() - 0.5) * 0.18,
          Math.random() * Math.PI * 2,
          -Math.cos(ang) * lean + (Math.random() - 0.5) * 0.18
        );
        dummy.scale.set(xzScale, h, xzScale);
        dummy.updateMatrix();
        stemMesh.setMatrixAt(idx, dummy.matrix);

        phaseArr[idx] = Math.random() * Math.PI * 2;
        redArr[idx] = Math.random() < p.redRatio ? (0.68 + Math.random() * 0.32) : (Math.random() * 0.14);
        idx++;
      }
    }
    stemMesh.count = idx;
    stemMesh.instanceMatrix.needsUpdate = true;
    stemGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phaseArr, 1));
    stemGeo.setAttribute('aRedness', new THREE.InstancedBufferAttribute(redArr, 1));

    this.root.add(stemMesh);
    this.disposables.push(stemGeo, stemMat);
  }

  /**
   * 5e. 新增前景迷你牛毛草（Eleocharis parvula）低矮丛生草簇
   * - 围绕青龙石脚下、沉木根部与左右前景砂床零星成簇，补齐“前景-中景-后景”摄影级纵深
   */
  _buildForegroundGrass(preset, placedRocks) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    let vOff = 0;

    // 单个实例包含 7 根长短弧度各异的纤细牛毛草叶
    const bladesPerTuft = 7;
    const segY = 5;
    for (let b = 0; b < bladesPerTuft; b++) {
      const yaw = (b / bladesPerTuft) * Math.PI * 2 + (b % 2) * 0.32;
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const bx0 = cy * (0.015 + (b % 3) * 0.014);
      const bz0 = sy * (0.015 + (b % 3) * 0.014);
      const bHeight = 0.24 + (b % 3) * 0.09;
      const arch = 0.08 + (b % 2) * 0.07;

      for (let j = 0; j <= segY; j++) {
        const t = j / segY;
        const w = 0.014 * (1.0 - t * 0.88);
        const rOut = Math.pow(t, 1.75) * arch;
        const cx = bx0 + cy * rOut;
        const cz = bz0 + sy * rOut;
        const y = t * bHeight - rOut * 0.25;
        const sx = -sy;
        const sz = cy;

        positions.push(cx - sx * w, y, cz - sz * w);
        positions.push(cx + sx * w, y, cz + sz * w);
        normals.push(cy * 0.3, 0.9, sy * 0.3, cy * 0.3, 0.9, sy * 0.3);
        uvs.push(0, t, 1, t);
      }

      for (let j = 0; j < segY; j++) {
        const a = vOff + j * 2;
        const b1 = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b1, c, b1, d, c);
      }
      vOff += (segY + 1) * 2;
    }

    const tuftGeo = new THREE.BufferGeometry();
    tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    tuftGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    tuftGeo.setIndex(indices);
    tuftGeo.computeVertexNormals();

    const tuftCount = 165;
    const phaseArr = new Float32Array(tuftCount);
    const tintArr = new Float32Array(tuftCount);

    const tuftMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uFogColor: { value: new THREE.Color(preset.fogColor) },
        uFogDensity: { value: preset.fogDensity },
        uCausticColor: { value: new THREE.Color(preset.causticColor) },
      },
      vertexShader: `
        attribute float aPhase;
        attribute float aTint;
        uniform float uTime;
        varying vec2 vUv;
        varying float vTint;
        varying float vFogDepth;
        varying vec3 vWorldPos;

        void main() {
          vUv = uv;
          vTint = aTint;
          vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
          float flex = uv.y * uv.y;
          float sway = sin(uTime * 1.45 + worldPos.x * 0.8 + aPhase);
          worldPos.x += sway * 0.045 * flex;
          worldPos.z += cos(uTime * 1.2 + aPhase) * 0.025 * flex;

          vWorldPos = worldPos.xyz;
          vec4 mvPos = viewMatrix * worldPos;
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uCausticColor;
        varying vec2 vUv;
        varying float vTint;
        varying float vFogDepth;
        varying vec3 vWorldPos;
        ${GLSL_CAUSTICS_FUNC}

        void main() {
          vec3 rootCol = vec3(0.05, 0.16, 0.04);
          vec3 tipCol = mix(vec3(0.14, 0.36, 0.09), vec3(0.22, 0.44, 0.11), vTint);
          vec3 col = mix(rootCol, tipCol, smoothstep(0.0, 1.0, vUv.y));
          float cVal = underwaterCaustics(vWorldPos.xz * 0.19, uTime * 0.48);
          col += uCausticColor * cVal * 0.14 * vUv.y;

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const tuftMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
    tuftMesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let i = 0; i < tuftCount; i++) {
      let rawX;
      let rawZ;
      if (i < 95) {
        // 紧贴前景与中景青龙石脚下外缘生长，柔化石沙接缝
        const rock = placedRocks[i % placedRocks.length];
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.max(rock.sx, rock.sz) * (1.06 + Math.random() * 0.42);
        rawX = rock.x + Math.cos(ang) * rad;
        rawZ = rock.z + Math.sin(ang) * rad * 0.88;
      } else {
        // 左右两侧前景草皮带（保留中央细沙溪流通道）
        const side = i % 2 === 0 ? -1 : 1;
        rawX = side * (2.2 + Math.random() * 4.4);
        rawZ = -1.2 + Math.random() * 2.55;
      }
      const safePt = this._pushOutsideRocks(rawX, rawZ, placedRocks, 0.10);
      if (!safePt.ok) continue;

      const tx = safePt.x;
      const tz = safePt.z;
      const ty = this._getSandHeight(tx, tz, preset.sandRipples) - 0.03;
      const sc = 0.72 + Math.random() * 0.78;
      dummy.position.set(tx, ty, tz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(sc, sc * (0.85 + Math.random() * 0.45), sc);
      dummy.updateMatrix();
      tuftMesh.setMatrixAt(idx, dummy.matrix);
      phaseArr[idx] = Math.random() * Math.PI * 2;
      tintArr[idx] = Math.random();
      idx++;
    }
    tuftMesh.count = idx;
    tuftMesh.instanceMatrix.needsUpdate = true;
    tuftGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phaseArr, 1));
    tuftGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tintArr, 1));

    this.root.add(tuftMesh);
    this.disposables.push(tuftGeo, tuftMat);
  }

  /**
   * 5f. 新增石面与沉木莫斯苔藓绒团（Java / Christmas Moss）
   * - 在青龙石脊背与沉木枝干节疤处点缀柔软细腻的深绿绒团，增强微距生态真实感
   */
  _buildMossClumps(preset, placedRocks, woodMounts = []) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    let vOff = 0;

    // 单团莫斯由 9 片交叉微弧绒叶构成蓬松小簇
    for (let k = 0; k < 9; k++) {
      const yaw = (k / 9) * Math.PI * 2 + (k % 2) * 0.25;
      const pitch = 0.28 + (k % 3) * 0.26;
      const len = 0.14 + (k % 3) * 0.04;
      const w = 0.055;
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const sx = -sy;
      const sz = cy;

      const p0 = [0, 0, 0];
      const pL = [cy * len * 0.5 + sx * w, len * 0.45 * pitch + 0.02, sy * len * 0.5 + sz * w];
      const pR = [cy * len * 0.5 - sx * w, len * 0.45 * pitch + 0.02, sy * len * 0.5 - sz * w];
      const pT = [cy * len, len * pitch, sy * len];

      positions.push(...p0, ...pL, ...pR, ...pT);
      normals.push(0, 1, 0, cy * 0.2, 0.95, sy * 0.2, cy * 0.2, 0.95, sy * 0.2, cy * 0.3, 0.9, sy * 0.3);
      uvs.push(0.5, 0, 0, 0.55, 1, 0.55, 0.5, 1);
      indices.push(vOff, vOff + 1, vOff + 3, vOff, vOff + 3, vOff + 2);
      vOff += 4;
    }

    const mossGeo = new THREE.BufferGeometry();
    mossGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    mossGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    mossGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    mossGeo.setIndex(indices);
    mossGeo.computeVertexNormals();

    const mounts = [];
    // 在部分主青龙石顶部与侧肩散布莫斯绒团
    for (let i = 0; i < placedRocks.length; i++) {
      if (i % 2 === 1 && placedRocks[i].sy < 0.4) continue;
      const r = placedRocks[i];
      const count = r.sx > 1.2 ? 4 : 2;
      for (let c = 0; c < count; c++) {
        mounts.push({
          x: r.x + (Math.random() - 0.5) * r.sx * 0.52,
          y: r.topY - 0.07 - Math.random() * r.sy * 0.14,
          z: r.z + (Math.random() - 0.5) * r.sz * 0.46,
          sc: 0.65 + Math.random() * 0.72,
        });
      }
    }
    // 在沉木枝杈节点点缀莫斯绒团
    for (const wm of woodMounts) {
      for (let c = 0; c < 3; c++) {
        mounts.push({
          x: wm.x + (Math.random() - 0.5) * 0.32,
          y: wm.y + (Math.random() - 0.3) * 0.14,
          z: wm.z + (Math.random() - 0.5) * 0.28,
          sc: 0.58 + Math.random() * 0.55,
        });
      }
    }

    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x265c24,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    this._applyUnderwaterHardscapeShader(mossMat, preset, {
      causticGain: 0.35,
      mossGain: 0.0,
      cacheKey: 'moss_clumps',
    });
    this.disposables.push(mossGeo, mossMat);

    const mossMesh = new THREE.InstancedMesh(mossGeo, mossMat, mounts.length);
    mossMesh.frustumCulled = false;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < mounts.length; i++) {
      const m = mounts[i];
      dummy.position.set(m.x, m.y, m.z);
      dummy.rotation.set((Math.random() - 0.5) * 0.35, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.35);
      dummy.scale.setScalar(m.sc);
      dummy.updateMatrix();
      mossMesh.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.30 + (Math.random() - 0.5) * 0.04, 0.50, 0.20 + Math.random() * 0.12);
      mossMesh.setColorAt(i, col);
    }
    mossMesh.instanceMatrix.needsUpdate = true;
    if (mossMesh.instanceColor) mossMesh.instanceColor.needsUpdate = true;
    this.root.add(mossMesh);
  }

  /**
   * 1. 全景水下渐变穹顶（上下自然水色散射过渡，绝无单色死板感）
   */
  _buildUnderwaterDome(preset) {
    const geo = new THREE.SphereGeometry(24, 32, 24);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(preset.domeTop) },
        uMid: { value: new THREE.Color(preset.domeMid) },
        uBot: { value: new THREE.Color(preset.domeBot) },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBot;
        varying vec3 vWorldDir;
        void main() {
          float y = vWorldDir.y;
          vec3 col = mix(uBot, uMid, smoothstep(-0.45, 0.08, y));
          col = mix(col, uTop, smoothstep(0.05, 0.72, y));
          // 中央上方柔和透光晕
          float topGlow = pow(clamp(y * 0.85 + 0.25, 0.0, 1.0), 3.0) * 0.22;
          col += uTop * topGlow;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(geo, mat);
    this.root.add(dome);
    this.disposables.push(geo, mat);
  }

  /**
   * 在顶部 3D 水面与底部焦散上激发一圈真实向外扩散的立体水波涟漪
   */
  triggerSurfaceRipple(worldX, worldZ) {
    const key = `uRipple${this._rippleSlot}`;
    this.sharedUniforms[key].value.set(worldX, worldZ, this.sharedUniforms.uTime.value);
    this._rippleSlot = (this._rippleSlot + 1) % 3;
  }

  /**
   * 2. 顶部 3D 实时波动水面（横向无边贯通全屏，仅在前后纵深处柔和淡出，彻底消除两侧暗边）
   */
  _buildWaterSurface(preset) {
    const geo = new THREE.PlaneGeometry(42, 16, 84, 44);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uRipple0: this.sharedUniforms.uRipple0,
        uRipple1: this.sharedUniforms.uRipple1,
        uRipple2: this.sharedUniforms.uRipple2,
        uColor: { value: new THREE.Color(preset.waterColor) },
        uOpacity: { value: preset.waterOpacity },
      },
      vertexShader: `
        uniform float uTime;
        uniform vec3 uRipple0;
        uniform vec3 uRipple1;
        uniform vec3 uRipple2;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vWaveH;
        varying float vRippleGlow;

        float evalRipple(vec2 xz, vec3 rip, float time, out float glow) {
          glow = 0.0;
          float age = time - rip.z;
          if (age <= 0.0 || age > 3.2) return 0.0;
          float d = length(xz - rip.xy);
          float front = age * 2.55;
          float band = exp(-abs(d - front) * 1.95) * exp(-age * 1.05);
          float osc = sin((d - front) * 8.2);
          glow = pow(max(0.0, osc), 2.0) * band;
          return osc * 0.16 * band;
        }

        void main() {
          vUv = uv;
          vec3 pos = position;
          float w1 = sin(pos.x * 0.85 + uTime * 1.25 + pos.z * 0.45) * 0.09;
          float w2 = cos(pos.x * 1.45 - uTime * 0.95 - pos.z * 1.15) * 0.055;
          float w3 = sin((pos.x - pos.z) * 2.1 + uTime * 1.8) * 0.03;

          vec2 worldXZ = pos.xz + vec2(0.0, -0.8);
          float g0, g1, g2;
          float rH = evalRipple(worldXZ, uRipple0, uTime, g0)
                   + evalRipple(worldXZ, uRipple1, uTime, g1)
                   + evalRipple(worldXZ, uRipple2, uTime, g2);

          pos.y += w1 + w2 + w3 + rH;
          vWaveH = w1 + w2 + w3 + rH;
          vRippleGlow = clamp(g0 + g1 + g2, 0.0, 1.5);
          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vWaveH;
        varying float vRippleGlow;
        ${GLSL_CAUSTICS_FUNC}
        void main() {
          // 仅在前后纵深（vUv.y）柔和渐隐，横向贯通全屏左右不产生暗边阴影
          float depthFade = 1.0 - smoothstep(0.32, 0.98, abs(vUv.y - 0.5) * 2.0);
          float sideSoft = 1.0 - smoothstep(0.78, 1.0, abs(vUv.x - 0.5) * 2.0);
          float edgeFade = depthFade * sideSoft;
          float caustic = underwaterCaustics(vWorldPos.xz * 0.14 + vec2(uTime * 0.015, 0.0), uTime * 0.55);
          float crest = smoothstep(-0.08, 0.14, vWaveH);
          vec3 col = uColor * (0.45 + caustic * 0.85 + crest * 0.55)
                   + vec3(0.85, 0.96, 1.0) * (pow(crest, 3.0) * 0.5 + vRippleGlow * 0.95);
          float alpha = edgeFade * (uOpacity * (0.35 + caustic * 0.55 + crest * 0.35) + vRippleGlow * 0.45);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
        }
      `,
    });

    const surface = new THREE.Mesh(geo, mat);
    surface.position.set(0, 2.92, -0.8);
    this.root.add(surface);
    this.disposables.push(geo, mat);
  }

  /**
   * 3. 底部 3D 波纹沙床 / 暗黑镜面底板 + 实时双层流动水波焦散网纹（横向贯通全屏，无两侧暗边）
   */
  _buildCausticsFloor(preset) {
    const geo = new THREE.PlaneGeometry(42, 16, 84, 44);
    geo.rotateX(-Math.PI / 2);

    // 若 preset 开启沙纹起伏，则为底床塑造细腻流畅的自然水下沙丘波纹
    if (preset.sandRipples > 0.001) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const dune =
          Math.sin(x * 0.45 + z * 0.25) * preset.sandRipples +
          Math.cos(x * 1.15 - z * 0.85) * preset.sandRipples * 0.42 +
          Math.sin(z * 1.9 + x * 0.4) * preset.sandRipples * 0.18;
        pos.setY(i, dune);
      }
      geo.computeVertexNormals();
    }

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uBaseColor: { value: new THREE.Color(preset.floorBaseColor) },
        uCausticColor: { value: new THREE.Color(preset.causticColor) },
        uCausticStrength: { value: preset.causticStrength },
        uFogColor: { value: new THREE.Color(preset.fogColor) },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;
        void main() {
          vUv = uv;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uBaseColor;
        uniform vec3 uCausticColor;
        uniform float uCausticStrength;
        uniform vec3 uFogColor;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;
        ${GLSL_CAUSTICS_FUNC}
        void main() {
          // 细腻水下沙粒微质感 + 柔和顶光漫反射
          vec3 lightDir = normalize(vec3(0.25, 0.92, 0.28));
          float diff = 0.55 + 0.45 * clamp(dot(normalize(vNormalW), lightDir), 0.0, 1.0);
          float grain = fract(sin(dot(floor(vWorldPos.xz * 26.0), vec2(12.9898, 78.233))) * 43758.5453);
          vec3 base = uBaseColor * diff * (0.94 + grain * 0.12);

          // 实时流动水波焦散网纹（横向贯通全屏两侧，仅在前后纵深处柔和融入水雾）
          float depthDist = abs(vUv.y - 0.5) * 2.0;
          float sideDist = abs(vUv.x - 0.5) * 2.0;
          float centerFocus = (1.0 - smoothstep(0.25, 0.96, depthDist)) * (1.0 - smoothstep(0.75, 1.0, sideDist));
          float c1 = underwaterCaustics(vWorldPos.xz * 0.16, uTime * 0.48);
          float c2 = underwaterCaustics(vWorldPos.xz * 0.23 + vec2(1.7, -0.9), uTime * 0.36);
          float caustics = (c1 * 0.72 + c2 * 0.42) * centerFocus * uCausticStrength;

          vec3 col = base + uCausticColor * caustics;
          // 仅前后远处雾化衔接穹顶背景，彻底消除左右两侧平面暗影边界
          float fogFactor = max(smoothstep(0.42, 0.98, depthDist), smoothstep(0.78, 1.0, sideDist));
          col = mix(col, uFogColor, fogFactor);
          float alpha = 1.0 - max(smoothstep(0.72, 1.0, depthDist), smoothstep(0.84, 1.0, sideDist));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const floor = new THREE.Mesh(geo, mat);
    floor.position.set(0, -2.92, -0.9);
    this.root.add(floor);
    this.disposables.push(geo, mat);
  }

  /**
   * 4. 实时 GLSL 体积丁达尔光束（宽幅铺满全屏，柔和过渡无两侧暗边）
   */
  _buildVolumetricGodRays(preset) {
    const geo = new THREE.PlaneGeometry(32.0, 8.2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uColor: { value: new THREE.Color(preset.rayColor) },
        uStrength: { value: preset.rayStrength },
        uTilt: { value: preset.rayAngle },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uStrength;
        uniform float uTilt;
        varying vec2 vUv;
        void main() {
          // 沿光照斜角扭转采样坐标，使光柱自然斜射穿透水体
          float y = vUv.y; // 0=底, 1=顶
          float x = (vUv.x - 0.5) + (1.0 - y) * uTilt;

          // 多组随水面波浪同步晃动的光束丝带
          float b1 = pow(0.5 + 0.5 * sin(x * 16.0 + uTime * 0.45), 4.0);
          float b2 = pow(0.5 + 0.5 * sin(x * 27.0 - uTime * 0.32 + 1.8), 5.0);
          float b3 = pow(0.5 + 0.5 * sin(x * 9.5 + uTime * 0.22 - 0.7), 3.0);
          float beams = b1 * 0.55 + b2 * 0.45 + b3 * 0.35;

          // 上强下弱的真实水下光衰减 + 极宽幅柔和横向过渡（铺满屏幕两侧，无平面阴影截断）
          float vFade = smoothstep(0.0, 0.88, y) * (1.0 - smoothstep(0.92, 1.0, y));
          float hFade = exp(-x * x * 1.4);
          float alpha = beams * vFade * hFade * uStrength;

          gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.65));
        }
      `,
    });

    // 前后两层轻微错开 Z 深度，随视差晃动产生真实立体光幕纵深
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(i === 0 ? -0.3 : 0.4, 0.45, -2.6 - i * 1.4);
      this.root.add(m);
      this.rayMeshes.push(m);
    }
    this.disposables.push(geo, mat);
  }

  _clearProps() {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    for (const d of this.disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
    this.disposables = [];
    this.rayMeshes = [];
    this.hardscapeObstacles = [];
  }

  update(dt, elapsed) {
    this.sharedUniforms.uTime.value = elapsed;

    // 1. 3D 晶莹折射水泡缓升与轻微摇曳扁平形变
    for (let i = 0; i < this.bubbleCount; i++) {
      const m = this.bubbleMeta[i];
      m.y += m.speed * dt;
      m.x += Math.sin(elapsed * 2.0 + m.wobblePhase) * m.wobbleAmp * dt;
      if (m.y > 2.85) {
        m.y = -2.85;
        m.x = (Math.random() - 0.5) * 16.5;
      }
      const squash = 1.0 + Math.sin(elapsed * 4.2 + m.wobblePhase) * 0.08;
      this._dummy.position.set(m.x, m.y, m.z);
      this._dummy.scale.set(m.radius * squash, m.radius / squash, m.radius * squash);
      this._dummy.updateMatrix();
      this.bubbleMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.bubbleMesh.instanceMatrix.needsUpdate = true;

    // 2. 悬浮微尘柔和漂浮
    const dPos = this.dustPoints.geometry.attributes.position;
    for (let i = 0; i < this.dustMeta.length; i++) {
      const m = this.dustMeta[i];
      let x = dPos.getX(i) + (m.vx + Math.sin(elapsed * 0.6 + m.phase) * 0.03) * dt;
      let y = dPos.getY(i) + m.vy * dt;
      if (y > 3.1) y = -3.0;
      if (x > 9.2) x = -9.2;
      if (x < -9.2) x = 9.2;
      dPos.setXY(i, x, y);
    }
    dPos.needsUpdate = true;
  }

  dispose() {
    this._clearProps();
    this.bubbleGeo.dispose();
    this.bubbleMat.dispose();
    this.dustPoints.geometry.dispose();
    this.dustMat.dispose();
    this.dustTex.dispose();
  }
}

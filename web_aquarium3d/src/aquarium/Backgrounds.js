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
    desc: '细沙溪石 · 螺旋扭兰与附石小水榕',
    bgColor: 0x051c24,
    fogColor: 0x072630,
    fogDensity: 0.044,
    domeTop: 0x1e8896,
    domeMid: 0x0a3b45,
    domeBot: 0x05191f,
    ambientColor: 0x86b8a8,
    ambientIntensity: 1.5,
    keyLightColor: 0xfff6e0,
    keyLightIntensity: 3.15,
    rimLightColor: 0x82f0c8,
    rimLightIntensity: 1.75,
    fillLightColor: 0xd6f4eb,
    fillLightIntensity: 1.38,
    waterColor: 0x9cf2e8,
    waterOpacity: 0.52,
    floorBaseColor: 0x8c7858,
    causticColor: 0xd9f7d4,
    causticStrength: 0.72,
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

    // 5. 生态水草造景：自然溪流石群 + 螺旋扭兰（可穿行摇曳）+ 附石小水榕（革质宽叶）
    if (preset.hasAquascape) {
      const placedRocks = this._buildSandRocks(preset);
      this._buildSpiralVallisneria(preset);
      this._buildAnubiasOnRocks(preset, placedRocks);
    }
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
   * 5a. 写实水下溪流石与叠石造景（不规则噪点雕刻河石 + 顶部自然水下苔藓与湿润石纹）
   */
  _buildSandRocks(preset) {
    // 构造 3 种自然风化的不规则河石几何体（略扁圆润带棱面）
    const rockGeos = [];
    const seeds = [1.3, 4.7, 8.9];
    for (const seed of seeds) {
      const geo = new THREE.IcosahedronGeometry(1.0, 3);
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);
        const n1 = Math.sin(vx * 3.1 + seed) * Math.cos(vy * 2.8 - vz * 2.4);
        const n2 = Math.sin((vx + vz) * 5.6 - seed * 1.7) * Math.cos(vy * 4.9 + vx * 3.2);
        const disp = 0.86 + n1 * 0.16 + n2 * 0.06;
        // 底部略微压平以便稳稳嵌在沙床中
        const ySquash = vy < 0 ? 0.56 : 0.72;
        vx *= disp;
        vy *= disp * ySquash;
        vz *= disp * 0.88;
        pos.setXYZ(i, vx, vy, vz);

        // 顶点自然石色：底部深湿石褐灰、侧面青灰岩、顶部带一丝水下橄榄青苔微晕
        const topFactor = THREE.MathUtils.clamp((vy + 0.1) * 1.35, 0, 1);
        const grain = 0.88 + 0.22 * (0.5 + 0.5 * Math.sin(vx * 11.0 + vz * 13.0 + seed));
        const r = THREE.MathUtils.lerp(0.24, 0.34, topFactor) * grain;
        const g = THREE.MathUtils.lerp(0.26, 0.42, topFactor) * grain;
        const b = THREE.MathUtils.lerp(0.27, 0.33, topFactor) * grain;
        colors[i * 3] = r;
        colors[i * 3 + 1] = g;
        colors[i * 3 + 2] = b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      rockGeos.push(geo);
      this.disposables.push(geo);
    }

    const rockMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.06,
    });
    this.disposables.push(rockMat);

    // 错落有致的左右主景叠石群 + 中景零散溪流卵石（留出鱼缸中段开阔游动与穿行空间）
    const rockSpecs = [
      // 左侧石群（高低层次）
      { x: -3.9, z: -1.8, sx: 1.35, sy: 0.95, sz: 1.05, ry: 0.4, g: 0 },
      { x: -2.9, z: -2.1, sx: 0.92, sy: 0.72, sz: 0.82, ry: 1.8, g: 1 },
      { x: -3.2, z: -1.1, sx: 0.68, sy: 0.46, sz: 0.62, ry: 2.5, g: 2 },
      { x: -4.4, z: -0.4, sx: 0.78, sy: 0.52, sz: 0.66, ry: 0.9, g: 1 },
      { x: -2.3, z: -0.8, sx: 0.42, sy: 0.26, sz: 0.38, ry: 1.1, g: 2 },
      { x: -3.6, z: 0.55, sx: 0.52, sy: 0.30, sz: 0.45, ry: 2.1, g: 0 },
      // 右侧石群（与左侧形成自然三角造景构图）
      { x: 3.8, z: -1.9, sx: 1.45, sy: 1.05, sz: 1.12, ry: 2.3, g: 1 },
      { x: 2.75, z: -1.5, sx: 0.86, sy: 0.62, sz: 0.76, ry: 0.6, g: 0 },
      { x: 3.3, z: -0.65, sx: 0.62, sy: 0.40, sz: 0.55, ry: 1.4, g: 2 },
      { x: 4.35, z: 0.25, sx: 0.74, sy: 0.48, sz: 0.64, ry: 2.8, g: 0 },
      { x: 2.1, z: -2.3, sx: 0.72, sy: 0.48, sz: 0.62, ry: 1.9, g: 2 },
      { x: 3.1, z: 0.65, sx: 0.46, sy: 0.28, sz: 0.40, ry: 0.3, g: 1 },
      // 中后景与前景点缀溪流鹅卵石
      { x: -0.95, z: -2.25, sx: 0.76, sy: 0.50, sz: 0.65, ry: 1.2, g: 0 },
      { x: 0.35, z: -2.45, sx: 0.95, sy: 0.62, sz: 0.78, ry: 2.6, g: 1 },
      { x: 1.15, z: -1.95, sx: 0.52, sy: 0.34, sz: 0.46, ry: 0.7, g: 2 },
      { x: -1.35, z: 0.35, sx: 0.36, sy: 0.20, sz: 0.32, ry: 1.5, g: 2 },
      { x: 0.85, z: 0.48, sx: 0.32, sy: 0.18, sz: 0.28, ry: 2.2, g: 0 },
      { x: -0.15, z: -0.95, sx: 0.38, sy: 0.22, sz: 0.34, ry: 0.5, g: 1 },
    ];

    const placedRocks = [];
    for (const s of rockSpecs) {
      const mesh = new THREE.Mesh(rockGeos[s.g], rockMat);
      const groundY = this._getSandHeight(s.x, s.z, preset.sandRipples);
      const centerY = groundY + s.sy * 0.24;
      mesh.scale.set(s.sx, s.sy, s.sz);
      mesh.rotation.set((Math.random() - 0.5) * 0.22, s.ry, (Math.random() - 0.5) * 0.22);
      // 略微下沉埋入沙床，避免边缘悬空
      mesh.position.set(s.x, centerY, s.z);
      this.root.add(mesh);
      placedRocks.push({ ...s, centerY, topY: centerY + s.sy * 0.62 });
    }
    return placedRocks;
  }

  /**
   * 5b. 写实螺旋扭兰 / 苦草（Vallisneria spiralis）：
   * - 高细分修长丝带叶片配合每株独立的螺旋扭转（aTwist），受光面随水流摇曳交替明暗闪烁
   * - 还原纵向平行叶脉与半透嫩绿网格纹，完整写入深度缓冲，支持鱼群穿行与实时水流轻拨
   */
  _buildSpiralVallisneria(preset) {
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

    // 多层次自然扭兰丛（后景高株 + 中景鱼群穿行带 + 两侧前景纵深遮挡）
    const clusters = [
      { x: -3.75, z: -2.05, count: 22, radius: 0.78, hMin: 2.6, hMax: 4.3, wScale: 1.22 },
      { x: -2.45, z: -1.65, count: 18, radius: 0.68, hMin: 2.1, hMax: 3.6, wScale: 1.12 },
      { x: -2.75, z: -0.45, count: 15, radius: 0.58, hMin: 1.8, hMax: 3.05, wScale: 1.05 }, // 中景穿行区
      { x: -3.95, z: 0.45, count: 12, radius: 0.48, hMin: 1.45, hMax: 2.4, wScale: 0.98 },  // 前景左侧层次
      { x: -1.05, z: -2.05, count: 18, radius: 0.68, hMin: 2.0, hMax: 3.4, wScale: 1.10 },
      { x: -1.15, z: -0.35, count: 11, radius: 0.46, hMin: 1.45, hMax: 2.45, wScale: 0.95 }, // 中景穿行草簇
      { x: 0.65, z: -2.20, count: 18, radius: 0.76, hMin: 2.2, hMax: 3.7, wScale: 1.15 },
      { x: 1.20, z: -0.55, count: 12, radius: 0.48, hMin: 1.5, hMax: 2.55, wScale: 0.98 },   // 中景穿行草簇
      { x: 2.55, z: -1.80, count: 20, radius: 0.72, hMin: 2.2, hMax: 3.8, wScale: 1.16 },
      { x: 3.85, z: -1.50, count: 22, radius: 0.78, hMin: 2.5, hMax: 4.2, wScale: 1.20 },
      { x: 2.95, z: -0.15, count: 14, radius: 0.56, hMin: 1.7, hMax: 2.95, wScale: 1.04 },   // 中景穿行区
      { x: 3.70, z: 0.62, count: 11, radius: 0.46, hMin: 1.35, hMax: 2.2, wScale: 0.95 },    // 前景右侧层次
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
          float flowPhase = uTime * 1.12 + worldPos.x * 0.40 + worldPos.z * 0.34 + aPhase;
          float swayX = sin(flowPhase) * 0.28 + sin(flowPhase * 2.15 + 1.2) * 0.07;
          float swayZ = cos(flowPhase * 0.84 + aPhase * 0.7) * 0.15;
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
        varying vec2 vUv;
        varying float vTint;
        varying float vFogDepth;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;

        void main() {
          // 还原扭兰从根部浅嫩绿芯 -> 中段饱满翠绿 -> 叶尖透亮黄绿的活体渐变
          vec3 rootCol = mix(vec3(0.11, 0.28, 0.06), vec3(0.16, 0.33, 0.07), vTint);
          vec3 midCol  = mix(vec3(0.06, 0.32, 0.08), vec3(0.12, 0.38, 0.09), vTint);
          vec3 tipCol  = mix(vec3(0.18, 0.48, 0.11), vec3(0.26, 0.54, 0.13), vTint);

          vec3 baseCol = mix(rootCol, midCol, smoothstep(0.0, 0.42, vUv.y));
          baseCol = mix(baseCol, tipCol, smoothstep(0.45, 1.0, vUv.y));

          // 扭兰特有的精细纵向平行叶脉 + 极细横向薄叶格纹
          float paraVeins = pow(0.5 + 0.5 * cos((vUv.x - 0.5) * 31.4159), 4.0) * 0.18;
          float centerRib = exp(-pow((vUv.x - 0.5) * 9.0, 2.0)) * 0.14;
          float crossCell = (0.5 + 0.5 * sin(vUv.y * 140.0)) * 0.04;

          vec3 n = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
          vec3 lightDir = normalize(vec3(0.32, 0.88, 0.38));
          float diff = 0.42 + 0.58 * abs(dot(n, lightDir));

          // 半透明薄叶次表面散射透光（螺旋翻面迎光时泛起嫩翡翠光泽）
          float backLight = pow(1.0 - abs(dot(n, normalize(vec3(0.0, 0.1, 1.0)))), 1.6);
          float translucency = (0.20 + 0.34 * pow(vUv.y, 1.1)) * (0.65 + 0.35 * backLight);
          vec3 col = baseCol * (diff + paraVeins + centerRib + crossCell) + vec3(0.16, 0.44, 0.09) * translucency;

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
        const bx = c.x + Math.cos(ang) * dist;
        const bz = c.z + Math.sin(ang) * dist * 0.78;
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
    seagrassMesh.instanceMatrix.needsUpdate = true;

    bladeGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phaseArr, 1));
    bladeGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tintArr, 1));
    bladeGeo.setAttribute('aTwist', new THREE.InstancedBufferAttribute(twistArr, 1));

    this.root.add(seagrassMesh);
    this.disposables.push(bladeGeo, bladeMat);
  }

  /**
   * 5c. 写实附石小水榕（Anubias barteri var. nana）：
   * - 匍匐根茎紧贴附着于溪流石顶面与石缝，向上放射伸展出厚实革质的卵圆/心形宽叶片
   * - 程序化羽状叶脉 + 湿润革质高光 + 稳重小幅水流轻点头摆动，丰富中前景石群层次
   */
  _buildAnubiasOnRocks(preset, placedRocks) {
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

    // 挑选 8 块视觉层次佳的主景与中前景溪流石附着小水榕（涵盖左、中、右与前景卵石）
    const hostIndices = [0, 2, 5, 6, 7, 8, 11, 13];
    const leafInstances = [];

    // 同步用柔和深绿短圆柱表示紧贴石面的匍匐根茎（Rhizome）
    const rhizomeGeo = new THREE.CapsuleGeometry(0.036, 0.24, 4, 8);
    rhizomeGeo.rotateZ(Math.PI / 2);
    const rhizomeMat = new THREE.MeshStandardMaterial({
      color: 0x1e4a22,
      roughness: 0.78,
      metalness: 0.04,
    });
    this.disposables.push(rhizomeGeo, rhizomeMat);

    for (const rIdx of hostIndices) {
      const rock = placedRocks[rIdx];
      if (!rock) continue;

      const mountX = rock.x + (Math.random() - 0.5) * rock.sx * 0.24;
      const mountZ = rock.z + (Math.random() - 0.5) * rock.sz * 0.20;
      const mountY = rock.topY - 0.05;
      const clumpScale = THREE.MathUtils.clamp(0.56 + rock.sx * 0.34, 0.62, 1.05);

      const rhizome = new THREE.Mesh(rhizomeGeo, rhizomeMat);
      rhizome.position.set(mountX, mountY + 0.02, mountZ);
      rhizome.rotation.y = Math.random() * Math.PI;
      rhizome.scale.setScalar(clumpScale);
      this.root.add(rhizome);

      const leafCount = 11 + Math.floor(Math.random() * 4);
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
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec2 vUv;
        varying float vAge;
        varying float vFogDepth;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;

        void main() {
          float isBlade = smoothstep(0.28, 0.34, vUv.y);
          float lt = clamp((vUv.y - 0.30) / 0.70, 0.0, 1.0);
          float sx = abs(vUv.x - 0.5) * 2.0; // 0=中央主叶脉, 1=叶缘

          // 老叶深翠厚实，内圈嫩芽清新明绿
          vec3 stemCol  = vec3(0.10, 0.28, 0.08);
          vec3 youngCol = vec3(0.14, 0.42, 0.11);
          vec3 oldCol   = vec3(0.04, 0.21, 0.08);
          vec3 leafCol  = mix(youngCol, oldCol, vAge);

          // 还原水榕标志性的清晰中央主脉 + 对称弧形羽状侧脉
          float midrib = exp(-pow(sx * 16.0, 2.0)) * (1.0 - lt * 0.45);
          float lateralCoord = lt * 9.5 - sx * 3.8;
          float lateralVeins = pow(max(0.0, cos(lateralCoord * 6.28318)), 10.0) * (1.0 - sx * 0.55) * smoothstep(0.05, 0.2, lt);
          float veinMask = clamp(midrib * 0.85 + lateralVeins * 0.42, 0.0, 1.0) * isBlade;

          vec3 baseCol = mix(stemCol, leafCol, isBlade);
          baseCol = mix(baseCol, baseCol * 1.48 + vec3(0.05, 0.10, 0.02), veinMask * 0.72);
          // 叶缘略深增加厚实立体感
          baseCol *= (1.0 - 0.16 * sx * sx * isBlade);

          vec3 n = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
          vec3 lightDir = normalize(vec3(0.30, 0.90, 0.42));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float diff = 0.36 + 0.64 * max(dot(n, lightDir), 0.0);

          // 水榕革质叶片特有的柔润顶光高光（Blinn-Phong）
          vec3 halfDir = normalize(lightDir + viewDir);
          float spec = pow(max(dot(n, halfDir), 0.0), 28.0) * 0.26 * isBlade;
          vec3 col = baseCol * diff + vec3(0.75, 0.95, 0.80) * spec;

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

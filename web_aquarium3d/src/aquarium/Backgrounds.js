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
        x: (Math.random() - 0.5) * 10.8,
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
      dustPos[i * 3] = (Math.random() - 0.5) * 13.0;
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
   * 2. 顶部 3D 实时波动水面（从水下仰望的波光粼粼斯涅尔窗效果 + 点击真实立体涟漪）
   */
  _buildWaterSurface(preset) {
    const geo = new THREE.PlaneGeometry(24, 15, 72, 48);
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
          // 径向边缘羽化，避免出现方形天花板边界
          float radial = length((vUv - 0.5) * vec2(2.0, 2.1));
          float edgeFade = 1.0 - smoothstep(0.35, 1.0, radial);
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
   * 3. 底部 3D 波纹沙床 / 暗黑镜面底板 + 实时双层流动水波焦散网纹
   */
  _buildCausticsFloor(preset) {
    const geo = new THREE.PlaneGeometry(24, 15, 72, 48);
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

          // 实时流动水波焦散网纹（中心区域明亮，边缘优雅渐隐融入水雾）
          float radial = length((vUv - 0.5) * vec2(1.9, 2.0));
          float centerFocus = 1.0 - smoothstep(0.18, 0.96, radial);
          float c1 = underwaterCaustics(vWorldPos.xz * 0.16, uTime * 0.48);
          float c2 = underwaterCaustics(vWorldPos.xz * 0.23 + vec2(1.7, -0.9), uTime * 0.36);
          float caustics = (c1 * 0.72 + c2 * 0.42) * centerFocus * uCausticStrength;

          vec3 col = base + uCausticColor * caustics;
          // 远处自然雾化无缝衔接穹顶背景，彻底消除底板边界线
          float fogFactor = smoothstep(0.45, 0.98, radial);
          col = mix(col, uFogColor, fogFactor);
          float alpha = 1.0 - smoothstep(0.75, 1.0, radial);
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
   * 4. 实时 GLSL 体积丁达尔光束（带多频动态流光丝带与柔和羽化）
   */
  _buildVolumetricGodRays(preset) {
    const geo = new THREE.PlaneGeometry(14.0, 7.6);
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

          // 上强下弱的真实水下光衰减 + 左右柔和高斯羽化
          float vFade = smoothstep(0.0, 0.88, y) * (1.0 - smoothstep(0.92, 1.0, y));
          float hFade = exp(-x * x * 6.5);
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
        m.x = (Math.random() - 0.5) * 10.8;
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
      if (x > 6.6) x = -6.6;
      if (x < -6.6) x = 6.6;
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

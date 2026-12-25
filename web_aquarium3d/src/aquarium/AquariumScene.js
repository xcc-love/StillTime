import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AquariumBackgroundManager } from './Backgrounds.js';
import { FishFactory } from './FishFactory.js';
import { FishController } from './FishController.js';
import { AquariumAudioEngine } from './AudioEngine.js';

/**
 * 3D 电子鱼缸主场景管理器
 * - 负责 WebGL2 渲染器、帧率限流（防手机发热）、裸眼 3D 视差镜头、点击投食与涟漪特效
 */
export class AquariumScene {
  constructor(container) {
    this.container = container;
    this.running = true;
    this.targetFps = 45;
    this.frameInterval = 1000 / this.targetFps;
    this.lastRenderTime = 0;
    this.elapsed = 0;

    // 1. 场景与透视摄像机
    this.scene = new THREE.Scene();
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 40);
    this.camera.position.set(0, 0.15, 7.6);
    this.cameraLookTarget = new THREE.Vector3(0, -0.05, -0.4);

    // 裸眼 3D 视差偏移（电脑端跟随鼠标，手机端可接入倾斜传感器 tiltX）
    this.parallaxTarget = { x: 0, y: 0 };
    this.parallaxCur = { x: 0, y: 0 };

    // 2. 渲染器（限制最大像素比至 2.0 兼顾锐利度与省电控温）
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    // 3. 背景、鱼类工厂、3D 游动控制器与水下音频合成引擎
    this.bgManager = new AquariumBackgroundManager(this.scene);
    this.fishFactory = new FishFactory();
    this.fishController = new FishController(this.scene, this.fishFactory);
    this.audioEngine = new AquariumAudioEngine();
    this._loadingListener = null;
    this._syncFishViewportBounds();

    // 4. 写实不规则鱼粮碎粒与入水 3D 折射微气泡簇
    this.foodPellets = [];
    this.splashBubbles = [];
    this._initFoodAndSplashAssets();

    // 5. 事件监听
    this.raycaster = new THREE.Raycaster();
    this.interactPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._bindEvents();

    // 启动渲染循环
    this._rafId = requestAnimationFrame((t) => this._loop(t));
  }

  /**
   * 注册模型加载状态监听器：({ speciesId, status: 'start' | 'loaded' | 'error' })
   */
  setLoadingListener(fn) {
    this._loadingListener = fn;
  }

  /**
   * 外部统一配置入口（前端调试面板与未来 Android WebView 均调用此方法）
   */
  setConfig({ background, species, density, bettaPalette, sfxEnabled, musicEnabled, musicMode }) {
    if (typeof sfxEnabled === 'boolean') {
      this.audioEngine.setSfxEnabled(sfxEnabled);
    }
    if (musicMode) {
      this.audioEngine.setMusicMode(musicMode);
    }
    if (typeof musicEnabled === 'boolean') {
      this.audioEngine.setMusicEnabled(musicEnabled);
    }
    if (background) {
      this.bgManager.applyPreset(background);
      this.fishController.setObstacles(this.bgManager.getHardscapeObstacles());
    }
    if (bettaPalette) {
      this.fishController.setBettaPalette(bettaPalette);
    }
    if (species || density) {
      this._lastSpecies = species || this._lastSpecies || ['betta'];
      this._lastDensity = density || this._lastDensity || 'medium';
      this.fishController.syncFish(this._lastSpecies, this._lastDensity);
      this.fishFactory.loadSpeciesModels(this._lastSpecies, {
        onStart: (speciesId) => {
          this._loadingListener?.({ speciesId, status: 'start' });
        },
        onLoaded: (speciesId) => {
          // 真实 .glb 就绪后立刻按最新勾选配置同步游入鱼缸
          this.fishController.syncFish(this._lastSpecies, this._lastDensity);
          this._loadingListener?.({ speciesId, status: 'loaded' });
        },
        onError: (speciesId) => {
          this._loadingListener?.({ speciesId, status: 'error' });
        },
      });
    }
  }

  /**
   * 供手机端注入重力倾斜视差（-1 ~ 1）
   */
  setTilt(tiltX, tiltY = 0) {
    this.parallaxTarget.x = THREE.MathUtils.clamp(tiltX, -1, 1) * 0.85;
    this.parallaxTarget.y = THREE.MathUtils.clamp(tiltY, -1, 1) * 0.45;
  }

  setPaused(paused) {
    this.running = !paused;
    this.audioEngine.setPaused(Boolean(paused));
    if (this.running) {
      this.lastRenderTime = performance.now();
    }
  }

  /**
   * 构造 3 种写实不规则天然鱼粮碎粒几何体、哑光深棕鱼粉材质，以及入水 3D 玻璃微气泡着色器
   */
  _initFoodAndSplashAssets() {
    this.foodGeos = [];
    const shapes = [
      { sx: 1.35, sy: 0.72, sz: 0.88, seed: 1.7 }, // 略扁短柱颗粒
      { sx: 1.10, sy: 0.52, sz: 1.25, seed: 3.9 }, // 压片碎粒
      { sx: 0.95, sy: 0.86, sz: 0.76, seed: 6.4 }, // 不规则小碎块
    ];
    for (const sh of shapes) {
      const geo = new THREE.DodecahedronGeometry(0.036, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const rough = 0.82 + 0.28 * Math.sin(vx * 55 + sh.seed) * Math.cos(vy * 48 - vz * 62);
        pos.setXYZ(i, vx * sh.sx * rough, vy * sh.sy * rough, vz * sh.sz * rough);
      }
      geo.computeVertexNormals();
      this.foodGeos.push(geo);
    }

    // 天然哑光鱼粮材质（深焙棕褐 / 暖麦褐，无虚假发光）
    this.foodMats = [
      new THREE.MeshStandardMaterial({ color: 0x6b4222, roughness: 0.88, metalness: 0.04 }),
      new THREE.MeshStandardMaterial({ color: 0x8c5a30, roughness: 0.84, metalness: 0.04 }),
      new THREE.MeshStandardMaterial({ color: 0x543319, roughness: 0.90, metalness: 0.03 }),
    ];

    // 入水微气泡簇共享几何体与菲涅尔玻璃折射着色器
    this.splashBubbleGeo = new THREE.SphereGeometry(1.0, 12, 10);
    this.splashBubbleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uOpacity: { value: 0.85 },
      },
      vertexShader: `
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vec3 n = normalize(vNormalView);
          vec3 v = normalize(vViewDir);
          float fresnel = pow(1.0 - clamp(abs(dot(n, v)), 0.0, 1.0), 2.2);
          vec3 lightDir = normalize(vec3(0.35, 0.85, 0.45));
          float spec = pow(max(dot(reflect(-lightDir, n), v), 0.0), 32.0);
          vec3 col = vec3(0.72, 0.94, 1.0) * (0.28 + fresnel * 0.9) + vec3(1.0) * spec * 1.4;
          float alpha = clamp((fresnel * 0.58 + spec * 0.85 + 0.05) * uOpacity, 0.0, 0.9);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  /**
   * 在指定 3D 坐标投放写实鱼粮碎粒（主粒 + 极细碎屑），并同步激发顶部 3D 水面涟漪与入水微气泡簇
   */
  dropFoodAt(worldPos) {
    // 1. 顶部 3D 波动水面荡开真实立体涟漪 + 投食清脆水滴声
    this.bgManager.triggerSurfaceRipple(worldPos.x, worldPos.z);
    this.audioEngine.playWaterDrop(worldPos.x / Math.max(this.fishController.baseVisibleHalfW, 4.5));

    // 2. 落点处冒出一小簇晶莹 3D 入水微气泡
    this._spawnSplashBubbles(worldPos, 7);

    // 3. 投放 4~5 粒大小错落的不规则真实褐色鱼粮碎粒
    const count = 4 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const geo = this.foodGeos[i % this.foodGeos.length];
      const mat = this.foodMats[Math.floor(Math.random() * this.foodMats.length)];
      const mesh = new THREE.Mesh(geo, mat);
      const isCrumb = i >= count - 1;
      const scale = isCrumb ? 0.55 + Math.random() * 0.25 : 0.85 + Math.random() * 0.45;
      mesh.scale.setScalar(scale);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);

      const pos = new THREE.Vector3(
        worldPos.x + (Math.random() - 0.5) * 0.42,
        Math.min(2.65, worldPos.y + 0.12 + Math.random() * 0.24),
        worldPos.z + (Math.random() - 0.5) * 0.55
      );
      mesh.position.copy(pos);
      this.scene.add(mesh);

      this.foodPellets.push({
        mesh,
        pos,
        sinkSpeed: isCrumb ? 0.14 + Math.random() * 0.08 : 0.22 + Math.random() * 0.13,
        wobble: Math.random() * Math.PI * 2,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 2.4,
          (Math.random() - 0.5) * 2.4,
          (Math.random() - 0.5) * 2.4
        ),
        life: 13.0,
        eaten: false,
      });
    }
  }

  _spawnSplashBubbles(worldPos, count = 7) {
    for (let i = 0; i < count; i++) {
      const mat = this.splashBubbleMat.clone();
      const mesh = new THREE.Mesh(this.splashBubbleGeo, mat);
      const radius = 0.016 + Math.random() * 0.028;
      mesh.scale.setScalar(radius);

      const angle = Math.random() * Math.PI * 2;
      const spread = 0.22 + Math.random() * 0.42;
      const pos = new THREE.Vector3(
        worldPos.x + Math.cos(angle) * 0.08,
        worldPos.y + (Math.random() - 0.5) * 0.08,
        worldPos.z + Math.sin(angle) * 0.08
      );
      mesh.position.copy(pos);
      this.scene.add(mesh);

      this.splashBubbles.push({
        mesh,
        mat,
        pos,
        vel: new THREE.Vector3(
          Math.cos(angle) * spread,
          0.18 + Math.random() * 0.35,
          Math.sin(angle) * spread * 0.65
        ),
        radius,
        age: 0,
        duration: 1.15 + Math.random() * 0.85,
        wobblePhase: Math.random() * Math.PI * 2,
      });
    }
  }

  /**
   * 按当前视口宽高比同步鱼群可游动的左右全屏边界，确保鱼能自由畅游到屏幕最两侧
   */
  _syncFishViewportBounds() {
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const visibleHalfH = Math.tan(vFovRad * 0.5) * this.camera.position.z;
    const visibleHalfW = visibleHalfH * this.camera.aspect;
    this.fishController.setViewportBounds(visibleHalfW, visibleHalfH);
  }

  _bindEvents() {
    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this._syncFishViewportBounds();
    };
    window.addEventListener('resize', this._onResize);

    // 鼠标微动视差（模拟裸眼 3D 视角变化）
    this._onPointerMove = (e) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      this.parallaxTarget.x = nx * 0.65;
      this.parallaxTarget.y = ny * 0.35;
    };
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });

    // 点击投食 / 双击轻敲惊散
    this._lastClickTime = 0;
    this._onPointerDown = (e) => {
      if (e.target !== this.renderer.domElement) return;
      const ndc = new THREE.Vector2(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.camera);
      const hit = new THREE.Vector3();
      if (!this.raycaster.ray.intersectPlane(this.interactPlane, hit)) return;

      const now = performance.now();
      if (now - this._lastClickTime < 300) {
        this.fishController.scareFrom(hit);
        this.bgManager.triggerSurfaceRipple(hit.x, hit.z);
        this.audioEngine.playWaterSplash(hit.x / Math.max(this.fishController.baseVisibleHalfW, 4.5));
        this._spawnSplashBubbles(hit, 9);
      } else {
        this.dropFoodAt(hit);
      }
      this._lastClickTime = now;
    };
    this.renderer.domElement.addEventListener('pointerdown', this._onPointerDown);
  }

  _loop(now) {
    this._rafId = requestAnimationFrame((t) => this._loop(t));
    if (!this.running) return;

    const deltaMs = now - this.lastRenderTime;
    if (deltaMs < this.frameInterval) return;
    this.lastRenderTime = now - (deltaMs % this.frameInterval);

    const dt = Math.min(deltaMs / 1000, 0.05);
    this.elapsed += dt;

    // 1. 裸眼 3D 视差平滑运镜
    this.parallaxCur.x += (this.parallaxTarget.x - this.parallaxCur.x) * Math.min(1, dt * 3.5);
    this.parallaxCur.y += (this.parallaxTarget.y - this.parallaxCur.y) * Math.min(1, dt * 3.5);
    this.camera.position.x = this.parallaxCur.x;
    this.camera.position.y = 0.15 + this.parallaxCur.y;
    this.camera.lookAt(this.cameraLookTarget);

    // 2. 更新写实鱼粮碎粒缓慢翻滚下沉与吃掉清理
    for (let i = this.foodPellets.length - 1; i >= 0; i--) {
      const f = this.foodPellets[i];
      f.life -= dt;
      f.pos.y -= f.sinkSpeed * dt;
      f.pos.x += Math.sin(this.elapsed * 2.6 + f.wobble) * 0.09 * dt;
      f.mesh.position.copy(f.pos);
      f.mesh.rotation.x += f.rotVel.x * dt;
      f.mesh.rotation.y += f.rotVel.y * dt;
      f.mesh.rotation.z += f.rotVel.z * dt;
      if (f.eaten || f.life <= 0 || f.pos.y < -2.9) {
        this.scene.remove(f.mesh);
        this.foodPellets.splice(i, 1);
      }
    }

    // 3. 更新入水 3D 晶莹微气泡簇散开上浮
    for (let i = this.splashBubbles.length - 1; i >= 0; i--) {
      const b = this.splashBubbles[i];
      b.age += dt;
      const p = b.age / b.duration;
      if (p >= 1 || b.pos.y > 2.85) {
        this.scene.remove(b.mesh);
        b.mat.dispose();
        this.splashBubbles.splice(i, 1);
      } else {
        // 水平扩散受水阻衰减，垂直浮力加速上浮
        b.vel.x *= Math.pow(0.18, dt);
        b.vel.z *= Math.pow(0.18, dt);
        b.vel.y = Math.min(1.15, b.vel.y + 0.85 * dt);
        b.pos.addScaledVector(b.vel, dt);
        b.pos.x += Math.sin(this.elapsed * 5.2 + b.wobblePhase) * 0.04 * dt;
        b.mesh.position.copy(b.pos);

        const squash = 1.0 + Math.sin(this.elapsed * 6.5 + b.wobblePhase) * 0.1;
        b.mesh.scale.set(b.radius * squash, b.radius / squash, b.radius * squash);
        b.mat.uniforms.uOpacity.value = (1.0 - p * p) * 0.9;
      }
    }

    // 4. 更新背景光影气泡、水草穿行交互坐标与 3D 鱼群游动
    this.bgManager.setFishPositions(this.fishController.agents);
    this.bgManager.update(dt, this.elapsed);
    this.fishController.update(dt, this.elapsed, this.foodPellets);

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    this.renderer.domElement.removeEventListener('pointerdown', this._onPointerDown);
    this.fishController.dispose();
    this.fishFactory.dispose();
    this.bgManager.dispose();
    this.audioEngine.dispose();
    for (const g of this.foodGeos) g.dispose();
    for (const m of this.foodMats) m.dispose();
    for (const b of this.splashBubbles) {
      this.scene.remove(b.mesh);
      b.mat.dispose();
    }
    this.splashBubbleGeo.dispose();
    this.splashBubbleMat.dispose();
    this._envRT?.dispose();
    this._pmremGenerator?.dispose();
    this.renderer.dispose();
  }
}

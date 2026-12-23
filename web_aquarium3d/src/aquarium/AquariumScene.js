import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AquariumBackgroundManager } from './Backgrounds.js';
import { FishFactory } from './FishFactory.js';
import { FishController } from './FishController.js';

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

    // 3. 背景、鱼类工厂与 3D 游动控制器
    this.bgManager = new AquariumBackgroundManager(this.scene);
    this.fishFactory = new FishFactory();
    this.fishController = new FishController(this.scene, this.fishFactory);

    // 异步预加载 public/models/ 下的写实 .glb 模型，就绪后无缝切换
    this.fishFactory.preloadModels((speciesId) => {
      this.fishController.refreshSpecies(speciesId);
    });

    // 4. 投食鱼粮与水波涟漪状态
    this.foodPellets = [];
    this.ripples = [];
    this.foodGeo = new THREE.SphereGeometry(0.055, 8, 8);
    this.foodMat = new THREE.MeshStandardMaterial({
      color: 0xffd17a,
      emissive: 0xff9f38,
      emissiveIntensity: 0.65,
      roughness: 0.4,
    });
    this.rippleGeo = new THREE.RingGeometry(0.08, 0.12, 28);

    // 5. 事件监听
    this.raycaster = new THREE.Raycaster();
    this.interactPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._bindEvents();

    // 启动渲染循环
    this._rafId = requestAnimationFrame((t) => this._loop(t));
  }

  /**
   * 外部统一配置入口（前端调试面板与未来 Android WebView 均调用此方法）
   */
  setConfig({ background, species, density }) {
    if (background) {
      this.bgManager.applyPreset(background);
    }
    if (species || density) {
      this._lastSpecies = species || this._lastSpecies || ['betta', 'neonTetra'];
      this._lastDensity = density || this._lastDensity || 'medium';
      this.fishController.syncFish(this._lastSpecies, this._lastDensity);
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
    if (this.running) {
      this.lastRenderTime = performance.now();
    }
  }

  /**
   * 在指定 3D 坐标投放 3~4 粒微光鱼粮，吸引鱼群自然转身游来抢食
   */
  dropFoodAt(worldPos) {
    const count = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.foodGeo, this.foodMat);
      const pos = new THREE.Vector3(
        worldPos.x + (Math.random() - 0.5) * 0.5,
        Math.min(2.6, worldPos.y + 0.25 + Math.random() * 0.3),
        (Math.random() - 0.5) * 0.8
      );
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.foodPellets.push({
        mesh,
        pos,
        sinkSpeed: 0.24 + Math.random() * 0.14,
        wobble: Math.random() * Math.PI * 2,
        life: 12.0,
        eaten: false,
      });
    }
    this._spawnRipple(worldPos);
  }

  _spawnRipple(worldPos) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x8be9ff,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.rippleGeo, mat);
    mesh.position.set(worldPos.x, worldPos.y, worldPos.z + 0.2);
    this.scene.add(mesh);
    this.ripples.push({ mesh, mat, age: 0, duration: 0.85 });
  }

  _bindEvents() {
    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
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
        this._spawnRipple(hit);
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

    // 2. 更新鱼粮缓慢下沉与吃掉清理
    for (let i = this.foodPellets.length - 1; i >= 0; i--) {
      const f = this.foodPellets[i];
      f.life -= dt;
      f.pos.y -= f.sinkSpeed * dt;
      f.pos.x += Math.sin(this.elapsed * 3.0 + f.wobble) * 0.08 * dt;
      f.mesh.position.copy(f.pos);
      if (f.eaten || f.life <= 0 || f.pos.y < -3.0) {
        this.scene.remove(f.mesh);
        this.foodPellets.splice(i, 1);
      }
    }

    // 3. 更新水波涟漪扩散
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      const p = r.age / r.duration;
      if (p >= 1) {
        this.scene.remove(r.mesh);
        r.mat.dispose();
        this.ripples.splice(i, 1);
      } else {
        const s = 1 + p * 6.5;
        r.mesh.scale.setScalar(s);
        r.mat.opacity = (1 - p) * 0.55;
      }
    }

    // 4. 更新背景光影气泡与 3D 鱼群游动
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
    this.foodGeo.dispose();
    this.foodMat.dispose();
    this.rippleGeo.dispose();
    this._envRT?.dispose();
    this._pmremGenerator?.dispose();
    this.renderer.dispose();
  }
}

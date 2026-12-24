import * as THREE from 'three';
import { BETTA_PALETTES, FISH_SPECIES } from './FishFactory.js';

/**
 * 小型脂鲤科群游灯鱼的真实差异化生物运动参数：
 * - 红绿灯鱼（neonTetra）：队列感强、舒展成群巡游，点射后顺水长滑行，偏好中下层水体
 * - 火焰灯鱼（emberTetra）：体型娇小机敏，“微距短促点射 -> 轻盈滑行 -> 高频悬停驻足观察”，偏好中层水体
 */
const TETRA_PROFILES = {
  neonTetra: {
    cruiseSpeed: 0.88,
    dartBoost: 0.50,
    maxSpeed: 1.90,
    hoverSpeed: 0.14,
    dragCoast: 1.02,
    dragHover: 2.5,
    dartDur: [0.42, 0.70],
    coastDur: [0.95, 1.65],
    hoverDur: [0.35, 0.65],
    hoverChance: 0.26,
    alignWeight: 1.65,
    cohWeight: 0.55,
    wayWeight: 0.85,
    yRange: [-1.35, 0.65],
    dartTurnJitter: 0.14,
  },
  emberTetra: {
    cruiseSpeed: 0.72,
    dartBoost: 0.44,
    maxSpeed: 1.70,
    hoverSpeed: 0.08,
    dragCoast: 1.38,
    dragHover: 3.0,
    dartDur: [0.24, 0.44],
    coastDur: [0.55, 1.00],
    hoverDur: [0.42, 0.90],
    hoverChance: 0.58,
    alignWeight: 1.25,
    cohWeight: 0.62,
    wayWeight: 0.72,
    yRange: [-0.85, 1.05],
    dartTurnJitter: 0.20,
  },
  clownfish: {
    cruiseSpeed: 0.62,
    dartBoost: 0.34,
    maxSpeed: 1.38,
    hoverSpeed: 0.12,
    dragCoast: 1.45,
    dragHover: 2.8,
    dartDur: [0.35, 0.65],
    coastDur: [0.70, 1.25],
    hoverDur: [0.45, 0.95],
    hoverChance: 0.45,
    alignWeight: 1.05,
    cohWeight: 0.72,
    wayWeight: 0.65,
    yRange: [-1.15, 0.85],
    dartTurnJitter: 0.24,
  },
  blueTang: {
    cruiseSpeed: 0.76,
    dartBoost: 0.42,
    maxSpeed: 1.62,
    hoverSpeed: 0.14,
    dragCoast: 1.08,
    dragHover: 2.4,
    dartDur: [0.40, 0.72],
    coastDur: [0.95, 1.55],
    hoverDur: [0.35, 0.75],
    hoverChance: 0.30,
    alignWeight: 1.35,
    cohWeight: 0.60,
    wayWeight: 0.80,
    yRange: [-0.65, 1.25],
    dartTurnJitter: 0.16,
  },
  angelfish: {
    cruiseSpeed: 0.46,
    dartBoost: 0.24,
    maxSpeed: 1.05,
    hoverSpeed: 0.07,
    dragCoast: 1.35,
    dragHover: 2.6,
    dartDur: [0.45, 0.85],
    coastDur: [1.10, 1.95],
    hoverDur: [0.85, 1.65],
    hoverChance: 0.55,
    alignWeight: 1.15,
    cohWeight: 0.55,
    wayWeight: 0.68,
    yRange: [-0.55, 1.15],
    dartTurnJitter: 0.12,
  },
};

const _tempDir = new THREE.Vector3();
const _tempDesired = new THREE.Vector3();
const _tempSep = new THREE.Vector3();
const _tempAlign = new THREE.Vector3();
const _tempCoh = new THREE.Vector3();
const _tempDiff = new THREE.Vector3();
const _mouthPos = new THREE.Vector3();
const _centerA = new THREE.Vector3();
const _centerB = new THREE.Vector3();

/**
 * 基于真实 .glb 模型尺寸与前胸原点偏移，计算每条鱼的几何中心（向尾端偏移）与扁长椭球防穿模半径
 */
function getFishBodyMetrics(agent, outCenter) {
  // 斗鱼原点距嘴尖 28%，水滴鱼 34%，神仙鱼/蓝吊/小丑/灯鱼 30%
  const backOffset = agent.isBetta
    ? 0.61
    : (agent.isBlobfish
        ? 0.30
        : (agent.speciesId === 'angelfish'
            ? 0.37
            : (agent.speciesId === 'blueTang'
                ? 0.35
                : (agent.speciesId === 'clownfish' ? 0.28 : (agent.fish.isGlb ? 0.22 : 0.12)))));
  outCenter.set(
    agent.pos.x - Math.cos(agent.yaw) * backOffset,
    agent.pos.y - Math.sin(agent.pitch) * backOffset,
    agent.pos.z + Math.sin(agent.yaw) * backOffset
  );
  if (agent.isBetta) {
    return { halfLen: 1.48, halfH: 1.12, halfThick: 0.34 };
  }
  if (agent.isBlobfish) {
    return { halfLen: 0.95, halfH: 0.40, halfThick: 0.46 };
  }
  if (agent.speciesId === 'angelfish') {
    return { halfLen: 0.96, halfH: 1.04, halfThick: 0.24 };
  }
  if (agent.speciesId === 'blueTang') {
    return { halfLen: 0.94, halfH: 0.46, halfThick: 0.22 };
  }
  if (agent.speciesId === 'clownfish') {
    return { halfLen: 0.80, halfH: 0.44, halfThick: 0.26 };
  }
  if (agent.speciesId === 'neonTetra') {
    return { halfLen: 0.62, halfH: 0.31, halfThick: 0.18 };
  }
  return { halfLen: 0.58, halfH: 0.29, halfThick: 0.17 };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * 3D 鱼群自然游动物理控制器
 * - 斗鱼：采用显式航向角水平巡游 + 大半径平滑 U 形转身，杜绝原地乱转，并驱动大幅度丝绸尾鳍飘动
 * - 灯鱼/银鱼：3D Boids 偏水平成群穿梭 + 脉冲甩尾滑行
 * - 吃食动作：接近鱼粮时驱动 uMouthOpen 产生张嘴啄食吞咽动画
 */
export class FishController {
  constructor(scene, factory) {
    this.scene = scene;
    this.factory = factory;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.agents = [];
    this.bounds = { x: 6.2, y: 2.35, zMin: -2.25, zMax: 1.55 };
    this.schoolTargets = {
      neonTetra: this._createSchoolTarget('neonTetra', 1),
      emberTetra: this._createSchoolTarget('emberTetra', -1),
      clownfish: this._createSchoolTarget('clownfish', 1),
      blueTang: this._createSchoolTarget('blueTang', -1),
      angelfish: this._createSchoolTarget('angelfish', 1),
    };
  }

  /**
   * 根据屏幕实际可见半宽动态扩展鱼群巡游范围，使鱼能够自由游动至画面最左与最右侧
   */
  setViewportBounds(visibleHalfW, visibleHalfH) {
    this.bounds.x = Math.max(5.2, visibleHalfW + 0.65);
    this.bounds.y = Math.max(2.15, Math.min(2.6, visibleHalfH - 0.35));
    for (const st of Object.values(this.schoolTargets)) {
      st.pos.x = st.dir * (this.bounds.x - 0.95);
    }
  }

  _createSchoolTarget(speciesId, initDir = 1) {
    const prof = TETRA_PROFILES[speciesId] || TETRA_PROFILES.neonTetra;
    return {
      dir: initDir,
      pos: new THREE.Vector3(
        initDir * (this.bounds.x - 0.95),
        THREE.MathUtils.lerp(prof.yRange[0], prof.yRange[1], 0.35 + Math.random() * 0.3),
        -0.8 + Math.random() * 1.2
      ),
      timer: 10.0 + Math.random() * 4.5,
    };
  }

  _updateSchoolTargets(dt) {
    const turnReachX = Math.max(3.6, this.bounds.x - 1.35);
    const targetEndX = Math.max(4.0, this.bounds.x - 0.95);
    for (const [speciesId, st] of Object.entries(this.schoolTargets)) {
      const prof = TETRA_PROFILES[speciesId] || TETRA_PROFILES.neonTetra;
      st.timer -= dt;

      // 仅当鱼群整体确实巡游至屏幕远端（同侧 |x| > turnReachX）或超长计时到期时，才掉头飞往另一端
      let count = 0;
      let cx = 0;
      for (const a of this.agents) {
        if (a.speciesId === speciesId) {
          cx += a.pos.x;
          count++;
        }
      }
      const avgX = count > 0 ? cx / count : 0;
      const reachedEnd = count > 0 && st.dir * avgX > turnReachX;

      if (reachedEnd || st.timer <= 0) {
        st.dir *= -1;
        st.pos.set(
          st.dir * targetEndX,
          THREE.MathUtils.lerp(prof.yRange[0], prof.yRange[1], 0.22 + Math.random() * 0.56),
          THREE.MathUtils.clamp(-1.35 + Math.random() * 1.95, this.bounds.zMin + 0.65, this.bounds.zMax - 0.55)
        );
        st.timer = 11.0 + Math.random() * 5.0;
      }
    }
  }

  /**
   * 实时切换所有半月斗鱼的真实品种配色（Uniform 级零卡顿即时生效）
   */
  setBettaPalette(paletteId) {
    const info = BETTA_PALETTES[paletteId];
    if (!info) return;
    this.factory.setBettaPalette(paletteId);
    for (const a of this.agents) {
      if (a.isBetta && a.fish?.swimUniforms?.uBettaPalette) {
        a.fish.swimUniforms.uBettaPalette.value = info.index;
      }
    }
  }

  syncFish(selectedSpecies, density = 'medium') {
    const valid = (selectedSpecies || []).filter((id) => Boolean(FISH_SPECIES[id]));
    const activeIds = valid.length > 0 ? valid : ['betta'];

    const targetCounts = {};
    for (const id of activeIds) {
      const spec = FISH_SPECIES[id];
      targetCounts[id] = spec.defaultCount[density] ?? spec.defaultCount.medium;
    }

    const currentCounts = {};
    const kept = [];
    for (const agent of this.agents) {
      const target = targetCounts[agent.speciesId] || 0;
      const cur = currentCounts[agent.speciesId] || 0;
      if (cur < target) {
        currentCounts[agent.speciesId] = cur + 1;
        kept.push(agent);
      } else {
        this._disposeAgent(agent);
      }
    }
    this.agents = kept;

    for (const id of activeIds) {
      // 未加载完成真实 .glb 模型前不生成任何程序化占位鱼，等模型就绪后直接游入鱼缸
      if (!this.factory.isModelLoaded(id)) continue;
      const target = targetCounts[id];
      let cur = currentCounts[id] || 0;
      while (cur < target) {
        const agent = this._spawnAgent(id);
        if (agent) this.agents.push(agent);
        cur++;
      }
    }
  }

  /**
   * 写实 .glb 异步加载完毕后无缝原地替换
   */
  refreshSpecies(speciesId) {
    for (let i = 0; i < this.agents.length; i++) {
      const old = this.agents[i];
      if (old.speciesId !== speciesId) continue;

      const scaleJitter = old.isBetta || old.isBlobfish ? 1.0 : 0.95;
      const nextFish = this.factory.createFish(speciesId, scaleJitter);
      nextFish.mesh.position.copy(old.pos);
      nextFish.mesh.rotation.copy(old.fish.mesh.rotation);

      this.root.remove(old.fish.mesh);
      for (const m of old.fish.materials) m.dispose();
      for (const g of old.fish.extraGeos) g.dispose();

      this.root.add(nextFish.mesh);
      old.fish = nextFish;
    }
  }

  _spawnAgent(speciesId) {
    const isBetta = speciesId === 'betta';
    const isBlobfish = speciesId === 'blobfish';
    const isSolitary = isBetta || isBlobfish;
    const scaleJitter = isSolitary ? 1.0 : 0.86 + Math.random() * 0.26;
    const fish = this.factory.createFish(speciesId, scaleJitter);
    if (!fish) return null;

    const cruiseDir = Math.random() > 0.5 ? 1 : -1;
    // 默认按物种错开前后景深与上下层次，减少初生重叠
    const existingSame = this.agents.filter((a) => a.speciesId === speciesId).length;
    const zBand = isBetta
      ? (existingSame % 2 === 0 ? 0.35 : -0.65)
      : (isBlobfish
          ? (existingSame % 2 === 0 ? -0.25 : 0.45)
          : (speciesId === 'angelfish'
              ? -0.45 + (existingSame % 3) * 0.58
              : (speciesId === 'blueTang'
                  ? 0.05 + (existingSame % 3) * 0.48
                  : (speciesId === 'clownfish'
                      ? -0.35 + (existingSame % 3) * 0.52
                      : (speciesId === 'neonTetra' ? -0.95 + (existingSame % 4) * 0.55 : -1.35 + (existingSame % 4) * 0.62)))));
    const pos = new THREE.Vector3(
      isSolitary ? (Math.random() - 0.5) * 3.2 : (Math.random() - 0.5) * 6.8,
      isBlobfish
        ? -0.65 + (Math.random() - 0.5) * 0.75
        : (isBetta ? (existingSame % 2 === 0 ? 0.25 : -0.35) + (Math.random() - 0.5) * 0.6 : (Math.random() - 0.5) * 2.8),
      THREE.MathUtils.clamp(zBand + (Math.random() - 0.5) * 0.35, this.bounds.zMin + 0.35, this.bounds.zMax - 0.35)
    );

    const heading = cruiseDir > 0 ? 0 : Math.PI;
    const tetraProf = TETRA_PROFILES[speciesId] || TETRA_PROFILES.neonTetra;
    const schoolTarget = this.schoolTargets[speciesId];
    const initHeading = !isSolitary && schoolTarget
      ? (schoolTarget.dir > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.35
      : heading;
    const baseSpeed = isBetta ? 0.38 : (isBlobfish ? 0.22 : tetraProf.cruiseSpeed * (0.92 + Math.random() * 0.18));
    const vel = new THREE.Vector3(Math.cos(initHeading) * baseSpeed, 0, -Math.sin(initHeading) * baseSpeed);

    fish.mesh.position.copy(pos);
    this.root.add(fish.mesh);

    return {
      speciesId,
      isBetta,
      isBlobfish,
      fish,
      pos,
      vel,
      acc: new THREE.Vector3(),
      baseSpeed,
      curSpeed: isBetta ? 0.24 : (isBlobfish ? 0.14 : baseSpeed),
      maxSpeed: isBetta ? 0.72 : (isBlobfish ? 0.46 : tetraProf.maxSpeed),
      minSpeed: isBetta ? 0.05 : (isBlobfish ? 0.03 : tetraProf.hoverSpeed),
      // 斗鱼“轻推助推 -> 舒展滑行 -> 柔韧弯身 S 型转身”自然状态
      cruiseDir,
      heading: initHeading,
      angVel: 0,
      turnSign: 0,
      meanderSeed: Math.random() * Math.PI * 2,
      targetY: pos.y,
      targetZ: pos.z,
      cruiseGoalTimer: 3.0 + Math.random() * 3.0,
      hoverTimer: 5.0 + Math.random() * 4.0,
      isHovering: false,
      isPulsing: true,
      pulseGlideTimer: 1.2 + Math.random() * 0.6,
      // 群游灯鱼“点射助推 (dart) -> 收尾顺水滑行 (coast) -> 灵巧悬停观察 (hover)”生物节律状态
      gaitState: Math.random() < 0.5 ? 'dart' : 'coast',
      gaitTimer: 0.25 + Math.random() * 0.85,
      dartDir: new THREE.Vector3(Math.cos(initHeading), 0, -Math.sin(initHeading)),
      yawVel: 0,
      frightTimer: 0,
      // 吃食张嘴动画计时（> 0 时播放张嘴吞咽）
      chompTimer: 0,
      chompDuration: 0.48,
      yaw: initHeading,
      pitch: 0,
      roll: 0,
      turnRate: 0,
      turnLag: 0,
    };
  }

  scareFrom(worldPoint) {
    for (const a of this.agents) {
      _tempDiff.subVectors(a.pos, worldPoint);
      const dist = _tempDiff.length();
      if (dist < 4.5) {
        if (dist < 0.01) _tempDiff.set(1, 0.1, 0);
        _tempDiff.normalize();
        if (a.isBetta || a.isBlobfish) {
          a.cruiseDir = _tempDiff.x >= 0 ? 1 : -1;
          a.curSpeed = a.maxSpeed * 1.1;
        } else {
          a.vel.addScaledVector(_tempDiff, 1.9);
          a.gaitState = 'dart';
          a.gaitTimer = 0.55 + Math.random() * 0.3;
        }
        a.frightTimer = 0.85 + Math.random() * 0.4;
        a.isHovering = false;
      }
    }
  }

  update(dt, elapsed, foodPellets = []) {
    const safeDt = Math.min(dt, 0.05);
    this._updateSchoolTargets(safeDt);

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.frightTimer > 0) a.frightTimer -= safeDt;

      // 寻找最近未吃的鱼粮（按前胸重心到嘴尖的实际距离校准）
      const mouthOffset = a.isBetta
        ? 0.76
        : (a.isBlobfish
            ? 0.58
            : (a.speciesId === 'angelfish'
                ? 0.56
                : (a.speciesId === 'blueTang'
                    ? 0.54
                    : (a.speciesId === 'clownfish' ? 0.45 : (a.fish.isGlb ? 0.34 : 0.28)))));
      _mouthPos.set(
        a.pos.x + Math.cos(a.yaw) * mouthOffset,
        a.pos.y + Math.sin(a.pitch) * mouthOffset,
        a.pos.z - Math.sin(a.yaw) * mouthOffset
      );

      let nearestFood = null;
      let nearestFoodDist = a.isBetta || a.isBlobfish ? 5.6 : 4.8;
      for (const pellet of foodPellets) {
        if (pellet.eaten) continue;
        const d = _mouthPos.distanceTo(pellet.pos);
        if (d < nearestFoodDist) {
          nearestFoodDist = d;
          nearestFood = pellet;
        }
      }

      // 靠近鱼粮提前微张嘴，到达嘴边立刻张嘴吞下
      if (nearestFood && a.frightTimer <= 0) {
        const eatRadius = a.isBetta || a.isBlobfish ? 0.34 : 0.24;
        if (nearestFoodDist < eatRadius) {
          nearestFood.eaten = true;
          a.chompTimer = a.chompDuration;
        } else if (nearestFoodDist < eatRadius * 2.2 && a.chompTimer <= 0.08) {
          a.chompTimer = a.chompDuration * 0.7;
        }
      }

      if (a.isBetta || a.isBlobfish) {
        this._updateBetta(a, safeDt, elapsed, nearestFood);
      } else {
        this._updateSchoolingFish(a, i, safeDt, elapsed, nearestFood);
      }

      // 更新吃食张嘴动画 Uniform（uMouthOpen: 0 -> 1 -> 0）
      let mouthOpen = 0.0;
      if (a.chompTimer > 0) {
        a.chompTimer = Math.max(0, a.chompTimer - safeDt);
        const p = 1.0 - a.chompTimer / a.chompDuration;
        mouthOpen = Math.pow(Math.sin(Math.min(1, p) * Math.PI), 0.75);
      }
      a.fish.swimUniforms.uMouthOpen.value = mouthOpen;
    }

    // 统一进行扁长椭球体双向防穿模解算（杜绝鱼身与尾鳍相互穿透交错）
    this._resolveCollisions(safeDt);
  }

  /**
   * 双向防穿模碰撞解算：
   * - 按真实鱼体中心与长/高/厚半轴构建扁长椭球安全区
   * - 发生重叠倾向时，优先沿前后景深 Z 轴自然错开绕行，视觉上是“从前面/后面游过”而非生硬弹开
   * - 同步回写 mesh.position，确保每帧渲染绝对零穿模
   */
  _resolveCollisions(dt) {
    const n = this.agents.length;
    if (n < 2) return;

    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < n; i++) {
        const a = this.agents[i];
        const mA = getFishBodyMetrics(a, _centerA);

        for (let j = i + 1; j < n; j++) {
          const b = this.agents[j];
          const mB = getFishBodyMetrics(b, _centerB);

          // 计算两鱼在 X/Y/Z 三轴上的有效安全间距（略留薄纱鳍缘余量）
          const sumX = (mA.halfLen + mB.halfLen) * 0.72;
          const sumY = (mA.halfH + mB.halfH) * 0.78;
          const sumZ = mA.halfThick + mB.halfThick + 0.24;

          const dx = _centerA.x - _centerB.x;
          const dy = _centerA.y - _centerB.y;
          let dz = _centerA.z - _centerB.z;

          const nx = dx / sumX;
          const ny = dy / sumY;
          const nz = dz / sumZ;
          const distSq = nx * nx + ny * ny + nz * nz;

          if (distSq >= 1.0) continue;

          // 若几乎在同一 Z 平面上，使用固定索引符号决定谁在前谁在后，避免左右抖动
          if (Math.abs(dz) < 0.04) {
            dz = (i % 2 === 0 ? 1 : -1) * 0.08;
          }

          const dist = Math.sqrt(Math.max(distSq, 0.0001));
          const overlap = 1.0 - dist;

          // 鱼体扁薄，优先沿 Z 轴景深前后错层分开（权重最高、视觉最自然），其次上下/左右微让
          const zSign = dz >= 0 ? 1 : -1;
          const pushStrength = Math.min(0.45, overlap * 0.55);

          // 体重分配：小灯鱼面对大鱼（斗鱼/水滴鱼）时让步更多，避免大鱼被顶着走
          const aLarge = a.isBetta || a.isBlobfish;
          const bLarge = b.isBetta || b.isBlobfish;
          const wA = aLarge && !bLarge ? 0.22 : (!aLarge && bLarge ? 0.78 : 0.5);
          const wB = 1.0 - wA;

          const pushZ = zSign * (pushStrength * sumZ * 0.85);
          const pushY = (dy / Math.max(Math.abs(dy), 0.15)) * pushStrength * sumY * 0.28;
          const pushX = (dx / Math.max(Math.abs(dx), 0.2)) * pushStrength * sumX * 0.16;

          a.pos.z += pushZ * wA;
          b.pos.z -= pushZ * wB;
          a.pos.y += pushY * wA;
          b.pos.y -= pushY * wB;
          a.pos.x += pushX * wA;
          b.pos.x -= pushX * wB;

          // 同步引导巡游目标 Z 层，避免刚推开又立刻游回同一个平面
          if (aLarge) {
            a.targetZ = THREE.MathUtils.clamp(a.targetZ + zSign * overlap * 0.5 * wA, this.bounds.zMin + 0.5, this.bounds.zMax - 0.45);
          } else {
            a.vel.z += zSign * overlap * 1.4 * dt * wA;
          }
          if (bLarge) {
            b.targetZ = THREE.MathUtils.clamp(b.targetZ - zSign * overlap * 0.5 * wB, this.bounds.zMin + 0.5, this.bounds.zMax - 0.45);
          } else {
            b.vel.z -= zSign * overlap * 1.4 * dt * wB;
          }

          // 钳制在鱼缸有效边界内
          a.pos.x = THREE.MathUtils.clamp(a.pos.x, -this.bounds.x + 0.75, this.bounds.x - 0.75);
          a.pos.y = THREE.MathUtils.clamp(a.pos.y, -this.bounds.y + 0.5, this.bounds.y - 0.5);
          a.pos.z = THREE.MathUtils.clamp(a.pos.z, this.bounds.zMin + 0.25, this.bounds.zMax - 0.25);
          b.pos.x = THREE.MathUtils.clamp(b.pos.x, -this.bounds.x + 0.75, this.bounds.x - 0.75);
          b.pos.y = THREE.MathUtils.clamp(b.pos.y, -this.bounds.y + 0.5, this.bounds.y - 0.5);
          b.pos.z = THREE.MathUtils.clamp(b.pos.z, this.bounds.zMin + 0.25, this.bounds.zMax - 0.25);

          a.fish.mesh.position.copy(a.pos);
          b.fish.mesh.position.copy(b.pos);
        }
      }
    }
  }

  /**
   * 半月斗鱼真实生物运动模型：
   * 1. 轻推助推（Pulse 1.2~1.6s）-> 舒展惯性滑行（Glide 2.2~3.2s）-> 静谧悬停观赏（Hover）
   * 2. 接近缸壁提前自然减速，二阶平滑角加速度划出圆润 U 形弧线，配合不可伸长圆弧着色器实现零拉伸转身
   * 3. 实时同步游速 uSpeed 驱动腹鳍随流后掠、胸鳍划幅自适应与外缘鳍梢轻柔微漾
   */
  _updateBetta(a, dt, elapsed, nearestFood) {
    const isBlob = a.isBlobfish;
    const speedScale = isBlob ? 0.58 : 1.0;
    let targetHeading = a.cruiseDir > 0 ? 0 : Math.PI;
    let desiredSpeed = 0.22 * speedScale;
    let desiredY = a.targetY + Math.sin(elapsed * (isBlob ? 0.42 : 0.52)) * 0.08;
    let desiredZ = a.targetZ;
    let pulseActive = false;

    if (nearestFood && a.frightTimer <= 0) {
      a.isHovering = false;
      pulseActive = true;
      const dx = nearestFood.pos.x - a.pos.x;
      const dz = nearestFood.pos.z - a.pos.z;
      const horiz = Math.hypot(dx, dz);
      if (horiz > 0.14) {
        targetHeading = Math.atan2(-dz, dx);
        a.cruiseDir = dx >= 0 ? 1 : -1;
      }
      desiredY = nearestFood.pos.y;
      desiredZ = nearestFood.pos.z;
      desiredSpeed = THREE.MathUtils.clamp(horiz * 0.58, 0.26, 0.66) * speedScale;
    } else {
      // 动态跟随当前屏幕半宽，让半月斗鱼/水滴鱼可以畅游到画面左右两侧再优雅转身
      const turnX = Math.max(3.6, this.bounds.x - (isBlob ? 1.45 : 1.35));
      if (a.cruiseDir > 0 && a.pos.x > turnX) {
        a.cruiseDir = -1;
        a.isHovering = false;
        a.turnSign = a.pos.z > 0 ? 1 : -1;
      } else if (a.cruiseDir < 0 && a.pos.x < -turnX) {
        a.cruiseDir = 1;
        a.isHovering = false;
        a.turnSign = a.pos.z > 0 ? -1 : 1;
      }

      // 平时巡游叠加柔和自然的微弧漫游角，告别死板走直线
      const baseHeading = a.cruiseDir > 0 ? 0 : Math.PI;
      const meander = a.isHovering ? 0 : Math.sin(elapsed * 0.52 + a.meanderSeed) * 0.22;
      targetHeading = wrapAngle(baseHeading + meander);

      a.cruiseGoalTimer -= dt;
      if (a.cruiseGoalTimer <= 0) {
        a.cruiseGoalTimer = 4.0 + Math.random() * 3.8;
        a.targetY = isBlob
          ? THREE.MathUtils.clamp(-0.55 + (Math.random() - 0.5) * 1.4, -1.35, 0.35)
          : THREE.MathUtils.clamp((Math.random() - 0.5) * 1.7, -1.05, 1.05);
        a.targetZ = THREE.MathUtils.clamp((Math.random() - 0.5) * 1.1, -0.7, 0.6);
      }

      const headingErr = Math.abs(wrapAngle(targetHeading - a.heading));
      a.hoverTimer -= dt;
      if (a.hoverTimer <= 0) {
        if (!a.isHovering && Math.abs(a.pos.x) < 1.6 && headingErr < 0.2) {
          a.isHovering = true;
          a.hoverTimer = (isBlob ? 3.2 : 2.2) + Math.random() * 1.8;
        } else {
          a.isHovering = false;
          a.isPulsing = true;
          a.pulseGlideTimer = 1.2 + Math.random() * 0.5;
          a.hoverTimer = (isBlob ? 4.5 : 5.5) + Math.random() * 4.0;
        }
      }

      // 交替切换“轻摆尾柄助推”与“平稳滑行”
      a.pulseGlideTimer -= dt;
      if (a.pulseGlideTimer <= 0) {
        a.isPulsing = !a.isPulsing;
        a.pulseGlideTimer = a.isPulsing
          ? 1.15 + Math.random() * 0.45
          : 2.2 + Math.random() * 1.1;
      }

      if (a.frightTimer > 0) {
        a.isHovering = false;
        pulseActive = true;
        desiredSpeed = a.maxSpeed;
      } else if (a.isHovering) {
        pulseActive = false;
        desiredSpeed = isBlob ? 0.025 : 0.045;
      } else {
        // 接近缸壁准备转身前提前柔和收慢游速
        const wallDist = Math.max(0, turnX - a.cruiseDir * a.pos.x);
        const approachBrake = THREE.MathUtils.smoothstep(wallDist, 0.0, 0.9);
        pulseActive = a.isPulsing && approachBrake > 0.35;
        const rawCruise = (pulseActive ? 0.46 : 0.19) * speedScale;
        desiredSpeed = THREE.MathUtils.lerp(0.24 * speedScale, rawCruise, approachBrake);
      }
    }

    let diff = wrapAngle(targetHeading - a.heading);
    if (Math.abs(diff) > 2.35 && a.turnSign !== 0) {
      diff = a.turnSign * Math.abs(diff);
    } else if (Math.abs(diff) < 0.30) {
      a.turnSign = 0;
    }

    // 二阶平滑角速度：鱼头丝滑打舵领航
    const maxTurnRate = nearestFood ? 1.35 : 0.96;
    const desiredAngVel = THREE.MathUtils.clamp(diff * 1.35, -maxTurnRate, maxTurnRate);
    a.angVel += (desiredAngVel - a.angVel) * Math.min(1, dt * 3.2);
    a.heading = wrapAngle(a.heading + a.angVel * dt);

    const turnIntensity = THREE.MathUtils.clamp(Math.abs(a.angVel) / maxTurnRate, 0, 1);
    const isTurning = turnIntensity > 0.22;
    // 转弯时保持充沛圆润的滑弯游速（绝不停在原地硬拧）
    const turnSpeed = nearestFood ? 0.42 : 0.32;
    const targetSpeed = isTurning ? Math.max(turnSpeed, desiredSpeed * 0.85) : desiredSpeed;
    const accelRate = targetSpeed > a.curSpeed ? 2.2 : 1.4;
    a.curSpeed += (targetSpeed - a.curSpeed) * Math.min(1, dt * accelRate);

    const vx = Math.cos(a.heading) * a.curSpeed;
    const vzForward = -Math.sin(a.heading) * a.curSpeed;
    const zPull = !isTurning ? THREE.MathUtils.clamp((desiredZ - a.pos.z) * 0.22, -0.14, 0.14) : 0;
    const vy = THREE.MathUtils.clamp((desiredY - a.pos.y) * 0.48, -0.30, 0.30);

    a.vel.set(vx, vy, vzForward + zPull);
    a.pos.addScaledVector(a.vel, dt);

    a.pos.x = THREE.MathUtils.clamp(a.pos.x, -this.bounds.x + 0.85, this.bounds.x - 0.85);
    a.pos.y = THREE.MathUtils.clamp(a.pos.y, -this.bounds.y + 0.55, this.bounds.y - 0.55);
    a.pos.z = THREE.MathUtils.clamp(a.pos.z, -1.25, 0.95);
    a.fish.mesh.position.copy(a.pos);

    a.yaw = a.heading;
    const targetPitch = THREE.MathUtils.clamp(Math.atan2(vy, Math.max(a.curSpeed, 0.42)) * 0.48, -0.18, 0.18);
    a.pitch += (targetPitch - a.pitch) * Math.min(1, dt * 2.8);
    const targetRoll = THREE.MathUtils.clamp(-a.angVel * 0.13, -0.15, 0.15);
    a.roll += (targetRoll - a.roll) * Math.min(1, dt * 2.8);

    a.fish.mesh.rotation.order = 'YXZ';
    a.fish.mesh.rotation.y = a.yaw;
    a.fish.mesh.rotation.z = a.pitch;
    a.fish.mesh.rotation.x = a.roll;

    // 双阶转向曲率传递：前躯干灵敏响应鱼头打舵，后尾柄与大尾鳍滞后跟随，入弯/出弯自然形成活鱼 S 型弯腰弧线
    const normalizedTurn = THREE.MathUtils.clamp(a.angVel / maxTurnRate, -1, 1);
    a.turnRate += (normalizedTurn - a.turnRate) * Math.min(1, dt * 5.2);
    a.turnLag += (a.turnRate - a.turnLag) * Math.min(1, dt * 2.1);

    // 游动、静止悬停、转身全程驱动连续 S 型行波（uSwimAmp 为等弧长脊柱 S 波切线角弧度）
    const swimFreq = 2.4 + a.curSpeed * 5.4 + Math.abs(a.angVel) * 2.1;
    a.fish.swimUniforms.uSwimPhase.value += dt * swimFreq;
    a.fish.swimUniforms.uTime.value = elapsed;
    a.fish.swimUniforms.uSpeed.value = a.curSpeed;

    let targetAmp;
    if (a.frightTimer > 0) {
      targetAmp = 0.48;
    } else if (isTurning) {
      // 转身时在弯曲身体弧线上叠加饱满灵动的 S 型摆尾推进
      targetAmp = 0.34 + turnIntensity * 0.08;
    } else if (nearestFood) {
      targetAmp = 0.32 + THREE.MathUtils.clamp(a.curSpeed * 0.16, 0, 0.10);
    } else if (a.isHovering) {
      // 静止悬停时：依然保持慢速优雅的 S 型丝绸飘动，绝不僵直
      targetAmp = 0.22;
    } else if (pulseActive) {
      targetAmp = 0.36;
    } else {
      // 滑行时：柔顺绵延的 S 型水波
      targetAmp = 0.27;
    }

    a.fish.swimUniforms.uSwimAmp.value +=
      (targetAmp - a.fish.swimUniforms.uSwimAmp.value) * Math.min(1, dt * 3.6);
    a.fish.swimUniforms.uTurnBend.value = a.turnRate;
    a.fish.swimUniforms.uTurnLag.value = a.turnLag;
  }

  /**
   * 群游小鱼（红绿灯鱼 / 火焰灯鱼）：
   * - 真实小型脂鲤科“点射助推（Dart）-> 收尾顺水滑行（Coast）-> 灵巧悬停微调（Hover）”三态生物节律
   * - 摆尾频率与幅度严格耦合实际发力助推状态（滑行与悬停时主动收平尾鳍，告别原地打滑式连扭）
   * - 采用平滑转向角速度驱动鱼腰弯曲与微侧倾，彻底消除边界硬拧与 ±π 跳变甩尾抽搐
   */
  _updateSchoolingFish(a, index, dt, elapsed, nearestFood) {
    const prof = TETRA_PROFILES[a.speciesId] || TETRA_PROFILES.neonTetra;
    a.acc.set(0, 0, 0);

    const isChasingFood = Boolean(nearestFood && a.frightTimer <= 0);
    const isFrightened = a.frightTimer > 0;

    if (isChasingFood) {
      a.gaitState = 'dart';
      _tempDesired.subVectors(nearestFood.pos, a.pos);
      const distFood = Math.max(_tempDesired.length(), 0.001);
      const chaseSpeed = THREE.MathUtils.clamp(0.75 + distFood * 0.55, 0.72, prof.maxSpeed * 0.96);
      _tempDesired.multiplyScalar(chaseSpeed / distFood);
      a.acc.addScaledVector(_tempDesired.sub(a.vel), 3.6);
    } else {
      this._applySchoolingBehavior(a, index, dt, elapsed, prof);
    }

    this._applySoftBounds(a);

    // 速度积分与真实水体阻力衰减（滑行与悬停期依靠流线型惯性自然滑水减速）
    a.vel.addScaledVector(a.acc, dt);
    const isActivelyPropelling = isFrightened || isChasingFood || a.gaitState === 'dart';
    if (!isActivelyPropelling) {
      const drag = a.gaitState === 'hover' ? prof.dragHover : prof.dragCoast;
      a.vel.multiplyScalar(Math.exp(-drag * dt));
    }
    // 鱼鳔保持水平浮力稳定，抑制不自然的上下剧烈乱窜
    a.vel.y *= Math.exp(-(isChasingFood ? 0.45 : 1.35) * dt);

    const speed = a.vel.length();
    const targetMax = isFrightened ? prof.maxSpeed * 1.28 : prof.maxSpeed;
    if (speed > targetMax) {
      a.vel.multiplyScalar(targetMax / speed);
    } else if (speed < a.minSpeed && speed > 0.0001) {
      a.vel.multiplyScalar(a.minSpeed / speed);
    }

    a.pos.addScaledVector(a.vel, dt);
    a.fish.mesh.position.copy(a.pos);

    // 平滑二阶航向与姿态解算（低速悬停或轻微碰撞微推时保持鱼头稳健，不轻易翻转掉头）
    const horizSpeed = Math.hypot(a.vel.x, a.vel.z);
    let desiredYawVel = 0;
    if (horizSpeed > (isChasingFood || isFrightened ? 0.06 : 0.12)) {
      const targetYaw = Math.atan2(-a.vel.z, a.vel.x);
      const deltaYaw = wrapAngle(targetYaw - a.yaw);
      const maxTurnVel = isFrightened || isChasingFood ? 4.8 : 2.35;
      desiredYawVel = THREE.MathUtils.clamp(deltaYaw * 4.2, -maxTurnVel, maxTurnVel);
    }
    a.yawVel += (desiredYawVel - a.yawVel) * Math.min(1, dt * 8.5);
    a.yaw = wrapAngle(a.yaw + a.yawVel * dt);

    // 使用真实平滑角速度（而非角度差）驱动身体流线弯曲与内倾，根治 ±π 跳变抽搐
    const normTurn = THREE.MathUtils.clamp(a.yawVel / 3.4, -1, 1);
    a.turnRate += (normTurn - a.turnRate) * Math.min(1, dt * 7.5);
    a.turnLag += (a.turnRate - a.turnLag) * Math.min(1, dt * 3.2);

    const targetPitch = horizSpeed > 0.06
      ? THREE.MathUtils.clamp(Math.atan2(a.vel.y, Math.max(horizSpeed, 0.32)) * 0.62, -0.28, 0.28)
      : 0;
    a.pitch += (targetPitch - a.pitch) * Math.min(1, dt * 5.0);

    const targetRoll = THREE.MathUtils.clamp(-a.yawVel * 0.065, -0.20, 0.20);
    a.roll += (targetRoll - a.roll) * Math.min(1, dt * 5.5);

    a.fish.mesh.rotation.order = 'YXZ';
    a.fish.mesh.rotation.y = a.yaw;
    a.fish.mesh.rotation.z = a.pitch;
    a.fish.mesh.rotation.x = a.roll;

    // 摆尾相位与振幅严格绑定实际发力状态：发力点射时轻快干脆抽尾，滑行与悬停时迅速收尾减阻
    const curSpeed = a.vel.length();
    let phaseFreq;
    let targetAmp;
    if (isFrightened) {
      phaseFreq = 25.0;
      targetAmp = a.fish.isGlb ? 0.38 : 0.20;
    } else if (isChasingFood) {
      phaseFreq = 16.5 + curSpeed * 4.5;
      targetAmp = a.fish.isGlb ? 0.28 + Math.min(0.10, curSpeed * 0.06) : 0.16;
    } else if (a.gaitState === 'dart') {
      phaseFreq = (a.speciesId === 'emberTetra' ? 18.5 : 15.8) + curSpeed * 3.6;
      targetAmp = a.fish.isGlb
        ? 0.25 + THREE.MathUtils.clamp(Math.abs(normTurn) * 0.07 + curSpeed * 0.04, 0, 0.11)
        : 0.15;
    } else if (a.gaitState === 'coast') {
      // 顺水滑行期：尾鳍迅速收窄为柔和微流余波
      phaseFreq = 6.2 + curSpeed * 2.8;
      targetAmp = a.fish.isGlb ? 0.048 + Math.abs(normTurn) * 0.045 : 0.035;
    } else {
      // 悬停驻足期：尾鳍安静舒展，仅保留极轻微呼吸平衡律动（依靠小胸鳍高频轻扇稳定）
      phaseFreq = 4.6;
      targetAmp = a.fish.isGlb ? 0.028 : 0.02;
    }

    a.fish.swimUniforms.uSwimPhase.value += dt * phaseFreq;
    a.fish.swimUniforms.uTime.value = elapsed;
    a.fish.swimUniforms.uSpeed.value = curSpeed;
    // 发力点射时快速起振（dt*13），转入滑行时利落收尾（dt*8.5）
    const ampLerpRate = isActivelyPropelling ? 13.0 : 8.5;
    a.fish.swimUniforms.uSwimAmp.value +=
      (targetAmp - a.fish.swimUniforms.uSwimAmp.value) * Math.min(1, dt * ampLerpRate);
    a.fish.swimUniforms.uTurnBend.value = a.turnRate;
    a.fish.swimUniforms.uTurnLag.value = a.turnLag;

    if (a.fish.leftPec && a.fish.rightPec) {
      const pecSpeed = isActivelyPropelling ? 7.5 : 14.5;
      const pecAmp = isActivelyPropelling ? 0.14 : 0.28;
      const pecFlutter = Math.sin(elapsed * pecSpeed + index) * pecAmp;
      a.fish.leftPec.rotation.y = 0.42 + pecFlutter;
      a.fish.rightPec.rotation.y = -0.42 - pecFlutter;
    }
  }

  _applySchoolingBehavior(a, index, dt, elapsed, prof) {
    _tempSep.set(0, 0, 0);
    _tempAlign.set(0, 0, 0);
    _tempCoh.set(0, 0, 0);

    let sepCount = 0;
    let flockCount = 0;

    for (let j = 0; j < this.agents.length; j++) {
      if (j === index) continue;
      const other = this.agents[j];
      const dist = a.pos.distanceTo(other.pos);

      const minSep = other.isBetta || other.isBlobfish ? 2.45 : (a.speciesId === 'emberTetra' ? 0.88 : 1.02);
      if (dist < minSep && dist > 0.001) {
        _tempDiff.subVectors(a.pos, other.pos).divideScalar(dist * dist);
        // 避让大鱼或同伴时优先沿 Z 轴前后景深与上下侧滑绕行，大幅压低 X 轴反向顶回，避免擦肩时突然翻身掉头
        _tempDiff.x *= 0.35;
        _tempDiff.z *= 2.4;
        _tempSep.add(_tempDiff);
        sepCount++;
      }

      if (other.speciesId === a.speciesId && dist < 2.85) {
        _tempAlign.add(other.vel);
        _tempCoh.add(other.pos);
        flockCount++;
      }
    }

    // 避障推力始终生效，防止滑行时撞上斗鱼或同伴
    if (sepCount > 0) {
      _tempSep.divideScalar(sepCount).normalize().multiplyScalar(2.35);
      a.acc.add(_tempSep);
    }

    const schoolTarget = this.schoolTargets[a.speciesId];

    // 推进步态状态机切换：dart（发力蹿游） -> coast（顺水滑行） -> hover（灵巧悬停）
    a.gaitTimer -= dt;
    if (a.gaitTimer <= 0) {
      if (a.gaitState === 'dart') {
        a.gaitState = 'coast';
        a.gaitTimer = THREE.MathUtils.lerp(prof.coastDur[0], prof.coastDur[1], Math.random());
      } else if (a.gaitState === 'coast') {
        if (Math.random() < prof.hoverChance) {
          a.gaitState = 'hover';
          a.gaitTimer = THREE.MathUtils.lerp(prof.hoverDur[0], prof.hoverDur[1], Math.random());
        } else {
          this._triggerTetraDart(a, prof, schoolTarget, flockCount, _tempAlign, _tempCoh);
        }
      } else {
        this._triggerTetraDart(a, prof, schoolTarget, flockCount, _tempAlign, _tempCoh);
      }
    }

    // 发力点射期施加饱满的群体协同推进力；滑行/悬停期仅保留极轻微流场跟随，确保笔直顺水滑行质感
    const propulsionScale = a.gaitState === 'dart' ? 1.0 : (a.gaitState === 'coast' ? 0.16 : 0.05);

    if (flockCount > 0) {
      _tempAlign.divideScalar(flockCount);
      if (_tempAlign.lengthSq() > 0.001) {
        _tempAlign.normalize().multiplyScalar(a.baseSpeed);
        a.acc.addScaledVector(_tempAlign.sub(a.vel), prof.alignWeight * propulsionScale);
      }
      _tempCoh.divideScalar(flockCount).sub(a.pos);
      _tempCoh.y *= 0.65;
      a.acc.addScaledVector(_tempCoh, prof.cohWeight * propulsionScale);
    }

    if (schoolTarget) {
      _tempDesired.subVectors(schoolTarget.pos, a.pos);
      const distWay = _tempDesired.length();
      if (distWay > 0.15) {
        _tempDesired.divideScalar(distWay);
        a.acc.addScaledVector(_tempDesired, prof.wayWeight * propulsionScale);
      }
    }

    if (a.gaitState === 'dart') {
      a.acc.addScaledVector(a.dartDir, 2.35);
    } else if (a.gaitState === 'hover') {
      // 悬停驻足时极其轻柔的呼吸微浮感
      a.acc.y += Math.sin(elapsed * 2.1 + index * 1.7) * 0.06;
    }
  }

  /**
   * 触发一次真实灯鱼的点射助推（优先沿当前大巡游方向稳健前游，仅在抵达缸端或领航切换时平滑回转）
   */
  _triggerTetraDart(a, prof, schoolTarget, flockCount, sumVel, sumPos) {
    a.gaitState = 'dart';
    a.gaitTimer = THREE.MathUtils.lerp(prof.dartDur[0], prof.dartDur[1], Math.random());

    _tempDir.set(Math.cos(a.yaw), 0, -Math.sin(a.yaw));
    if (schoolTarget) {
      _tempDiff.subVectors(schoolTarget.pos, a.pos);
      if (_tempDiff.lengthSq() > 0.04) {
        _tempDiff.normalize();
        _tempDir.lerp(_tempDiff, 0.48);
      }
    }
    if (flockCount > 0 && sumPos.lengthSq() > 0.0001) {
      _tempDiff.copy(sumPos).divideScalar(flockCount).sub(a.pos);
      if (_tempDiff.lengthSq() > 0.25) {
        _tempDiff.normalize();
        _tempDir.lerp(_tempDiff, 0.16);
      }
      void sumVel;
    }

    // 限制单次点射相对当前朝向的偏转幅度，处于鱼缸中段时保持稳健单向巡游、不频繁左右折返
    const rawAngle = Math.atan2(-_tempDir.z, _tempDir.x) + (Math.random() - 0.5) * prof.dartTurnJitter * 2.0;
    const nearWall = Math.abs(a.pos.x) > this.bounds.x - 1.55;
    const maxStepTurn = nearWall ? 1.35 : 0.62;
    const clampedAngle = wrapAngle(a.yaw + THREE.MathUtils.clamp(wrapAngle(rawAngle - a.yaw), -maxStepTurn, maxStepTurn));
    const pitchJitter = THREE.MathUtils.clamp((_tempDir.y || 0) * 0.42 + (Math.random() - 0.5) * 0.12, -0.22, 0.22);
    a.dartDir.set(Math.cos(clampedAngle), pitchJitter, -Math.sin(clampedAngle)).normalize();

    // 瞬间尾柄点射初冲量
    a.vel.addScaledVector(a.dartDir, prof.dartBoost * (0.85 + Math.random() * 0.30));
  }

  _applySoftBounds(a) {
    const { x, y, zMin, zMax } = this.bounds;
    const marginX = 0.90;
    const marginY = 0.72;
    const turnForce = 4.2;
    const zCenter = (zMin + zMax) * 0.5;

    // 靠近左右玻璃壁前提前施加向内回推 + 景深切向弧线引导，让鱼群滑出自然圆弧回转而非垂直撞墙硬拧
    if (a.pos.x > x - marginX) {
      const t = (a.pos.x - (x - marginX)) / marginX;
      a.acc.x -= t * turnForce;
      if (a.vel.x > 0) {
        const steerZ = a.pos.z >= zCenter ? -1 : 1;
        a.acc.z += steerZ * t * 2.4;
      }
    }
    if (a.pos.x < -x + marginX) {
      const t = ((-x + marginX) - a.pos.x) / marginX;
      a.acc.x += t * turnForce;
      if (a.vel.x < 0) {
        const steerZ = a.pos.z >= zCenter ? -1 : 1;
        a.acc.z += steerZ * t * 2.4;
      }
    }

    if (a.pos.y > y - marginY) a.acc.y -= ((a.pos.y - (y - marginY)) / marginY) * turnForce;
    if (a.pos.y < -y + marginY) a.acc.y += (((-y + marginY) - a.pos.y) / marginY) * turnForce;

    if (a.pos.z > zMax - 0.65) a.acc.z -= ((a.pos.z - (zMax - 0.65)) / 0.65) * turnForce;
    if (a.pos.z < zMin + 0.65) a.acc.z += (((zMin + 0.65) - a.pos.z) / 0.65) * turnForce;
  }

  _disposeAgent(agent) {
    this.root.remove(agent.fish.mesh);
    for (const m of agent.fish.materials) m.dispose();
    for (const g of agent.fish.extraGeos) g.dispose();
  }

  dispose() {
    for (const a of this.agents) {
      this._disposeAgent(a);
    }
    this.agents = [];
  }
}

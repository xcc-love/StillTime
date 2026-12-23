import * as THREE from 'three';
import { FISH_SPECIES } from './FishFactory.js';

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
  // 斗鱼原点距嘴尖 28%，几何中点在原点后方 0.22*1.19*2.35 ≈ 0.61；灯鱼在原点后方 0.20*1.15*0.95 ≈ 0.22
  const backOffset = agent.isBetta ? 0.61 : (agent.fish.isGlb ? 0.22 : 0.12);
  outCenter.set(
    agent.pos.x - Math.cos(agent.yaw) * backOffset,
    agent.pos.y - Math.sin(agent.pitch) * backOffset,
    agent.pos.z + Math.sin(agent.yaw) * backOffset
  );
  if (agent.isBetta) {
    return { halfLen: 1.48, halfH: 1.12, halfThick: 0.34 };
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
    this.bounds = { x: 4.8, y: 2.25, zMin: -2.25, zMax: 1.55 };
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
      const target = targetCounts[id];
      let cur = currentCounts[id] || 0;
      while (cur < target) {
        this.agents.push(this._spawnAgent(id));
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

      const scaleJitter = old.isBetta ? 1.0 : 0.95;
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
    const scaleJitter = isBetta ? 1.0 : 0.86 + Math.random() * 0.26;
    const fish = this.factory.createFish(speciesId, scaleJitter);

    const cruiseDir = Math.random() > 0.5 ? 1 : -1;
    // 默认按物种错开前后景深与上下层次，减少初生重叠
    const existingSame = this.agents.filter((a) => a.speciesId === speciesId).length;
    const zBand = isBetta
      ? (existingSame % 2 === 0 ? 0.35 : -0.65)
      : (speciesId === 'neonTetra' ? -0.95 + (existingSame % 4) * 0.55 : -1.35 + (existingSame % 4) * 0.62);
    const pos = new THREE.Vector3(
      isBetta ? (Math.random() - 0.5) * 3.0 : (Math.random() - 0.5) * 6.8,
      isBetta ? (existingSame % 2 === 0 ? 0.25 : -0.35) + (Math.random() - 0.5) * 0.6 : (Math.random() - 0.5) * 2.8,
      THREE.MathUtils.clamp(zBand + (Math.random() - 0.5) * 0.35, this.bounds.zMin + 0.35, this.bounds.zMax - 0.35)
    );

    const heading = cruiseDir > 0 ? 0 : Math.PI;
    const baseSpeed = isBetta ? 0.38 : 1.02 + Math.random() * 0.4;
    const vel = new THREE.Vector3(Math.cos(heading) * baseSpeed, 0, -Math.sin(heading) * baseSpeed);

    fish.mesh.position.copy(pos);
    this.root.add(fish.mesh);

    return {
      speciesId,
      isBetta,
      fish,
      pos,
      vel,
      acc: new THREE.Vector3(),
      baseSpeed,
      curSpeed: isBetta ? 0.24 : baseSpeed,
      maxSpeed: isBetta ? 0.72 : 2.25,
      minSpeed: isBetta ? 0.05 : 0.55,
      // 斗鱼“轻推助推 -> 舒展滑行 -> 柔韧弯身 S 型转身”自然状态
      cruiseDir,
      heading,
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
      // 群鱼状态
      wanderAngle: heading,
      burstTimer: 1.5 + Math.random() * 2.5,
      frightTimer: 0,
      // 吃食张嘴动画计时（> 0 时播放张嘴吞咽）
      chompTimer: 0,
      chompDuration: 0.48,
      yaw: heading,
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
        if (a.isBetta) {
          a.cruiseDir = _tempDiff.x >= 0 ? 1 : -1;
          a.curSpeed = a.maxSpeed * 1.1;
        } else {
          a.vel.addScaledVector(_tempDiff, 2.0);
        }
        a.frightTimer = 0.85 + Math.random() * 0.4;
        a.isHovering = false;
      }
    }
  }

  update(dt, elapsed, foodPellets = []) {
    const safeDt = Math.min(dt, 0.05);

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.frightTimer > 0) a.frightTimer -= safeDt;

      // 寻找最近未吃的鱼粮（按前胸重心到嘴尖的实际距离校准）
      const mouthOffset = a.isBetta ? 0.76 : (a.fish.isGlb ? 0.34 : 0.28);
      _mouthPos.set(
        a.pos.x + Math.cos(a.yaw) * mouthOffset,
        a.pos.y + Math.sin(a.pitch) * mouthOffset,
        a.pos.z - Math.sin(a.yaw) * mouthOffset
      );

      let nearestFood = null;
      let nearestFoodDist = a.isBetta ? 5.6 : 4.8;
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
        const eatRadius = a.isBetta ? 0.34 : 0.24;
        if (nearestFoodDist < eatRadius) {
          nearestFood.eaten = true;
          a.chompTimer = a.chompDuration;
        } else if (nearestFoodDist < eatRadius * 2.2 && a.chompTimer <= 0.08) {
          a.chompTimer = a.chompDuration * 0.7;
        }
      }

      if (a.isBetta) {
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

          // 体重分配：小灯鱼面对大斗鱼时让步更多，避免大斗鱼被顶着走
          const wA = a.isBetta && !b.isBetta ? 0.22 : (!a.isBetta && b.isBetta ? 0.78 : 0.5);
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
          if (a.isBetta) {
            a.targetZ = THREE.MathUtils.clamp(a.targetZ + zSign * overlap * 0.5 * wA, this.bounds.zMin + 0.5, this.bounds.zMax - 0.45);
          } else {
            a.vel.z += zSign * overlap * 1.4 * dt * wA;
          }
          if (b.isBetta) {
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
    let targetHeading = a.cruiseDir > 0 ? 0 : Math.PI;
    let desiredSpeed = 0.22;
    let desiredY = a.targetY + Math.sin(elapsed * 0.52) * 0.08;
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
      desiredSpeed = THREE.MathUtils.clamp(horiz * 0.58, 0.26, 0.66);
    } else {
      const turnX = 2.55;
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
        a.targetY = THREE.MathUtils.clamp((Math.random() - 0.5) * 1.7, -1.05, 1.05);
        a.targetZ = THREE.MathUtils.clamp((Math.random() - 0.5) * 1.1, -0.7, 0.6);
      }

      const headingErr = Math.abs(wrapAngle(targetHeading - a.heading));
      a.hoverTimer -= dt;
      if (a.hoverTimer <= 0) {
        if (!a.isHovering && Math.abs(a.pos.x) < 1.6 && headingErr < 0.2) {
          a.isHovering = true;
          a.hoverTimer = 2.2 + Math.random() * 1.6;
        } else {
          a.isHovering = false;
          a.isPulsing = true;
          a.pulseGlideTimer = 1.2 + Math.random() * 0.5;
          a.hoverTimer = 5.5 + Math.random() * 4.0;
        }
      }

      // 交替切换“轻摆尾柄助推”与“张开半月尾鳍平稳滑行”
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
        desiredSpeed = 0.045;
      } else {
        // 接近缸壁准备转身前提前柔和收慢游速
        const wallDist = Math.max(0, turnX - a.cruiseDir * a.pos.x);
        const approachBrake = THREE.MathUtils.smoothstep(wallDist, 0.0, 0.9);
        pulseActive = a.isPulsing && approachBrake > 0.35;
        const rawCruise = pulseActive ? 0.46 : 0.19;
        desiredSpeed = THREE.MathUtils.lerp(0.24, rawCruise, approachBrake);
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
   * 群游小鱼（红绿灯鱼 / 火焰灯鱼 / 珍珠银鱼）：偏水平 3D Boids 自然穿梭
   */
  _updateSchoolingFish(a, index, dt, elapsed, nearestFood) {
    a.acc.set(0, 0, 0);

    if (nearestFood && a.frightTimer <= 0) {
      _tempDesired.subVectors(nearestFood.pos, a.pos);
      _tempDesired.normalize().multiplyScalar(2.05);
      a.acc.addScaledVector(_tempDesired.sub(a.vel), 3.0);
    } else {
      this._applySchoolingBehavior(a, index, dt, elapsed);
    }

    this._applySoftBounds(a);

    a.vel.addScaledVector(a.acc, dt);
    a.vel.y *= Math.pow(0.55, dt);

    const speed = a.vel.length();
    const targetMax = a.frightTimer > 0 ? a.maxSpeed * 1.3 : a.maxSpeed;
    if (speed > targetMax) {
      a.vel.multiplyScalar(targetMax / speed);
    } else if (speed < a.minSpeed && speed > 0.0001) {
      a.vel.multiplyScalar(a.minSpeed / speed);
    }
    if (a.frightTimer <= 0 && speed > a.baseSpeed * 1.15) {
      a.vel.multiplyScalar(Math.pow(0.84, dt));
    }

    a.pos.addScaledVector(a.vel, dt);
    a.fish.mesh.position.copy(a.pos);

    const horizSpeed = Math.hypot(a.vel.x, a.vel.z);
    if (horizSpeed > 0.08) {
      const targetYaw = Math.atan2(-a.vel.z, a.vel.x);
      const deltaYaw = wrapAngle(targetYaw - a.yaw);
      const stepYaw = THREE.MathUtils.clamp(deltaYaw * 5.2, -3.4, 3.4) * dt;
      a.yaw = wrapAngle(a.yaw + stepYaw);

      const normTurn = THREE.MathUtils.clamp(deltaYaw * 1.4, -1, 1);
      a.turnRate += (normTurn - a.turnRate) * Math.min(1, dt * 5.5);
      a.turnLag += (a.turnRate - a.turnLag) * Math.min(1, dt * 2.6);

      const targetPitch = THREE.MathUtils.clamp(Math.atan2(a.vel.y, Math.max(horizSpeed, 0.35)) * 0.7, -0.32, 0.32);
      a.pitch += (targetPitch - a.pitch) * Math.min(1, dt * 4.5);

      const targetRoll = THREE.MathUtils.clamp(-deltaYaw * 0.25, -0.25, 0.25);
      a.roll += (targetRoll - a.roll) * Math.min(1, dt * 4.5);
    }

    a.fish.mesh.rotation.order = 'YXZ';
    a.fish.mesh.rotation.y = a.yaw;
    a.fish.mesh.rotation.z = a.pitch;
    a.fish.mesh.rotation.x = a.roll;

    const curSpeed = a.vel.length();
    a.fish.swimUniforms.uSwimPhase.value += dt * (5.2 + curSpeed * 6.5);
    a.fish.swimUniforms.uTime.value = elapsed;
    a.fish.swimUniforms.uSpeed.value = curSpeed;
    const targetAmp = a.fish.isGlb
      ? 0.22 + THREE.MathUtils.clamp(curSpeed * 0.16, 0, 0.26)
      : 0.08 + THREE.MathUtils.clamp(curSpeed * 0.09, 0, 0.16);
    a.fish.swimUniforms.uSwimAmp.value +=
      (targetAmp - a.fish.swimUniforms.uSwimAmp.value) * Math.min(1, dt * 6);
    a.fish.swimUniforms.uTurnBend.value = a.turnRate;
    a.fish.swimUniforms.uTurnLag.value = a.turnLag;

    if (a.fish.leftPec && a.fish.rightPec) {
      const pecFlutter = Math.sin(elapsed * 9.5 + index) * 0.26;
      a.fish.leftPec.rotation.y = 0.42 + pecFlutter;
      a.fish.rightPec.rotation.y = -0.42 - pecFlutter;
    }
  }

  _applySchoolingBehavior(a, index, dt, elapsed) {
    _tempSep.set(0, 0, 0);
    _tempAlign.set(0, 0, 0);
    _tempCoh.set(0, 0, 0);

    let sepCount = 0;
    let flockCount = 0;

    for (let j = 0; j < this.agents.length; j++) {
      if (j === index) continue;
      const other = this.agents[j];
      const dist = a.pos.distanceTo(other.pos);

      const minSep = other.isBetta ? 2.45 : 1.08;
      if (dist < minSep && dist > 0.001) {
        _tempDiff.subVectors(a.pos, other.pos).divideScalar(dist * dist);
        // 群鱼避让大鱼或同类时增强 Z 轴前后景深错开趋势
        _tempDiff.z *= 1.85;
        _tempSep.add(_tempDiff);
        sepCount++;
      }

      if (other.speciesId === a.speciesId && dist < 2.65) {
        _tempAlign.add(other.vel);
        _tempCoh.add(other.pos);
        flockCount++;
      }
    }

    if (sepCount > 0) {
      _tempSep.divideScalar(sepCount).normalize().multiplyScalar(2.4);
      a.acc.add(_tempSep);
    }
    if (flockCount > 0) {
      _tempAlign.divideScalar(flockCount).normalize().multiplyScalar(a.baseSpeed);
      a.acc.addScaledVector(_tempAlign.sub(a.vel), 1.35);

      _tempCoh.divideScalar(flockCount).sub(a.pos);
      a.acc.addScaledVector(_tempCoh, 0.55);
    }

    a.burstTimer -= dt;
    if (a.burstTimer <= 0) {
      a.burstTimer = 1.8 + Math.random() * 2.8;
      _tempDir.copy(a.vel).normalize();
      a.vel.addScaledVector(_tempDir, 0.42 + Math.random() * 0.3);
    }

    a.wanderAngle += (Math.random() - 0.5) * 1.6 * dt;
    a.acc.x += Math.cos(a.wanderAngle) * 0.65;
    a.acc.y += Math.sin(elapsed * 0.55 + index) * 0.14;
    a.acc.z += Math.sin(a.wanderAngle * 0.9) * 0.25;
  }

  _applySoftBounds(a) {
    const { x, y, zMin, zMax } = this.bounds;
    const marginX = 1.05;
    const marginY = 0.75;
    const turnForce = 3.8;

    if (a.pos.x > x - marginX) a.acc.x -= ((a.pos.x - (x - marginX)) / marginX) * turnForce;
    if (a.pos.x < -x + marginX) a.acc.x += (((-x + marginX) - a.pos.x) / marginX) * turnForce;

    if (a.pos.y > y - marginY) a.acc.y -= ((a.pos.y - (y - marginY)) / marginY) * turnForce;
    if (a.pos.y < -y + marginY) a.acc.y += (((-y + marginY) - a.pos.y) / marginY) * turnForce;

    if (a.pos.z > zMax - 0.6) a.acc.z -= ((a.pos.z - (zMax - 0.6)) / 0.6) * turnForce;
    if (a.pos.z < zMin + 0.6) a.acc.z += (((zMin + 0.6) - a.pos.z) / 0.6) * turnForce;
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

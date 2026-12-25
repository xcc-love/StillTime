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
const _spheresA = [
  { x: 0, y: 0, z: 0, r: 0, ry: 0 },
  { x: 0, y: 0, z: 0, r: 0, ry: 0 },
  { x: 0, y: 0, z: 0, r: 0, ry: 0 },
];
const _spheresB = [
  { x: 0, y: 0, z: 0, r: 0, ry: 0 },
  { x: 0, y: 0, z: 0, r: 0, ry: 0 },
  { x: 0, y: 0, z: 0, r: 0, ry: 0 },
];

/**
 * 计算单条鱼沿当前实时 3D 朝向（yaw/pitch）与转弯弯曲弧度（turnLag）展开的「3 球串联胶囊链」：
 * - 球 0：鱼头与前胸
 * - 球 1：躯干腰部中心
 * - 球 2：后方尾柄与大尾鳍（随转弯弯曲角实时偏转，100% 包裹正在 90° 大转弯横扫的大尾巴，彻底根除转弯穿模！）
 */
function computeFishCapsuleSpheres(agent, outSpheres) {
  let frontOff, midOff, tailOff, rHead, rMid, rTail, ryScale;
  if (agent.isBetta) {
    frontOff = 0.36; midOff = -0.45; tailOff = -1.42;
    rHead = 0.42; rMid = 0.56; rTail = 0.72; ryScale = 1.45;
  } else if (agent.isBlobfish) {
    frontOff = 0.28; midOff = -0.26; tailOff = -0.82;
    rHead = 0.44; rMid = 0.48; rTail = 0.36; ryScale = 0.95;
  } else if (agent.isAngelfish) {
    frontOff = 0.22; midOff = -0.22; tailOff = -0.68;
    rHead = 0.30; rMid = 0.38; rTail = 0.34; ryScale = 1.75;
  } else if (agent.speciesId === 'blueTang') {
    frontOff = 0.22; midOff = -0.24; tailOff = -0.68;
    rHead = 0.26; rMid = 0.32; rTail = 0.28; ryScale = 1.18;
  } else if (agent.speciesId === 'clownfish') {
    frontOff = 0.20; midOff = -0.24; tailOff = -0.66;
    rHead = 0.26; rMid = 0.32; rTail = 0.28; ryScale = 1.20;
  } else {
    frontOff = 0.16; midOff = -0.20; tailOff = -0.56;
    rHead = 0.21; rMid = 0.25; rTail = 0.23; ryScale = 1.08;
  }

  const cy = Math.cos(agent.yaw);
  const sy = Math.sin(agent.yaw);
  const sp = Math.sin(agent.pitch);

  // 球 0：鱼头段
  outSpheres[0].x = agent.pos.x + cy * frontOff;
  outSpheres[0].y = agent.pos.y + sp * frontOff;
  outSpheres[0].z = agent.pos.z - sy * frontOff;
  outSpheres[0].r = rHead;
  outSpheres[0].ry = rHead * Math.min(ryScale, 1.25);

  // 球 1：躯干中段（计入轻微转弯弧度）
  const midYaw = agent.yaw - (agent.turnRate || 0) * 0.22;
  outSpheres[1].x = agent.pos.x + Math.cos(midYaw) * midOff;
  outSpheres[1].y = agent.pos.y + sp * midOff;
  outSpheres[1].z = agent.pos.z - Math.sin(midYaw) * midOff;
  outSpheres[1].r = rMid;
  outSpheres[1].ry = rMid * ryScale;

  // 球 2：尾鳍段（计入完整滞后转弯弯曲角，精准锁定转弯扫尾轨迹）
  const tailBend = ((agent.turnRate || 0) * 0.4 + (agent.turnLag || 0) * 0.6) * 0.58;
  const tailYaw = agent.yaw - tailBend;
  outSpheres[2].x = agent.pos.x + Math.cos(tailYaw) * tailOff;
  outSpheres[2].y = agent.pos.y + sp * tailOff;
  outSpheres[2].z = agent.pos.z - Math.sin(tailYaw) * tailOff;
  outSpheres[2].r = rTail;
  outSpheres[2].ry = rTail * ryScale;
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
    this.obstacles = [];
    this.cameraZ = 7.6;
    this.baseVisibleHalfW = 5.2;
    // 大纵深三维鱼缸范围（z 从石后深水 -4.55 到近景 +1.75，小鱼可穿行至主石后方躲藏再游出）
    this.bounds = { x: 6.2, y: 2.35, zMin: -4.55, zMax: 1.75 };
    this.schoolTargets = {
      neonTetra: this._createSchoolTarget('neonTetra', 1),
      emberTetra: this._createSchoolTarget('emberTetra', -1),
      clownfish: this._createSchoolTarget('clownfish', 1),
      blueTang: this._createSchoolTarget('blueTang', -1),
      angelfish: this._createSchoolTarget('angelfish', 1),
    };
  }

  /**
   * 同步当前背景的 3D 硬景障碍物（青龙石与沉木主干椭球），并立刻将已在障碍物内的鱼移出
   */
  setObstacles(obstacles = []) {
    this.obstacles = Array.isArray(obstacles) ? obstacles : [];
    if (this.obstacles.length > 0 && this.agents.length > 0) {
      this._resolveHardscapeCollisions(0.016, true);
    }
  }

  /**
   * 计算任意 Z 景深层对应的真实屏幕可见半宽（远景视锥更宽，让远处的鱼也能游到屏幕最两侧）
   */
  _getHalfWidthAtZ(z) {
    const depthRatio = Math.max(0.65, (this.cameraZ - z) / this.cameraZ);
    return this.baseVisibleHalfW * depthRatio + 0.55;
  }

  /**
   * 根据屏幕实际可见半宽动态扩展鱼群巡游范围，使远近各层的鱼均能自由游动至画面最两侧
   */
  setViewportBounds(visibleHalfW, visibleHalfH) {
    this.baseVisibleHalfW = Math.max(4.5, visibleHalfW);
    this.bounds.x = Math.max(5.2, visibleHalfW + 0.65);
    this.bounds.y = Math.max(2.15, Math.min(2.6, visibleHalfH - 0.35));
    for (const st of Object.values(this.schoolTargets)) {
      const layerHalfW = this._getHalfWidthAtZ(st.pos.z);
      st.pos.x = st.dir * (layerHalfW - 0.95);
    }
  }

  _createSchoolTarget(speciesId, initDir = 1) {
    const prof = TETRA_PROFILES[speciesId] || TETRA_PROFILES.neonTetra;
    const initZ = speciesId === 'blueTang' ? -1.4 : -2.2;
    return {
      dir: initDir,
      pos: new THREE.Vector3(
        initDir * (this._getHalfWidthAtZ(initZ) - 0.95),
        THREE.MathUtils.lerp(prof.yRange[0], prof.yRange[1], 0.35 + Math.random() * 0.3),
        initZ
      ),
      timer: 10.0 + Math.random() * 4.5,
    };
  }

  _updateSchoolTargets(dt) {
    for (const [speciesId, st] of Object.entries(this.schoolTargets)) {
      const prof = TETRA_PROFILES[speciesId] || TETRA_PROFILES.neonTetra;
      st.timer -= dt;

      let count = 0;
      let cx = 0;
      let cz = 0;
      for (const a of this.agents) {
        if (a.speciesId === speciesId) {
          cx += a.pos.x;
          cz += a.pos.z;
          count++;
        }
      }
      const avgX = count > 0 ? cx / count : 0;
      const avgZ = count > 0 ? cz / count : st.pos.z;
      const turnReachX = Math.max(3.6, this._getHalfWidthAtZ(avgZ) - 1.35);
      const reachedEnd = count > 0 && st.dir * avgX > turnReachX;

      if (reachedEnd || st.timer <= 0) {
        st.dir *= -1;
        // 每次巡游往返时在近景、中景、石后深水区之间自然切换景深层，允许小鱼游入主石背后暂时消失再钻出
        const nextZ = THREE.MathUtils.clamp(
          -4.15 + Math.random() * 5.25,
          this.bounds.zMin + 0.40,
          this.bounds.zMax - 0.55
        );
        const targetEndX = Math.max(4.0, this._getHalfWidthAtZ(nextZ) - 0.95);
        st.pos.set(
          st.dir * targetEndX,
          THREE.MathUtils.lerp(prof.yRange[0], prof.yRange[1], 0.22 + Math.random() * 0.56),
          nextZ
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
    if (this.obstacles.length > 0 && this.agents.length > 0) {
      this._resolveHardscapeCollisions(0.016, true);
    }
  }

  /**
   * 写实 .glb 异步加载完毕后无缝原地替换
   */
  refreshSpecies(speciesId) {
    for (let i = 0; i < this.agents.length; i++) {
      const old = this.agents[i];
      if (old.speciesId !== speciesId) continue;

      const scaleJitter = old.isBetta || old.isBlobfish ? 1.0 : (old.isAngelfish ? 0.98 : 0.95);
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
    const isAngelfish = speciesId === 'angelfish';
    // 斗鱼、水滴鱼与黄金神仙鱼均采用从容连续巡游 + 柔韧弯身 S 型摆尾模型（告别小杂鱼抽搐点射）
    const isGracefulCruiser = isBetta || isBlobfish || isAngelfish;
    const scaleJitter = (isBetta || isBlobfish) ? 1.0 : (isAngelfish ? 0.92 + Math.random() * 0.16 : 0.86 + Math.random() * 0.26);
    const fish = this.factory.createFish(speciesId, scaleJitter);
    if (!fish) return null;

    const cruiseDir = Math.random() > 0.5 ? 1 : -1;
    // 斗鱼常驻开阔中前景泳道（绝不躲到石头后面）；其他鱼种覆盖至石后深水区（可穿行主石背后隐藏再游出）
    const existingSame = this.agents.filter((a) => a.speciesId === speciesId).length;
    const bettaLanes = [0.95, -0.25];
    const angelLanes = [-0.35, -2.55, -3.65];
    const tangLanes = [0.25, -2.15, -3.55];
    const clownLanes = [-0.75, -2.45, -3.45];
    const tetraLanes = [-0.85, -3.15, 0.45, -3.85, -2.05, -3.45];
    const homeZ = isBetta
      ? bettaLanes[existingSame % bettaLanes.length]
      : (isBlobfish
          ? (existingSame % 2 === 0 ? -0.45 : -2.25)
          : (isAngelfish
              ? angelLanes[existingSame % angelLanes.length]
              : (speciesId === 'blueTang'
                  ? tangLanes[existingSame % tangLanes.length]
                  : (speciesId === 'clownfish'
                      ? clownLanes[existingSame % clownLanes.length]
                      : tetraLanes[existingSame % tetraLanes.length]))));
    const initZ = THREE.MathUtils.clamp(homeZ + (Math.random() - 0.5) * 0.35, this.bounds.zMin + 0.45, this.bounds.zMax - 0.35);
    const pos = new THREE.Vector3(
      isGracefulCruiser ? (Math.random() - 0.5) * 6.0 : (Math.random() - 0.5) * 7.2,
      isBlobfish
        ? -0.65 + (Math.random() - 0.5) * 0.75
        : (isBetta
            ? (existingSame % 2 === 0 ? 0.25 : -0.35) + (Math.random() - 0.5) * 0.6
            : (isAngelfish
                ? (existingSame % 2 === 0 ? 0.45 : -0.25) + (Math.random() - 0.5) * 0.65
                : (Math.random() - 0.5) * 2.8)),
      initZ
    );

    const heading = cruiseDir > 0 ? 0 : Math.PI;
    const tetraProf = TETRA_PROFILES[speciesId] || TETRA_PROFILES.neonTetra;
    const schoolTarget = this.schoolTargets[speciesId];
    const initHeading = !isGracefulCruiser && schoolTarget
      ? (schoolTarget.dir > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.35
      : heading;
    const baseSpeed = isBetta
      ? 0.38
      : (isAngelfish ? 0.34 : (isBlobfish ? 0.22 : tetraProf.cruiseSpeed * (0.92 + Math.random() * 0.18)));
    const vel = new THREE.Vector3(Math.cos(initHeading) * baseSpeed, 0, -Math.sin(initHeading) * baseSpeed);

    fish.mesh.position.copy(pos);
    this.root.add(fish.mesh);

    return {
      speciesId,
      isBetta,
      isBlobfish,
      isAngelfish,
      isGracefulCruiser,
      fish,
      pos,
      vel,
      acc: new THREE.Vector3(),
      baseSpeed,
      curSpeed: isBetta ? 0.24 : (isAngelfish ? 0.22 : (isBlobfish ? 0.14 : baseSpeed)),
      maxSpeed: isBetta ? 0.72 : (isAngelfish ? 0.64 : (isBlobfish ? 0.46 : tetraProf.maxSpeed)),
      minSpeed: isBetta ? 0.05 : (isAngelfish ? 0.04 : (isBlobfish ? 0.03 : tetraProf.hoverSpeed)),
      // 斗鱼“轻推助推 -> 舒展滑行 -> 柔韧弯身 S 型转身”自然状态
      cruiseDir,
      heading: initHeading,
      angVel: 0,
      turnSign: 0,
      meanderSeed: Math.random() * Math.PI * 2,
      homeZ,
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
        if (a.isGracefulCruiser) {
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
            : (a.isAngelfish
                ? 0.39
                : (a.speciesId === 'blueTang'
                    ? 0.40
                    : (a.speciesId === 'clownfish' ? 0.45 : (a.fish.isGlb ? 0.34 : 0.28)))));
      _mouthPos.set(
        a.pos.x + Math.cos(a.yaw) * mouthOffset,
        a.pos.y + Math.sin(a.pitch) * mouthOffset,
        a.pos.z - Math.sin(a.yaw) * mouthOffset
      );

      let nearestFood = null;
      let nearestFoodDist = a.isGracefulCruiser ? 5.6 : 4.8;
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

      if (a.isGracefulCruiser) {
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
    // 鱼群 vs 青龙石/沉木 3D 避障绕行与硬性防穿模解算（根除鱼从石头中游出）
    this._resolveHardscapeCollisions(safeDt, false);
  }

  /**
   * 鱼群 3 球旋转胶囊链 vs 青龙石/沉木 3D 椭球碰撞体防穿模与提前绕行：
   * - 靠近石头表面 0.55 缓冲带时，平滑引导鱼向上游或向开阔中央/前方绕行
   * - 一旦头/腰/尾任意球接触椭球表面，立刻沿外法线完整推离，100% 杜绝鱼穿石
   */
  _resolveHardscapeCollisions(dt, immediateOnly = false) {
    const obsCount = this.obstacles.length;
    if (obsCount === 0 || this.agents.length === 0) return;

    const iters = immediateOnly ? 3 : 2;
    const steerMargin = 0.58;

    for (let iter = 0; iter < iters; iter++) {
      for (let i = 0; i < this.agents.length; i++) {
        const a = this.agents[i];
        computeFishCapsuleSpheres(a, _spheresA);

        for (let o = 0; o < obsCount; o++) {
          const ob = this.obstacles[o];
          // 快速粗筛
          const maxSpan = Math.max(ob.rx, ob.ry, ob.rz) + 2.4;
          if (
            Math.abs(a.pos.x - ob.x) > maxSpan ||
            Math.abs(a.pos.y - ob.y) > maxSpan ||
            Math.abs(a.pos.z - ob.z) > maxSpan
          ) {
            continue;
          }

          let worstNorm = 999;
          let worstPushX = 0;
          let worstPushY = 0;
          let worstPushZ = 0;
          let hitHard = false;

          for (let s = 0; s < 3; s++) {
            const sp = _spheresA[s];
            const erx = ob.rx + sp.r + 0.08;
            const ery = ob.ry + sp.ry * 0.82 + 0.08;
            const erz = ob.rz + sp.r + 0.08;

            const dx = sp.x - ob.x;
            const dy = sp.y - ob.y;
            const dz = sp.z - ob.z;

            // 先检测软避障缓冲带（只在第一轮执行提前转向）
            if (!immediateOnly && iter === 0) {
              const srx = erx + steerMargin;
              const sry = ery + steerMargin;
              const srz = erz + steerMargin;
              const sNormSq = (dx * dx) / (srx * srx) + (dy * dy) / (sry * sry) + (dz * dz) / (srz * srz);
              if (sNormSq < 1.0) {
                const sStrength = 1.0 - Math.sqrt(Math.max(sNormSq, 0.0001));
                let gx = dx / (srx * srx);
                let gy = dy / (sry * sry);
                let gz = dz / (srz * srz);
                // 斗鱼优先向前方开阔前景与上方避让；其他小鱼/神仙鱼按真实几何法线顺石绕行，可自由游入石头背后隐藏再钻出
                if (gy > -0.25) gy += 0.35;
                if (a.isBetta && ob.z < -0.2) gz += 0.45;
                const gLen = Math.hypot(gx, gy, gz) || 1;
                gx /= gLen;
                gy /= gLen;
                gz /= gLen;

                if (a.isGracefulCruiser) {
                  const minZ = a.isBetta ? -0.85 : this.bounds.zMin + 0.45;
                  a.targetY = THREE.MathUtils.clamp(a.targetY + gy * sStrength * 2.4 * dt, -1.65, this.bounds.y - 0.35);
                  a.targetZ = THREE.MathUtils.clamp(a.targetZ + gz * sStrength * 2.2 * dt, minZ, this.bounds.zMax - 0.35);
                  // 斗鱼正面顶向左右侧大石峰时提前平滑折返，保持在开阔中央前景游动
                  if (a.isBetta && Math.abs(ob.x) > 3.0 && dx * a.cruiseDir < 0 && sStrength > 0.35) {
                    a.cruiseDir = ob.x > 0 ? -1 : 1;
                  }
                } else {
                  a.vel.x += gx * sStrength * 3.4 * dt;
                  a.vel.y += gy * sStrength * 3.8 * dt;
                  a.vel.z += gz * sStrength * 3.4 * dt;
                }
              }
            }

            // 硬性防穿模检测
            const normSq = (dx * dx) / (erx * erx) + (dy * dy) / (ery * ery) + (dz * dz) / (erz * erz);
            if (normSq < 1.0 && normSq < worstNorm) {
              worstNorm = normSq;
              hitHard = true;
              const norm = Math.sqrt(Math.max(normSq, 0.0001));
              // 椭球外法线梯度
              let nx = dx / (erx * erx);
              let ny = dy / (ery * ery);
              let nz = dz / (erz * erz);
              // 若鱼陷入石头中下部，强制优先向上浮出石顶（不把鱼压进沙底）
              if (ny < 0.15) ny = Math.max(ny + 0.55, 0.35);
              const nLen = Math.hypot(nx, ny, nz) || 1;
              nx /= nLen;
              ny /= nLen;
              nz /= nLen;

              const avgR = (erx + ery + erz) / 3.0;
              const pen = (1.0 - norm) * avgR + 0.04;
              worstPushX = nx * pen;
              worstPushY = ny * pen;
              worstPushZ = nz * pen;
            }
          }

          if (hitHard) {
            a.pos.x += worstPushX;
            a.pos.y = THREE.MathUtils.clamp(a.pos.y + worstPushY, -this.bounds.y + 0.35, this.bounds.y - 0.25);
            a.pos.z = THREE.MathUtils.clamp(a.pos.z + worstPushZ, this.bounds.zMin + 0.40, this.bounds.zMax - 0.30);
            a.fish.mesh.position.copy(a.pos);

            // 同步剥离朝向石头内部的残留速度分量，防止下一帧继续顶石
            const pLen = Math.hypot(worstPushX, worstPushY, worstPushZ) || 1;
            const px = worstPushX / pLen;
            const py = worstPushY / pLen;
            const pz = worstPushZ / pLen;
            const vn = a.vel.x * px + a.vel.y * py + a.vel.z * pz;
            if (vn < 0) {
              a.vel.x -= vn * px * 1.15;
              a.vel.y -= vn * py * 1.15;
              a.vel.z -= vn * pz * 1.15;
            }
            if (a.isGracefulCruiser) {
              a.targetY = Math.max(a.targetY, a.pos.y + 0.25);
              if (Math.abs(ob.x) > 2.8) {
                a.cruiseDir = ob.x > 0 ? -1 : 1;
              }
            }
          }
        }
      }
    }
  }

  /**
   * 3 球旋转弯曲胶囊链防穿模解算（3-Sphere Oriented Capsule Collision Resolution）：
   * - 实时追踪每条鱼在任意 yaw 旋转与 90° 转弯甩尾姿态下的头球、腰球、尾球真实 3D 位置
   * - 3 次迭代位置级硬分离 + 优先沿 Z 轴远近景深错层绕行，100% 根除直游与转弯穿模
   */
  _resolveCollisions(dt) {
    const n = this.agents.length;
    if (n < 2) return;

    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < n; i++) {
        const a = this.agents[i];
        computeFishCapsuleSpheres(a, _spheresA);

        for (let j = i + 1; j < n; j++) {
          const b = this.agents[j];
          // 快速粗筛：两鱼原点距离超过最大可能跨度（4.4）则直接跳过
          if (Math.abs(a.pos.x - b.pos.x) > 4.4 || Math.abs(a.pos.z - b.pos.z) > 4.4 || Math.abs(a.pos.y - b.pos.y) > 3.4) {
            continue;
          }
          computeFishCapsuleSpheres(b, _spheresB);

          // 在 3x3 = 9 对部位球中找出穿透最深的一对进行精准推离
          let maxPen = 0;
          let bestDx = 0;
          let bestDy = 0;
          let bestDz = 0;
          let bestMinDist = 1;

          for (let sa = 0; sa < 3; sa++) {
            const pA = _spheresA[sa];
            for (let sb = 0; sb < 3; sb++) {
              const pB = _spheresB[sb];
              const minR = pA.r + pB.r + 0.14;
              const minRY = pA.ry + pB.ry + 0.12;
              const dx = pA.x - pB.x;
              const dz = pA.z - pB.z;
              const dy = (pA.y - pB.y) * (minR / Math.max(minRY, 0.2));
              const distSq = dx * dx + dy * dy + dz * dz;
              if (distSq < minR * minR) {
                const dist = Math.sqrt(Math.max(distSq, 0.00001));
                const pen = minR - dist;
                if (pen > maxPen) {
                  maxPen = pen;
                  bestDx = dx;
                  bestDy = pA.y - pB.y;
                  bestDz = dz;
                  bestMinDist = dist;
                }
              }
            }
          }

          if (maxPen <= 0) continue;

          // 若两鱼几乎处于同一 Z 平面，按稳定个体序赋予前后错层方向，杜绝迎面硬顶
          if (Math.abs(bestDz) < 0.06) {
            bestDz = (a.homeZ !== b.homeZ ? (a.homeZ > b.homeZ ? 1 : -1) : (i % 2 === 0 ? 1 : -1)) * 0.16;
          }

          // 构造偏向 Z 轴景深错开与上下避让的自然分离单位向量（转弯相遇时顺滑前后错身而过）
          let nx = bestDx / bestMinDist;
          let ny = (bestDy / bestMinDist) * 1.15;
          let nz = (bestDz / Math.max(bestMinDist, 0.12)) * 1.85;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          nx /= nLen;
          ny /= nLen;
          nz /= nLen;

          const aLarge = a.isBetta || a.isBlobfish;
          const bLarge = b.isBetta || b.isBlobfish;
          const wA = aLarge && !bLarge ? 0.20 : (!aLarge && bLarge ? 0.80 : 0.5);
          const wB = 1.0 - wA;

          const push = maxPen * 0.82;
          a.pos.x += nx * push * wA;
          a.pos.y += ny * push * wA;
          a.pos.z += nz * push * wA;
          b.pos.x -= nx * push * wB;
          b.pos.y -= ny * push * wB;
          b.pos.z -= nz * push * wB;

          // 同步引导目标景深层与速度分量，防止下一帧立刻又挤回同一层
          const zSign = nz >= 0 ? 1 : -1;
          if (a.isGracefulCruiser) {
            a.targetZ = THREE.MathUtils.clamp(a.targetZ + zSign * maxPen * 0.85 * wA, this.bounds.zMin + 0.45, this.bounds.zMax - 0.35);
          } else {
            a.vel.z += zSign * maxPen * 2.2 * dt * wA;
          }
          if (b.isGracefulCruiser) {
            b.targetZ = THREE.MathUtils.clamp(b.targetZ - zSign * maxPen * 0.85 * wB, this.bounds.zMin + 0.45, this.bounds.zMax - 0.35);
          } else {
            b.vel.z -= zSign * maxPen * 2.2 * dt * wB;
          }

          const limitXA = this._getHalfWidthAtZ(a.pos.z) - 0.55;
          const limitXB = this._getHalfWidthAtZ(b.pos.z) - 0.55;
          a.pos.x = THREE.MathUtils.clamp(a.pos.x, -limitXA, limitXA);
          a.pos.y = THREE.MathUtils.clamp(a.pos.y, -this.bounds.y + 0.45, this.bounds.y - 0.45);
          a.pos.z = THREE.MathUtils.clamp(a.pos.z, this.bounds.zMin + 0.3, this.bounds.zMax - 0.25);
          b.pos.x = THREE.MathUtils.clamp(b.pos.x, -limitXB, limitXB);
          b.pos.y = THREE.MathUtils.clamp(b.pos.y, -this.bounds.y + 0.45, this.bounds.y - 0.45);
          b.pos.z = THREE.MathUtils.clamp(b.pos.z, this.bounds.zMin + 0.3, this.bounds.zMax - 0.25);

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
    const isAngel = a.isAngelfish;
    const speedScale = isBlob ? 0.58 : (isAngel ? 0.88 : 1.0);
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
      // 动态跟随当前所在 Z 景深层的屏幕真实半宽，让远景和近景的鱼都能游到屏幕最两侧再转身
      const layerHalfW = this._getHalfWidthAtZ(a.pos.z);
      const turnX = Math.max(3.6, layerHalfW - (isBlob ? 1.45 : 1.35));
      if (a.cruiseDir > 0 && a.pos.x > turnX) {
        a.cruiseDir = -1;
        a.isHovering = false;
        a.turnSign = a.pos.z > a.homeZ ? 1 : -1;
      } else if (a.cruiseDir < 0 && a.pos.x < -turnX) {
        a.cruiseDir = 1;
        a.isHovering = false;
        a.turnSign = a.pos.z > a.homeZ ? -1 : 1;
      }

      // 平时巡游叠加柔和自然的微弧漫游角，告别死板走直线
      const baseHeading = a.cruiseDir > 0 ? 0 : Math.PI;
      const meander = a.isHovering ? 0 : Math.sin(elapsed * 0.52 + a.meanderSeed) * 0.22;
      targetHeading = wrapAngle(baseHeading + meander);

      a.cruiseGoalTimer -= dt;
      if (a.cruiseGoalTimer <= 0) {
        a.cruiseGoalTimer = 4.2 + Math.random() * 4.0;
        a.targetY = isBlob
          ? THREE.MathUtils.clamp(-0.55 + (Math.random() - 0.5) * 1.4, -1.35, 0.35)
          : THREE.MathUtils.clamp((Math.random() - 0.5) * 1.8, -1.15, 1.15);
        // 斗鱼限定在开阔中前景 [-0.85, +1.45] 绝不躲石后；神仙鱼等其他鱼可自然巡游至主石背后深水区
        const driftZ = (Math.random() - 0.5) * (a.isBetta ? 0.95 : 1.75);
        const minZ = a.isBetta ? -0.85 : this.bounds.zMin + 0.45;
        a.targetZ = THREE.MathUtils.clamp(
          a.homeZ + driftZ,
          minZ,
          this.bounds.zMax - 0.35
        );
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

    // 巡游/转弯前提前感知邻近鱼，主动微调景深 Z 泳道实现丝滑远近错身避让
    for (const other of this.agents) {
      if (other === a) continue;
      const dxO = a.pos.x - other.pos.x;
      const dyO = a.pos.y - other.pos.y;
      const dzO = a.pos.z - other.pos.z;
      if (Math.abs(dxO) < 2.8 && Math.abs(dyO) < 1.6 && Math.abs(dzO) < 1.25) {
        const zDir = dzO >= 0 ? 1 : -1;
        desiredZ = THREE.MathUtils.clamp(
          desiredZ + zDir * (1.25 - Math.abs(dzO)) * 0.65,
          this.bounds.zMin + 0.45,
          this.bounds.zMax - 0.35
        );
      }
    }

    const vx = Math.cos(a.heading) * a.curSpeed;
    const vzForward = -Math.sin(a.heading) * a.curSpeed;
    const zPull = THREE.MathUtils.clamp((desiredZ - a.pos.z) * (isTurning ? 0.35 : 0.26), -0.24, 0.24);
    const vy = THREE.MathUtils.clamp((desiredY - a.pos.y) * 0.48, -0.30, 0.30);

    a.vel.set(vx, vy, vzForward + zPull);
    a.pos.addScaledVector(a.vel, dt);

    const limitX = this._getHalfWidthAtZ(a.pos.z) - 0.65;
    a.pos.x = THREE.MathUtils.clamp(a.pos.x, -limitX, limitX);
    a.pos.y = THREE.MathUtils.clamp(a.pos.y, -this.bounds.y + 0.50, this.bounds.y - 0.50);
    a.pos.z = THREE.MathUtils.clamp(a.pos.z, this.bounds.zMin + 0.35, this.bounds.zMax - 0.25);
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
    const { y, zMin, zMax } = this.bounds;
    const layerHalfW = this._getHalfWidthAtZ(a.pos.z);
    const marginX = 1.05;
    const marginY = 0.72;
    const turnForce = 4.2;

    // 靠近左右屏幕边缘回转时保持在各自的远近景深泳道附近划弧，绝不再全部挤向同一个中间层
    const laneSteer = a.pos.z >= a.homeZ ? -1 : 1;
    if (a.pos.x > layerHalfW - marginX) {
      const t = (a.pos.x - (layerHalfW - marginX)) / marginX;
      a.acc.x -= t * turnForce;
      if (a.vel.x > 0) {
        a.acc.z += laneSteer * t * 1.8;
      }
    }
    if (a.pos.x < -layerHalfW + marginX) {
      const t = ((-layerHalfW + marginX) - a.pos.x) / marginX;
      a.acc.x += t * turnForce;
      if (a.vel.x < 0) {
        a.acc.z += laneSteer * t * 1.8;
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

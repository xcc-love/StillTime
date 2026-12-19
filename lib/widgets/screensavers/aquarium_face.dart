import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../models/screensaver_config.dart';

/// 卡片七：赛博电子鱼缸
/// - 5 款不同形状与霓虹配色的发光字符鱼（支持摆尾扭动、自动镜像翻转、吐双连泡）
/// - 底部连续平滑的发光贝塞尔曲线水草（丝带藤蔓 + 圆弧叶脉草）
/// - 点击屏幕洒下鱼食并激起涟漪，鱼群追食成长、濒爆微颤闪烁、炸成字符碎片后同色小鱼重生
class AquariumFace extends StatefulWidget {
  final ScreensaverConfig config;
  final DateTime now;
  final Color effectiveColor;
  final bool isCompact;
  final bool enableAnimation;
  final bool forceNightRed;

  const AquariumFace({
    super.key,
    required this.config,
    required this.now,
    required this.effectiveColor,
    this.isCompact = false,
    this.enableAnimation = true,
    this.forceNightRed = false,
  });

  @override
  State<AquariumFace> createState() => _AquariumFaceState();
}

enum _FishKind { classicBone, puffer, needle, butterfly, tiny }

class _FishEntity {
  final _FishKind kind;
  final Color color;
  double x; // 归一化 0~1（允许略微超出左右边缘实现游入/游出）
  double y; // 归一化 0~1
  double vx;
  double vy;
  double baseSpeed;
  double scale;
  double phase;
  double bubbleCooldown;
  double wanderTimer;
  double swallowPop = 0.0;
  double swellWarnTimer = 0.0; // > 0 表示濒爆预警中
  double respawnTimer = 0.0; // > 0 表示已爆炸等待重生
  double targetVx;
  double targetVy;
  bool facingRight;

  _FishEntity({
    required this.kind,
    required this.color,
    required this.x,
    required this.y,
    required this.vx,
    required this.vy,
    required this.baseSpeed,
    required this.phase,
    required this.bubbleCooldown,
    required this.wanderTimer,
    this.scale = 1.0,
    this.targetVx = 0.05,
    this.targetVy = 0.0,
  }) : facingRight = vx >= 0;
}

class _Bubble {
  double x;
  double y;
  double vy;
  double swayPhase;
  double life;
  double maxLife;
  final String glyph; // 'o', 'O', '°', 'oo'
  final Color color;
  final double size;

  _Bubble({
    required this.x,
    required this.y,
    required this.vy,
    required this.swayPhase,
    required this.maxLife,
    required this.glyph,
    required this.color,
    required this.size,
  }) : life = 0.0;
}

class _FoodPellet {
  double x;
  double y;
  double vy;
  double swayPhase;
  double life;
  final String glyph;

  _FoodPellet({
    required this.x,
    required this.y,
    required this.vy,
    required this.swayPhase,
    required this.glyph,
  }) : life = 0.0;
}

class _BurstParticle {
  double x;
  double y;
  double vx;
  double vy;
  double angle;
  double vAngle;
  double life;
  final double maxLife;
  final String glyph;
  final Color color;
  final double size;

  _BurstParticle({
    required this.x,
    required this.y,
    required this.vx,
    required this.vy,
    required this.angle,
    required this.vAngle,
    required this.maxLife,
    required this.glyph,
    required this.color,
    required this.size,
  }) : life = 0.0;
}

class _Ripple {
  final double x;
  final double y;
  final Color? color;
  final double maxRadius;
  double life;
  final double maxLife;

  _Ripple({
    required this.x,
    required this.y,
    this.color,
    this.maxRadius = 42.0,
    this.maxLife = 0.9,
  }) : life = 0.0;
}

class _PlantSpec {
  final double xRatio;
  final double heightRatio;
  final double swayAmp;
  final double swayFreq;
  final double phase;
  final Color bottomColor;
  final Color topColor;

  const _PlantSpec({
    required this.xRatio,
    required this.heightRatio,
    required this.swayAmp,
    required this.swayFreq,
    required this.phase,
    required this.bottomColor,
    required this.topColor,
  });
}

class _AquariumFaceState extends State<AquariumFace>
    with SingleTickerProviderStateMixin {
  static const List<Color> _fishPalette = [
    Color(0xFF64D2FF), // 冰川蓝
    Color(0xFFFF9F0A), // 落日琥珀
    Color(0xFF30D158), // 森系薄荷
    Color(0xFFBF5AF2), // 幻彩紫
    Color(0xFFFF6482), // 珊瑚樱粉
    Color(0xFFF5F5F7), // 原色钛白
    Color(0xFF5CE1E6), // 赛博青
    Color(0xFFFFD60A), // 霓虹金
  ];

  static const List<_FishKind> _fishKinds = [
    _FishKind.classicBone,
    _FishKind.puffer,
    _FishKind.needle,
    _FishKind.butterfly,
    _FishKind.tiny,
    _FishKind.classicBone,
    _FishKind.puffer,
    _FishKind.tiny,
  ];

  static const List<(Color, Color)> _plantPalettes = [
    (Color(0xFF0A3F3A), Color(0xFF30D158)), // 深青 -> 薄荷绿
    (Color(0xFF0B463F), Color(0xFF64D2FF)), // 深海 -> 冰川蓝
    (Color(0xFF0A3F3A), Color(0xFF34D399)), // 深青 -> 翡翠绿
    (Color(0xFF0B463F), Color(0xFF5CE1E6)), // 深海 -> 赛博青
  ];

  static const List<_PlantSpec> _compactPlants = [
    _PlantSpec(
      xRatio: 0.12,
      heightRatio: 0.25,
      swayAmp: 0.012,
      swayFreq: 0.85,
      phase: 0.2,
      bottomColor: Color(0xFF0A3F3A),
      topColor: Color(0xFF30D158),
    ),
    _PlantSpec(
      xRatio: 0.36,
      heightRatio: 0.16,
      swayAmp: 0.010,
      swayFreq: 0.96,
      phase: 1.9,
      bottomColor: Color(0xFF0B463F),
      topColor: Color(0xFF64D2FF),
    ),
    _PlantSpec(
      xRatio: 0.64,
      heightRatio: 0.19,
      swayAmp: 0.011,
      swayFreq: 0.92,
      phase: 3.4,
      bottomColor: Color(0xFF0A3F3A),
      topColor: Color(0xFF34D399),
    ),
    _PlantSpec(
      xRatio: 0.88,
      heightRatio: 0.24,
      swayAmp: 0.012,
      swayFreq: 0.80,
      phase: 2.1,
      bottomColor: Color(0xFF0B463F),
      topColor: Color(0xFF5CE1E6),
    ),
  ];

  final math.Random _rng = math.Random();
  final ValueNotifier<double> _timeNotifier = ValueNotifier<double>(0.0);
  late final AnimationController _controller;

  final List<_FishEntity> _fishes = [];
  final List<_PlantSpec> _plants = [];
  final List<_Bubble> _bubbles = [];
  final List<_FoodPellet> _foods = [];
  final List<_BurstParticle> _particles = [];
  final List<_Ripple> _ripples = [];

  DateTime _lastTick = DateTime.now();
  int _lastFishCount = 0;

  double get _time => _timeNotifier.value;
  set _time(double v) => _timeNotifier.value = v;

  double get _fishMinY => widget.config.aquariumShowClock ? 0.28 : 0.14;

  @override
  void initState() {
    super.initState();
    _initPlants();
    _initFishes(widget.config.aquariumFishCount);
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 60),
    )..addListener(_stepSimulation);

    if (widget.enableAnimation && !widget.isCompact) {
      _controller.repeat();
    }
  }

  @override
  void didUpdateWidget(covariant AquariumFace oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.config.aquariumFishCount != _lastFishCount) {
      _initFishes(widget.config.aquariumFishCount);
      _timeNotifier.value += 0.0001;
    }
    final shouldRun = widget.enableAnimation && !widget.isCompact;
    if (shouldRun && !_controller.isAnimating) {
      _lastTick = DateTime.now();
      _controller.repeat();
    } else if (!shouldRun && _controller.isAnimating) {
      _controller.stop();
    }
  }

  void _initPlants() {
    _plants.clear();
    if (widget.isCompact) {
      _plants.addAll(_compactPlants);
      return;
    }

    // 随机生成 5~8 株错落水草，强制保持最小安全间距避免靠拢形成 () / )(
    final count = 5 + _rng.nextInt(4);
    final chosenX = <double>[];
    for (int i = 0; i < count; i++) {
      double? candidate;
      for (int attempt = 0; attempt < 40; attempt++) {
        final x = 0.06 + _rng.nextDouble() * 0.88;
        if (chosenX.every((other) => (other - x).abs() >= 0.095)) {
          candidate = x;
          break;
        }
      }
      if (candidate == null) continue;
      chosenX.add(candidate);
      final pal = _plantPalettes[_rng.nextInt(_plantPalettes.length)];
      final height = 0.11 + _rng.nextDouble() * 0.18;
      _plants.add(
        _PlantSpec(
          xRatio: candidate,
          heightRatio: height,
          swayAmp: 0.008 + height * 0.025,
          swayFreq: 0.72 + _rng.nextDouble() * 0.42,
          phase: _rng.nextDouble() * math.pi * 2,
          bottomColor: pal.$1,
          topColor: pal.$2,
        ),
      );
    }
    _plants.sort((a, b) => a.xRatio.compareTo(b.xRatio));
  }

  void _initFishes(int count) {
    final safeCount = count.clamp(3, 8);
    _lastFishCount = safeCount;
    _fishes.clear();
    _bubbles.clear();
    _foods.clear();
    _particles.clear();
    _ripples.clear();

    if (widget.isCompact) {
      // 紧凑缩略图使用精挑的均衡静态构图
      _fishes.addAll([
        _FishEntity(
          kind: _FishKind.classicBone,
          color: const Color(0xFF64D2FF),
          x: 0.44,
          y: 0.48,
          vx: 0.05,
          vy: 0,
          baseSpeed: 0.05,
          phase: 0.8,
          bubbleCooldown: 2,
          wanderTimer: 2,
          scale: 0.95,
        ),
        _FishEntity(
          kind: _FishKind.puffer,
          color: const Color(0xFFFF9F0A),
          x: 0.72,
          y: 0.65,
          vx: -0.04,
          vy: 0,
          baseSpeed: 0.04,
          phase: 2.1,
          bubbleCooldown: 2,
          wanderTimer: 2,
          scale: 0.9,
        ),
        _FishEntity(
          kind: _FishKind.tiny,
          color: const Color(0xFFFF6482),
          x: 0.24,
          y: 0.66,
          vx: 0.04,
          vy: 0,
          baseSpeed: 0.04,
          phase: 1.4,
          bubbleCooldown: 2,
          wanderTimer: 2,
          scale: 0.95,
        ),
      ]);
      _bubbles.addAll([
        _Bubble(
          x: 0.56,
          y: 0.34,
          vy: 0.08,
          swayPhase: 0.3,
          maxLife: 3,
          glyph: 'O',
          color: const Color(0xFF64D2FF),
          size: 8.5,
        ),
        _Bubble(
          x: 0.53,
          y: 0.21,
          vy: 0.08,
          swayPhase: 1.1,
          maxLife: 3,
          glyph: 'o',
          color: const Color(0xFF64D2FF),
          size: 7.0,
        ),
      ]);
      return;
    }

    final shuffledColors = List<Color>.from(_fishPalette)..shuffle(_rng);
    final shuffledKinds = List<_FishKind>.from(_fishKinds)..shuffle(_rng);
    final minY = _fishMinY;
    final ySpan = (0.78 - minY).clamp(0.20, 0.70);

    for (int i = 0; i < safeCount; i++) {
      final kind = shuffledKinds[i % shuffledKinds.length];
      final color = shuffledColors[i % shuffledColors.length];
      final goingRight = _rng.nextBool();
      final baseSpeed = switch (kind) {
        _FishKind.needle => 0.048,
        _FishKind.tiny => 0.042,
        _FishKind.classicBone => 0.036,
        _FishKind.butterfly => 0.030,
        _FishKind.puffer => 0.025,
      };
      final vx = goingRight ? baseSpeed : -baseSpeed;
      // 初始纵向分层错开，避开顶部时钟并减少开局重合
      final yBand = minY +
          ((i % 4) / 3.0) * ySpan +
          (_rng.nextDouble() - 0.5) * 0.05;
      _fishes.add(
        _FishEntity(
          kind: kind,
          color: color,
          x: 0.14 + (i / safeCount) * 0.72,
          y: yBand.clamp(minY, 0.78),
          vx: vx,
          vy: (_rng.nextDouble() - 0.5) * 0.008,
          baseSpeed: baseSpeed,
          phase: _rng.nextDouble() * math.pi * 2,
          bubbleCooldown: 1.8 + _rng.nextDouble() * 3.2,
          wanderTimer: 2.8 + _rng.nextDouble() * 3.8,
          scale: 0.88 + _rng.nextDouble() * 0.20,
          targetVx: vx,
          targetVy: 0.0,
        ),
      );
    }
  }

  /// 点击交互：点中某条鱼时逗鱼受惊轻窜吐泡；点击空水域时洒下鱼食并激起涟漪
  void _handleTapAt(Offset localPos, Size size) {
    if (widget.isCompact || size.width <= 0 || size.height <= 0) return;
    final nx = (localPos.dx / size.width).clamp(0.05, 0.95);
    final ny = (localPos.dy / size.height).clamp(0.08, 0.86);

    // 优先判断是否精准点中某条鱼（逗鱼互动）
    for (final fish in _fishes) {
      if (fish.respawnTimer > 0 || fish.swellWarnTimer > 0) continue;
      final hitRx = 0.068 * fish.scale;
      final hitRy = 0.072 * fish.scale;
      final dx = (nx - fish.x) / hitRx;
      final dy = (ny - fish.y) / hitRy;
      if (dx * dx + dy * dy <= 1.0) {
        final fleeRight = nx <= fish.x;
        final dashSpeed = fish.baseSpeed * 2.6;
        fish.targetVx = fleeRight ? dashSpeed : -dashSpeed;
        fish.vx = fish.targetVx;
        fish.facingRight = fleeRight;
        fish.targetVy = (fish.y >= ny ? 1.0 : -1.0) * 0.035;
        fish.vy = fish.targetVy;
        fish.swallowPop = 0.85;
        fish.wanderTimer = 1.6;
        _ripples.add(
          _Ripple(x: fish.x, y: fish.y, color: fish.color, maxRadius: 34.0),
        );
        for (int b = 0; b < 3; b++) {
          _bubbles.add(
            _Bubble(
              x: fish.x + (fleeRight ? 0.032 : -0.032) * fish.scale,
              y: fish.y - (0.02 + b * 0.022),
              vy: 0.062 + b * 0.012,
              swayPhase: _rng.nextDouble() * math.pi * 2,
              maxLife: 2.0 + _rng.nextDouble() * 0.9,
              glyph: b == 0 ? 'O' : (b == 1 ? 'o' : '°'),
              color: fish.color,
              size: 9.5 - b * 1.2,
            ),
          );
        }
        _timeNotifier.value += 0.0001;
        return;
      }
    }

    // 点在空白水域：洒下鱼食
    _ripples.add(_Ripple(x: nx, y: ny));
    const glyphs = ['•', '*', '+', '·'];
    final count = 3 + _rng.nextInt(3);
    for (int i = 0; i < count; i++) {
      final ox = (_rng.nextDouble() - 0.5) * 0.055;
      final oy = (_rng.nextDouble() - 0.5) * 0.025;
      _foods.add(
        _FoodPellet(
          x: (nx + ox).clamp(0.04, 0.96),
          y: (ny + oy).clamp(0.08, 0.86),
          vy: 0.032 + _rng.nextDouble() * 0.024,
          swayPhase: _rng.nextDouble() * math.pi * 2,
          glyph: glyphs[_rng.nextInt(glyphs.length)],
        ),
      );
    }
    // 限制鱼食上限，防止连点堆积卡顿
    if (_foods.length > 32) {
      _foods.removeRange(0, _foods.length - 32);
    }
    _timeNotifier.value += 0.0001;
  }

  void _spawnExplosion(_FishEntity fish) {
    // 爆炸瞬间激起一圈较大的同色发光冲击环
    _ripples.add(
      _Ripple(
        x: fish.x,
        y: fish.y,
        color: fish.color,
        maxRadius: 72.0,
        maxLife: 0.75,
      ),
    );
    const shards = ['>', '<', '(', ')', 'o', '*', '·', '~'];
    for (int i = 0; i < 16; i++) {
      final ang = (i / 16) * math.pi * 2 + (_rng.nextDouble() - 0.5) * 0.35;
      final spd = 0.08 + _rng.nextDouble() * 0.16;
      _particles.add(
        _BurstParticle(
          x: fish.x,
          y: fish.y,
          vx: math.cos(ang) * spd,
          vy: math.sin(ang) * spd * 1.4,
          angle: _rng.nextDouble() * math.pi * 2,
          vAngle: (_rng.nextDouble() - 0.5) * 8.0,
          maxLife: 0.7 + _rng.nextDouble() * 0.45,
          glyph: shards[_rng.nextInt(shards.length)],
          color: fish.color,
          size: 10.0 + _rng.nextDouble() * 8.0,
        ),
      );
    }
    for (int i = 0; i < 4; i++) {
      _bubbles.add(
        _Bubble(
          x: fish.x + (_rng.nextDouble() - 0.5) * 0.05,
          y: fish.y - i * 0.025,
          vy: 0.06 + _rng.nextDouble() * 0.04,
          swayPhase: _rng.nextDouble() * math.pi * 2,
          maxLife: 2.2 + _rng.nextDouble() * 1.2,
          glyph: i.isEven ? 'O' : 'o',
          color: fish.color,
          size: 7.5 + _rng.nextDouble() * 3.5,
        ),
      );
    }
  }

  void _stepSimulation() {
    final now = DateTime.now();
    final elapsedUs = now.difference(_lastTick).inMicroseconds;
    // 待机鱼缸节流至 ~30fps，显著降低长时间显示的 CPU 占用与发热
    if (elapsedUs < 30000) return;
    final dt = (elapsedUs / 1000000.0).clamp(0.008, 0.05);
    _lastTick = now;
    _time += dt;

    // 1. 更新鱼食（落到屏幕底部后快速淡出消失）
    for (int i = _foods.length - 1; i >= 0; i--) {
      final f = _foods[i];
      if (f.y >= 0.97) {
        f.life += dt * 4.5;
      } else {
        f.life += dt;
        f.y = math.min(0.97, f.y + f.vy * dt);
        f.x += math.sin(_time * 2.4 + f.swayPhase) * 0.008 * dt;
      }
      if (f.life > 11.0) {
        _foods.removeAt(i);
      }
    }

    final minY = _fishMinY;
    // 2. 更新鱼群状态机（巡游 -> 追食 -> 成长 -> 濒爆 -> 爆炸 -> 同色重生）
    for (int i = 0; i < _fishes.length; i++) {
      final fish = _fishes[i];
      fish.phase += dt * (2.6 + fish.baseSpeed * 22.0);
      if (fish.swallowPop > 0) {
        fish.swallowPop = math.max(0.0, fish.swallowPop - dt * 3.2);
      }

      // 爆炸后的等待重生阶段
      if (fish.respawnTimer > 0) {
        fish.respawnTimer -= dt;
        if (fish.respawnTimer <= 0) {
          final fromLeft = _rng.nextBool();
          fish.x = fromLeft ? -0.12 : 1.12;
          fish.y = minY + _rng.nextDouble() * (0.78 - minY);
          fish.vx = fromLeft ? fish.baseSpeed : -fish.baseSpeed;
          fish.vy = 0.0;
          fish.facingRight = fromLeft;
          fish.targetVx = fish.vx;
          fish.targetVy = 0.0;
          fish.scale = 0.90 + _rng.nextDouble() * 0.15;
          fish.swellWarnTimer = 0.0;
          fish.wanderTimer = 2.6 + _rng.nextDouble() * 3.0;
        }
        continue;
      }

      // 濒爆预警颤抖 0.42 秒后爆炸
      if (fish.swellWarnTimer > 0) {
        fish.swellWarnTimer -= dt;
        fish.phase += dt * 16.0;
        if (fish.swellWarnTimer <= 0) {
          _spawnExplosion(fish);
          fish.respawnTimer = 1.25;
        }
        continue;
      }

      // 寻找最近鱼食
      _FoodPellet? targetFood;
      double bestDist = 0.65;
      for (final pellet in _foods) {
        final dx = pellet.x - fish.x;
        final dy = (pellet.y - fish.y) * 0.65;
        final dist = math.sqrt(dx * dx + dy * dy);
        if (dist < bestDist) {
          bestDist = dist;
          targetFood = pellet;
        }
      }

      if (targetFood != null) {
        final dx = targetFood.x - fish.x;
        final dy = targetFood.y - fish.y;
        final len = math.sqrt(dx * dx + dy * dy).clamp(0.001, 10.0);
        final chaseSpeed = fish.baseSpeed * 1.75;
        fish.targetVx = (dx / len) * chaseSpeed;
        fish.targetVy = (dy / len) * chaseSpeed * 0.82;

        // 吃到鱼食（放慢成长速度，约吃 11 颗才会膨胀爆炸）
        final eatRadius = 0.042 + fish.scale * 0.015;
        if (len < eatRadius) {
          _foods.remove(targetFood);
          fish.scale = (fish.scale + 0.08).clamp(1.0, 2.0);
          fish.swallowPop = 1.0;
          // 吞食时单独吐一颗开心气泡
          _bubbles.add(
            _Bubble(
              x: fish.x + (fish.vx >= 0 ? 0.035 : -0.035) * fish.scale,
              y: fish.y - 0.025 * fish.scale,
              vy: 0.06 + _rng.nextDouble() * 0.03,
              swayPhase: _rng.nextDouble() * math.pi * 2,
              maxLife: 2.0 + _rng.nextDouble() * 1.0,
              glyph: 'O',
              color: fish.color,
              size: 8.5,
            ),
          );
          if (fish.scale >= 1.88) {
            fish.swellWarnTimer = 0.42;
          }
        }
      } else {
        // 自由巡游
        fish.wanderTimer -= dt;
        if (fish.wanderTimer <= 0) {
          fish.wanderTimer = 3.2 + _rng.nextDouble() * 4.2;
          final dir = _rng.nextBool() ? 1.0 : -1.0;
          fish.targetVx = dir * fish.baseSpeed * (0.75 + _rng.nextDouble() * 0.4);
          fish.targetVy = (_rng.nextDouble() - 0.5) * 0.022;
        }
        // 靠近边界温柔掉头
        if (fish.x < 0.09 && fish.targetVx < 0) {
          fish.targetVx = fish.baseSpeed;
        } else if (fish.x > 0.91 && fish.targetVx > 0) {
          fish.targetVx = -fish.baseSpeed;
        }
        if (fish.y < minY + 0.03 && fish.targetVy < 0) {
          fish.targetVy = 0.015;
        } else if (fish.y > 0.78 && fish.targetVy > 0) {
          fish.targetVy = -0.015;
        }
      }

      // 鱼间分离斥力，避免两条鱼经常重合
      double sepX = 0.0;
      double sepY = 0.0;
      for (int j = 0; j < _fishes.length; j++) {
        if (i == j) continue;
        final other = _fishes[j];
        if (other.respawnTimer > 0) continue;
        final dx = fish.x - other.x;
        final dy = fish.y - other.y;
        final minDx = 0.12 + (fish.scale + other.scale - 2.0) * 0.035;
        final minDy = 0.11 + (fish.scale + other.scale - 2.0) * 0.03;
        final nx = dx / minDx;
        final ny = dy / minDy;
        final distSq = nx * nx + ny * ny;
        if (distSq < 1.0 && distSq > 0.0001) {
          final dist = math.sqrt(distSq);
          final push = (1.0 - dist);
          sepX += (nx / dist) * push * 0.045;
          sepY += (ny / dist) * push * 0.055;
        }
      }

      // 平滑速度插值与位移（带朝向迟滞阈值，防止原地左右抽搐翻面）
      final blend = (dt * 2.6).clamp(0.0, 1.0);
      fish.vx += (fish.targetVx + sepX - fish.vx) * blend;
      fish.vy += (fish.targetVy + sepY - fish.vy) * blend;
      if (fish.vx > 0.008) {
        fish.facingRight = true;
      } else if (fish.vx < -0.008) {
        fish.facingRight = false;
      }
      fish.x += fish.vx * dt;
      fish.y = (fish.y + fish.vy * dt).clamp(minY, 0.84);

      // 自动单个吐泡泡（不再出现横着的 8 / oo）
      fish.bubbleCooldown -= dt;
      if (fish.bubbleCooldown <= 0 && fish.x > 0.05 && fish.x < 0.95) {
        fish.bubbleCooldown = 2.6 + _rng.nextDouble() * 3.8;
        final roll = _rng.nextDouble();
        final glyph = roll < 0.35 ? '°' : (roll < 0.7 ? 'o' : 'O');
        final size = glyph == '°' ? 7.5 : (glyph == 'o' ? 8.5 : 10.5);
        _bubbles.add(
          _Bubble(
            x: fish.x + (fish.facingRight ? 0.036 : -0.036) * fish.scale,
            y: fish.y - 0.028 * fish.scale,
            vy: 0.052 + _rng.nextDouble() * 0.035,
            swayPhase: _rng.nextDouble() * math.pi * 2,
            maxLife: 2.8 + _rng.nextDouble() * 1.6,
            glyph: glyph,
            color: fish.color,
            size: size,
          ),
        );
      }
    }

    // 3. 更新气泡
    for (int i = _bubbles.length - 1; i >= 0; i--) {
      final b = _bubbles[i];
      b.life += dt;
      b.y -= b.vy * dt;
      b.x += math.sin(_time * 2.8 + b.swayPhase) * 0.012 * dt;
      if (b.life >= b.maxLife || b.y < 0.03) {
        _bubbles.removeAt(i);
      }
    }
    if (_bubbles.length > 42) {
      _bubbles.removeRange(0, _bubbles.length - 42);
    }

    // 4. 更新爆炸粒子
    for (int i = _particles.length - 1; i >= 0; i--) {
      final p = _particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= (1.0 - dt * 1.9).clamp(0.0, 1.0);
      p.vy *= (1.0 - dt * 1.9).clamp(0.0, 1.0);
      p.angle += p.vAngle * dt;
      if (p.life >= p.maxLife) {
        _particles.removeAt(i);
      }
    }

    // 5. 更新点击涟漪
    for (int i = _ripples.length - 1; i >= 0; i--) {
      final r = _ripples[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        _ripples.removeAt(i);
      }
    }

  }

  @override
  void dispose() {
    _controller.dispose();
    _timeNotifier.dispose();
    super.dispose();
  }

  String _pad2(int v) => v.toString().padLeft(2, '0');

  FontWeight _timeWeight() {
    switch (widget.config.fontVariant) {
      case FontStyleVariant.classic:
        return FontWeight.w200;
      case FontStyleVariant.heavy:
        return FontWeight.w800;
      case FontStyleVariant.rounded:
        return FontWeight.w600;
    }
  }

  @override
  Widget build(BuildContext context) {
    final isNightRed = widget.forceNightRed || widget.config.nightRedMode;
    final hhmm = '${_pad2(widget.now.hour)}:${_pad2(widget.now.minute)}';
    final timeText = widget.config.showSeconds
        ? '$hhmm:${_pad2(widget.now.second)}'
        : hhmm;
    final customText = widget.config.sanitizedCustomText;
    final showClock = widget.config.aquariumShowClock && !widget.isCompact;

    return LayoutBuilder(
      builder: (context, constraints) {
        final size = Size(constraints.maxWidth, constraints.maxHeight);
        final isSmall = widget.isCompact || constraints.maxHeight < 230;

        final content = Container(
          color: Colors.black,
          child: Stack(
            fit: StackFit.expand,
            children: [
              // 独立重绘层：水草、鱼群、气泡、鱼食、涟漪、爆炸碎片
              RepaintBoundary(
                child: CustomPaint(
                  painter: _AquariumPainter(
                    timeNotifier: _timeNotifier,
                    fishes: _fishes,
                    bubbles: _bubbles,
                    foods: _foods,
                    particles: _particles,
                    ripples: _ripples,
                    plants: _plants,
                    accentColor: widget.effectiveColor,
                    isNightRed: isNightRed,
                    isCompact: widget.isCompact,
                    userScale: widget.config.scale,
                  ),
                ),
              ),

              // 顶部半透明极简时钟与短句（不抢鱼群视觉焦点）
              if (showClock)
                IgnorePointer(
                  child: Align(
                    alignment: Alignment.topCenter,
                    child: Padding(
                      padding: EdgeInsets.only(top: isSmall ? 8 : 14),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            timeText,
                            style: TextStyle(
                              color: (isNightRed
                                      ? ScreensaverDefaults.nightRedColor
                                      : widget.effectiveColor)
                                  .withValues(alpha: 0.72),
                              fontSize: isSmall ? 24 : 38,
                              fontWeight: _timeWeight(),
                              letterSpacing: -1.0,
                              height: 1.0,
                              fontFeatures: const [FontFeature.tabularFigures()],
                            ),
                          ),
                          if (customText.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Text(
                              customText,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                color: (isNightRed
                                        ? ScreensaverDefaults.nightRedColor
                                        : widget.effectiveColor)
                                    .withValues(alpha: 0.48),
                                fontSize: isSmall ? 10 : 12,
                                fontWeight: FontWeight.w500,
                                letterSpacing: 2.0,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ),
        );

        if (widget.isCompact) {
          return content;
        }

        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapDown: (details) => _handleTapAt(details.localPosition, size),
          child: content,
        );
      },
    );
  }
}

class _AquariumPainter extends CustomPainter {
  final ValueNotifier<double> timeNotifier;
  final List<_FishEntity> fishes;
  final List<_Bubble> bubbles;
  final List<_FoodPellet> foods;
  final List<_BurstParticle> particles;
  final List<_Ripple> ripples;
  final List<_PlantSpec> plants;
  final Color accentColor;
  final bool isNightRed;
  final bool isCompact;
  final double userScale;
  final Map<String, TextPainter> _glyphCache = <String, TextPainter>{};

  double get time => timeNotifier.value;

  _AquariumPainter({
    required this.timeNotifier,
    required this.fishes,
    required this.bubbles,
    required this.foods,
    required this.particles,
    required this.ripples,
    required this.plants,
    required this.accentColor,
    required this.isNightRed,
    required this.isCompact,
    required this.userScale,
  }) : super(repaint: timeNotifier);

  Color _tint(Color c) {
    if (!isNightRed) return c;
    return ScreensaverDefaults.nightRedColor.withValues(alpha: c.a);
  }

  @override
  void paint(Canvas canvas, Size size) {
    if (size.width <= 0 || size.height <= 0) return;

    // 1. 发光字符水草
    _drawPlants(canvas, size);

    // 3. 点击涟漪与爆炸冲击环
    for (final r in ripples) {
      final p = (r.life / r.maxLife).clamp(0.0, 1.0);
      final radius = (1.0 - math.pow(1.0 - p, 2)) * r.maxRadius;
      final alpha = (1.0 - p) * 0.58;
      final baseColor = r.color ?? accentColor;
      final color = _tint(baseColor).withValues(alpha: alpha);
      canvas.drawCircle(
        Offset(r.x * size.width, r.y * size.height),
        radius,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = r.maxRadius > 50 ? 2.0 : 1.4,
      );
    }

    // 4. 鱼食
    for (final f in foods) {
      final pos = Offset(f.x * size.width, f.y * size.height);
      final alpha = f.life > 9.0 ? (11.0 - f.life) / 2.0 : 1.0;
      final c = _tint(const Color(0xFFFFD60A))
          .withValues(alpha: alpha.clamp(0.0, 1.0));
      _drawGlowingText(
        canvas,
        f.glyph,
        pos,
        color: c,
        fontSize: isCompact ? 8 : 13,
        blur: 6,
      );
    }

    // 5. 气泡（单泡 o / O / ° 与双连泡 oo）
    for (final b in bubbles) {
      final p = (b.life / b.maxLife).clamp(0.0, 1.0);
      final alpha = p < 0.15 ? p / 0.15 : (1.0 - p);
      final c = _tint(b.color).withValues(alpha: alpha.clamp(0.0, 1.0) * 0.88);
      _drawGlowingText(
        canvas,
        b.glyph,
        Offset(b.x * size.width, b.y * size.height),
        color: c,
        fontSize: isCompact ? b.size * 0.85 : b.size * 1.15,
        blur: isCompact ? 3 : 6,
      );
    }

    // 6. 5 款发光字符鱼
    for (final fish in fishes) {
      if (fish.respawnTimer > 0) continue;
      _drawFish(canvas, size, fish);
    }

    // 7. 爆炸字符碎片
    for (final pt in particles) {
      final p = (pt.life / pt.maxLife).clamp(0.0, 1.0);
      final alpha = (1.0 - p * p).clamp(0.0, 1.0);
      final c = _tint(pt.color).withValues(alpha: alpha);
      canvas.save();
      canvas.translate(pt.x * size.width, pt.y * size.height);
      canvas.rotate(pt.angle);
      _drawGlowingText(
        canvas,
        pt.glyph,
        Offset.zero,
        color: c,
        fontSize: pt.size,
        blur: 8,
      );
      canvas.restore();
    }
  }

  /// 绘制使用 `(` 与 `)` 组合的发光水草，并在水中随正弦波轻柔摇曳
  void _drawPlants(Canvas canvas, Size size) {
    for (final p in plants) {
      final baseX = p.xRatio * size.width;
      final baseY = size.height - (isCompact ? 4 : 8);
      final totalHeight = p.heightRatio * size.height;
      final fontSize = isCompact ? 9.5 : 16.5;
      final stepY = fontSize * 0.82;
      final segments = (totalHeight / stepY).round().clamp(3, 8);

      final bottomCol =
          isNightRed ? const Color(0xFF6B1410) : p.bottomColor;
      final topCol = isNightRed ? ScreensaverDefaults.nightRedColor : p.topColor;

      for (int row = 0; row < segments; row++) {
        final t = segments > 1 ? row / (segments - 1) : 1.0;
        // 越靠近水草顶部摆动幅度越大，并带有相位滞后产生柔美波浪感
        final sway = math.sin(time * p.swayFreq * 1.4 + p.phase - row * 0.48) *
            p.swayAmp *
            size.width *
            (0.25 + t * 1.15);
        final x = baseX + sway;
        final y = baseY - row * stepY;

        final color = Color.lerp(bottomCol, topCol, 0.28 + t * 0.72)!
            .withValues(alpha: 0.65 + t * 0.30);

        // 统一使用单根交替的 `(` 与 `)` 形成 S 形曲线水草
        final glyph = row.isEven ? '(' : ')';

        _drawGlowingText(
          canvas,
          glyph,
          Offset(x, y),
          color: color,
          fontSize: fontSize * (0.95 - t * 0.08),
          blur: isCompact ? 3 : 6,
        );
      }
    }
  }

  /// 绘制单条发光字符鱼（拆分为独立字符段以呈现自然摆尾波浪）
  void _drawFish(Canvas canvas, Size size, _FishEntity fish) {
    final baseFontSize =
        (isCompact ? 13.0 : math.min(size.height * 0.068, 25.0)) * userScale;
    final popBoost = 1.0 + math.sin(fish.swallowPop * math.pi) * 0.16;
    final warnJitter = fish.swellWarnTimer > 0
        ? Offset(
            math.sin(time * 75.0) * 3.2,
            math.cos(time * 68.0) * 2.4,
          )
        : Offset.zero;
    final warnFlash = fish.swellWarnTimer > 0 && (time * 18.0).floor().isEven;

    final color = warnFlash
        ? Colors.white
        : _tint(fish.color);
    final effectiveSize = baseFontSize * fish.scale * popBoost;

    final cx = fish.x * size.width + warnJitter.dx;
    final cy = fish.y * size.height + warnJitter.dy;
    final facingRight = fish.facingRight;

    final glyphs = switch (fish.kind) {
      _FishKind.classicBone => ['>', '<', '(', '(', '(', 'o', '>'],
      _FishKind.puffer => ['>', '=', '(', '(', '●', '>'],
      _FishKind.needle => ['>', '>', '=', '=', '(', '(', '(', 'o', '>'],
      _FishKind.butterfly => ['3', '<', '(', '(', '●', '>', '>'],
      _FishKind.tiny => ['>', '<', '°', '>'],
    };

    final stepX = effectiveSize * 0.56;
    final totalW = (glyphs.length - 1) * stepX;

    canvas.save();
    canvas.translate(cx, cy);
    // 根据垂直速度轻微抬头/低头
    final tilt = (fish.vy / fish.baseSpeed).clamp(-0.6, 0.6) * 0.24;
    if (!facingRight) {
      canvas.scale(-1.0, 1.0);
      canvas.rotate(-tilt);
    } else {
      canvas.rotate(tilt);
    }

    // 逐字符绘制形成游动波浪
    for (int i = 0; i < glyphs.length; i++) {
      final gx = -totalW * 0.5 + i * stepX;
      // 越靠尾巴摆动越大
      final tailFactor = 1.0 - (i / glyphs.length) * 0.55;
      final gy = math.sin(fish.phase - i * 0.58) * (effectiveSize * 0.10) * tailFactor;
      _drawGlowingText(
        canvas,
        glyphs[i],
        Offset(gx, gy),
        color: color,
        fontSize: effectiveSize,
        blur: isCompact ? 4 : 9,
      );
    }

    // 经典骨刺鱼与箭鱼：头顶两颗呆萌发光小圆眼（复刻参考图 1）
    if (fish.kind == _FishKind.classicBone || fish.kind == _FishKind.needle) {
      final eyeX = totalW * 0.5 - stepX * 1.1;
      final eyeY = -effectiveSize * 0.62 +
          math.sin(fish.phase - glyphs.length * 0.5) * (effectiveSize * 0.04);
      final eyeR = effectiveSize * 0.14;
      final eyePaint = Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = (effectiveSize * 0.09).clamp(1.2, 2.8);
      canvas.drawCircle(Offset(eyeX - eyeR * 1.25, eyeY), eyeR, eyePaint);
      canvas.drawCircle(Offset(eyeX + eyeR * 1.25, eyeY), eyeR, eyePaint);
    }

    // 河豚鱼变大膨胀后浮现周身短刺
    if (fish.kind == _FishKind.puffer && fish.scale >= 1.28) {
      final spikePaint = Paint()
        ..color = color.withValues(alpha: 0.78)
        ..strokeWidth = (effectiveSize * 0.07).clamp(1.1, 2.2)
        ..strokeCap = StrokeCap.round;
      const angles = [-2.4, -1.8, -1.2, -0.6, 0.7, 1.4, 2.2];
      for (final a in angles) {
        final r1 = effectiveSize * 0.72;
        final r2 = effectiveSize * 0.96;
        canvas.drawLine(
          Offset(math.cos(a) * r1 * 1.15, math.sin(a) * r1 * 0.78),
          Offset(math.cos(a) * r2 * 1.15, math.sin(a) * r2 * 0.78),
          spikePaint,
        );
      }
    }

    canvas.restore();
  }

  void _drawGlowingText(
    Canvas canvas,
    String text,
    Offset center, {
    required Color color,
    required double fontSize,
    required double blur,
  }) {
    final roundedSize = (fontSize * 2).round() / 2.0;
    final key = '$text|${color.toARGB32()}|$roundedSize|${blur.round()}';
    var painter = _glyphCache[key];
    if (painter == null) {
      if (_glyphCache.length >= 160) {
        _glyphCache.clear();
      }
      painter = TextPainter(
        text: TextSpan(
          text: text,
          style: TextStyle(
            color: color,
            fontSize: roundedSize,
            fontWeight: FontWeight.w600,
            fontFamily: 'monospace',
            height: 1.0,
            shadows: [
              Shadow(
                color: color.withValues(alpha: 0.85),
                blurRadius: blur,
              ),
            ],
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      _glyphCache[key] = painter;
    }

    painter.paint(
      canvas,
      Offset(center.dx - painter.width * 0.5, center.dy - painter.height * 0.5),
    );
  }

  @override
  bool shouldRepaint(covariant _AquariumPainter oldDelegate) {
    return oldDelegate.accentColor != accentColor ||
        oldDelegate.isNightRed != isNightRed ||
        oldDelegate.isCompact != isCompact ||
        oldDelegate.userScale != userScale;
  }
}

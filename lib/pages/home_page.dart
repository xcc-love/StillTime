import 'package:flutter/material.dart';
import '../models/screensaver_config.dart';
import '../services/config_storage.dart';
import '../services/native_bridge.dart';
import '../widgets/ios_controls.dart';
import '../widgets/screensavers/screensaver_renderer.dart';
import 'editor_sheet.dart';
import 'permission_guide_sheet.dart';

/// 主配置页：顶部全宽当前屏保 + 下方两列精选表盘网格
class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  List<ScreensaverConfig> _configs = ScreensaverDefaults.initialConfigs();
  String _activeId = 'widgets';
  bool _monitorEnabled = false;
  bool _requireCharging = false;
  bool _loaded = false;

  @override
  void initState() {
    super.initState();
    _initData();
  }

  Future<void> _initData() async {
    final configs = await ConfigStorage.loadConfigs();
    final activeId = await ConfigStorage.loadActiveId();
    final monitor = await ConfigStorage.loadMonitorEnabled();
    final reqCharge = await ConfigStorage.loadRequireCharging();

    if (!mounted) return;
    setState(() {
      _configs = configs;
      _activeId = activeId;
      _monitorEnabled = monitor;
      _requireCharging = reqCharge;
      _loaded = true;
    });

    if (monitor) {
      NativeBridge.startMonitorService(requireCharging: reqCharge);
    }
  }

  ScreensaverConfig get _activeConfig => _configs.firstWhere(
        (c) => c.id == _activeId,
        orElse: () => _configs.first,
      );

  Future<void> _openEditor(ScreensaverConfig target) async {
    final result = await EditorSheet.show(
      context,
      config: target,
      isCurrentlyActive: target.id == _activeId,
    );
    if (result == null) return;

    final updatedList = _configs
        .map((c) => c.id == result.updatedConfig.id ? result.updatedConfig : c)
        .toList();

    setState(() {
      _configs = updatedList;
      if (result.setAsActive) {
        _activeId = result.updatedConfig.id;
      }
    });

    await ConfigStorage.saveConfigs(updatedList);
    if (result.setAsActive) {
      await ConfigStorage.saveActiveId(_activeId);
    }
  }

  Future<void> _toggleMonitor() async {
    if (_monitorEnabled) {
      await NativeBridge.stopMonitorService();
      await ConfigStorage.saveMonitorEnabled(false);
      if (mounted) setState(() => _monitorEnabled = false);
      return;
    }

    // 开启前先检查权限
    final perm = await NativeBridge.getPermissionStatus();
    if (!perm.isReadyForAutoTrigger && mounted) {
      await PermissionGuideSheet.show(
        context,
        requireCharging: _requireCharging,
        onRequireChargingChanged: _onRequireChargingChanged,
      );
      final afterPerm = await NativeBridge.getPermissionStatus();
      if (!afterPerm.overlayGranted) return;
    }

    final ok = await NativeBridge.startMonitorService(
      requireCharging: _requireCharging,
    );
    await ConfigStorage.saveMonitorEnabled(ok);
    if (mounted) setState(() => _monitorEnabled = ok);
  }

  Future<void> _onRequireChargingChanged(bool value) async {
    setState(() => _requireCharging = value);
    await ConfigStorage.saveRequireCharging(value);
    await NativeBridge.updateTriggerConfig(requireCharging: value);
  }

  @override
  Widget build(BuildContext context) {
    final active = _activeConfig;
    final colorName = ScreensaverDefaults.palettes
        .firstWhere(
          (p) => p.hex == active.colorHex,
          orElse: () => ScreensaverDefaults.palettes.first,
        )
        .name;
    final textSummary = active.sanitizedCustomText.isNotEmpty
        ? '“${active.sanitizedCustomText}”'
        : '未设置文字';

    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        children: [
          // 顶部动态氛围光晕
          Positioned(
            top: -110,
            left: 0,
            right: 0,
            child: Center(
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 600),
                width: 340,
                height: 220,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  boxShadow: [
                    BoxShadow(
                      color: active.accentColor.withValues(alpha: 0.24),
                      blurRadius: 90,
                      spreadRadius: 20,
                    ),
                  ],
                ),
              ),
            ),
          ),

          SafeArea(
            child: !_loaded
                ? const Center(child: CircularProgressIndicator())
                : CustomScrollView(
                    physics: const BouncingScrollPhysics(),
                    slivers: [
                      // 1. 顶部导航栏
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(20, 14, 20, 18),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      'StillTime',
                                      style: TextStyle(
                                        fontSize: 28,
                                        fontWeight: FontWeight.w700,
                                        letterSpacing: -0.8,
                                        color: Colors.white,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      _requireCharging
                                          ? '充电且横置时自动唤醒'
                                          : '横置即可唤醒 · 无需充电也可显示',
                                      style: TextStyle(
                                        fontSize: 12.5,
                                        color:
                                            Colors.white.withValues(alpha: 0.5),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              // 自动待机监听开关胶囊
                              GestureDetector(
                                onTap: _toggleMonitor,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 12,
                                    vertical: 8,
                                  ),
                                  decoration: BoxDecoration(
                                    color: Colors.white.withValues(alpha: 0.08),
                                    borderRadius: BorderRadius.circular(999),
                                    border: Border.all(
                                      color:
                                          Colors.white.withValues(alpha: 0.09),
                                    ),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Container(
                                        width: 7,
                                        height: 7,
                                        decoration: BoxDecoration(
                                          shape: BoxShape.circle,
                                          color: _monitorEnabled
                                              ? const Color(0xFF30D158)
                                              : const Color(0xFFFF9F0A),
                                          boxShadow: _monitorEnabled
                                              ? const [
                                                  BoxShadow(
                                                    color: Color(0xFF30D158),
                                                    blurRadius: 6,
                                                  )
                                                ]
                                              : null,
                                        ),
                                      ),
                                      const SizedBox(width: 7),
                                      Text(
                                        _monitorEnabled ? '自动待机已开启' : '开启自动待机',
                                        style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w500,
                                          color: Colors.white
                                              .withValues(alpha: 0.9),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),

                      // 2. 顶部全宽区域：当前正在使用的屏保
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Padding(
                                padding:
                                    const EdgeInsets.symmetric(horizontal: 4),
                                child: Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text(
                                      '当前使用',
                                      style: TextStyle(
                                        fontSize: 13.5,
                                        fontWeight: FontWeight.w600,
                                        color:
                                            Colors.white.withValues(alpha: 0.9),
                                      ),
                                    ),
                                    GestureDetector(
                                      onTap: () async {
                                        await ConfigStorage.saveActiveId(
                                          active.id,
                                        );
                                        await NativeBridge.launchStandByPreview(
                                          activeId: active.id,
                                        );
                                      },
                                      child: const Text(
                                        '全屏预览 ↗',
                                        style: TextStyle(
                                          fontSize: 12.5,
                                          fontWeight: FontWeight.w500,
                                          color: Color(0xFF0A84FF),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(height: 10),
                              GestureDetector(
                                onTap: () => _openEditor(active),
                                child: Column(
                                  children: [
                                    TitaniumPreviewFrame(
                                      outerRadius: 26,
                                      child: IgnorePointer(
                                        child: ScreensaverRenderer(
                                          config: active,
                                          isCompact: false,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(height: 12),
                                    Padding(
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 6),
                                      child: Row(
                                        children: [
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                Row(
                                                  children: [
                                                    Text(
                                                      active.name,
                                                      style: const TextStyle(
                                                        fontSize: 15.5,
                                                        fontWeight:
                                                            FontWeight.w600,
                                                        color: Colors.white,
                                                      ),
                                                    ),
                                                    const SizedBox(width: 7),
                                                    Container(
                                                      width: 6,
                                                      height: 6,
                                                      decoration:
                                                          const BoxDecoration(
                                                        shape: BoxShape.circle,
                                                        color:
                                                            Color(0xFF30D158),
                                                      ),
                                                    ),
                                                  ],
                                                ),
                                                const SizedBox(height: 3),
                                                Text(
                                                  '$colorName · $textSummary',
                                                  maxLines: 1,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  style: TextStyle(
                                                    fontSize: 12,
                                                    color: Colors.white
                                                        .withValues(alpha: 0.45),
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                          Container(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 14,
                                              vertical: 7,
                                            ),
                                            decoration: BoxDecoration(
                                              color: Colors.white
                                                  .withValues(alpha: 0.1),
                                              borderRadius:
                                                  BorderRadius.circular(999),
                                            ),
                                            child: const Text(
                                              '自定义',
                                              style: TextStyle(
                                                fontSize: 12.5,
                                                fontWeight: FontWeight.w500,
                                                color: Colors.white,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),

                      // 3. 精选表盘标题
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(20, 26, 20, 12),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                '精选表盘',
                                style: TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w600,
                                  color: Colors.white.withValues(alpha: 0.9),
                                ),
                              ),
                              Text(
                                '${_configs.length} 款样式',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: Colors.white.withValues(alpha: 0.4),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),

                      // 4. 下方两列布局网格
                      SliverPadding(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        sliver: SliverGrid(
                          delegate: SliverChildBuilderDelegate(
                            (context, index) {
                              final item = _configs[index];
                              final isCurrent = item.id == _activeId;
                              return _GridFaceCard(
                                config: item,
                                isCurrent: isCurrent,
                                onTap: () => _openEditor(item),
                              );
                            },
                            childCount: _configs.length,
                          ),
                          gridDelegate:
                              const SliverGridDelegateWithFixedCrossAxisCount(
                            crossAxisCount: 2,
                            mainAxisSpacing: 12,
                            crossAxisSpacing: 12,
                            childAspectRatio: 1.06,
                          ),
                        ),
                      ),

                      // 5. 底部触发条件与权限入口
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(16, 20, 16, 36),
                          child: GestureDetector(
                            onTap: () => PermissionGuideSheet.show(
                              context,
                              requireCharging: _requireCharging,
                              onRequireChargingChanged:
                                  _onRequireChargingChanged,
                            ),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 16,
                                vertical: 14,
                              ),
                              decoration: BoxDecoration(
                                color: const Color(0xFF1C1C1E),
                                borderRadius: BorderRadius.circular(18),
                                border: Border.all(
                                  color: Colors.white.withValues(alpha: 0.08),
                                ),
                              ),
                              child: Row(
                                children: [
                                  Container(
                                    width: 34,
                                    height: 34,
                                    decoration: BoxDecoration(
                                      color: const Color(0xFF0A84FF)
                                          .withValues(alpha: 0.16),
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: const Icon(
                                      Icons.tune_rounded,
                                      size: 18,
                                      color: Color(0xFF0A84FF),
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        const Text(
                                          '自动唤醒条件与权限引导',
                                          style: TextStyle(
                                            fontSize: 14,
                                            fontWeight: FontWeight.w500,
                                            color: Colors.white,
                                          ),
                                        ),
                                        const SizedBox(height: 2),
                                        Text(
                                          '配置悬浮窗、后台保活与是否需要充电触发',
                                          style: TextStyle(
                                            fontSize: 11.5,
                                            color: Colors.white
                                                .withValues(alpha: 0.45),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Icon(
                                    Icons.chevron_right_rounded,
                                    color: Colors.white.withValues(alpha: 0.4),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}

class _GridFaceCard extends StatelessWidget {
  final ScreensaverConfig config;
  final bool isCurrent;
  final VoidCallback onTap;

  const _GridFaceCard({
    required this.config,
    required this.isCurrent,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final phrase = config.sanitizedCustomText;
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: const Color(0xFF1C1C1E).withValues(alpha: 0.88),
          borderRadius: BorderRadius.circular(22),
          border: Border.all(
            color: isCurrent
                ? Colors.white.withValues(alpha: 0.35)
                : Colors.white.withValues(alpha: 0.085),
            width: isCurrent ? 1.2 : 0.8,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: Container(
                  color: Colors.black,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      IgnorePointer(
                        child: ScreensaverRenderer(
                          config: config,
                          isCompact: true,
                        ),
                      ),
                      if (isCurrent)
                        Positioned(
                          top: 8,
                          left: 8,
                          child: Container(
                            width: 8,
                            height: 8,
                            decoration: const BoxDecoration(
                              shape: BoxShape.circle,
                              color: Color(0xFF30D158),
                              boxShadow: [
                                BoxShadow(
                                  color: Color(0xFF30D158),
                                  blurRadius: 6,
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 9),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 2),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          config.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                            color: Colors.white,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          phrase.isNotEmpty ? '“$phrase”' : config.desc,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 11,
                            color: Colors.white.withValues(alpha: 0.45),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 6),
                  Container(
                    width: 10,
                    height: 10,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: config.accentColor,
                      border: Border.all(
                        color: Colors.white.withValues(alpha: 0.25),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

import 'dart:io';
import 'package:flutter/services.dart';

/// 端侧模型资产释放工具（支持将 APK 内的 `.gz` 压缩模型在首次加载时自动解压到本地私有目录）
class AssetExtractor {
  AssetExtractor._();

  /// 若目标文件尚未释放，则从 Flutter assets 拷贝（若以 `.gz` 结尾则自动 GZIP 解压）
  static Future<String> extractOnce(String assetKey, String targetPath) async {
    final file = File(targetPath);
    if (file.existsSync() && file.lengthSync() > 0) {
      return targetPath;
    }

    final data = await rootBundle.load(assetKey);
    final rawBytes =
        data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes);
    final outBytes =
        assetKey.endsWith('.gz') ? gzip.decode(rawBytes) : rawBytes;

    final tmpFile = File('$targetPath.tmp');
    await tmpFile.writeAsBytes(outBytes, flush: true);
    if (file.existsSync()) {
      await file.delete();
    }
    await tmpFile.rename(targetPath);
    return targetPath;
  }

  /// 清理旧版本模型缓存目录，避免升级后占用多余存储空间
  static void removeLegacyDirs(String rootPath, List<String> dirNames) {
    for (final name in dirNames) {
      final dir = Directory('$rootPath/$name');
      if (dir.existsSync()) {
        try {
          dir.deleteSync(recursive: true);
        } catch (_) {}
      }
    }
  }
}

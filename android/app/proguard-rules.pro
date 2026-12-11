# 保护应用原生 Activity、Service、Receiver 及桥接工具类不被 R8 裁剪
-keep class com.stilltime.stilltime.** { *; }
-keep class com.k2fsa.sherpa.onnx.** { *; }
-dontwarn com.k2fsa.sherpa.onnx.**

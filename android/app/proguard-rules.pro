# ProGuard / R8 rules for HomeWally (Capacitor 8 + sherpa-onnx JNI)

# Preserve readable stack traces for Play Console crash reports
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable

# Capacitor core, bridge, WebView JS interfaces, and all HomeWally native plugins/services
-keep class com.getcapacitor.** { *; }
-keep class io.github.indigodev.homewally.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# sherpa-onnx offline wake-word engine (C++ JNI looks up Kotlin/Java classes and fields reflectively)
-keep class com.k2fsa.sherpa.onnx.** { *; }
-keepclassmembers class * {
    native <methods>;
}

# Optional Cordova compatibility stubs bundled by Capacitor
-dontwarn org.apache.cordova.**

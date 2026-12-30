# ProGuard / R8 rules for HomeWally (Capacitor 8 + Vosk via JNA)

# Preserve readable stack traces for Play Console crash reports
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable

# Capacitor core, bridge, WebView JS interfaces, and all HomeWally native plugins/services
-keep class com.getcapacitor.** { *; }
-keep class io.github.indigodev.homewally.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Vosk offline wake-word engine: JNA maps native functions and fields to these classes by name
-keep class org.vosk.** { *; }
-keep class com.sun.jna.** { *; }
-dontwarn java.awt.**
-keepclassmembers class * {
    native <methods>;
}

# Optional Cordova compatibility stubs bundled by Capacitor
-dontwarn org.apache.cordova.**

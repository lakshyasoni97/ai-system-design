plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.compose.compiler)
  alias(libs.plugins.kotlin.serialization)
}

android {
  namespace = "dev.lakshya.aisysdesign"
  compileSdk = 36
  defaultConfig {
    applicationId = "dev.lakshya.aisysdesign"
    minSdk = 26
    targetSdk = 36
    versionCode = 6
    versionName = "1.7"
    ndk {
      // Modern phones & tablets (Pixel 9a, Galaxy Tab S8) use arm64-v8a; trims APK from ~143 MB to ~40 MB
      abiFilters += listOf("arm64-v8a")
    }
  }

  buildTypes {
    release {
      isMinifyEnabled = false
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_21
    targetCompatibility = JavaVersion.VERSION_21
  }
  buildFeatures {
    compose = true
    aidl = false
    buildConfig = false
    shaders = false
  }

  packaging {
    resources {
      excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
  }
}

kotlin {
  jvmToolchain(21)
}

dependencies {
  val composeBom = platform(libs.androidx.compose.bom)
  implementation(composeBom)
  androidTestImplementation(composeBom)

  // Core Android dependencies
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.activity.compose)

  // Arch Components
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.viewmodel.compose)

  // Compose
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.material.icons.extended)
  implementation(libs.kotlinx.serialization.json)
  // Tooling
  debugImplementation(libs.androidx.compose.ui.tooling)
  // Instrumented tests
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  debugImplementation(libs.androidx.compose.ui.test.manifest)

  // Local tests: jUnit, coroutines, Android runner
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)

  // Instrumented tests: jUnit rules and runners
  androidTestImplementation(libs.androidx.test.core)
  androidTestImplementation(libs.androidx.test.ext.junit)
  androidTestImplementation(libs.androidx.test.runner)
  androidTestImplementation(libs.androidx.test.espresso.core)

  // Navigation
  implementation(libs.androidx.navigation3.ui)
  implementation(libs.androidx.navigation3.runtime)
  implementation(libs.androidx.lifecycle.viewmodel.navigation3)

  // On-device Kokoro-82M Neural TTS (Sherpa-ONNX JNI + tar.bz2 extraction)
  implementation("com.k2fsa.sherpa.onnx:sherpa-onnx:${libs.versions.sherpaOnnx.get()}@aar")
  implementation("org.apache.commons:commons-compress:${libs.versions.commonsCompress.get()}")
}

val syncPortalAssets = tasks.register<Sync>("syncPortalAssets") {
  from(rootProject.file("../src/data")) {
    include("*.json")
    into("data")
  }
  from(rootProject.file("../src/content/fundamentals")) {
    include("*.md")
    into("content/fundamentals")
  }
  from(rootProject.file("../src/content/sessions")) {
    include("*.md")
    into("content/sessions")
  }
  into(layout.projectDirectory.dir("src/main/assets"))
}

tasks.named("preBuild") {
  dependsOn(syncPortalAssets)
}

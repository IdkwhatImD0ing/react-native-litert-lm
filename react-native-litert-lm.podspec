require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "react-native-litert-lm"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]
  s.platforms    = { :ios => "15.0" }
  s.source       = { :git => package["repository"]["url"], :tag => "#{s.version}" }
  
  s.swift_version = '5.0'

  s.source_files = [
    # Implementation (C++)
    "cpp/**/*.{hpp,cpp,h}",
    # Autolinking (Objective-C++)
    "ios/**/*.{m,mm}",
    # Nitrogen generated iOS bridge
    "nitrogen/generated/ios/**/*.{mm,swift}",
  ]

  # Exclude Android-only JNI files from iOS build
  s.exclude_files = [
    "cpp/cpp-adapter.cpp",
  ]

  # Prebuilt LiteRT-LM C engine (static library built from Bazel //c:engine target).
  # Downloaded from GitHub releases by postinstall.js, or built locally via:
  #   scripts/build-ios-engine.sh
  s.vendored_frameworks = 'ios/Frameworks/LiteRTLM.xcframework'

  s.pod_target_xcconfig = {
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++20',
    'CLANG_CXX_LIBRARY' => 'libc++',
    'HEADER_SEARCH_PATHS' => [
      '"$(PODS_TARGET_SRCROOT)/cpp"',
      '"$(PODS_TARGET_SRCROOT)/cpp/include"',
      '"$(PODS_TARGET_SRCROOT)/nitrogen/generated/shared/c++"',
      '"$(PODS_TARGET_SRCROOT)/nitrogen/generated/ios"',
    ].join(' '),
    'OTHER_LDFLAGS' => '$(inherited) -ObjC',
  }

  # KNOWN DEFECT — prebuilt iOS LiteRTLM.xcframework is not usable as-is.
  # The static archive's LiteRT engines (kLiteRTCompiledModel /
  # kAdvancedLiteRTCompiledModel) self-register via file-local C++ static
  # initializers. Linked normally they are dead-stripped → empty engine
  # registry at runtime ("No available engine for backend: CPU ...
  # Available (registered) engine types: []"), so loadModel() always fails
  # on device AND simulator. There is no clean linker fix:
  #   * -ObjC force-loads only Obj-C, not C++ static initializers.
  #   * -force_load / -all_load DO pull the registrars in, but also drag in
  #     the framework's bundled miniaudio → ~1171 duplicate symbols vs the
  #     wrapper's own miniaudio (build fails to link).
  #   * No externally-referenceable engine symbol exists (verified via nm on
  #     all 5886 syms) so a surgical `-u <symbol>` cannot pull just the
  #     engine TUs.
  # Fix requires REBUILDING the xcframework from LiteRT-LM source
  # (scripts/build-ios-engine.sh) with engines registered and without
  # bundling conflicting third-party libs. See eval/LAYER3_HARNESS.md and
  # issue #1 §4. The model bundle itself is verified-good (Layer 1).

  # Load nitrogen autolinking
  load 'nitrogen/generated/ios/LiteRTLM+autolinking.rb'
  add_nitrogen_files(s)

  # Core React Native dependencies
  s.dependency 'React-jsi'
  s.dependency 'React-callinvoker'
  s.dependency 'ReactCommon/turbomodule/core'

  # Apple frameworks needed by LiteRT-LM engine
  # Metal/MPS: GPU inference, Accelerate: BLAS/LAPACK, CoreML: delegate
  s.frameworks = ['Metal', 'MetalPerformanceShaders', 'Accelerate', 'CoreML', 'CoreGraphics']
  s.libraries = ['c++']

  install_modules_dependencies(s)
end


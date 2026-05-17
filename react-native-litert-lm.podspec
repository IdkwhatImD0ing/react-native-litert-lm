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

  # Self-contained LiteRT-LM engine dylib (Bazel //c:libLiteRTLMEngine.dylib @
  # v0.10.2, real Rust HF tokenizer + minijinja linked in) plus its companion
  # GemmaModelConstraintProvider plugin. Built locally via
  # scripts/build-ios-engine.sh (the "PhoneClaw recipe", issue #1) or
  # downloaded by postinstall.js. The engine hard-links the companion via
  # LC_LOAD_DYLIB (@rpath) so both must be vendored & embedded.
  s.vendored_frameworks = [
    'ios/Frameworks/LiteRTLM.xcframework',
    'ios/Frameworks/GemmaModelConstraintProvider.xcframework',
  ]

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

  # NOTE: the prior static-library xcframework had its LiteRT engine
  # registrars dead-stripped (empty engine registry at runtime). That is
  # RESOLVED by the dynamic cc_binary recipe in scripts/build-ios-engine.sh:
  # //c:libLiteRTLMEngine.dylib is linkstatic+linkshared, so Bazel retains the
  # registrars and the real Rust tokenizer; no stubs, no libtool merge. Proven
  # end-to-end on-device by the issue #1 probe (English WAVE generation at the
  # v0.10.2 fine-tune-preserving lineage).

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


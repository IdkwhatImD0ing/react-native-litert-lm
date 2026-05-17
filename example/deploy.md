# Deploying LLMTest to a physical iPhone

This is the **only proven** way to get the `LLMTest` example app onto the
physical device. It is **not** `expo run:ios --device`, not EAS, not the Xcode
GUI, and not `xcodebuild archive`. Verified working twice (2026-05-16 and
2026-05-17).

Run from the repo root.

```bash
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
cd /Users/artemis/Documents/Github/react-native-litert-lm

# 1. Build — Release, arm64, signing injected as ephemeral flags.
#    Use `build`, NOT `archive` (CLI Xcode has "No Accounts"; only
#    Automatic signing + -allowProvisioningUpdates works headless).
EXPO_PUBLIC_WAVE_AUTORUN=1 \
PATH="/Users/artemis/.nvm/versions/node/v24.11.1/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" \
xcodebuild \
  -workspace example/ios/LLMTest.xcworkspace \
  -scheme LLMTest -configuration Release \
  -destination 'generic/platform=iOS' \
  -derivedDataPath example/ios/build-device \
  DEVELOPMENT_TEAM=8TADX8KSDK \
  CODE_SIGN_STYLE=Automatic \
  CODE_SIGN_IDENTITY="Apple Development" \
  PRODUCT_BUNDLE_IDENTIFIER=com.waveeval.LLMTest \
  ARCHS=arm64 ONLY_ACTIVE_ARCH=YES \
  -allowProvisioningUpdates \
  build

# 2. Confirm the device CoreDevice UUID (should match below).
xcrun devicectl list devices

# 3. Uninstall first to clear the cached multi-GB model bundle.
xcrun devicectl device uninstall app \
  --device D0ECA348-E755-51C0-9291-082EF5A917EA com.waveeval.LLMTest

# 4. Install.
xcrun devicectl device install app \
  --device D0ECA348-E755-51C0-9291-082EF5A917EA \
  example/ios/build-device/Build/Products/Release-iphoneos/LLMTest.app

# 5. (Optional) Launch with console capture. Phone MUST be unlocked,
#    otherwise: FBSOpenApplicationErrorDomain error 7.
xcrun devicectl device process launch --console --terminate-existing \
  --device D0ECA348-E755-51C0-9291-082EF5A917EA com.waveeval.LLMTest
```

## Fixed constants

| Thing | Value |
|---|---|
| Bundle id | `com.waveeval.LLMTest` (injected via flag; the Xcode project still says `com.hughchen.LLMTest` — signing is never persisted to the repo) |
| Team | `8TADX8KSDK` ("Apple Development: Jingtian Zhang") |
| CoreDevice UUID | `D0ECA348-E755-51C0-9291-082EF5A917EA` |
| Hardware UDID | `00008150-001079E40182401C` |

## Gotchas — do NOT repeat these (each one broke a prior deploy)

1. Team must be `8TADX8KSDK`, **not** `DG75KANN42`.
2. Use `build`, **not** `archive`.
3. Don't delete `example/ios/build-device/` between the build and install steps.
4. `com.wave.mobile` and its AdHoc profiles (`27b297c0` / `073c691d` /
   `a7801d9d`) belong to a **separate** agent's GPU-test app — never reuse them
   here.
5. Phone must be unlocked for step 5.

## Notes

- The engine fix (real v0.10.2 tokenizer) lives on branch
  `wave/ios-v0102-real-tokenizer` (commit `5ce6450`). Build from that branch to
  get past the `NO_AVAILABLE_ENGINE_FOR_BACKEND` / model-load crash that earlier
  on-device deploys hit.
- `EXPO_PUBLIC_WAVE_AUTORUN=1` lands on the Wave eval screen and emits a
  `WAVE_EVAL_RESULT::{json}` line to the device console. Add
  `EXPO_PUBLIC_WAVE_QUICK=1` to run only the fastest (reflection) surface.

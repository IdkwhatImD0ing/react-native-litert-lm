# Layer 3 — on-device eval suite

Wires the verified Layer 1 methodology into the example app so it runs on a
real iPhone **through the public wrapper API** — the actual ship path for the
2026-05-18 demo.

## Where

| File | What |
|---|---|
| `example/wave-eval/wave-prompts.json` / `wave-outputs.json` | Canonical assets (copies of `eval/`) bundled into the app. |
| `example/wave-eval/score.ts` | Dependency-free TS port of `eval/run.mjs` scoring — **identical gates** (broken-quant signatures, surface structure, paraphrase-robust BoW cosine; char/word edit distance informational). |
| `example/wave-eval/WaveEvalScreen.tsx` | Self-contained screen: its own `useModel`, runs the suite, renders the pass/fail matrix + perf + peak RSS. |
| `example/App.tsx` | One isolated addition: a 🌊 header button → `WaveEvalScreen` (chat path untouched). |

## What it does (issue #1 §6 Layer 3)

1. `useModel(WAVE_URL, { backend, maxTokens: 4096, temperature: 0, topK: 1 })`
   — `WAVE_URL` = the public HF `mediapipe/model.litertlm`.
2. **Run** → `load()` (downloadModel → loadModel with progress).
3. For each of the 3 surfaces: `resetConversation()` →
   `sendMessageAsync(systemPrompt + "\n\n" + userPrompt, …)` — greedy, exactly
   reproducing the Layer 1 CLI run, but on device through the wrapper.
4. Score with `score.ts` (same thresholds as `eval/run.mjs`); capture
   `getStats().tokensPerSecond` + elapsed ms per prompt.
5. Render per-surface PASS/FAIL matrix, output preview, overall verdict, and
   **peak RSS** (flags `>6 GB`, the issue's memory wall).

## Status

Verified on this box:

- ✅ **Code complete + typechecks** (`cd example && npx tsc --noEmit`, strict,
  exit 0 — includes `wave-eval/` + the App.tsx wiring).
- ✅ **iOS frameworks installed & integrity-verified.** The fixed
  `scripts/postinstall.js` ran end-to-end: pulled the Wave team's HF-hosted
  build, **SHA-256 matched the published hash**, extracted
  `ios/Frameworks/LiteRTLM.xcframework` with both `ios-arm64` (device) and
  `ios-arm64-simulator` slices (171 MB, valid Info.plist). The packaging
  blocker is genuinely cleared, not just patched.
- ✅ **iOS native project generates with the package + frameworks**
  (`expo prebuild --platform ios --clean` exit 0).
- ✅ **Full iOS Release build + install + autorun on iPhone 17 Pro simulator**
  (Xcode 26.5, arm64 — note the xcframework has no legacy `x86_64` simulator
  slice by design, so simulator builds must be arm64-only). The app launched
  straight to the eval screen, `downloadModel` fetched the full 5 GB bundle
  (verified on disk, readable), and `loadModel` was invoked through the wrapper.

Also done: built+signed (paid team, auto-provisioned, memory entitlements
granted) and ran on a **physical iPhone 17 Pro** (iOS 26.4.2). `downloadModel`
fetched the full 5 GB bundle on-device; the autorun + `WAVE_EVAL_RESULT::`
capture path works in a RN **release** build (verified via the device unified
log).

### ⛔ DEFINITIVE ROOT CAUSE — the prebuilt iOS xcframework is mispackaged

`loadModel` fails on **both simulator and device**, for the WAVE bundle *and*
the stock `litert-community/gemma-4-E2B-it` bundle, with:

```
Failed to create engine: NOT_FOUND: No available engine for backend: CPU.
Preferred engine types: [kAdvancedLiteRTCompiledModel, kLiteRTCompiledModel].
Available (registered) engine types: []
```

Diagnosis (this corrects the earlier "simulator-only" guess):

- It is **not** the model bundle (Layer 1 proved it generates correct
  fine-tuned output on the litert-lm runtime), not memory/entitlements (those
  were granted; failure precedes load), not signing, not our wrapper, not the
  device.
- The `LiteRTLM.framework` binary is a **static `ar` archive**. Its LiteRT
  engines self-register via **file-local C++ static initializers**. Linked
  normally the linker dead-strips those TUs → **empty engine registry**.
- `-force_load` / `-all_load` are the only way to keep them, but doing so drags
  in the framework's **bundled miniaudio** → **~1171 duplicate symbols** vs the
  wrapper's own miniaudio → link fails.
- `nm` over all **5886** framework symbols finds **no externally-referenceable
  engine symbol**, so a surgical `-u <symbol>` cannot pull just the engine
  object files. There is **no clean linker-flag fix.**

**Resolution: the iOS xcframework must be rebuilt from LiteRT-LM source**
(`scripts/build-ios-engine.sh`) with the engine targets registered and without
bundling conflicting third-party libs (or shipped as a properly-linked dynamic
framework). This is issue #1 **§4** — a separate, heavy Bazel/iOS effort
(budgeted 8–12 h), not a quick patch. The HF build's own metadata foreshadowed
this ("stubbed dependencies"; only ever smoke-tested via the *macOS* CLI, never
on iOS).

### Net Layer 3 status

Everything on the RN/integration side is built and proven (signing,
entitlements, autorun, downloadModel, capture). The **only** remaining blocker
is the broken prebuilt engine binary, which needs a source rebuild (§4).
On-device *generation* was therefore not achieved; **Layer 1 remains the
verification of record** that the WAVE fine-tune is intact.

## Acceptance (issue #1 §6 Layer 3)

- 3/3 surfaces PASS their gates (expected — Layer 1 already passed with these
  exact prompts/decoding).
- `reflection` parses to the WAVE JSON schema; `checkin`/`phase` are WAVE
  clinical prose (no base-Gemma voice, no pad/garbage).
- tok/s within ~30% of the llama.rn GGUF baseline (record on the demo device).
- Peak RSS < 6 GB during the 3-prompt run.
- Regression guard: loading a stock litert-community Gemma bundle through the
  same app still produces coherent base output.

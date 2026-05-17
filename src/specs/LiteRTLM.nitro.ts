import type { HybridObject } from "react-native-nitro-modules";

/**
 * Backend types for LLM inference.
 * - 'cpu': CPU inference (slowest, always available)
 * - 'gpu': GPU acceleration (fast, recommended for most devices)
 * - 'npu': NPU/Neural Engine (fastest on supported hardware)
 *
 * @remarks
 * NPU acceleration requires compatible hardware (e.g., Qualcomm Hexagon, MediaTek APU).
 * If NPU is unavailable, LiteRT-LM automatically falls back to GPU.
 */
export type Backend = "cpu" | "gpu" | "npu";

/**
 * Message roles for conversation.
 */
export type Role = "user" | "model" | "system";

/**
 * Configuration options for loading an LLM.
 */
export interface LLMConfig {
  /**
   * System prompt to set the model's behavior.
   * This is prepended to the conversation to guide model responses.
   * @example "You are a helpful coding assistant."
   */
  systemPrompt?: string;

  /**
   * Primary compute backend for text generation.
   * - 'cpu': CPU inference (safe default, always available)
   * - 'gpu': GPU acceleration (fast, Metal on iOS, GPU delegate on Android)
   * - 'npu': NPU/Neural Engine (fastest on supported devices)
   *
   * If not specified, defaults to 'cpu'.
   * If specified backend is unavailable, falls back automatically.
   *
   * @remarks
   * Vision encoder is always set to GPU (required by Gemma models).
   * Audio encoder is always set to CPU (optimal for audio processing).
   *
   * @default 'cpu'
   */
  backend?: Backend;

  /**
   * Maximum number of tokens.
   * @default 1024
   * @deprecated Sets BOTH the engine-wide token cache AND the per-call decode
   * cap to the same value, which is rarely correct: one value cannot be both
   * large enough to hold a long input prompt in the engine cache and small
   * enough to stay within a bundle's compiled decode-chunk shape. Use
   * {@link engineMaxTokens} + {@link outputMaxTokens} instead.
   */
  maxTokens?: number;

  /**
   * Engine-wide total token budget (input + output cache; the
   * `set_max_num_tokens` engine setting). Must be large enough to hold the
   * full input prompt with headroom for output.
   * @default 2048
   */
  engineMaxTokens?: number;

  /**
   * Per-call decode output cap (the `set_max_output_tokens` session setting).
   * Must NOT exceed the bundle's compiled decode-chunk size, or generation
   * fails with "failed to invoke the compiled model".
   * @default 1024
   */
  outputMaxTokens?: number;

  /**
   * Sampling temperature (0.0 = deterministic, 1.0 = creative).
   * @default 0.7
   */
  temperature?: number;

  /**
   * Top-K sampling (number of top tokens to consider).
   * @default 40
   */
  topK?: number;

  /**
   * Top-P (nucleus) sampling threshold.
   * @default 0.95
   */
  topP?: number;

  /**
   * Raw-prompt mode. When true, sendMessage/sendMessageAsync send the prompt
   * verbatim through the **session API** (`litert_lm_session_generate_content`,
   * single `kInputText`) instead of the conversation API. The conversation
   * API applies the model's chat template (Gemma `<start_of_turn>` framing);
   * fine-tunes trained on a raw combined `system\n\nuser` prompt (e.g. the
   * WAVE LoRA — verified by the host `litert_lm_main` eval and the probe)
   * regress to base-model multilingual drift when that template is imposed.
   * Set this for such fine-tunes so the input matches the training format.
   * @default false
   */
  rawPrompt?: boolean;

  /**
   * Whether to run engine validation after loading the model.
   * When enabled, sends a quick test inference ("Hi") and waits up to 30s
   * for a response to confirm the backend works. This is useful for GPU/NPU
   * backends that may silently fail during inference (they can initialize
   * without error but produce no tokens).
   *
   * Validation is **always a no-op on CPU** — the CPU backend is inherently
   * reliable and never needs validation.
   *
   * Disabled by default because it adds significant latency (5-30s) to model loading.
   * Enable only to catch GPU/NPU silent failure issues during development.
   *
   * @default false
   */
  validate?: boolean;
}

/**
 * A simple message in the conversation.
 * For multimodal, use sendMessageWithImage/sendMessageWithAudio instead.
 */
export interface Message {
  /** Role of the message sender */
  role: Role;
  /** Text content of the message */
  content: string;
}

/**
 * Generation statistics returned after completion.
 */
export interface GenerationStats {
  /** Number of tokens in the prompt */
  promptTokens: number;
  /** Number of tokens generated */
  completionTokens: number;
  /** Total tokens (prompt + completion) */
  totalTokens: number;
  /** Time to first token in milliseconds */
  timeToFirstToken: number;
  /** Total generation time in milliseconds */
  totalTime: number;
  /** Tokens per second */
  tokensPerSecond: number;
}

/**
 * Real memory usage statistics from the native runtime.
 * Measured from OS-level APIs, not estimated.
 */
export interface MemoryUsage {
  /** Native heap allocated bytes (Debug.getNativeHeapAllocatedSize on Android, malloc_size on iOS) */
  nativeHeapBytes: number;
  /** Total process resident set size (RSS) in bytes */
  residentBytes: number;
  /** Available system memory in bytes */
  availableMemoryBytes: number;
  /** Whether the system considers memory low */
  isLowMemory: boolean;
}

/**
 * LiteRT-LM: High-performance LLM inference engine.
 * Supports Gemma 4, Gemma 3n, Phi-4, Qwen, and other .litertlm models.
 *
 * @example
 * ```typescript
 * const llm = createLLM();
 * llm.loadModel('/path/to/gemma-4-E2B-it.litertlm', { backend: 'cpu' });
 *
 * // Blocking generation
 * const response = llm.sendMessage('What is the capital of France?');
 *
 * // Streaming generation
 * llm.sendMessageAsync('Tell me a story', (token, done) => {
 *   process.stdout.write(token);
 * });
 *
 * llm.close();
 * ```
 */
export interface LiteRTLM extends HybridObject<{
  ios: "c++";
  android: "kotlin";
}> {
  /**
   * Load a .litertlm model file.
   * @param config Optional configuration for backend and sampling.
   * @throws Error if the model cannot be loaded.
   */
  loadModel(modelPath: string, config?: LLMConfig): Promise<void>;

  /**
   * Send a text message and get the complete response (blocking).
   * @param message User message text.
   * @returns The model's response text.
   */
  sendMessage(message: string): Promise<string>;

  /**
   * Send a text message with an image (multimodal).
   * @param message User message text.
   * @param imagePath Absolute path to an image file.
   * @returns The model's response text.
   */
  sendMessageWithImage(message: string, imagePath: string): Promise<string>;

  /**
   * Download a model file from a URL.
   * @param url URL to download from.
   * @param fileName Filename to save as (in app's files directory).
   * @param onProgress Callback for download progress (0.0 - 1.0).
   * @returns Absolute path to the downloaded file.
   */
  downloadModel(
    url: string,
    fileName: string,
    onProgress?: (progress: number) => void,
  ): Promise<string>;

  /**
   * Delete a downloaded model file.
   * @param fileName Filename to delete (in app's files directory).
   */
  deleteModel(fileName: string): Promise<void>;

  /**
   * Send a text message with audio (multimodal).
   * @param message User message text.
   * @param audioPath Absolute path to an audio file (WAV).
   * @returns The model's response text.
   */
  sendMessageWithAudio(message: string, audioPath: string): Promise<string>;

  /**
   * Send a message with streaming response.
   * Tokens are delivered via callback as they are generated.
   * @param message User message text.
   * @param onToken Callback invoked for each token (token, isDone).
   */
  sendMessageAsync(
    message: string,
    onToken: (token: string, done: boolean) => void,
  ): void;

  /**
   * Get the current conversation history.
   * @returns Array of messages in the conversation.
   */
  getHistory(): Message[];

  /**
   * Clear the conversation context and start fresh.
   */
  resetConversation(): void;

  /**
   * Check if a model is loaded and ready for inference.
   */
  isReady(): boolean;

  /**
   * Get the last generation statistics.
   */
  getStats(): GenerationStats;

  /**
   * Get real memory usage from the native runtime.
   * Uses OS-level APIs to report actual memory consumption.
   */
  getMemoryUsage(): MemoryUsage;

  /**
   * Release all native resources.
   * Call this when done with the LLM instance.
   */
  close(): void;
}

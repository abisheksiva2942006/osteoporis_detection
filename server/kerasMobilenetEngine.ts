import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as tf from '@tensorflow/tfjs';
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm';
import JSZip from 'jszip';
import { PNG } from 'pngjs';
import sharp from 'sharp';

export type BoneClass = 'Normal' | 'Osteopenia' | 'Osteoporosis';

export interface LocalPredictionResult {
  predictedClass: BoneClass;
  probabilities: {
    Normal: number;
    Osteopenia: number;
    Osteoporosis: number;
  };
  gradcamHeatmapDataUrl: string;
  modelName: string;
  kerasVersion: string;
  backend: string;
  gradcamLayer: string;
  inferenceLatencyMs: number;
}

export interface LocalModelStatus {
  loaded: boolean;
  loading: boolean;
  error: string | null;
  modelPath: string;
  modelName: string;
  kerasVersion: string;
  backend: string;
  gradcamLayer: string;
  tensorCount: number;
}

interface KerasInboundArg {
  class_name?: string;
  config?: {
    keras_history?: [string, number, number];
  };
}

interface KerasInboundNode {
  args?: Array<KerasInboundArg | KerasInboundArg[]>;
}

interface KerasLayerConfig {
  class_name: string;
  config: {
    name: string;
    strides?: [number, number];
    padding?: string | [[number, number], [number, number]];
    use_bias?: boolean;
    epsilon?: number;
    max_value?: number;
    filters?: number;
    kernel_size?: [number, number];
    units?: number;
  };
  build_config?: {
    input_shape?: number[];
  };
  inbound_nodes?: KerasInboundNode[];
}

interface LoadedConvWeights {
  kernel: tf.Tensor4D;
  bias: tf.Tensor1D | null;
}

interface LoadedBnWeights {
  gamma: tf.Tensor1D;
  beta: tf.Tensor1D;
  movingMean: tf.Tensor1D;
  movingVariance: tf.Tensor1D;
}

interface CompiledModelState {
  modelPath: string;
  modelName: string;
  kerasVersion: string;
  backend: string;
  gradcamLayer: string;
  mnetLayers: KerasLayerConfig[];
  convWeights: Map<string, LoadedConvWeights>;
  dwWeights: Map<string, LoadedConvWeights>;
  bnWeights: Map<string, LoadedBnWeights>;
  denseKernel: tf.Tensor2D;
  denseBias: tf.Tensor1D;
}

const CLASS_NAMES: BoneClass[] = ['Normal', 'Osteopenia', 'Osteoporosis'];
const IMAGE_SIZE = 224;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let modelState: CompiledModelState | null = null;
let initPromise: Promise<CompiledModelState> | null = null;
let lastLoadError: string | null = null;
let isLoading = false;

function resolveModelFilePath(): string {
  const envPath = (process.env.OSTEOSCAN_MODEL_PATH || '').trim();
  const candidates = [
    envPath ? path.resolve(envPath) : '',
    path.resolve(__dirname, '..', 'osteoscan_model.keras'),
    path.resolve(process.cwd(), 'osteoscan_model.keras'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0] || path.resolve(process.cwd(), 'osteoscan_model.keras');
}

function parseH5Index(name: string, base: string): number {
  if (name === base) return 0;
  const prefix = `${base}_`;
  if (name.startsWith(prefix)) {
    const num = Number(name.slice(prefix.length));
    if (Number.isFinite(num)) return num;
  }
  return Number.MAX_SAFE_INTEGER;
}

function extractInboundLayerNames(layer: KerasLayerConfig): string[] {
  const names: string[] = [];
  const firstNode = layer.inbound_nodes?.[0];
  if (!firstNode?.args) return names;

  const visitArg = (arg: KerasInboundArg | KerasInboundArg[]) => {
    if (Array.isArray(arg)) {
      arg.forEach(visitArg);
    } else if (arg?.config?.keras_history?.[0]) {
      names.push(arg.config.keras_history[0]);
    }
  };

  for (const arg of firstNode.args) {
    visitArg(arg);
  }
  return names;
}

function jetColorFromNormalized(value: number): [number, number, number] {
  const v = Math.max(0, Math.min(1, value));
  const fourValue = 4 * v;
  const r = Math.min(1, Math.max(0, Math.min(fourValue - 1.5, -fourValue + 4.5)));
  const g = Math.min(1, Math.max(0, Math.min(fourValue - 0.5, -fourValue + 3.5)));
  const b = Math.min(1, Math.max(0, Math.min(fourValue + 0.5, -fourValue + 2.5)));
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function encodeGradcamPngDataUrl(heatmapValues: Float32Array, width: number, height: number): string {
  const png = new PNG({ width, height });
  for (let i = 0; i < width * height; i++) {
    const intensity = Math.max(0, Math.min(1, heatmapValues[i] ?? 0));
    const [r, g, b] = jetColorFromNormalized(intensity);
    const alpha = Math.round(Math.min(230, Math.max(0, intensity * 230)));
    const offset = i * 4;
    png.data[offset] = r;
    png.data[offset + 1] = g;
    png.data[offset + 2] = b;
    png.data[offset + 3] = alpha;
  }
  const pngBuf = PNG.sync.write(png);
  return `data:image/png;base64,${pngBuf.toString('base64')}`;
}

async function initTfBackend(): Promise<string> {
  const wasmCandidates = [
    path.resolve(__dirname, '..', 'node_modules', '@tensorflow', 'tfjs-backend-wasm', 'dist'),
    path.resolve(process.cwd(), 'node_modules', '@tensorflow', 'tfjs-backend-wasm', 'dist'),
  ];
  const wasmDir = wasmCandidates.find((d) => fs.existsSync(d));

  if (wasmDir) {
    try {
      setWasmPaths(`${wasmDir}${path.sep}`);
      await tf.setBackend('wasm');
      await tf.ready();
      return tf.getBackend();
    } catch {
      // Fall back to pure JS CPU backend if WASM cannot load
    }
  }

  await tf.setBackend('cpu');
  await tf.ready();
  return tf.getBackend();
}

async function loadCompiledModel(): Promise<CompiledModelState> {
  const modelPath = resolveModelFilePath();
  if (!fs.existsSync(modelPath)) {
    throw new Error(`Model file not found at ${modelPath}`);
  }

  const backend = await initTfBackend();

  const zipBuffer = fs.readFileSync(modelPath);
  const zip = await JSZip.loadAsync(zipBuffer);

  const metadataEntry = zip.file('metadata.json');
  const configEntry = zip.file('config.json');
  const weightsEntry = zip.file('model.weights.h5');

  if (!configEntry || !weightsEntry) {
    throw new Error('Invalid .keras archive: missing config.json or model.weights.h5');
  }

  const metadataJson = metadataEntry
    ? (JSON.parse(await metadataEntry.async('string')) as { keras_version?: string })
    : {};
  const configJson = JSON.parse(await configEntry.async('string')) as {
    config?: {
      layers?: Array<{
        class_name: string;
        config?: {
          name?: string;
          layers?: KerasLayerConfig[];
          units?: number;
        };
      }>;
    };
  };

  const outerLayers = configJson.config?.layers || [];
  const mnetLayer = outerLayers.find((l) => l.config?.name === 'mobilenetv2_1.00_224');
  const denseLayer = outerLayers.find((l) => l.class_name === 'Dense');

  if (!mnetLayer?.config?.layers || !denseLayer) {
    throw new Error('Unexpected model architecture: expected MobileNetV2 backbone + Dense(3) head.');
  }
  if (denseLayer.config?.units !== 3) {
    throw new Error(`Expected 3 output classes in Dense head, found ${denseLayer.config?.units}`);
  }

  const mnetLayers = mnetLayer.config.layers;
  const h5Bytes = await weightsEntry.async('uint8array');
  const h5wasmModule = await import('h5wasm/node');
  const h5wasm = h5wasmModule.default || h5wasmModule;
  const { FS } = await h5wasm.ready;
  const vfsPath = `/osteoscan_model_${Date.now()}.h5`;
  FS.writeFile(vfsPath, h5Bytes);

  const convWeights = new Map<string, LoadedConvWeights>();
  const dwWeights = new Map<string, LoadedConvWeights>();
  const bnWeights = new Map<string, LoadedBnWeights>();
  let denseKernel: tf.Tensor2D | null = null;
  let denseBias: tf.Tensor1D | null = null;

  try {
    const h5 = new h5wasm.File(vfsPath, 'r');
    try {
      const fnLayersGroup = h5.get('layers/functional/layers') as {
        keys: () => string[];
        get: (subpath: string) => { shape: number[]; value: Float32Array; keys?: () => string[] } | null;
      };

      const h5Keys = fnLayersGroup.keys();
      const convH5Keys = h5Keys
        .filter((k) => k === 'conv2d' || k.startsWith('conv2d_'))
        .sort((a, b) => parseH5Index(a, 'conv2d') - parseH5Index(b, 'conv2d'));
      const dwH5Keys = h5Keys
        .filter((k) => k === 'depthwise_conv2d' || k.startsWith('depthwise_conv2d_'))
        .sort((a, b) => parseH5Index(a, 'depthwise_conv2d') - parseH5Index(b, 'depthwise_conv2d'));
      const bnH5Keys = h5Keys
        .filter((k) => k === 'batch_normalization' || k.startsWith('batch_normalization_'))
        .sort(
          (a, b) => parseH5Index(a, 'batch_normalization') - parseH5Index(b, 'batch_normalization')
        );

      const convCfgLayers = mnetLayers.filter((l) => l.class_name === 'Conv2D');
      const dwCfgLayers = mnetLayers.filter((l) => l.class_name === 'DepthwiseConv2D');
      const bnCfgLayers = mnetLayers.filter((l) => l.class_name === 'BatchNormalization');

      if (
        convCfgLayers.length !== convH5Keys.length ||
        dwCfgLayers.length !== dwH5Keys.length ||
        bnCfgLayers.length !== bnH5Keys.length
      ) {
        throw new Error('Weight count mismatch between config.json and model.weights.h5.');
      }

      for (let i = 0; i < convCfgLayers.length; i++) {
        const layer = convCfgLayers[i];
        const key = convH5Keys[i];
        const kDs = fnLayersGroup.get(`${key}/vars/0`);
        if (!kDs || kDs.shape.length !== 4 || kDs.shape[3] !== layer.config.filters) {
          throw new Error(`Conv2D weight shape mismatch for ${layer.config.name}`);
        }
        const kernel = tf.tensor4d(
          new Float32Array(kDs.value),
          kDs.shape as [number, number, number, number]
        );
        let bias: tf.Tensor1D | null = null;
        if (layer.config.use_bias) {
          const bDs = fnLayersGroup.get(`${key}/vars/1`);
          if (bDs) {
            bias = tf.tensor1d(new Float32Array(bDs.value));
          }
        }
        convWeights.set(layer.config.name, { kernel, bias });
      }

      for (let i = 0; i < dwCfgLayers.length; i++) {
        const layer = dwCfgLayers[i];
        const key = dwH5Keys[i];
        const kDs = fnLayersGroup.get(`${key}/vars/0`);
        const expectedIn = layer.build_config?.input_shape?.[3];
        if (!kDs || kDs.shape.length !== 4 || (expectedIn && kDs.shape[2] !== expectedIn)) {
          throw new Error(`DepthwiseConv2D weight shape mismatch for ${layer.config.name}`);
        }
        const kernel = tf.tensor4d(
          new Float32Array(kDs.value),
          kDs.shape as [number, number, number, number]
        );
        let bias: tf.Tensor1D | null = null;
        if (layer.config.use_bias) {
          const bDs = fnLayersGroup.get(`${key}/vars/1`);
          if (bDs) {
            bias = tf.tensor1d(new Float32Array(bDs.value));
          }
        }
        dwWeights.set(layer.config.name, { kernel, bias });
      }

      for (let i = 0; i < bnCfgLayers.length; i++) {
        const layer = bnCfgLayers[i];
        const key = bnH5Keys[i];
        const gDs = fnLayersGroup.get(`${key}/vars/0`);
        const bDs = fnLayersGroup.get(`${key}/vars/1`);
        const mDs = fnLayersGroup.get(`${key}/vars/2`);
        const vDs = fnLayersGroup.get(`${key}/vars/3`);
        if (!gDs || !bDs || !mDs || !vDs) {
          throw new Error(`Missing BatchNormalization tensors for ${layer.config.name}`);
        }
        bnWeights.set(layer.config.name, {
          gamma: tf.tensor1d(new Float32Array(gDs.value)),
          beta: tf.tensor1d(new Float32Array(bDs.value)),
          movingMean: tf.tensor1d(new Float32Array(mDs.value)),
          movingVariance: tf.tensor1d(new Float32Array(vDs.value)),
        });
      }

      const dK = h5.get('layers/dense/vars/0') as { shape: number[]; value: Float32Array } | null;
      const dB = h5.get('layers/dense/vars/1') as { shape: number[]; value: Float32Array } | null;
      if (!dK || !dB || dK.shape[0] !== 1280 || dK.shape[1] !== 3 || dB.shape[0] !== 3) {
        throw new Error('Dense classifier head weight shape mismatch.');
      }

      denseKernel = tf.tensor2d(new Float32Array(dK.value), [1280, 3]);
      denseBias = tf.tensor1d(new Float32Array(dB.value));
    } finally {
      h5.close();
    }
  } finally {
    try {
      FS.unlink(vfsPath);
    } catch {
      // Ignore cleanup failure
    }
  }

  const gradcamLayer = mnetLayers[mnetLayers.length - 1]?.config.name || 'out_relu';
  const compiled: CompiledModelState = {
    modelPath,
    modelName: 'OSTEOSCAN MobileNetV2 (osteoscan_model.keras · TF.js Runtime)',
    kerasVersion: metadataJson.keras_version || '3.x',
    backend,
    gradcamLayer,
    mnetLayers,
    convWeights,
    dwWeights,
    bnWeights,
    denseKernel,
    denseBias,
  };

  // Warm up graph execution once at startup
  const warmupInput = tf.zeros([1, IMAGE_SIZE, IMAGE_SIZE, 3]) as tf.Tensor4D;
  const warmupOut = runMobilenetBackbone(compiled, warmupInput);
  warmupInput.dispose();
  warmupOut.dispose();

  return compiled;
}

function runMobilenetBackbone(state: CompiledModelState, normalizedInput: tf.Tensor4D): tf.Tensor4D {
  return tf.tidy(() => {
    const tensors = new Map<string, tf.Tensor4D>();

    for (const layer of state.mnetLayers) {
      const name = layer.config.name;
      const inbound = extractInboundLayerNames(layer);

      switch (layer.class_name) {
        case 'InputLayer': {
          tensors.set(name, normalizedInput);
          break;
        }
        case 'ZeroPadding2D': {
          const inp = tensors.get(inbound[0]);
          if (!inp) throw new Error(`Missing input tensor for ZeroPadding2D ${name}`);
          const pad = (layer.config.padding as [[number, number], [number, number]]) || [
            [0, 1],
            [0, 1],
          ];
          const out = tf.pad(inp, [
            [0, 0],
            pad[0],
            pad[1],
            [0, 0],
          ]) as tf.Tensor4D;
          tensors.set(name, out);
          break;
        }
        case 'Conv2D': {
          const inp = tensors.get(inbound[0]);
          const w = state.convWeights.get(name);
          if (!inp || !w) throw new Error(`Missing tensor or weights for Conv2D ${name}`);
          const strides = layer.config.strides || [1, 1];
          const padding = layer.config.padding === 'valid' ? 'valid' : 'same';
          let out = tf.conv2d(inp, w.kernel, strides, padding);
          if (w.bias) {
            out = tf.add(out, w.bias) as tf.Tensor4D;
          }
          tensors.set(name, out);
          break;
        }
        case 'DepthwiseConv2D': {
          const inp = tensors.get(inbound[0]);
          const w = state.dwWeights.get(name);
          if (!inp || !w) throw new Error(`Missing tensor or weights for DepthwiseConv2D ${name}`);
          const strides = layer.config.strides || [1, 1];
          const padding = layer.config.padding === 'valid' ? 'valid' : 'same';
          let out = tf.depthwiseConv2d(inp, w.kernel, strides, padding);
          if (w.bias) {
            out = tf.add(out, w.bias) as tf.Tensor4D;
          }
          tensors.set(name, out);
          break;
        }
        case 'BatchNormalization': {
          const inp = tensors.get(inbound[0]);
          const w = state.bnWeights.get(name);
          if (!inp || !w) throw new Error(`Missing tensor or weights for BatchNormalization ${name}`);
          const eps = layer.config.epsilon ?? 0.001;
          const out = tf.batchNorm(
            inp,
            w.movingMean,
            w.movingVariance,
            w.beta,
            w.gamma,
            eps
          ) as tf.Tensor4D;
          tensors.set(name, out);
          break;
        }
        case 'ReLU': {
          const inp = tensors.get(inbound[0]);
          if (!inp) throw new Error(`Missing input tensor for ReLU ${name}`);
          const maxVal = layer.config.max_value;
          const out =
            typeof maxVal === 'number'
              ? (tf.clipByValue(inp, 0, maxVal) as tf.Tensor4D)
              : (tf.relu(inp) as tf.Tensor4D);
          tensors.set(name, out);
          break;
        }
        case 'Add': {
          const a = tensors.get(inbound[0]);
          const b = tensors.get(inbound[1]);
          if (!a || !b) throw new Error(`Missing inputs for Add ${name}`);
          tensors.set(name, tf.add(a, b) as tf.Tensor4D);
          break;
        }
        default: {
          throw new Error(`Unsupported layer class in osteoscan_model.keras: ${layer.class_name}`);
        }
      }
    }

    const lastLayerName = state.mnetLayers[state.mnetLayers.length - 1]?.config.name;
    const finalConv = lastLayerName ? tensors.get(lastLayerName) : undefined;
    if (!finalConv) {
      throw new Error('Failed to resolve final MobileNetV2 activation tensor.');
    }
    return finalConv;
  });
}

export async function initOsteoscanModel(): Promise<CompiledModelState> {
  if (modelState) return modelState;
  if (initPromise) return initPromise;

  isLoading = true;
  lastLoadError = null;
  initPromise = loadCompiledModel()
    .then((compiled) => {
      modelState = compiled;
      isLoading = false;
      return compiled;
    })
    .catch((err) => {
      lastLoadError = err instanceof Error ? err.message : 'Failed to load osteoscan_model.keras';
      isLoading = false;
      initPromise = null;
      throw err;
    });

  return initPromise;
}

export function getLocalModelStatus(): LocalModelStatus {
  const modelPath = resolveModelFilePath();
  return {
    loaded: Boolean(modelState),
    loading: isLoading,
    error: lastLoadError,
    modelPath,
    modelName: modelState?.modelName || 'OSTEOSCAN MobileNetV2 (osteoscan_model.keras)',
    kerasVersion: modelState?.kerasVersion || '3.15.1',
    backend: modelState?.backend || 'uninitialized',
    gradcamLayer: modelState?.gradcamLayer || 'out_relu',
    tensorCount: tf.memory().numTensors,
  };
}

export async function predictWithOsteoscanModel(imageBuffer: Buffer): Promise<LocalPredictionResult> {
  const started = Date.now();
  const state = await initOsteoscanModel();

  const rgbBuffer = await sharp(imageBuffer, { failOn: 'none', animated: false })
    .rotate()
    .flatten({ background: '#000000' })
    .toColorspace('srgb')
    .removeAlpha()
    .resize(IMAGE_SIZE, IMAGE_SIZE, { fit: 'fill', kernel: 'linear' })
    .raw()
    .toBuffer();

  if (rgbBuffer.length !== IMAGE_SIZE * IMAGE_SIZE * 3) {
    throw new Error('Failed to decode and resize spinal radiograph to 224×224×3 RGB.');
  }

  const floatPixels = new Float32Array(rgbBuffer.length);
  for (let i = 0; i < rgbBuffer.length; i++) {
    // Exact match to osteoscan_model.keras TrueDivide(127.5) + Subtract(1.0)
    floatPixels[i] = rgbBuffer[i] / 127.5 - 1.0;
  }

  const normalizedTensor = tf.tensor4d(floatPixels, [1, IMAGE_SIZE, IMAGE_SIZE, 3]);
  let convOut: tf.Tensor4D | null = null;
  let upsampledHeat: tf.Tensor | null = null;
  let probsTensor: tf.Tensor | null = null;

  try {
    convOut = runMobilenetBackbone(state, normalizedTensor);

    probsTensor = tf.tidy(() => {
      const pooled = tf.mean(convOut!, [1, 2]);
      const logits = tf.add(tf.matMul(pooled, state.denseKernel), state.denseBias);
      return tf.softmax(logits).squeeze();
    });

    const probsArray = Array.from(await probsTensor.data());
    let topIdx = 0;
    for (let i = 1; i < probsArray.length; i++) {
      if (probsArray[i] > probsArray[topIdx]) {
        topIdx = i;
      }
    }

    const oneHotMask = tf.tensor2d(
      [topIdx === 0 ? 1 : 0, topIdx === 1 ? 1 : 0, topIdx === 2 ? 1 : 0],
      [1, 3]
    );

    try {
      upsampledHeat = tf.tidy(() => {
        const gradFn = tf.grad((activation: tf.Tensor) => {
          const pooled = tf.mean(activation, [1, 2]);
          const logits = tf.add(tf.matMul(pooled, state.denseKernel), state.denseBias);
          return tf.sum(tf.mul(logits, oneHotMask));
        });

        const grads = gradFn(convOut!);
        const pooledGrads = tf.mean(grads, [0, 1, 2]);
        const featureMaps = convOut!.squeeze([0]);
        const weightedMap = tf.sum(tf.mul(featureMaps, pooledGrads), 2);
        const reluMap = tf.maximum(weightedMap, 0);
        const maxActivation = tf.max(reluMap);
        const normMap = tf.div(reluMap, tf.add(maxActivation, 1e-8));

        const h = normMap.shape[0] ?? 7;
        const w = normMap.shape[1] ?? 7;
        const map4d = normMap.reshape([1, h, w, 1]) as tf.Tensor4D;
        const resized = tf.image.resizeBilinear(map4d, [IMAGE_SIZE, IMAGE_SIZE]);
        return resized.squeeze();
      });
    } finally {
      oneHotMask.dispose();
    }

    const heatData = (await upsampledHeat.data()) as Float32Array;
    const gradcamHeatmapDataUrl = encodeGradcamPngDataUrl(heatData, IMAGE_SIZE, IMAGE_SIZE);

    return {
      predictedClass: CLASS_NAMES[topIdx],
      probabilities: {
        Normal: Number(probsArray[0] ?? 0),
        Osteopenia: Number(probsArray[1] ?? 0),
        Osteoporosis: Number(probsArray[2] ?? 0),
      },
      gradcamHeatmapDataUrl,
      modelName: state.modelName,
      kerasVersion: state.kerasVersion,
      backend: state.backend,
      gradcamLayer: state.gradcamLayer,
      inferenceLatencyMs: Date.now() - started,
    };
  } finally {
    normalizedTensor.dispose();
    if (convOut) convOut.dispose();
    if (probsTensor) probsTensor.dispose();
    if (upsampledHeat) upsampledHeat.dispose();
  }
}

import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import {
  getLocalModelStatus,
  initOsteoscanModel,
  predictWithOsteoscanModel,
} from './server/kerasMobilenetEngine.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, '.data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_FILE = path.resolve(DATA_DIR, 'osteoscan-store.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Server-side session signing key (reads SESSION_SECRET env var if set, otherwise persists locally in .data/.session-secret)
const SESSION_SECRET_FILE = path.resolve(DATA_DIR, '.session-secret');
let cachedSessionSecret: Buffer | null = null;
function getSessionSecret(): Buffer {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  if (cachedSessionSecret) {
    return cachedSessionSecret;
  }
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const hex = fs.readFileSync(SESSION_SECRET_FILE, 'utf-8').trim();
      if (/^[a-f0-9]{64}$/i.test(hex)) {
        cachedSessionSecret = Buffer.from(hex, 'hex');
        return cachedSessionSecret;
      }
    }
    const generated = crypto.randomBytes(32);
    fs.writeFileSync(SESSION_SECRET_FILE, generated.toString('hex'), { mode: 0o600 });
    cachedSessionSecret = generated;
    return cachedSessionSecret;
  } catch {
    cachedSessionSecret = crypto.randomBytes(32);
    return cachedSessionSecret;
  }
}

export type BoneClass = 'Normal' | 'Osteopenia' | 'Osteoporosis';
export type GenderOption = 'Female' | 'Male' | 'Other';

export interface UserAccount {
  userId: string;
  fullName: string;
  email: string;
  role: string;
  passwordHash: string;
  createdAt: string;
}

export interface PatientRecord {
  userId: string;
  patientId: string;
  name: string;
  age: number;
  gender: GenderOption;
  clinicalNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScanProbabilities {
  Normal: number;
  Osteopenia: number;
  Osteoporosis: number;
}

export interface ScanRecord {
  userId: string;
  scanId: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientGender: GenderOption;
  clinicalNotes: string;
  scanDate: string;
  imageUrl: string;
  storedFilename: string;
  originalFilename: string;
  fileSizeBytes: number;
  imageFormat: 'JPEG' | 'PNG' | 'WEBP';
  preprocessing: {
    targetSize: string;
    colorSpace: string;
    normalization: string;
  };
  predictedClass: BoneClass;
  probabilities: ScanProbabilities;
  gradcamHeatmapDataUrl: string | null;
  recordType: 'LIVE_MODEL';
  modelName: string;
  inferenceLatencyMs: number | null;
}

interface UserSettings {
  fastApiUrl: string;
  updatedAt: string | null;
}

interface StoreData {
  users: UserAccount[];
  patients: PatientRecord[];
  scans: ScanRecord[];
  userSettings: Record<string, UserSettings>;
}

interface AuthenticatedRequest extends Request {
  authUser?: {
    userId: string;
    email: string;
    fullName: string;
    role: string;
  };
}

function readStore(): StoreData {
  try {
    if (!fs.existsSync(STORE_FILE)) {
      return { users: [], patients: [], scans: [], userSettings: {} };
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      patients: Array.isArray(parsed.patients) ? parsed.patients : [],
      scans: Array.isArray(parsed.scans) ? parsed.scans : [],
      userSettings:
        parsed.userSettings && typeof parsed.userSettings === 'object' ? parsed.userSettings : {},
    };
  } catch {
    return { users: [], patients: [], scans: [], userSettings: {} };
  }
}

function writeStore(data: StoreData): void {
  const tempFile = `${STORE_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempFile, STORE_FILE);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signSessionToken(userId: string): string {
  const payload = {
    sub: userId,
    exp: Date.now() + 1000 * 60 * 60 * 24, // 24h
    jti: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
      sub?: string;
      exp?: number;
    };
    if (!decoded.sub || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return decoded.sub;
  } catch {
    return null;
  }
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const userId = verifySessionToken(token);
  if (!userId) {
    res.status(401).json({ ok: false, error: 'Invalid or expired session. Please sign in again.' });
    return;
  }

  const store = readStore();
  const user = store.users.find((u) => u.userId === userId);
  if (!user) {
    res.status(401).json({ ok: false, error: 'Account no longer exists. Please sign in.' });
    return;
  }

  req.authUser = {
    userId: user.userId,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
  };
  next();
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === 'metadata.google.internal' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 127) return true;
    if (parts[0] === 10) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  }
  if (ipVersion === 6) {
    if (lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
      return true;
    }
  }
  return false;
}

function validateUserSuppliedInferenceUrl(rawUrl: string): { valid: boolean; normalized?: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format. Provide a valid https:// URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error:
        'Remote inference URLs configured from the browser must use https://. For local testing (e.g., http://127.0.0.1:8000), set FASTAPI_INFERENCE_URL on the server.',
    };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Credentials must not be embedded in the URL.' };
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    return {
      valid: false,
      error:
        'Private, loopback, and metadata hostnames cannot be saved from the browser. Set FASTAPI_INFERENCE_URL on the server for local development.',
    };
  }
  if (/ngrok/i.test(parsed.hostname)) {
    return {
      valid: false,
      error:
        'Temporary ngrok tunnels are disabled. Leave blank to use the persistent built-in osteoscan_model.keras runtime.',
    };
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return { valid: true, normalized: `${parsed.origin}${cleanPath}` };
}

function getEffectiveFastApiUrl(userId?: string): { url: string; source: 'env' | 'settings' | 'none' } {
  const envUrl = (process.env.FASTAPI_INFERENCE_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && !/ngrok/i.test(envUrl)) {
    return { url: envUrl, source: 'env' };
  }
  if (userId) {
    const store = readStore();
    const saved = (store.userSettings[userId]?.fastApiUrl || '').trim().replace(/\/+$/, '');
    if (saved && !/ngrok/i.test(saved)) {
      return { url: saved, source: 'settings' };
    }
  }
  return { url: '', source: 'none' };
}

function maskEndpoint(urlStr: string): string {
  if (!urlStr) return 'Not configured';
  try {
    const parsed = new URL(urlStr);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return 'Configured';
  }
}

function buildPredictTargetUrl(rawUrl: string): string {
  const clean = rawUrl.trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (/\/predict$/i.test(clean)) return clean;
  return `${clean}/predict`;
}

function buildHealthTargetUrl(rawUrl: string): string {
  const clean = rawUrl.trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (/\/health$/i.test(clean)) return clean;
  if (/\/predict$/i.test(clean)) return clean.replace(/\/predict$/i, '/health');
  return `${clean}/health`;
}

function buildFastApiHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'ngrok-skip-browser-warning': 'true',
  };
  const secret = (process.env.FASTAPI_SHARED_SECRET || '').trim();
  if (secret) {
    headers['x-api-secret'] = secret;
  }
  return headers;
}

function detectImageFormat(buffer: Buffer): 'JPEG' | 'PNG' | 'WEBP' | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'JPEG';
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'PNG';
  }
  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'WEBP';
  }
  return null;
}

function findScoreCaseInsensitive(obj: Record<string, unknown>, target: string): number | null {
  const lowerTarget = target.toLowerCase();
  for (const [k, v] of Object.entries(obj)) {
    if (k.toLowerCase() === lowerTarget && typeof v === 'number' && Number.isFinite(v)) {
      return v;
    }
  }
  return null;
}

function normalizeBoneClass(val: unknown): BoneClass | null {
  if (typeof val !== 'string') return null;
  const lower = val.trim().toLowerCase();
  if (lower === 'normal') return 'Normal';
  if (lower === 'osteopenia') return 'Osteopenia';
  if (lower === 'osteoporosis') return 'Osteoporosis';
  return null;
}

function normalizeFastApiPrediction(rawResult: Record<string, unknown>): {
  predictedClass: BoneClass;
  probabilities: ScanProbabilities;
  gradcamHeatmapDataUrl: string | null;
  modelName: string;
} | null {
  const candidateMaps = [
    rawResult.prediction_scores,
    rawResult.probabilities,
    rawResult.scores,
    rawResult.class_probabilities,
    rawResult.predictions,
    rawResult,
  ].filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === 'object' && !Array.isArray(m));

  let probs: ScanProbabilities | null = null;
  for (const mapObj of candidateMaps) {
    const n = findScoreCaseInsensitive(mapObj, 'Normal');
    const op = findScoreCaseInsensitive(mapObj, 'Osteopenia');
    const os = findScoreCaseInsensitive(mapObj, 'Osteoporosis');
    if (n !== null && op !== null && os !== null) {
      const sum = n + op + os;
      const maxVal = Math.max(n, op, os);
      if (sum > 1.5 && maxVal <= 100.01) {
        probs = { Normal: n / 100, Osteopenia: op / 100, Osteoporosis: os / 100 };
      } else {
        probs = { Normal: n, Osteopenia: op, Osteoporosis: os };
      }
      break;
    }
  }

  if (!probs) return null;

  const explicitClass =
    normalizeBoneClass(rawResult.predicted_class) ||
    normalizeBoneClass(rawResult.prediction) ||
    normalizeBoneClass(rawResult.class) ||
    normalizeBoneClass(rawResult.label);

  let predictedClass: BoneClass;
  if (explicitClass) {
    predictedClass = explicitClass;
  } else {
    const entries: Array<[BoneClass, number]> = [
      ['Normal', probs.Normal],
      ['Osteopenia', probs.Osteopenia],
      ['Osteoporosis', probs.Osteoporosis],
    ];
    entries.sort((a, b) => b[1] - a[1]);
    predictedClass = entries[0][0];
  }

  let gradcamDataUrl: string | null = null;
  const gradcamCandidates = [
    rawResult.gradcam_heatmap,
    rawResult.gradcam_base64,
    rawResult.gradcam_image,
    rawResult.grad_cam,
    rawResult.gradcam,
    rawResult.heatmap_base64,
    rawResult.heatmap_image,
    rawResult.heatmap,
    rawResult.cam_image,
  ];
  const rawHeatCandidate =
    gradcamCandidates.find((val): val is string => typeof val === 'string' && val.trim().length > 0) ||
    '';
  if (rawHeatCandidate.trim()) {
    const trimmed = rawHeatCandidate.trim();
    gradcamDataUrl = trimmed.startsWith('data:image/')
      ? trimmed
      : `data:image/png;base64,${trimmed}`;
  }

  const modelName =
    typeof rawResult.model_name === 'string' && rawResult.model_name.trim()
      ? rawResult.model_name.trim()
      : typeof rawResult.model === 'string' && rawResult.model.trim()
        ? rawResult.model.trim()
        : 'MobileNetV2 (TensorFlow / Keras · 3-Class)';

  return {
    predictedClass,
    probabilities: probs,
    gradcamHeatmapDataUrl: gradcamDataUrl,
    modelName,
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB max
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    const allowed = [
      'image/jpeg',
      'image/jpg',
      'image/pjpeg',
      'image/png',
      'image/x-png',
      'image/webp',
      'application/octet-stream',
      '',
    ];
    if (!allowed.includes(mime)) {
      cb(new Error('Unsupported file type. Only JPG, PNG, and WEBP spinal X-ray images are accepted.'));
      return;
    }
    cb(null, true);
  },
});

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// =========================================================================
// AUTHENTICATION ENDPOINTS
// =========================================================================

app.post('/api/auth/register', (req: Request, res: Response) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const role = typeof req.body?.role === 'string' ? req.body.role.trim() : 'Clinician';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (fullName.length < 2 || fullName.length > 100) {
    res.status(400).json({ ok: false, error: 'Full name must be between 2 and 100 characters.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    res.status(400).json({ ok: false, error: 'Please provide a valid email address.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ ok: false, error: 'Password must be at least 8 characters long.' });
    return;
  }

  const store = readStore();
  if (store.users.some((u) => u.email === email)) {
    res.status(409).json({ ok: false, error: 'An account with this email already exists.' });
    return;
  }

  const user: UserAccount = {
    userId: `USR-${crypto.randomUUID()}`,
    fullName,
    email,
    role: role.slice(0, 60) || 'Clinician',
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  store.users.push(user);
  writeStore(store);

  const token = signSessionToken(user.userId);
  res.status(201).json({
    ok: true,
    token,
    user: {
      userId: user.userId,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
    },
  });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ ok: false, error: 'Email and password are required.' });
    return;
  }

  const store = readStore();
  const user = store.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ ok: false, error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken(user.userId);
  res.json({
    ok: true,
    token,
    user: {
      userId: user.userId,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
    },
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ ok: true, user: req.authUser });
});

// =========================================================================
// AI MODEL HEALTH ENDPOINT (Publicly summarizes connection state; per-user if authed)
// =========================================================================

async function handleModelHealthCheck(req: AuthenticatedRequest, res: Response): Promise<void> {
  let userId: string | undefined;
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const parsedId = verifySessionToken(authHeader.slice(7).trim());
    if (parsedId) userId = parsedId;
  }

  const { url, source } = getEffectiveFastApiUrl(userId);
  if (!url) {
    try {
      await initOsteoscanModel();
    } catch {
      // Status captured in getLocalModelStatus().error
    }
    const localStatus = getLocalModelStatus();
    if (localStatus.loaded) {
      res.json({
        connected: true,
        configured: true,
        source: 'embedded',
        endpointDisplay: 'Built-in TensorFlow.js Runtime (osteoscan_model.keras)',
        modelName: localStatus.modelName,
        classes: ['Normal', 'Osteopenia', 'Osteoporosis'],
        fractureModule: {
          implemented: false,
          status: 'Modular endpoint reserved (/api/analyze/fracture) — Not yet implemented',
        },
        persistenceMode: 'Authenticated Workspace Datastore (Per-User Isolated)',
        message: 'Connected — Embedded osteoscan_model.keras Ready',
        reason: `Auto-loaded osteoscan_model.keras (Keras ${localStatus.kerasVersion} → TF.js ${localStatus.backend.toUpperCase()}) with real tf.grad Grad-CAM (${localStatus.gradcamLayer}).`,
      });
      return;
    }

    res.json({
      connected: false,
      configured: false,
      source,
      endpointDisplay: 'Not configured',
      modelName: 'MobileNetV2 (TensorFlow / Keras · 3-Class)',
      classes: ['Normal', 'Osteopenia', 'Osteoporosis'],
      fractureModule: {
        implemented: false,
        status: 'Modular endpoint reserved (/api/analyze/fracture) — Not yet implemented',
      },
      persistenceMode: 'Authenticated Workspace Datastore (Per-User Isolated)',
      message: 'AI model not connected',
      reason:
        localStatus.error ||
        'osteoscan_model.keras could not be loaded and FASTAPI_INFERENCE_URL is not configured.',
    });
    return;
  }

  try {
    const healthUrl = buildHealthTargetUrl(url);
    const resp = await fetch(healthUrl, {
      method: 'GET',
      headers: buildFastApiHeaders(),
      signal: AbortSignal.timeout(6000),
    });

    if (!resp.ok) {
      res.json({
        connected: false,
        configured: true,
        source,
        endpointDisplay: maskEndpoint(url),
        modelName: 'MobileNetV2 (TensorFlow / Keras · 3-Class)',
        classes: ['Normal', 'Osteopenia', 'Osteoporosis'],
        fractureModule: {
          implemented: false,
          status: 'Modular endpoint reserved (/api/analyze/fracture) — Not yet implemented',
        },
        persistenceMode: 'Authenticated Workspace Datastore (Per-User Isolated)',
        message: 'AI model not connected',
        reason: `FastAPI server responded with HTTP ${resp.status}.`,
      });
      return;
    }

    const payload = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const modelLoaded = payload.model_loaded !== false;

    res.json({
      connected: modelLoaded,
      configured: true,
      source,
      endpointDisplay: maskEndpoint(url),
      modelName:
        typeof payload.model_name === 'string'
          ? payload.model_name
          : 'MobileNetV2 (TensorFlow / Keras · 3-Class)',
      classes: ['Normal', 'Osteopenia', 'Osteoporosis'],
      fractureModule: {
        implemented: false,
        status: 'Modular endpoint reserved (/api/analyze/fracture) — Not yet implemented',
      },
      persistenceMode: 'Authenticated Workspace Datastore (Per-User Isolated)',
      message: modelLoaded ? 'Connected to FastAPI inference service' : 'AI model not connected',
      reason: modelLoaded
        ? 'FastAPI MobileNetV2 service is healthy.'
        : 'FastAPI server is reachable, but the trained .keras model file is not loaded.',
    });
  } catch {
    res.json({
      connected: false,
      configured: true,
      source,
      endpointDisplay: maskEndpoint(url),
      modelName: 'MobileNetV2 (TensorFlow / Keras · 3-Class)',
      classes: ['Normal', 'Osteopenia', 'Osteoporosis'],
      fractureModule: {
        implemented: false,
        status: 'Modular endpoint reserved (/api/analyze/fracture) — Not yet implemented',
      },
      persistenceMode: 'Authenticated Workspace Datastore (Per-User Isolated)',
      message: 'AI model not connected',
      reason: 'FastAPI inference server could not be reached or timed out.',
    });
  }
}

app.get('/api/osteoscan/health', handleModelHealthCheck);
app.get('/api/health/model', handleModelHealthCheck);

// =========================================================================
// PROTECTED USER-ISOLATED WORKSPACE ROUTES
// =========================================================================

app.get('/api/settings', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  const store = readStore();
  const envConfigured = Boolean((process.env.FASTAPI_INFERENCE_URL || '').trim());
  const userCfg = store.userSettings[userId];
  const { url } = getEffectiveFastApiUrl(userId);
  const localStatus = getLocalModelStatus();
  res.json({
    fastApiUrl: userCfg?.fastApiUrl || '',
    envConfigured,
    effectiveSource: envConfigured
      ? 'env'
      : userCfg?.fastApiUrl
        ? 'settings'
        : localStatus.loaded || fs.existsSync(localStatus.modelPath)
          ? 'embedded'
          : 'none',
    updatedAt: userCfg?.updatedAt || null,
  });
  void url;
});

app.post('/api/settings', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  const rawUrl = typeof req.body?.fastApiUrl === 'string' ? req.body.fastApiUrl : '';
  const validation = validateUserSuppliedInferenceUrl(rawUrl);
  if (!validation.valid) {
    res.status(400).json({ ok: false, error: validation.error });
    return;
  }

  const store = readStore();
  const updatedAt = new Date().toISOString();
  store.userSettings[userId] = {
    fastApiUrl: validation.normalized ?? '',
    updatedAt,
  };
  writeStore(store);

  res.json({
    ok: true,
    fastApiUrl: validation.normalized ?? '',
    updatedAt,
  });
});

app.get('/api/patients', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  const store = readStore();
  const patients = store.patients.filter((p) => p.userId === userId);
  res.json({ patients });
});

app.post('/api/patients', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  const patientId = typeof req.body?.patientId === 'string' ? req.body.patientId.trim() : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const ageNum = Number(req.body?.age);
  const gender = req.body?.gender;
  const clinicalNotes = typeof req.body?.clinicalNotes === 'string' ? req.body.clinicalNotes.trim() : '';

  if (!/^[A-Za-z0-9_-]{3,40}$/.test(patientId)) {
    res.status(400).json({
      ok: false,
      error: 'Patient ID must be 3–40 characters using letters, numbers, hyphens, or underscores.',
    });
    return;
  }
  if (name.length < 2 || name.length > 120) {
    res.status(400).json({ ok: false, error: 'Patient full name must be between 2 and 120 characters.' });
    return;
  }
  if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
    res.status(400).json({ ok: false, error: 'Age must be a whole number between 1 and 120.' });
    return;
  }
  if (gender !== 'Female' && gender !== 'Male' && gender !== 'Other') {
    res.status(400).json({ ok: false, error: 'Gender must be Female, Male, or Other.' });
    return;
  }
  if (clinicalNotes.length > 2000) {
    res.status(400).json({ ok: false, error: 'Clinical notes must not exceed 2000 characters.' });
    return;
  }

  const store = readStore();
  const duplicate = store.patients.find(
    (p) => p.userId === userId && p.patientId.toLowerCase() === patientId.toLowerCase()
  );
  if (duplicate) {
    res.status(409).json({ ok: false, error: `Patient ID "${patientId}" is already registered in your workspace.` });
    return;
  }

  const now = new Date().toISOString();
  const newPatient: PatientRecord = {
    userId,
    patientId,
    name,
    age: ageNum,
    gender,
    clinicalNotes,
    createdAt: now,
    updatedAt: now,
  };

  store.patients.unshift(newPatient);
  writeStore(store);
  res.status(201).json({ ok: true, patient: newPatient });
});

app.delete('/api/patients/:patientId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  const patientId = String(req.params.patientId || '').trim();
  const store = readStore();
  const existingIdx = store.patients.findIndex(
    (p) => p.userId === userId && p.patientId === patientId
  );
  if (existingIdx === -1) {
    res.status(404).json({ ok: false, error: 'Patient not found.' });
    return;
  }
  store.patients.splice(existingIdx, 1);
  writeStore(store);
  res.json({ ok: true });
});

app.get('/api/scans', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  const store = readStore();
  const scans = store.scans.filter((s) => s.userId === userId);
  res.json({ scans });
});

app.get('/api/scans/:scanId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  const scanId = String(req.params.scanId || '').trim();
  const store = readStore();
  const scan = store.scans.find((s) => s.userId === userId && s.scanId === scanId);
  if (!scan) {
    res.status(404).json({ ok: false, error: 'Scan record not found.' });
    return;
  }
  res.json({ scan });
});

app.delete('/api/scans/:scanId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  const scanId = String(req.params.scanId || '').trim();
  const store = readStore();
  const idx = store.scans.findIndex((s) => s.userId === userId && s.scanId === scanId);
  if (idx === -1) {
    res.status(404).json({ ok: false, error: 'Scan record not found.' });
    return;
  }
  const [removed] = store.scans.splice(idx, 1);
  if (removed?.storedFilename) {
    const fname = path.basename(removed.storedFilename);
    const resolved = path.resolve(UPLOADS_DIR, fname);
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  }
  writeStore(store);
  res.json({ ok: true });
});

// Authorized Save Workflow: Save validated X-ray + FastAPI prediction to user's workspace
app.post('/api/scans', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  upload.single('file')(req, res, (uploadErr: unknown) => {
    if (uploadErr) {
      const msg = uploadErr instanceof Error ? uploadErr.message : 'File upload error.';
      res.status(400).json({ ok: false, error: msg });
      return;
    }

    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      res.status(400).json({ ok: false, error: 'Spinal X-ray image file is required (JPG, PNG, or WEBP).' });
      return;
    }

    const detectedFormat = detectImageFormat(file.buffer);
    if (!detectedFormat) {
      res.status(400).json({
        ok: false,
        error: 'File content failed header verification. Upload an authentic JPG, PNG, or WEBP radiograph.',
      });
      return;
    }

    const patientId = typeof req.body?.patientId === 'string' ? req.body.patientId.trim() : '';
    const store = readStore();
    const patient = store.patients.find(
      (p) => p.userId === userId && p.patientId === patientId
    );
    if (!patient) {
      res.status(403).json({
        ok: false,
        error: 'Patient ID must be registered in your workspace before saving a scan.',
      });
      return;
    }

    const predictedClass = normalizeBoneClass(req.body?.predictedClass);
    const probNormal = Number(req.body?.probNormal);
    const probOsteopenia = Number(req.body?.probOsteopenia);
    const probOsteoporosis = Number(req.body?.probOsteoporosis);

    if (
      !predictedClass ||
      !Number.isFinite(probNormal) ||
      !Number.isFinite(probOsteopenia) ||
      !Number.isFinite(probOsteoporosis)
    ) {
      res.status(400).json({ ok: false, error: 'Valid 3-class prediction probabilities are required to save.' });
      return;
    }

    const safeExt = detectedFormat === 'PNG' ? 'png' : detectedFormat === 'WEBP' ? 'webp' : 'jpg';
    const storedFilename = `${crypto.randomUUID()}.${safeExt}`;
    const storedPath = path.resolve(UPLOADS_DIR, storedFilename);
    fs.writeFileSync(storedPath, file.buffer);

    const rawHeat = typeof req.body?.gradcamHeatmapDataUrl === 'string' ? req.body.gradcamHeatmapDataUrl.trim() : '';
    const gradcamDataUrl = rawHeat.startsWith('data:image/') ? rawHeat : null;
    const modelName =
      typeof req.body?.modelName === 'string' && req.body.modelName.trim()
        ? req.body.modelName.trim().slice(0, 120)
        : 'MobileNetV2 (TensorFlow / Keras · 3-Class)';
    const latencyRaw = Number(req.body?.inferenceLatencyMs);

    const scan: ScanRecord = {
      userId,
      scanId: `SCAN-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      patientId: patient.patientId,
      patientName: patient.name,
      patientAge: patient.age,
      patientGender: patient.gender,
      clinicalNotes: patient.clinicalNotes,
      scanDate: new Date().toISOString(),
      imageUrl: `/api/uploads/${storedFilename}`,
      storedFilename,
      originalFilename: path.basename(file.originalname || storedFilename).slice(0, 120),
      fileSizeBytes: file.buffer.length,
      imageFormat: detectedFormat,
      preprocessing: {
        targetSize: '224 × 224 px',
        colorSpace: 'RGB (3-channel)',
        normalization: 'tf.keras.applications.mobilenet_v2.preprocess_input ([-1, 1])',
      },
      predictedClass,
      probabilities: {
        Normal: probNormal,
        Osteopenia: probOsteopenia,
        Osteoporosis: probOsteoporosis,
      },
      gradcamHeatmapDataUrl: gradcamDataUrl,
      recordType: 'LIVE_MODEL',
      modelName,
      inferenceLatencyMs: Number.isFinite(latencyRaw) ? latencyRaw : null,
    };

    store.scans.unshift(scan);
    writeStore(store);

    res.status(201).json({ ok: true, scan });
  });
});

// Authenticated + Ownership-Verified + Path-Confined Radiograph Serving
app.get('/api/uploads/:filename', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  const filename = String(req.params.filename || '');
  if (!/^[a-f0-9-]+\.(jpg|jpeg|png|webp)$/i.test(filename)) {
    res.status(400).json({ error: 'Invalid file identifier.' });
    return;
  }

  const store = readStore();
  const ownsFile = store.scans.some(
    (s) => s.userId === userId && s.storedFilename === filename
  );
  if (!ownsFile) {
    res.status(403).json({ error: 'Access denied to this radiograph.' });
    return;
  }

  const resolvedPath = path.resolve(UPLOADS_DIR, filename);
  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Image not found.' });
    return;
  }
  res.sendFile(resolvedPath);
});

// Primary Prediction Proxy Endpoint: POST /api/osteoscan/predict
// Validates JPG/PNG/WEBP (10MB max), forwards to FASTAPI_INFERENCE_URL with field name "file",
// sends x-api-secret and ngrok-skip-browser-warning headers, and returns actual FastAPI JSON
// WITHOUT storing images or predictions unless explicitly saved via authorized workflow.
app.post('/api/osteoscan/predict', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  upload.single('file')(req, res, async (uploadErr: unknown) => {
    if (uploadErr) {
      const msg = uploadErr instanceof Error ? uploadErr.message : 'File upload error.';
      res.status(400).json({ ok: false, connected: false, error: msg });
      return;
    }

    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      res.status(400).json({
        ok: false,
        connected: false,
        error: 'Spinal X-ray image file is required (JPG, PNG, or WEBP up to 10 MB).',
      });
      return;
    }

    const detectedFormat = detectImageFormat(file.buffer);
    if (!detectedFormat) {
      res.status(400).json({
        ok: false,
        connected: false,
        error: 'File content failed header verification. Upload an authentic JPG, PNG, or WEBP image.',
      });
      return;
    }

    const { url: fastApiUrl } = getEffectiveFastApiUrl(userId);
    if (!fastApiUrl) {
      try {
        const localPred = await predictWithOsteoscanModel(file.buffer);
        res.json({
          ok: true,
          connected: true,
          mode: 'LIVE_MODEL',
          predicted_class: localPred.predictedClass,
          probabilities: localPred.probabilities,
          gradcam_heatmap: localPred.gradcamHeatmapDataUrl,
          model_name: localPred.modelName,
          disclaimer: 'Experimental AI research output only; not a medical diagnosis.',
          inferenceLatencyMs: localPred.inferenceLatencyMs,
          imageFormat: detectedFormat,
          fileSizeBytes: file.buffer.length,
        });
      } catch (err) {
        res.status(503).json({
          ok: false,
          connected: false,
          error: 'AI model not connected',
          detail:
            err instanceof Error
              ? err.message
              : 'Unable to run inference with embedded osteoscan_model.keras.',
        });
      }
      return;
    }

    try {
      const mimeType =
        detectedFormat === 'PNG'
          ? 'image/png'
          : detectedFormat === 'WEBP'
            ? 'image/webp'
            : 'image/jpeg';
      const ext = detectedFormat === 'PNG' ? 'png' : detectedFormat === 'WEBP' ? 'webp' : 'jpg';

      const form = new FormData();
      const uint8 = new Uint8Array(file.buffer);
      const blob = new Blob([uint8], { type: mimeType });
      form.append('file', blob, `xray.${ext}`);

      const predictUrl = buildPredictTargetUrl(fastApiUrl);
      const started = Date.now();
      const fastApiResp = await fetch(predictUrl, {
        method: 'POST',
        headers: buildFastApiHeaders(),
        body: form,
        signal: AbortSignal.timeout(30000),
      });
      const latencyMs = Date.now() - started;

      if (!fastApiResp.ok) {
        const errBody = await fastApiResp.text().catch(() => '');
        res.status(503).json({
          ok: false,
          connected: false,
          error: 'AI model not connected',
          detail: `FastAPI inference service returned status ${fastApiResp.status}. ${errBody.slice(0, 200)}`.trim(),
        });
        return;
      }

      const rawResult = (await fastApiResp.json()) as Record<string, unknown>;
      const normalized = normalizeFastApiPrediction(rawResult);
      if (!normalized) {
        res.status(502).json({
          ok: false,
          connected: false,
          error: 'Invalid prediction payload from AI backend',
          detail: 'FastAPI response did not include all three bone condition probabilities (Normal, Osteopenia, Osteoporosis).',
        });
        return;
      }

      res.json({
        ok: true,
        connected: true,
        mode: 'LIVE_MODEL',
        predicted_class: normalized.predictedClass,
        probabilities: normalized.probabilities,
        gradcam_heatmap: normalized.gradcamHeatmapDataUrl,
        model_name: normalized.modelName,
        disclaimer:
          typeof rawResult.disclaimer === 'string' && rawResult.disclaimer.trim()
            ? rawResult.disclaimer.trim()
            : 'Experimental AI research output only; not a medical diagnosis.',
        inferenceLatencyMs: latencyMs,
        imageFormat: detectedFormat,
        fileSizeBytes: file.buffer.length,
        rawPrediction: rawResult,
      });
    } catch {
      res.status(503).json({
        ok: false,
        connected: false,
        error: 'AI model not connected',
        detail:
          'Unable to reach the FastAPI inference service. Verify the backend is running and accessible.',
      });
    }
  });
});

// Main AI Classification Endpoint: POST /api/analyze
app.post('/api/analyze', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.authUser!.userId;
  upload.single('xray')(req, res, async (uploadErr: unknown) => {
    if (uploadErr) {
      const msg = uploadErr instanceof Error ? uploadErr.message : 'File upload error.';
      res.status(400).json({ ok: false, connected: false, error: msg });
      return;
    }

    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      res.status(400).json({
        ok: false,
        connected: false,
        error: 'Spinal X-ray image file is required (JPG, JPEG, or PNG).',
      });
      return;
    }

    const detectedFormat = detectImageFormat(file.buffer);
    if (!detectedFormat) {
      res.status(400).json({
        ok: false,
        connected: false,
        error: 'File content failed header verification. Upload an authentic JPEG or PNG radiograph.',
      });
      return;
    }

    const patientId = typeof req.body?.patientId === 'string' ? req.body.patientId.trim() : '';
    const patientName = typeof req.body?.patientName === 'string' ? req.body.patientName.trim() : '';
    const ageNum = Number(req.body?.age);
    const gender: GenderOption =
      req.body?.gender === 'Male' || req.body?.gender === 'Other' ? req.body.gender : 'Female';
    const clinicalNotes =
      typeof req.body?.clinicalNotes === 'string' ? req.body.clinicalNotes.trim().slice(0, 2000) : '';

    if (!/^[A-Za-z0-9_-]{3,40}$/.test(patientId) || patientName.length < 2) {
      res.status(400).json({
        ok: false,
        connected: false,
        error: 'Valid registered patient metadata (Patient ID and Name) is required.',
      });
      return;
    }

    const storeCheck = readStore();
    const patientExists = storeCheck.patients.some(
      (p) => p.userId === userId && p.patientId === patientId
    );
    if (!patientExists) {
      res.status(403).json({
        ok: false,
        connected: false,
        error: 'Patient ID is not registered in your workspace.',
      });
      return;
    }

    const { url: fastApiUrl } = getEffectiveFastApiUrl(userId);

    try {
      let predictedClass: BoneClass;
      let probabilities: ScanProbabilities;
      let gradcamHeatmapDataUrl: string | null;
      let modelName: string;
      let latencyMs: number;
      const ext = detectedFormat === 'PNG' ? 'png' : detectedFormat === 'WEBP' ? 'webp' : 'jpg';

      if (!fastApiUrl) {
        const localPred = await predictWithOsteoscanModel(file.buffer);
        predictedClass = localPred.predictedClass;
        probabilities = localPred.probabilities;
        gradcamHeatmapDataUrl = localPred.gradcamHeatmapDataUrl;
        modelName = localPred.modelName;
        latencyMs = localPred.inferenceLatencyMs;
      } else {
        const mimeType =
          detectedFormat === 'PNG'
            ? 'image/png'
            : detectedFormat === 'WEBP'
              ? 'image/webp'
              : 'image/jpeg';

        const form = new FormData();
        const uint8 = new Uint8Array(file.buffer);
        const blob = new Blob([uint8], { type: mimeType });
        form.append('file', blob, `xray.${ext}`);
        form.append('patient_id', patientId);
        form.append('preprocessing', 'mobilenet_v2_224x224');

        const started = Date.now();
        const fastApiResp = await fetch(buildPredictTargetUrl(fastApiUrl), {
          method: 'POST',
          headers: buildFastApiHeaders(),
          body: form,
          signal: AbortSignal.timeout(30000),
        });
        latencyMs = Date.now() - started;

        if (!fastApiResp.ok) {
          const errBody = await fastApiResp.text().catch(() => '');
          res.status(503).json({
            ok: false,
            connected: false,
            error: 'AI model not connected',
            detail: `FastAPI inference service returned status ${fastApiResp.status}. ${errBody.slice(0, 200)}`.trim(),
          });
          return;
        }

        const rawResult = (await fastApiResp.json()) as Record<string, unknown>;
        const normalized = normalizeFastApiPrediction(rawResult);

        if (!normalized) {
          res.status(502).json({
            ok: false,
            connected: false,
            error: 'AI model not connected',
            detail: 'FastAPI response did not match the expected 3-class MobileNetV2 probability schema.',
          });
          return;
        }

        predictedClass = normalized.predictedClass;
        probabilities = normalized.probabilities;
        gradcamHeatmapDataUrl = normalized.gradcamHeatmapDataUrl;
        modelName = normalized.modelName;
      }

      const storedFilename = `${crypto.randomUUID()}.${ext}`;
      const storedPath = path.resolve(UPLOADS_DIR, storedFilename);
      fs.writeFileSync(storedPath, file.buffer);

      const scan: ScanRecord = {
        userId,
        scanId: `SCAN-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        patientId,
        patientName,
        patientAge: Number.isInteger(ageNum) && ageNum > 0 ? ageNum : 0,
        patientGender: gender,
        clinicalNotes,
        scanDate: new Date().toISOString(),
        imageUrl: `/api/uploads/${storedFilename}`,
        storedFilename,
        originalFilename: path.basename(file.originalname || storedFilename).slice(0, 120),
        fileSizeBytes: file.buffer.length,
        imageFormat: detectedFormat,
        preprocessing: {
          targetSize: '224 × 224 px',
          colorSpace: 'RGB (3-channel)',
          normalization: 'tf.keras.applications.mobilenet_v2.preprocess_input ([-1, 1])',
        },
        predictedClass,
        probabilities,
        gradcamHeatmapDataUrl,
        recordType: 'LIVE_MODEL',
        modelName,
        inferenceLatencyMs: latencyMs,
      };

      const store = readStore();
      store.scans.unshift(scan);
      writeStore(store);

      res.json({
        ok: true,
        connected: true,
        mode: 'LIVE_MODEL',
        scan,
      });
    } catch {
      res.status(503).json({
        ok: false,
        connected: false,
        error: 'AI model not connected',
        detail:
          'Inference failed or timed out. Verify osteoscan_model.keras or your external FastAPI service.',
      });
    }
  });
});

// Modular Future Extensibility Endpoint
app.post('/api/analyze/fracture', requireAuth, (_req: Request, res: Response) => {
  res.status(501).json({
    ok: false,
    implemented: false,
    module: 'vertebral_fracture_detection',
    error: 'Vertebral fracture detection model is not currently implemented.',
    detail: 'Architecture slot reserved for a separately trained vertebral fracture detection service.',
  });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  res.status(500).json({ ok: false, error: message });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OSTEOSCAN AI server listening on http://0.0.0.0:${PORT}`);
  });

  initOsteoscanModel()
    .then((compiled) => {
      console.log(
        `Auto-loaded ${compiled.modelName} (Keras ${compiled.kerasVersion}, backend=${compiled.backend}, gradcam=${compiled.gradcamLayer})`
      );
    })
    .catch((err) => {
      console.warn(
        'Embedded osteoscan_model.keras did not load at startup:',
        err instanceof Error ? err.message : err
      );
    });
}

startServer();

import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin with projectId only (no-IAM verifyIdToken works on all AI Studio projects)
function getFirebaseProjectId(): string | undefined {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        return parsed.projectId.trim();
      }
    }
  } catch (err) {
    console.warn('[PLANTIFY] Could not read firebase-applet-config.json:', err instanceof Error ? err.message : String(err));
  }
  return process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || undefined;
}

const firebaseProjectId = getFirebaseProjectId();
const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : undefined);

const DEFAULT_ADMIN_EMAIL = 'krish9317620091@gmail.com';

function getAllowedAdminEmails(): Set<string> {
  const allowed = new Set<string>([DEFAULT_ADMIN_EMAIL]);
  const configured = (process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  configured.forEach((email) => allowed.add(email));
  return allowed;
}

interface AuthenticatedRequest extends express.Request {
  authToken?: DecodedIdToken;
}

async function verifyBearerToken(req: express.Request): Promise<DecodedIdToken | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    // Do NOT pass checkRevoked=true (requires IAM permissions unavailable on Starter Tier projects)
    return await getAuth(adminApp).verifyIdToken(token);
  } catch (err) {
    console.warn('[PLANTIFY Auth] Token verification failed:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

async function requireAdmin(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const decoded = await verifyBearerToken(req);
  if (!decoded) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const email = (decoded.email || '').trim().toLowerCase();
  const allowed = getAllowedAdminEmails();
  if (!decoded.email_verified || !email || !allowed.has(email)) {
    return res.status(403).json({ error: 'Access denied. Administrator permissions required.' });
  }
  req.authToken = decoded;
  return next();
}

const ALLOWED_CATEGORIES = new Set(['plants', 'seeds', 'fertilizers', 'medicines', 'pots', 'equipment']);

function isSafeImageUrl(url: string): boolean {
  if (url === '') return true;
  if (url.length > 600000) return false;
  if (url.startsWith('https://')) return true;
  if (url.startsWith('/')) return !url.startsWith('//');
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) return true;
  return false;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '12mb' }));

// Convert body-parser errors (malformed JSON / oversized payload) into valid JSON responses
app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (!err || !req.path.startsWith('/api/')) {
    return next(err);
  }
  const e = err as { type?: string; status?: number; statusCode?: number; message?: string };
  if (e.type === 'entity.too.large' || e.status === 413 || e.statusCode === 413) {
    return res.status(413).json({
      error: 'Image or request payload is too large. Please upload a smaller photograph (under 4 MB).',
      code: 'PAYLOAD_TOO_LARGE',
    });
  }
  if (err instanceof SyntaxError && (e.status === 400 || 'body' in e)) {
    return res.status(400).json({
      error: 'Invalid JSON request body sent to server.',
      code: 'INVALID_JSON_BODY',
    });
  }
  return res.status(500).json({
    error: 'Unexpected server error while processing your request.',
    code: 'SERVER_ERROR',
  });
});

class ApiHttpError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const GEMINI_MODEL = 'gemini-3.5-flash-lite';

function getGeminiClient(): GoogleGenAI {
  const viteEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
  const apiKey =
    viteEnv?.VITE_GEMINI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new ApiHttpError(
      'AI service configuration is missing (GEMINI_API_KEY). Please configure it in Settings > Secrets.',
      503,
      'CONFIG_MISSING'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs = 45000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new ApiHttpError(
              'Request timed out while waiting for the AI service. Please try again.',
              504,
              'TIMEOUT'
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function parseAiJson(raw: string | undefined | null): Record<string, unknown> {
  if (!raw || typeof raw !== 'string' || !raw.trim()) {
    throw new ApiHttpError(
      'The AI service returned an empty response. Please try again.',
      502,
      'EMPTY_AI_RESPONSE'
    );
  }
  let cleaned = raw.trim();
  // Strip optional markdown code fences (```json ... ```)
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(cleaned);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Attempt extracting the first JSON object block if surrounded by prose
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const sliced = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
        if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
          return sliced as Record<string, unknown>;
        }
      } catch {
        // fall through to explicit error
      }
    }
  }
  throw new ApiHttpError(
    'The AI service returned an incomplete response. Please try again.',
    502,
    'INVALID_AI_JSON'
  );
}

function handleApiError(res: express.Response, err: unknown, fallbackMessage: string) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (err instanceof ApiHttpError) {
    console.error(`[PLANTIFY API ${err.status} ${err.code}]`, err.message);
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  const message = err instanceof Error ? err.message : String(err);
  console.error('[PLANTIFY API Error]', message);
  const lower = message.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('unauthenticated')) {
    return res.status(503).json({
      error: 'The plant assistant is temporarily unavailable due to a configuration issue. Please try again later.',
      code: 'CONFIG_INVALID',
    });
  }
  if (lower.includes('not configured') || lower.includes('missing gemini_api_key')) {
    return res.status(503).json({
      error: 'The plant assistant is temporarily unavailable due to a configuration issue. Please try again later.',
      code: 'CONFIG_MISSING',
    });
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return res.status(429).json({
      error: 'Our plant assistant is busy right now. Please wait a moment and try again.',
      code: 'RATE_LIMITED',
    });
  }
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('deadline_exceeded')) {
    return res.status(504).json({
      error: 'The request took too long to respond. Please check your connection and try again.',
      code: 'TIMEOUT',
    });
  }
  if (
    lower.includes('invalid image') ||
    lower.includes('unable to process input image') ||
    lower.includes('unsupported mime') ||
    lower.includes('corrupt')
  ) {
    return res.status(400).json({
      error: 'We could not read that image. Please upload a clear JPEG, PNG, WebP, or GIF photo of your plant.',
      code: 'INVALID_IMAGE',
    });
  }
  if (
    lower.includes('no longer available') ||
    lower.includes('not_found') ||
    lower.includes('unavailable') ||
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('overloaded')
  ) {
    return res.status(503).json({
      error: 'Our plant assistant is temporarily unavailable. Please try again in a moment.',
      code: 'SERVICE_UNAVAILABLE',
    });
  }
  return res.status(500).json({
    error: fallbackMessage || 'Sorry, our plant assistant ran into an unexpected problem. Please try again.',
    code: 'AI_ERROR',
  });
}

interface CatalogSummaryItem {
  id: string;
  name: string;
  category: string;
  subCategory: string;
  price: number;
  inStock?: boolean;
  tags?: string[];
  scientificName?: string;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB decoded

function detectImageMimeFromBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  // GIF: 47 49 46 38
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif';
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function validateAndParseImage(
  base64OrDataUrl: string,
  declaredMime?: string
): { data: string; mimeType: string } {
  const trimmed = base64OrDataUrl.trim();
  let mimeRaw = (declaredMime || '').trim().toLowerCase();
  let base64Part = trimmed;

  const dataUrlMatch = /^data:([^;,]+)(?:;[^,]*)?;base64,([\s\S]*)$/i.exec(trimmed);
  if (dataUrlMatch) {
    mimeRaw = (dataUrlMatch[1] || mimeRaw).trim().toLowerCase();
    base64Part = dataUrlMatch[2] || '';
  } else if (trimmed.startsWith('data:')) {
    throw new ApiHttpError(
      'Invalid image format. Please upload a clear JPEG, PNG, WebP, or GIF photograph.',
      400,
      'INVALID_IMAGE'
    );
  }

  if (mimeRaw === 'image/jpg') mimeRaw = 'image/jpeg';
  const cleanB64 = base64Part.replace(/\s+/g, '');

  if (cleanB64.length < 32 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanB64) || cleanB64.length % 4 === 1) {
    throw new ApiHttpError(
      'Invalid image data. Please select or capture a valid plant photograph.',
      400,
      'INVALID_IMAGE'
    );
  }

  const estimatedBytes = Math.floor((cleanB64.length * 3) / 4);
  if (estimatedBytes > MAX_IMAGE_BYTES) {
    throw new ApiHttpError(
      'Image is too large. Please upload a photograph smaller than 4 MB.',
      413,
      'IMAGE_TOO_LARGE'
    );
  }

  const headerBuf = Buffer.from(cleanB64.slice(0, 32), 'base64');
  const detectedMime = detectImageMimeFromBytes(headerBuf);
  if (!detectedMime) {
    throw new ApiHttpError(
      'Invalid image format. Please upload a clear JPEG, PNG, WebP, or GIF photograph.',
      400,
      'INVALID_IMAGE'
    );
  }

  const finalMime = ALLOWED_IMAGE_MIMES.has(mimeRaw) ? detectedMime : detectedMime;
  return { mimeType: finalMime, data: cleanB64 };
}

// Health Check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'plantify' });
});

// Admin Authorization Status Check (verifies Firebase ID token server-side)
app.get('/api/admin/status', async (req, res) => {
  const decoded = await verifyBearerToken(req);
  if (!decoded) {
    return res.status(401).json({ isAdmin: false, error: 'Authentication required.' });
  }
  const email = (decoded.email || '').trim().toLowerCase();
  const isAdmin = Boolean(decoded.email_verified && email && getAllowedAdminEmails().has(email));
  return res.json({
    isAdmin,
    uid: decoded.uid,
    email: decoded.email || null,
    emailVerified: Boolean(decoded.email_verified),
  });
});

// Protected Admin Endpoint: Validate & sanitize product mutations before Firestore commit
app.post('/api/admin/validate-product', requireAdmin, (req: AuthenticatedRequest, res) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const action = body.action === 'delete' || body.action === 'reset' ? body.action : 'save';
    const rawId = typeof body.id === 'string' ? sanitizeId(body.id) : '';
    if (!rawId || rawId.length < 2) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }

    if (action === 'delete' || action === 'reset') {
      return res.json({
        valid: true,
        action,
        id: rawId,
        verifiedBy: req.authToken?.email || null,
      });
    }

    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 140) : '';
    const brand = typeof body.brand === 'string' ? body.brand.trim().slice(0, 80) : 'Plantify Nursery';
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const subCategory = typeof body.subCategory === 'string' ? body.subCategory.trim().slice(0, 80) : 'General';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 2000) : '';
    const price = Number(body.price);
    const originalPrice = Number(body.originalPrice ?? price);
    const stockCount = Math.round(Number(body.stockCount ?? 0));
    const inStock = Boolean(body.inStock) && stockCount >= 0;
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
    const visualKey = typeof body.visualKey === 'string' ? body.visualKey.trim().slice(0, 60) : 'monstera';
    const isLivePlant = Boolean(body.isLivePlant);
    const deliveryDays = Math.max(1, Math.min(30, Math.round(Number(body.deliveryDays ?? 4))));
    const tags = Array.isArray(body.tags)
      ? body.tags.map((t) => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 15)
      : [];
    const sections = Array.isArray(body.sections)
      ? body.sections.map((s) => String(s).trim().slice(0, 40)).filter(Boolean).slice(0, 10)
      : ['recommended'];

    if (name.length < 2) {
      return res.status(400).json({ error: 'Product name must be at least 2 characters.' });
    }
    if (!ALLOWED_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Please select a valid product category.' });
    }
    if (!Number.isFinite(price) || price < 1 || price > 1000000) {
      return res.status(400).json({ error: 'Price must be a valid amount between ₹1 and ₹10,00,000.' });
    }
    if (!Number.isFinite(originalPrice) || originalPrice < 0 || originalPrice > 1000000) {
      return res.status(400).json({ error: 'Original price must be a valid amount.' });
    }
    if (!Number.isFinite(stockCount) || stockCount < 0 || stockCount > 100000) {
      return res.status(400).json({ error: 'Stock count must be between 0 and 100,000.' });
    }
    if (!isSafeImageUrl(imageUrl)) {
      return res.status(400).json({ error: 'Image must be an https:// URL, local asset path, or compressed JPEG/PNG/WebP under 450 KB.' });
    }

    let plantInfo: Record<string, unknown> | undefined;
    if (body.plantInfo && typeof body.plantInfo === 'object') {
      const pi = body.plantInfo as Record<string, unknown>;
      plantInfo = {
        commonName: String(pi.commonName || name).trim().slice(0, 100),
        scientificName: String(pi.scientificName || '').trim().slice(0, 120),
        sunlight: String(pi.sunlight || 'Bright indirect light').trim().slice(0, 120),
        watering: String(pi.watering || 'When topsoil feels dry').trim().slice(0, 120),
        soil: String(pi.soil || 'Well-draining potting mix').trim().slice(0, 120),
        temperature: String(pi.temperature || '18°C – 30°C').trim().slice(0, 80),
        height: String(pi.height || '25 – 40 cm').trim().slice(0, 80),
        difficulty: ['Easy', 'Moderate', 'Expert'].includes(String(pi.difficulty)) ? String(pi.difficulty) : 'Easy',
        suitability: ['Indoor', 'Outdoor', 'Indoor & Outdoor'].includes(String(pi.suitability))
          ? String(pi.suitability)
          : 'Indoor',
        careInstructions: String(pi.careInstructions || '').trim().slice(0, 800),
        airPurifying: Boolean(pi.airPurifying),
        petFriendly: Boolean(pi.petFriendly),
      };
    }

    return res.json({
      valid: true,
      verifiedBy: req.authToken?.email || null,
      sanitized: {
        id: rawId,
        name,
        brand: brand || 'Plantify Nursery',
        category,
        subCategory: subCategory || 'General',
        description: description || `${name} curated by Plantify.`,
        price: Math.round(price),
        originalPrice: Math.max(Math.round(price), Math.round(originalPrice)),
        stockCount,
        inStock: inStock && stockCount > 0,
        imageUrl,
        visualKey: visualKey || 'monstera',
        isLivePlant,
        deliveryDays,
        tags,
        sections,
        ...(plantInfo ? { plantInfo } : {}),
      },
    });
  } catch (err) {
    return handleApiError(res, err, 'Unable to validate product update.');
  }
});

// 1. AI Plant Doctor Diagnosis
app.post('/api/ai/plant-doctor', async (req, res) => {
  try {
    const { imageBase64, mimeType, question, catalog } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      question?: string;
      catalog?: CatalogSummaryItem[];
    };

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'Please provide a clear plant photograph.' });
    }

    const parsed = validateAndParseImage(imageBase64, mimeType);
    const finalMime = parsed.mimeType;
    const validIds = new Set((catalog || []).map((c) => c.id));
    const catalogSnippet = (catalog || [])
      .slice(0, 40)
      .map((c) => `${c.id}: ${c.name} (${c.category}/${c.subCategory}, ₹${c.price})`)
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await withTimeout(
      ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are Plantify AI Plant Doctor, a careful, honest botanical diagnostician. Analyze the uploaded photograph thoroughly. If the image is blurry, dark, too far away, obstructed, or does not clearly show a plant/leaf/stem/soil, set isClear to false and politely request a clearer photo without inventing a diagnosis. Never state an uncertain disease as 100% confirmed — use measured language ("Possible...", "Consistent with...") and calibrate confidenceScore honestly. Recommend matching product IDs ONLY from the provided Plantify catalog list.',
      input: [
        {
          type: 'image',
          mime_type: finalMime,
          data: parsed.data,
        },
        {
          type: 'text',
          text: `Diagnose this plant photograph.${question ? ` User note: ${question}` : ''}\n\nAvailable Plantify catalog items (use ONLY exact IDs for matchedProductIds):\n${catalogSnippet}`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isClear: { type: 'boolean' },
            clarityNote: { type: 'string' },
            identifiedPlant: { type: 'string' },
            scientificName: { type: 'string' },
            isHealthy: { type: 'boolean' },
            possibleDisease: { type: 'string' },
            confidenceScore: { type: 'number' },
            symptoms: { type: 'array', items: { type: 'string' } },
            possibleCauses: { type: 'array', items: { type: 'string' } },
            treatment: { type: 'array', items: { type: 'string' } },
            prevention: { type: 'array', items: { type: 'string' } },
            matchedProductIds: { type: 'array', items: { type: 'string' } },
            disclaimer: { type: 'string' },
          },
          required: [
            'isClear',
            'clarityNote',
            'identifiedPlant',
            'scientificName',
            'isHealthy',
            'possibleDisease',
            'confidenceScore',
            'symptoms',
            'possibleCauses',
            'treatment',
            'prevention',
            'matchedProductIds',
            'disclaimer',
          ],
        },
      },
      store: false,
      }),
      45000
    );

    const result = parseAiJson(interaction.output_text);
    const rawScore = Number(result.confidenceScore) || 0;
    const scaledScore = rawScore > 0 && rawScore <= 1 ? rawScore * 100 : rawScore;
    result.confidenceScore = Math.max(0, Math.min(100, Math.round(scaledScore)));
    result.matchedProductIds = Array.isArray(result.matchedProductIds)
      ? result.matchedProductIds.filter((id: string) => validIds.has(id)).slice(0, 6)
      : [];

    if (!result.disclaimer) {
      result.disclaimer =
        'AI results are preliminary guidance based on visual cues. Serious or spreading plant-health issues may require confirmation from a local horticulturist or agricultural extension expert.';
    }

    return res.json(result);
  } catch (err) {
    return handleApiError(res, err, 'Unable to analyze the plant photograph right now.');
  }
});

// 2. Smart Conversational AI Search
app.post('/api/ai/smart-search', async (req, res) => {
  try {
    const { query: userQuery, catalog } = req.body as {
      query?: string;
      catalog?: CatalogSummaryItem[];
    };

    if (!userQuery || typeof userQuery !== 'string' || userQuery.trim().length < 2) {
      return res.status(400).json({ error: 'Please enter a search query or question.' });
    }

    const validIds = new Set((catalog || []).map((c) => c.id));
    const catalogSnippet = (catalog || [])
      .map(
        (c) =>
          `${c.id} | ${c.name} | ${c.category}/${c.subCategory} | ₹${c.price} | tags:${(c.tags || []).join(',')}`
      )
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await withTimeout(
      ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are the Plantify Smart Search engine. Distinguish clearly whether the user prompt is a "shopping" request (finding products to buy), a "gardening_advice" question (care, sunlight, pests, watering), or "hybrid" (both). Match relevant product IDs strictly from the supplied catalog (respecting price limits like "under ₹500" carefully!). Keep assistantMessage friendly, practical, concise (2-4 sentences).',
      input: `User query: "${userQuery.trim()}"\n\nPlantify Catalog:\n${catalogSnippet}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            intent: { type: 'string', enum: ['shopping', 'gardening_advice', 'hybrid'] },
            assistantMessage: { type: 'string' },
            gardeningTip: { type: 'string' },
            matchedProductIds: { type: 'array', items: { type: 'string' } },
            suggestedCategory: { type: 'string' },
            maxPriceDetected: { type: 'number' },
            suggestedFollowUps: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'intent',
            'assistantMessage',
            'gardeningTip',
            'matchedProductIds',
            'suggestedCategory',
            'maxPriceDetected',
            'suggestedFollowUps',
          ],
        },
      },
      store: false,
      }),
      35000
    );

    const result = parseAiJson(interaction.output_text);
    result.matchedProductIds = Array.isArray(result.matchedProductIds)
      ? result.matchedProductIds.filter((id: string) => validIds.has(id)).slice(0, 12)
      : [];
    result.suggestedFollowUps = Array.isArray(result.suggestedFollowUps)
      ? result.suggestedFollowUps.slice(0, 4)
      : [];

    return res.json(result);
  } catch (err) {
    return handleApiError(res, err, 'AI search could not complete this request.');
  }
});

// 3. Camera Visual Search
app.post('/api/ai/camera-search', async (req, res) => {
  try {
    const { imageBase64, mimeType, catalog } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      catalog?: CatalogSummaryItem[];
    };

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'Please upload or capture an image.' });
    }

    const parsed = validateAndParseImage(imageBase64, mimeType);
    const finalMime = parsed.mimeType;
    const validIds = new Set((catalog || []).map((c) => c.id));
    const catalogSnippet = (catalog || [])
      .map((c) => `${c.id} | ${c.name} | ${c.category}/${c.subCategory} | ₹${c.price}`)
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await withTimeout(
      ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are Plantify Visual Search. Identify the plant, pot, seed packet, or gardening tool shown in the photograph and return closely matching product IDs from the Plantify catalog ONLY.',
      input: [
        { type: 'image', mime_type: finalMime, data: parsed.data },
        {
          type: 'text',
          text: `Identify what is in this photo and match similar items from the catalog:\n${catalogSnippet}`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            identifiedItem: { type: 'string' },
            confidenceScore: { type: 'number' },
            summary: { type: 'string' },
            matchedProductIds: { type: 'array', items: { type: 'string' } },
          },
          required: ['identifiedItem', 'confidenceScore', 'summary', 'matchedProductIds'],
        },
      },
      store: false,
      }),
      45000
    );

    const result = parseAiJson(interaction.output_text);
    result.matchedProductIds = Array.isArray(result.matchedProductIds)
      ? result.matchedProductIds.filter((id: string) => validIds.has(id)).slice(0, 10)
      : [];
    return res.json(result);
  } catch (err) {
    return handleApiError(res, err, 'Camera search could not analyze this image.');
  }
});

// 4. Personalized Plant Care Advice
app.post('/api/ai/care-advice', async (req, res) => {
  try {
    const { nickname, species, location, wateringIntervalDays, notes } = req.body as {
      nickname?: string;
      species?: string;
      location?: string;
      wateringIntervalDays?: number;
      notes?: string;
    };

    if (!species) {
      return res.status(400).json({ error: 'Plant species is required.' });
    }

    const ai = getGeminiClient();
    const interaction = await withTimeout(
      ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are a friendly botanist providing concise, practical care instructions for a home plant owner. Give specific watering, light, soil/fertilizer, and seasonal tips.',
      input: `Plant: ${nickname || species} (${species})\nSpot: ${location || 'Indoor'}\nCurrent watering schedule: every ${wateringIntervalDays || 7} days\nOwner notes: ${notes || 'None'}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            wateringTip: { type: 'string' },
            lightTip: { type: 'string' },
            fertilizerTip: { type: 'string' },
            watchOutFor: { type: 'string' },
            recommendedWateringDays: { type: 'integer' },
          },
          required: ['summary', 'wateringTip', 'lightTip', 'fertilizerTip', 'watchOutFor', 'recommendedWateringDays'],
        },
      },
      store: false,
      }),
      35000
    );

    return res.json(parseAiJson(interaction.output_text));
  } catch (err) {
    return handleApiError(res, err, 'Unable to generate personalized care advice right now.');
  }
});

// 5. Conversational AI Plant Assistant (Multi-turn Text + Photo + Follow-Up Context)
interface ChatTurnInput {
  role: 'user' | 'assistant';
  text: string;
  imageBase64?: string;
  mimeType?: string;
}

app.post('/api/ai/chat', async (req, res) => {
  try {
    const { messages, catalog } = req.body as {
      messages?: ChatTurnInput[];
      catalog?: CatalogSummaryItem[];
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Please enter a message or upload a plant photo.' });
    }

    const sanitizedTurns = messages
      .filter(
        (m) =>
          m &&
          (m.role === 'user' || m.role === 'assistant') &&
          (typeof m.text === 'string' || typeof m.imageBase64 === 'string')
      )
      .slice(-14)
      .map((m) => ({
        role: m.role,
        text: typeof m.text === 'string' ? m.text.trim().slice(0, 1500) : '',
        imageBase64:
          m.role === 'user' && typeof m.imageBase64 === 'string' && m.imageBase64.length > 20
            ? m.imageBase64
            : undefined,
        mimeType: typeof m.mimeType === 'string' ? m.mimeType : undefined,
      }));

    if (sanitizedTurns.length === 0) {
      return res.status(400).json({ error: 'Please enter a message or attach a photo.' });
    }

    // Attach up to the 3 most recent user-uploaded photographs so follow-up questions keep visual context
    const imageTurnIndices: number[] = [];
    for (let i = sanitizedTurns.length - 1; i >= 0 && imageTurnIndices.length < 3; i--) {
      if (sanitizedTurns[i].imageBase64) {
        imageTurnIndices.unshift(i);
      }
    }
    const attachedImageMap = new Map<number, number>();
    const contentBlocks: Array<
      { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
    > = [];

    for (let orderIdx = 0; orderIdx < imageTurnIndices.length; orderIdx++) {
      const turnIdx = imageTurnIndices[orderIdx];
      const turn = sanitizedTurns[turnIdx];
      if (!turn.imageBase64) continue;
      const parsed = validateAndParseImage(turn.imageBase64, turn.mimeType);
      const imageNum = orderIdx + 1;
      attachedImageMap.set(turnIdx, imageNum);
      contentBlocks.push({
        type: 'text',
        text: `[Attached Photo #${imageNum} from earlier in this conversation]`,
      });
      contentBlocks.push({
        type: 'image',
        mime_type: parsed.mimeType,
        data: parsed.data,
      });
    }

    const transcript = sanitizedTurns
      .map((t, idx) => {
        const speaker = t.role === 'user' ? 'User' : 'Plantify AI';
        const imgTag = attachedImageMap.has(idx)
          ? ` [with Attached Photo #${attachedImageMap.get(idx)}]`
          : t.imageBase64
          ? ' [with an earlier photo]'
          : '';
        return `${speaker}${imgTag}: ${t.text || '(Shared a plant photo for identification and advice)'}`;
      })
      .join('\n\n');

    const validIds = new Set((catalog || []).map((c) => c.id));
    const catalogSnippet = (catalog || [])
      .slice(0, 45)
      .map(
        (c) =>
          `${c.id} | ${c.name} | ${c.category}/${c.subCategory} | ₹${c.price} | ${
            c.inStock === false ? 'Out of stock' : 'In stock'
          }`
      )
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await withTimeout(
      ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are Plantify AI, a warm, knowledgeable conversational botanist and plant-care assistant. Answer ANY plant-related question accurately and naturally: watering, sunlight, soil mixes, fertilizers, repotting, pruning, pests, diseases, indoor/outdoor care, propagation, seasonal adjustments, and plant identification. When photographs are attached in the conversation, carefully analyze them and remember them across follow-up questions (even when the user asks "should I move it to shade?" or "how often should I water that plant?"). If a photo is blurry, dark, or does not clearly show a plant, set isUnclearImage to true and kindly ask for a clearer photo without fabricating a diagnosis. Keep replies well-structured, concise, friendly, and easy to read (short paragraphs or plain bullet lines with "- "). Do NOT invent medical/toxicology certainties; include a gentle caution for severe issues or pet toxicity. Recommend matching Plantify product IDs ONLY from the provided live catalog when genuinely helpful (prefer in-stock items; respect exact prices shown).',
      input: [
        ...contentBlocks,
        {
          type: 'text',
          text: `Conversation history:\n${transcript}\n\nRespond to the latest User message using full context from the conversation and any attached photographs.\n\nCurrent live Plantify catalog (use ONLY exact IDs for matchedProductIds):\n${catalogSnippet}`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string' },
            identifiedPlant: { type: 'string' },
            isUnclearImage: { type: 'boolean' },
            matchedProductIds: { type: 'array', items: { type: 'string' } },
            suggestedFollowUps: { type: 'array', items: { type: 'string' } },
          },
          required: ['reply', 'isUnclearImage', 'matchedProductIds', 'suggestedFollowUps'],
        },
      },
      store: false,
      }),
      45000
    );

    const result = parseAiJson(interaction.output_text);
    const reply = typeof result.reply === 'string' ? result.reply.trim() : '';
    if (!reply) {
      throw new ApiHttpError(
        'The AI assistant returned an empty answer. Please try again.',
        502,
        'EMPTY_AI_REPLY'
      );
    }
    const matchedProductIds = Array.isArray(result.matchedProductIds)
      ? result.matchedProductIds.filter((id: string) => validIds.has(id)).slice(0, 4)
      : [];
    const suggestedFollowUps = Array.isArray(result.suggestedFollowUps)
      ? result.suggestedFollowUps
          .map((q: unknown) => String(q).trim())
          .filter(Boolean)
          .slice(0, 3)
      : [];

    return res.json({
      reply,
      identifiedPlant:
        typeof result.identifiedPlant === 'string' && result.identifiedPlant.trim()
          ? result.identifiedPlant.trim()
          : undefined,
      isUnclearImage: Boolean(result.isUnclearImage),
      matchedProductIds,
      suggestedFollowUps,
    });
  } catch (err) {
    return handleApiError(res, err, 'Unable to reach Plantify AI right now. Please try again in a moment.');
  }
});

// Always return valid JSON for unknown /api/* routes (never empty 404 or SPA HTML)
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
});

// Final Express error safety net for /api/* routes
app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (!req.path.startsWith('/api/')) {
    return next(err);
  }
  return handleApiError(res, err, 'Unexpected server error. Please try again.');
});

// Start Vite dev server or serve static production build
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PLANTIFY server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PLANTIFY server:', err);
  process.exit(1);
});

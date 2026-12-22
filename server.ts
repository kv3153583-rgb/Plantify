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

function getAllowedAdminEmails(): Set<string> {
  const configured = (process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (configured.length > 0) {
    return new Set(configured);
  }
  // Default authorized owner email provisioned in this workspace
  return new Set(['krish9317620091@gmail.com']);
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

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function handleApiError(res: express.Response, err: unknown, fallbackMessage: string) {
  const message = err instanceof Error ? err.message : String(err);
  console.error('[PLANTIFY API Error]', message);
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('not configured')) {
    return res.status(503).json({
      error: 'AI service key needs attention. Please check GEMINI_API_KEY in Settings > Secrets.',
    });
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return res.status(429).json({
      error: 'AI usage limit reached temporarily. Please try again shortly.',
    });
  }
  return res.status(500).json({ error: fallbackMessage || message });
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

function stripDataUrlPrefix(base64OrDataUrl: string): { data: string; mimeType: string } {
  const match = /^data:([^;]+);base64,(.*)$/s.exec(base64OrDataUrl);
  if (match) {
    return { mimeType: match[1] || 'image/jpeg', data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: base64OrDataUrl };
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

    const parsed = stripDataUrlPrefix(imageBase64);
    const finalMime = mimeType || parsed.mimeType;
    const validIds = new Set((catalog || []).map((c) => c.id));
    const catalogSnippet = (catalog || [])
      .slice(0, 40)
      .map((c) => `${c.id}: ${c.name} (${c.category}/${c.subCategory}, ₹${c.price})`)
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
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
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      throw new Error('Empty response received from AI Plant Doctor.');
    }

    const result = JSON.parse(raw);
    result.confidenceScore = Math.max(0, Math.min(100, Math.round(Number(result.confidenceScore) || 0)));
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
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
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
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      throw new Error('Empty response received from AI Search.');
    }

    const result = JSON.parse(raw);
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

    const parsed = stripDataUrlPrefix(imageBase64);
    const finalMime = mimeType || parsed.mimeType;
    const validIds = new Set((catalog || []).map((c) => c.id));
    const catalogSnippet = (catalog || [])
      .map((c) => `${c.id} | ${c.name} | ${c.category}/${c.subCategory} | ₹${c.price}`)
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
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
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Empty visual search response.');
    const result = JSON.parse(raw);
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
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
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
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Empty care advice response.');
    return res.json(JSON.parse(raw));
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

    imageTurnIndices.forEach((turnIdx, orderIdx) => {
      const turn = sanitizedTurns[turnIdx];
      if (!turn.imageBase64) return;
      const parsed = stripDataUrlPrefix(turn.imageBase64);
      const imageNum = orderIdx + 1;
      attachedImageMap.set(turnIdx, imageNum);
      contentBlocks.push({
        type: 'text',
        text: `[Attached Photo #${imageNum} from earlier in this conversation]`,
      });
      contentBlocks.push({
        type: 'image',
        mime_type: turn.mimeType || parsed.mimeType,
        data: parsed.data,
      });
    });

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
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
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
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      throw new Error('Empty response received from Plantify AI.');
    }

    const result = JSON.parse(raw);
    const reply = typeof result.reply === 'string' && result.reply.trim()
      ? result.reply.trim()
      : 'Could you share a little more detail about your plant or upload a clearer photo?';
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

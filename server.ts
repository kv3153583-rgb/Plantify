import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

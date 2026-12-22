import { GoogleGenAI } from '@google/genai';
import type { PlantDiagnosis } from '../types';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

export interface CatalogSummaryItem {
  id: string;
  name: string;
  category: string;
  subCategory: string;
  price: number;
  inStock?: boolean;
}

export interface ChatTurnPayload {
  role: 'user' | 'assistant';
  text: string;
  imageBase64?: string;
  mimeType?: string;
}

export interface PlantChatResult {
  reply: string;
  identifiedPlant?: string;
  isUnclearImage: boolean;
  matchedProductIds: string[];
  suggestedFollowUps: string[];
}

export interface FetchJsonError extends Error {
  status?: number;
  code?: string;
}

function makeError(message: string, status?: number, code?: string): FetchJsonError {
  const err = new Error(message) as FetchJsonError;
  err.status = status;
  err.code = code;
  return err;
}

function toUserFriendlyAiError(err: unknown, fallback = 'Sorry, our plant assistant ran into an unexpected problem. Please try again.'): string {
  const raw = ((err as { message?: string })?.message || String(err || '')).trim();
  if (!raw) return fallback;
  const lower = raw.toLowerCase();

  // Pass through friendly client-side validation messages that contain no JSON/model IDs
  const looksTechnical =
    /[{}]/.test(raw) ||
    /models\/gemini|gemini-\d|http\s+\d{3}|status\s*\d{3}|syntaxerror|typeerror|referenceerror|err_/i.test(raw) ||
    /^\d{3}\s+/.test(raw);

  if (
    lower.includes('missing gemini api key') ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated') ||
    lower.includes('config_missing') ||
    lower.includes('config_invalid')
  ) {
    return 'The plant assistant is temporarily unavailable due to a configuration issue. Please try again later.';
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota') || lower.includes('rate limit')) {
    return 'Our plant assistant is busy right now. Please wait a moment and try again.';
  }
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('deadline_exceeded') || lower.includes('abort')) {
    return 'The request took too long to respond. Please check your connection and try again.';
  }
  if (lower.includes('too large') || lower.includes('413') || lower.includes('payload_too_large')) {
    return 'That photo is too large. Please upload a smaller image (under 4 MB).';
  }
  if (
    lower.includes('invalid image') ||
    lower.includes('unsupported image') ||
    lower.includes('unsupported mime') ||
    lower.includes('unable to process input image') ||
    lower.includes('corrupt')
  ) {
    return 'We could not read that image. Please upload a clear JPEG, PNG, WebP, or GIF photo of your plant.';
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('load failed')) {
    return 'Unable to reach our plant assistant. Please check your internet connection and try again.';
  }
  if (lower.includes('empty response') || lower.includes('empty answer') || lower.includes('invalid json') || lower.includes('incomplete')) {
    return 'The plant assistant returned an incomplete answer. Please try again.';
  }
  if (
    lower.includes('no longer available') ||
    lower.includes('not_found') ||
    lower.includes('not found') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('503') ||
    lower.includes('502')
  ) {
    return 'Our plant assistant is temporarily unavailable. Please try again in a moment.';
  }
  if (looksTechnical) {
    return fallback;
  }
  return raw;
}

function getGeminiClient(): GoogleGenAI {
  const procEnv =
    typeof globalThis !== 'undefined'
      ? (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
      : undefined;
  const apiKey = (import.meta.env.VITE_GEMINI_API_KEY || procEnv?.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('The plant assistant is temporarily unavailable due to a configuration issue. Please try again later.');
  }
  return new GoogleGenAI({ apiKey });
}

function parseAiJson(raw: string | undefined | null): Record<string, unknown> {
  if (!raw || typeof raw !== 'string' || !raw.trim()) {
    throw new Error('The AI service returned an empty response.');
  }
  let cleaned = raw.trim();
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
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const sliced = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
        return sliced as Record<string, unknown>;
      }
    }
  }
  throw new Error('The plant assistant returned an incomplete answer. Please try again.');
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function parseDataUrlImage(
  base64OrDataUrl: string,
  declaredMime?: string
): { data: string; mimeType: string } {
  const trimmed = base64OrDataUrl.trim();
  let mimeRaw = (declaredMime || 'image/jpeg').trim().toLowerCase();
  let base64Part = trimmed;

  const dataUrlMatch = /^data:([^;,]+)(?:;[^,]*)?;base64,([\s\S]*)$/i.exec(trimmed);
  if (dataUrlMatch) {
    mimeRaw = (dataUrlMatch[1] || mimeRaw).trim().toLowerCase();
    base64Part = dataUrlMatch[2] || '';
  } else if (trimmed.startsWith('data:')) {
    throw new Error('Invalid image format. Please upload a clear JPEG, PNG, WebP, or GIF photograph.');
  }

  if (mimeRaw === 'image/jpg') mimeRaw = 'image/jpeg';
  if (!ALLOWED_IMAGE_MIMES.has(mimeRaw)) {
    throw new Error(`Unsupported image format: ${mimeRaw}. Please use JPEG, PNG, WebP, or GIF.`);
  }

  const cleanB64 = base64Part.replace(/\s+/g, '');
  if (cleanB64.length < 32 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanB64) || cleanB64.length % 4 === 1) {
    throw new Error('Invalid image data. Please select or capture a valid plant photograph.');
  }

  const estimatedBytes = Math.floor((cleanB64.length * 3) / 4);
  if (estimatedBytes > MAX_IMAGE_BYTES) {
    throw new Error('Image is too large. Please upload a photograph smaller than 4 MB.');
  }

  return { mimeType: mimeRaw, data: cleanB64 };
}

/**
 * Direct client-side conversational plant AI using @google/genai.
 * Throws raw err.message on failure without masking errors.
 */
export async function sendPlantChat(
  messages: ChatTurnPayload[],
  catalog: CatalogSummaryItem[]
): Promise<PlantChatResult> {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error('Please enter a message or upload a plant photo.');
  }

  try {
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
      throw new Error('Please enter a message or attach a photo.');
    }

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
      const parsed = parseDataUrlImage(turn.imageBase64, turn.mimeType);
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

    const validIds = new Set(catalog.map((c) => c.id));
    const catalogSnippet = catalog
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
    });

    const result = parseAiJson(interaction.output_text);
    const reply = typeof result.reply === 'string' ? result.reply.trim() : '';
    if (!reply) {
      throw new Error('The AI assistant returned an empty answer.');
    }

    return {
      reply,
      identifiedPlant: typeof result.identifiedPlant === 'string' ? result.identifiedPlant : undefined,
      isUnclearImage: Boolean(result.isUnclearImage),
      matchedProductIds: Array.isArray(result.matchedProductIds)
        ? result.matchedProductIds.filter((id): id is string => typeof id === 'string' && validIds.has(id)).slice(0, 6)
        : [],
      suggestedFollowUps: Array.isArray(result.suggestedFollowUps)
        ? result.suggestedFollowUps.filter((s): s is string => typeof s === 'string').slice(0, 4)
        : [],
    };
  } catch (err) {
    throw new Error(toUserFriendlyAiError(err));
  }
}

/**
 * Direct client-side plant photo diagnosis using @google/genai.
 * Throws raw err.message on failure without masking errors.
 */
export async function diagnosePlantImage(params: {
  imageBase64: string;
  mimeType: string;
  question: string;
  catalog: CatalogSummaryItem[];
}): Promise<PlantDiagnosis> {
  try {
    const parsed = parseDataUrlImage(params.imageBase64, params.mimeType);
    const validIds = new Set(params.catalog.map((c) => c.id));
    const catalogSnippet = params.catalog
      .slice(0, 40)
      .map((c) => `${c.id}: ${c.name} (${c.category}/${c.subCategory}, ₹${c.price})`)
      .join('\n');

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are Plantify AI Plant Doctor, a careful, honest botanical diagnostician. Analyze the uploaded photograph thoroughly. If the image is blurry, dark, too far away, obstructed, or does not clearly show a plant/leaf/stem/soil, set isClear to false and politely request a clearer photo without inventing a diagnosis. Never state an uncertain disease as 100% confirmed — use measured language ("Possible...", "Consistent with...") and calibrate confidenceScore honestly as an integer between 0 and 100. Recommend matching product IDs ONLY from the provided Plantify catalog list.',
      input: [
        {
          type: 'image',
          mime_type: parsed.mimeType,
          data: parsed.data,
        },
        {
          type: 'text',
          text: `Diagnose this plant photograph.${params.question ? ` User note: ${params.question}` : ''}\n\nAvailable Plantify catalog items (use ONLY exact IDs for matchedProductIds):\n${catalogSnippet}`,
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

    const raw = parseAiJson(interaction.output_text);
    const rawScore = Number(raw.confidenceScore) || 0;
    const scaledScore = rawScore > 0 && rawScore <= 1 ? rawScore * 100 : rawScore;

    return {
      isClear: Boolean(raw.isClear),
      clarityNote: typeof raw.clarityNote === 'string' ? raw.clarityNote : undefined,
      identifiedPlant: typeof raw.identifiedPlant === 'string' ? raw.identifiedPlant : 'Unknown plant',
      scientificName: typeof raw.scientificName === 'string' ? raw.scientificName : '',
      isHealthy: Boolean(raw.isHealthy),
      possibleDisease: typeof raw.possibleDisease === 'string' ? raw.possibleDisease : 'None noted',
      confidenceScore: Math.max(0, Math.min(100, Math.round(scaledScore))),
      symptoms: Array.isArray(raw.symptoms) ? raw.symptoms.map(String) : [],
      possibleCauses: Array.isArray(raw.possibleCauses) ? raw.possibleCauses.map(String) : [],
      treatment: Array.isArray(raw.treatment) ? raw.treatment.map(String) : [],
      prevention: Array.isArray(raw.prevention) ? raw.prevention.map(String) : [],
      matchedProductIds: Array.isArray(raw.matchedProductIds)
        ? raw.matchedProductIds.filter((id): id is string => typeof id === 'string' && validIds.has(id)).slice(0, 6)
        : [],
      disclaimer:
        typeof raw.disclaimer === 'string' && raw.disclaimer.trim()
          ? raw.disclaimer.trim()
          : 'AI results are preliminary guidance based on visual cues. Serious or spreading plant-health issues may require confirmation from a local horticulturist or agricultural extension expert.',
    };
  } catch (err) {
    throw new Error(
      toUserFriendlyAiError(err, 'Unable to analyze this plant photo right now. Please try again.')
    );
  }
}

/**
 * Safe JSON fetch helper retained for other marketplace endpoints.
 * Throws raw error messages and HTTP status details without generic replacement text.
 */
export async function fetchJson<T = Record<string, unknown>>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 45000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const headers = new Headers(options.headers || {});
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (options.body && !headers.has('Content-Type') && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  let resp: Response;
  try {
    resp = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw makeError('The request took too long to respond. Please check your connection and try again.', 504, 'TIMEOUT');
    }
    throw makeError(toUserFriendlyAiError(err), 0, 'NETWORK_ERROR');
  } finally {
    window.clearTimeout(timer);
  }

  let rawText = '';
  try {
    rawText = await resp.text();
  } catch (err) {
    throw makeError(toUserFriendlyAiError(err), resp.status, 'READ_ERROR');
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    throw makeError(
      resp.ok
        ? 'The service returned an empty response. Please try again.'
        : 'Our plant assistant is temporarily unavailable. Please try again in a moment.',
      resp.status,
      'EMPTY_RESPONSE'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw makeError(
      'The service returned an unexpected response. Please try again.',
      resp.status,
      'INVALID_JSON'
    );
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw makeError(
      'The service returned an unexpected response. Please try again.',
      resp.status,
      'BAD_RESPONSE'
    );
  }

  const record = parsed as Record<string, unknown>;

  if (!resp.ok) {
    const rawServerMsg =
      (typeof record.error === 'string' && record.error.trim()) ||
      (typeof record.message === 'string' && record.message.trim()) ||
      (typeof record.details === 'string' && record.details.trim()) ||
      `HTTP ${resp.status}`;
    const serverCode = typeof record.code === 'string' ? record.code : undefined;
    throw makeError(toUserFriendlyAiError(rawServerMsg), resp.status, serverCode);
  }

  return parsed as T;
}

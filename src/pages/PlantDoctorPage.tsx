import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  Upload,
  RotateCcw,
  Stethoscope,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Trash2,
  Info,
  X,
  MessageSquare,
  Send,
  ImagePlus,
  Leaf,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ChatMessage, PlantDiagnosis } from '../types';
import { ProductCard } from '../components/ProductCard';
import { fetchJson } from '../lib/apiClient';

const CHAT_STORAGE_KEY = 'plantify_ai_chat_v1';

const INITIAL_WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome-plantify-ai',
  role: 'assistant',
  text: "Hi! I'm your Plantify AI assistant. Ask me anything about plant care, watering, sunlight, soil, fertilizers, pests, or diseases — or attach a photograph so we can identify your plant and troubleshoot it together.",
  suggestedFollowUps: [
    'Why are my plant leaves turning yellow?',
    'How often should I water a Monstera indoors?',
    'Best air-purifying plants for low light',
  ],
  createdAt: new Date().toISOString(),
};

function readSavedChat(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [INITIAL_WELCOME_MESSAGE];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return [INITIAL_WELCOME_MESSAGE];
  } catch {
    return [INITIAL_WELCOME_MESSAGE];
  }
}

function writeSavedChat(messages: ChatMessage[]) {
  try {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
  } catch {
    // If localStorage quota fills due to photos, persist text + latest 2 images
    try {
      const trimmed = messages.slice(-24).map((m, idx, arr) => {
        if (m.imageDataUrl && idx < arr.length - 2) {
          return { ...m, imageDataUrl: undefined };
        }
        return m;
      });
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }
}

async function compressImage(dataUrl: string, maxWidth = 720, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } else {
        reject(new Error('Could not process this image in your browser.'));
      }
    };
    img.onerror = () => reject(new Error('Invalid image format. Please select a valid JPEG, PNG, or WebP photograph.'));
    img.src = dataUrl;
  });
}

async function compressToThumbnail(dataUrl: string, maxWidth = 320, quality = 0.65): Promise<string> {
  try {
    return await compressImage(dataUrl, maxWidth, quality);
  } catch {
    return '';
  }
}

/** Safe React text formatter supporting paragraphs and "- " bullet lines (no raw HTML injection). */
const FormattedChatText: React.FC<{ text: string }> = ({ text }) => {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
        const isBulletList = lines.length > 0 && lines.every((l) => /^[-•*]\s+/.test(l));
        if (isBulletList) {
          return (
            <ul key={bIdx} className="list-disc pl-5 space-y-1">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{line.replace(/^[-•*]\s+/, '')}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={bIdx} className="whitespace-pre-line">
            {block}
          </p>
        );
      })}
    </div>
  );
};

export const PlantDoctorPage: React.FC = () => {
  const { products, scans, saveScan, deleteScan, showToast } = useApp();

  // Active mode: full conversational chatbot (default) or classic single-shot photo diagnosis
  const [activeTab, setActiveTab] = useState<'chat' | 'diagnosis'>('chat');

  // --- Conversational AI Chatbot State ---
  const [messages, setMessages] = useState<ChatMessage[]>(() => readSavedChat());
  const [chatInput, setChatInput] = useState('');
  const [chatImageUrl, setChatImageUrl] = useState<string | null>(null);
  const [chatImageMime, setChatImageMime] = useState<string>('image/jpeg');
  const [chatLoading, setChatLoading] = useState(false);
  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const [lastFailedPayload, setLastFailedPayload] = useState<ChatMessage[] | null>(null);
  const [chatCameraOpen, setChatCameraOpen] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatFileRef = useRef<HTMLInputElement>(null);
  const chatVideoRef = useRef<HTMLVideoElement>(null);
  const chatStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    writeSavedChat(messages);
  }, [messages]);

  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, chatLoading, activeTab]);

  // --- Single-Shot Photo Diagnosis State (preserved) ---
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [question, setQuestion] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PlantDiagnosis | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const stopChatCamera = () => {
    if (chatStreamRef.current) {
      chatStreamRef.current.getTracks().forEach((t) => t.stop());
      chatStreamRef.current = null;
    }
    setChatCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      stopChatCamera();
    };
  }, []);

  // --- Chat Camera & Upload Handlers ---
  const openChatCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      chatFileRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      chatStreamRef.current = stream;
      setChatCameraOpen(true);
      window.setTimeout(() => {
        if (chatVideoRef.current) {
          chatVideoRef.current.srcObject = stream;
          chatVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      showToast('Camera unavailable. Upload a plant photo instead.', 'info');
    }
  };

  const captureChatPhoto = async () => {
    const video = chatVideoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const rawUrl = canvas.toDataURL('image/jpeg', 0.85);
      const compressed = await compressImage(rawUrl, 720, 0.72);
      setChatImageUrl(compressed);
      setChatImageMime('image/jpeg');
    }
    stopChatCamera();
  };

  const handleChatFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (!file.type.startsWith('image/')) {
      showToast('Invalid image format. Please select a JPEG, PNG, or WebP photograph.', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('Image is too large. Please choose a photo under 10 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      showToast('Could not read the selected image file.', 'error');
    };
    reader.onload = async () => {
      const rawUrl = String(reader.result || '');
      if (!rawUrl.startsWith('data:image/')) {
        showToast('Invalid image format. Please select a valid image file.', 'error');
        return;
      }
      try {
        const compressed = await compressImage(rawUrl, 720, 0.72);
        setChatImageUrl(compressed);
        setChatImageMime('image/jpeg');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Invalid image file.', 'error');
      }
    };
    reader.readAsDataURL(file);
  };

  const requestChatCompletion = async (historyToSend: ChatMessage[]) => {
    setChatLoading(true);
    setLastFailedPayload(null);

    try {
      const cleanHistory = historyToSend
        .filter((m) => !m.isError && m.id !== 'welcome-plantify-ai')
        .slice(-14)
        .map((m) => ({
          role: m.role,
          text: m.text,
          imageBase64: m.imageDataUrl,
          mimeType: m.mimeType || 'image/jpeg',
        }));

      const data = await fetchJson<{
        reply?: string;
        identifiedPlant?: string;
        isUnclearImage?: boolean;
        matchedProductIds?: string[];
        suggestedFollowUps?: string[];
      }>(
        '/api/ai/chat',
        {
          method: 'POST',
          body: JSON.stringify({
            messages: cleanHistory,
            catalog: products.map((p) => ({
              id: p.id,
              name: p.name,
              category: p.category,
              subCategory: p.subCategory,
              price: p.price,
              inStock: p.inStock,
            })),
          }),
        },
        45000
      );

      if (typeof data.reply !== 'string' || !data.reply.trim()) {
        throw new Error('AI service returned an empty answer. Please try again.');
      }

      const assistantMsg: ChatMessage = {
        id: `ai_${Date.now()}`,
        role: 'assistant',
        text: data.reply.trim(),
        identifiedPlant: data.identifiedPlant,
        isUnclearImage: Boolean(data.isUnclearImage),
        matchedProductIds: Array.isArray(data.matchedProductIds) ? data.matchedProductIds : [],
        suggestedFollowUps: Array.isArray(data.suggestedFollowUps) ? data.suggestedFollowUps : [],
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev.filter((m) => !m.isError), assistantMsg]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong reaching Plantify AI. Please try again.';
      setLastFailedPayload(historyToSend);
      setMessages((prev) => [
        ...prev.filter((m) => !m.isError),
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text: msg,
          isError: true,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleSendMessage = async (overrideText?: string) => {
    const text = (overrideText !== undefined ? overrideText : chatInput).trim();
    const attachedImg = overrideText !== undefined ? null : chatImageUrl;
    const attachedMime = overrideText !== undefined ? 'image/jpeg' : chatImageMime;

    if ((!text && !attachedImg) || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      text: text || 'Please identify this plant and check if it looks healthy.',
      imageDataUrl: attachedImg || undefined,
      mimeType: attachedImg ? attachedMime : undefined,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages.filter((m) => !m.isError), userMsg];
    setMessages(nextHistory);
    setChatInput('');
    setChatImageUrl(null);
    await requestChatCompletion(nextHistory);
  };

  const handleClearChat = () => {
    setMessages([
      {
        ...INITIAL_WELCOME_MESSAGE,
        id: `welcome_${Date.now()}`,
        createdAt: new Date().toISOString(),
      },
    ]);
    setLastFailedPayload(null);
    setConfirmClearChat(false);
    setChatImageUrl(null);
    setChatInput('');
    showToast('Chat history cleared.', 'info');
  };

  // --- Classic Photo Diagnosis Handlers (preserved) ---
  const openLiveCamera = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      fileRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setError('Camera permission was unavailable. You can upload a plant photo instead.');
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setPreviewUrl(dataUrl);
      setMimeType('image/jpeg');
      setResult(null);
      setError('');
    }
    stopCamera();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = () => {
      setPreviewUrl(String(reader.result || ''));
      setMimeType(file.type || 'image/jpeg');
      setResult(null);
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleRetake = () => {
    setPreviewUrl(null);
    setResult(null);
    setError('');
  };

  const handleAnalyze = async () => {
    if (!previewUrl) return;
    setAnalyzing(true);
    setError('');
    try {
      const data = await fetchJson<PlantDiagnosis>(
        '/api/ai/plant-doctor',
        {
          method: 'POST',
          body: JSON.stringify({
            imageBase64: previewUrl,
            mimeType,
            question: question.trim(),
            catalog: products.map((p) => ({
              id: p.id,
              name: p.name,
              category: p.category,
              subCategory: p.subCategory,
              price: p.price,
              inStock: p.inStock,
            })),
          }),
        },
        45000
      );

      if (typeof data.isClear !== 'boolean' || !data.identifiedPlant) {
        throw new Error('The AI service returned an incomplete diagnosis. Please try again.');
      }

      const thumb = await compressToThumbnail(previewUrl);
      const diagnosis: PlantDiagnosis = {
        ...data,
        thumbnailDataUrl: thumb || undefined,
      };
      setResult(diagnosis);
      await saveScan(diagnosis);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze this image right now.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAskInChatFromDiagnosis = (diag: PlantDiagnosis) => {
    const seedMsg: ChatMessage = {
      id: `user_diag_${Date.now()}`,
      role: 'user',
      text: `I just scanned my ${diag.identifiedPlant} (${diag.possibleDisease}). Can you suggest a week-by-week recovery plan?`,
      imageDataUrl: diag.thumbnailDataUrl || undefined,
      mimeType: 'image/jpeg',
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages.filter((m) => !m.isError), seedMsg];
    setMessages(nextHistory);
    setActiveTab('chat');
    requestChatCompletion(nextHistory);
  };

  const matchedProducts = result
    ? result.matchedProductIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
    : [];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 space-y-6">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#4F8A5B]">AI Plant Assistant &amp; Doctor</p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
            {activeTab === 'chat' ? 'Chat with your plant specialist' : 'Diagnose plant health from a photo'}
          </h1>
          <p className="mt-1.5 text-sm text-[#5B685C] dark:text-[#98A89C] max-w-2xl">
            {activeTab === 'chat'
              ? 'Ask any plant care question, upload photographs inside the conversation, and ask follow-ups with full context.'
              : 'Capture a clear close-up of affected leaves, stems, or soil for structured species and health screening.'}
          </p>
        </div>

        <div className="inline-flex self-start sm:self-auto rounded-xl border border-[#DCE8D9] dark:border-[#25352B] bg-[#F2F7F1] dark:bg-[#141C17] p-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === 'chat'
                ? 'bg-[#174E38] text-white shadow-xs'
                : 'text-[#3D4B3E] dark:text-[#A9B9AC] hover:text-[#174E38] dark:hover:text-white'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            AI Plant Chat
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('diagnosis')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === 'diagnosis'
                ? 'bg-[#174E38] text-white shadow-xs'
                : 'text-[#3D4B3E] dark:text-[#A9B9AC] hover:text-[#174E38] dark:hover:text-white'
            }`}
          >
            <Stethoscope className="h-4 w-4" />
            Photo Scan
          </button>
        </div>
      </div>

      {/* ================== CONVERSATIONAL AI CHATBOT TAB ================== */}
      {activeTab === 'chat' && (
        <section className="rounded-3xl border border-[#DCE8D9] dark:border-[#25352B] bg-white dark:bg-[#161E19] flex flex-col overflow-hidden shadow-xs min-h-[540px] max-h-[78vh]">
          {/* Chat Toolbar */}
          <div className="flex items-center justify-between gap-3 border-b border-[#E3ECE1] dark:border-[#233028] bg-[#F7FAF6] dark:bg-[#131B16] px-4 sm:px-5 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#174E38] text-white">
                <Leaf className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#242824] dark:text-[#EDF3EE] truncate">
                  Plantify Botanical Assistant
                </p>
                <p className="text-[11px] text-[#5B685C] dark:text-[#98A89C] truncate">
                  Remembers your conversation &amp; uploaded photos
                </p>
              </div>
            </div>

            {confirmClearChat ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearChat(false)}
                  className="rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] px-2.5 py-1.5 text-xs font-medium"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearChat(true)}
                disabled={messages.length <= 1 && !chatInput && !chatImageUrl}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4E0D1] dark:border-[#2B3830] px-2.5 py-1.5 text-xs font-medium text-[#4C594D] dark:text-[#A9B9AC] hover:border-rose-300 hover:text-rose-600 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Chat
              </button>
            )}
          </div>

          {/* Live Camera Overlay for Chat */}
          {chatCameraOpen && (
            <div className="relative bg-black aspect-[16/9] max-h-72 w-full">
              <video
                ref={chatVideoRef}
                playsInline
                muted
                autoPlay
                className="h-full w-full object-cover"
              />
              <div className="absolute bottom-3 left-0 right-0 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={stopChatCamera}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-black/65 text-white"
                  aria-label="Close camera"
                >
                  <X className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={captureChatPhoto}
                  className="flex h-12 w-12 items-center justify-center rounded-full border-4 border-white bg-[#174E38] text-white shadow-lg"
                  aria-label="Attach captured photo"
                >
                  <Camera className="h-5 w-5" />
                </button>
              </div>
            </div>
          )}

          {/* Message Thread */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
            {messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLatestAssistant = !isUser && idx === messages.length - 1;
              const matched = (msg.matchedProductIds || [])
                .map((id) => products.find((p) => p.id === id))
                .filter((p): p is NonNullable<typeof p> => Boolean(p));

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-2`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[78%] rounded-2xl px-4 py-3 ${
                      isUser
                        ? 'bg-[#174E38] text-white rounded-br-sm'
                        : msg.isError
                        ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 rounded-bl-sm'
                        : 'bg-[#F2F7F1] dark:bg-[#1C2720] text-[#242824] dark:text-[#EDF3EE] rounded-bl-sm'
                    }`}
                  >
                    {msg.imageDataUrl && (
                      <img
                        src={msg.imageDataUrl}
                        alt="Uploaded plant photo"
                        className="mb-2.5 max-h-56 w-auto rounded-xl object-cover border border-white/25"
                      />
                    )}

                    {msg.identifiedPlant && !msg.isError && (
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#4F8A5B] dark:text-[#86C493]">
                        Identified: {msg.identifiedPlant}
                      </p>
                    )}

                    {msg.isUnclearImage && !msg.isError && (
                      <p className="mb-1.5 inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                        <AlertCircle className="h-3.5 w-3.5" /> Photo could be clearer
                      </p>
                    )}

                    {msg.isError ? (
                      <div className="space-y-2 text-sm">
                        <p className="flex items-start gap-2">
                          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                          <span>{msg.text}</span>
                        </p>
                        {lastFailedPayload && (
                          <button
                            type="button"
                            onClick={() => requestChatCompletion(lastFailedPayload)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-800 px-2.5 py-1 text-xs font-medium hover:bg-rose-100 dark:hover:bg-rose-900/50"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Retry
                          </button>
                        )}
                      </div>
                    ) : (
                      <FormattedChatText text={msg.text} />
                    )}
                  </div>

                  {/* Matched Live Plantify Products */}
                  {matched.length > 0 && (
                    <div className="w-full max-w-[95%] sm:max-w-[85%] pt-1">
                      <p className="mb-2 text-[11px] font-medium text-[#5B685C] dark:text-[#98A89C]">
                        Suggested from Plantify
                      </p>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                        {matched.slice(0, 3).map((p) => (
                          <ProductCard key={p.id} product={p} compact />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Suggested Follow-Ups */}
                  {isLatestAssistant && !msg.isError && msg.suggestedFollowUps && msg.suggestedFollowUps.length > 0 && !chatLoading && (
                    <div className="flex flex-wrap gap-2 pt-1 max-w-[95%]">
                      {msg.suggestedFollowUps.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => handleSendMessage(prompt)}
                          className="rounded-xl border border-[#CFE0CC] dark:border-[#2C3C31] bg-white dark:bg-[#131B16] px-3 py-1.5 text-xs font-medium text-[#174E38] dark:text-[#9AD1A4] hover:bg-[#F2F7F1] dark:hover:bg-[#1F2D24] transition-colors text-left"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {chatLoading && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm bg-[#F2F7F1] dark:bg-[#1C2720] px-4 py-3 text-sm text-[#4C594D] dark:text-[#A9B9AC]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#174E38] dark:text-[#86C493]" />
                  Thinking through your plant question...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Composer */}
          <div className="border-t border-[#E3ECE1] dark:border-[#233028] bg-[#FBFDFB] dark:bg-[#121915] p-3 sm:p-4 space-y-2.5">
            {chatImageUrl && (
              <div className="flex items-center gap-3 rounded-xl border border-[#DCE8D9] dark:border-[#25352B] bg-white dark:bg-[#161E19] p-2 max-w-sm">
                <img
                  src={chatImageUrl}
                  alt="Attachment preview"
                  className="h-12 w-12 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-[#242824] dark:text-[#EDF3EE] truncate">
                    Photo ready to send
                  </p>
                  <p className="text-[11px] text-[#617062] dark:text-[#8E9F92]">
                    Add a question or send directly
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setChatImageUrl(null)}
                  aria-label="Remove attached photo"
                  className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[#F2F7F1] dark:hover:bg-[#223028] text-[#5B685C]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <input
              ref={chatFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleChatFileChange}
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-end gap-2"
            >
              <button
                type="button"
                onClick={() => chatFileRef.current?.click()}
                aria-label="Upload plant photo"
                title="Upload plant photo"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19] text-[#174E38] dark:text-[#86C493] hover:bg-[#F2F7F1] dark:hover:bg-[#1D2A22]"
              >
                <ImagePlus className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={openChatCamera}
                aria-label="Capture plant photo with camera"
                title="Take photo"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19] text-[#174E38] dark:text-[#86C493] hover:bg-[#F2F7F1] dark:hover:bg-[#1D2A22]"
              >
                <Camera className="h-5 w-5" />
              </button>
              <textarea
                rows={1}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder="Ask about watering, sunlight, pests, soil, or follow up on your photo..."
                className="min-h-[44px] max-h-32 flex-1 resize-none rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19] px-3.5 py-2.5 text-sm text-[#242824] dark:text-[#EDF3EE] placeholder:text-[#7C897D] focus:border-[#174E38] focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatLoading || (!chatInput.trim() && !chatImageUrl)}
                aria-label="Send message"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#174E38] text-white hover:bg-[#113C2B] disabled:opacity-45 transition-colors"
              >
                {chatLoading ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <Send className="h-4.5 w-4.5" />}
              </button>
            </form>
            <p className="text-[11px] text-[#6B776C] dark:text-[#8A9B8E] flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#4F8A5B]" />
              Guidance is preliminary and educational. Confirm severe diseases or pet toxicity questions with a local specialist.
            </p>
          </div>
        </section>
      )}

      {/* ================== CLASSIC PHOTO DIAGNOSIS TAB (PRESERVED) ================== */}
      {activeTab === 'diagnosis' && (
        <div className="space-y-10">
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 space-y-4">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />

              <div className="overflow-hidden rounded-3xl border border-[#DCE8D9] dark:border-[#25352B] bg-[#F2F7F1] dark:bg-[#141C17]">
                {cameraOpen ? (
                  <div className="relative aspect-[4/3] bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute bottom-4 left-0 right-0 flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white"
                        aria-label="Cancel camera"
                      >
                        <X className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={capturePhoto}
                        className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-[#174E38] text-white shadow-lg"
                        aria-label="Capture photo"
                      >
                        <Camera className="h-6 w-6" />
                      </button>
                    </div>
                  </div>
                ) : previewUrl ? (
                  <div className="relative aspect-[4/3]">
                    <img
                      src={previewUrl}
                      alt="Plant photograph ready for analysis"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex aspect-[4/3] flex-col items-center justify-center p-8 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white dark:bg-[#1B2820] text-[#174E38] dark:text-[#86C493] shadow-sm">
                      <Stethoscope className="h-7 w-7" />
                    </div>
                    <p className="mt-4 font-display text-xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
                      Take or upload a plant photo
                    </p>
                    <p className="mt-1.5 text-xs sm:text-sm text-[#5B685C] dark:text-[#98A89C] max-w-xs">
                      Use natural daylight and keep the leaf or stem in sharp focus for the most helpful analysis.
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={openLiveCamera}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl border border-[#174E38] bg-white dark:bg-[#161E19] text-sm font-medium text-[#174E38] dark:text-[#93D19E] hover:bg-[#F2F7F1] dark:hover:bg-[#1D2A22]"
                >
                  <Camera className="h-4 w-4" />
                  Open Camera
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-white dark:bg-[#161E19] text-sm font-medium text-[#242824] dark:text-[#EDF3EE] hover:bg-[#F2F7F1] dark:hover:bg-[#1D2A22]"
                >
                  <Upload className="h-4 w-4" />
                  Upload Photo
                </button>
              </div>

              {previewUrl && (
                <div className="space-y-3 rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-4">
                  <label className="block">
                    <span className="text-xs font-medium text-[#4C594D] dark:text-[#A9B9AC]">
                      Optional note (watering habits, spot, symptoms)
                    </span>
                    <input
                      type="text"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="e.g., Yellow bottom leaves since last week"
                      className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm focus:border-[#174E38] focus:outline-none"
                    />
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleRetake}
                      className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-4 text-sm font-medium hover:bg-[#F2F7F1] dark:hover:bg-[#1D2A22]"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Retake
                    </button>
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={handleAnalyze}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#174E38] text-sm font-semibold text-white hover:bg-[#113C2B] disabled:opacity-60"
                    >
                      {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Stethoscope className="h-4 w-4" />}
                      {analyzing ? 'Analyzing photo...' : 'Analyze Plant'}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="h-4.5 w-4.5 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 space-y-5">
              {!result && !analyzing && (
                <div className="rounded-3xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-6 sm:p-8 space-y-4">
                  <h2 className="font-display text-xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
                    What AI Plant Doctor checks
                  </h2>
                  <ul className="space-y-2.5 text-sm text-[#4C594D] dark:text-[#A9B9AC]">
                    <li>1. Likely plant species and scientific name</li>
                    <li>2. Visible fungal spots, pest cues, or nutrient stress</li>
                    <li>3. Calibrated confidence score and clarity check</li>
                    <li>4. Step-by-step organic treatment and prevention tips</li>
                    <li>5. Matching remedies available directly on Plantify</li>
                  </ul>
                  <p className="pt-3 border-t border-[#E3ECE1] dark:border-[#233028] text-xs text-[#617062] dark:text-[#8E9F92] flex items-start gap-2">
                    <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#4F8A5B]" />
                    AI results are preliminary guidance. For rare, valuable, or rapidly spreading issues, confirm with a local horticulturist.
                  </p>
                </div>
              )}

              {analyzing && (
                <div className="rounded-3xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-8 space-y-4">
                  <div className="flex items-center gap-3">
                    <Loader2 className="h-5 w-5 animate-spin text-[#174E38]" />
                    <p className="text-sm font-medium text-[#242824] dark:text-[#EDF3EE]">
                      Inspecting leaf texture, color patterns, and clarity...
                    </p>
                  </div>
                  <div className="skeleton h-6 w-2/3 rounded-lg" />
                  <div className="skeleton h-20 w-full rounded-xl" />
                  <div className="skeleton h-20 w-full rounded-xl" />
                </div>
              )}

              {result && !analyzing && (
                <div className="rounded-3xl border border-[#DCE8D9] dark:border-[#25352B] bg-white dark:bg-[#161E19] p-6 sm:p-7 space-y-5">
                  {!result.isClear ? (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                        <AlertCircle className="h-5 w-5" />
                        <h2 className="font-display text-xl font-semibold">Please upload a clearer photo</h2>
                      </div>
                      <p className="text-sm text-[#4C594D] dark:text-[#A9B9AC] leading-relaxed">
                        {result.clarityNote || 'The image was not clear enough for a reliable assessment. Try taking a closer photograph in natural daylight.'}
                      </p>
                      <button
                        type="button"
                        onClick={handleRetake}
                        className="rounded-xl bg-[#174E38] px-4 py-2 text-sm font-medium text-white"
                      >
                        Retake Photo
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-4 border-b border-[#E3ECE1] dark:border-[#233028] pb-4">
                        <div>
                          <p className="text-xs font-medium text-[#4F8A5B] inline-flex items-center gap-1.5">
                            {result.isHealthy ? (
                              <>
                                <CheckCircle2 className="h-4 w-4 text-[#174E38]" /> Looks generally healthy
                              </>
                            ) : (
                              <>
                                <AlertCircle className="h-4 w-4 text-amber-600" /> Preliminary concern noted
                              </>
                            )}
                          </p>
                          <h2 className="mt-1 font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
                            {result.identifiedPlant}
                          </h2>
                          {result.scientificName && (
                            <p className="text-sm italic text-[#617062] dark:text-[#8E9F92]">{result.scientificName}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs text-[#617062] dark:text-[#8E9F92]">Confidence</p>
                          <p className="text-2xl font-bold tabular-nums text-[#174E38] dark:text-[#86C493]">
                            {result.confidenceScore}%
                          </p>
                        </div>
                      </div>

                      <div>
                        <p className="text-xs font-medium text-[#617062] dark:text-[#8E9F92]">Possible condition</p>
                        <p className="mt-0.5 text-base font-semibold text-[#242824] dark:text-[#EDF3EE]">
                          {result.possibleDisease}
                        </p>
                      </div>

                      {result.symptoms.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-[#242824] dark:text-[#EDF3EE] mb-1.5">Visible symptoms</p>
                          <ul className="list-disc pl-5 space-y-1 text-sm text-[#4C594D] dark:text-[#A9B9AC]">
                            {result.symptoms.map((s) => (
                              <li key={s}>{s}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {result.possibleCauses.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-[#242824] dark:text-[#EDF3EE] mb-1.5">Possible causes</p>
                          <ul className="list-disc pl-5 space-y-1 text-sm text-[#4C594D] dark:text-[#A9B9AC]">
                            {result.possibleCauses.map((c) => (
                              <li key={c}>{c}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {result.treatment.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-[#242824] dark:text-[#EDF3EE] mb-1.5">Recommended treatment</p>
                          <ul className="list-disc pl-5 space-y-1 text-sm text-[#4C594D] dark:text-[#A9B9AC]">
                            {result.treatment.map((t) => (
                              <li key={t}>{t}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {result.prevention.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-[#242824] dark:text-[#EDF3EE] mb-1.5">Prevention</p>
                          <ul className="list-disc pl-5 space-y-1 text-sm text-[#4C594D] dark:text-[#A9B9AC]">
                            {result.prevention.map((p) => (
                              <li key={p}>{p}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => handleAskInChatFromDiagnosis(result)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#174E38] px-4 py-2.5 text-sm font-medium text-[#174E38] dark:text-[#86C493] hover:bg-[#F2F7F1] dark:hover:bg-[#1D2A22]"
                      >
                        <MessageSquare className="h-4 w-4" />
                        Ask follow-up questions in AI Chat
                      </button>

                      <p className="rounded-xl bg-[#F2F7F1] dark:bg-[#19241D] p-3 text-xs text-[#4C594D] dark:text-[#A9B9AC] leading-relaxed">
                        <strong>Disclaimer:</strong> {result.disclaimer}
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          </section>

          {matchedProducts.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
                Suitable products on Plantify
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {matchedProducts.map((p) => (
                  <ProductCard key={p.id} product={p} compact />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Saved Scan History (visible below Photo Scan) */}
      {activeTab === 'diagnosis' && (
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
                Previous scans
              </h2>
              <p className="text-sm text-[#5B685C] dark:text-[#98A89C]">
                Saved automatically to your account for tracking recovery over time.
              </p>
            </div>
          </div>

          {scans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBDAC8] dark:border-[#2B3830] p-8 text-center text-sm text-[#617062]">
              No scans saved yet. Run your first check above.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {scans.map((scan) => (
                <article
                  key={scan.id}
                  className="flex gap-3 rounded-2xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-3.5"
                >
                  {scan.thumbnailDataUrl ? (
                    <img
                      src={scan.thumbnailDataUrl}
                      alt={scan.identifiedPlant}
                      className="h-18 w-18 rounded-xl object-cover shrink-0 border border-[#E3ECE1]"
                    />
                  ) : (
                    <div className="flex h-18 w-18 shrink-0 items-center justify-center rounded-xl bg-[#F2F7F1] dark:bg-[#1D2A22] text-[#174E38] dark:text-[#86C493]">
                      <Stethoscope className="h-6 w-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setResult(scan)}
                      className="text-left focus:outline-none"
                    >
                      <h3 className="text-sm font-semibold text-[#242824] dark:text-[#EDF3EE] truncate hover:text-[#174E38]">
                        {scan.identifiedPlant}
                      </h3>
                    </button>
                    <p className="text-xs text-[#5B685C] dark:text-[#98A89C] truncate">{scan.possibleDisease}</p>
                    <p className="mt-1 text-[11px] tabular-nums text-[#6B776C]">
                      {scan.confidenceScore}% confidence · {(scan.createdAt || '').slice(0, 10)}
                    </p>
                    {scan.id && (
                      <button
                        type="button"
                        onClick={() => deleteScan(scan.id!)}
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-rose-600 hover:underline"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

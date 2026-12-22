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
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { PlantDiagnosis } from '../types';
import { ProductCard } from '../components/ProductCard';

async function compressToThumbnail(dataUrl: string, maxWidth = 320, quality = 0.65): Promise<string> {
  return new Promise((resolve) => {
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
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

export const PlantDoctorPage: React.FC = () => {
  const { products, scans, saveScan, deleteScan, showToast } = useApp();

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

  useEffect(() => {
    return () => stopCamera();
  }, []);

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
      const resp = await fetch('/api/ai/plant-doctor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Analysis failed.');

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

  const matchedProducts = result
    ? result.matchedProductIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
    : [];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 space-y-10">
      <div>
        <p className="text-xs font-medium text-[#4F8A5B]">AI Plant Doctor</p>
        <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
          Diagnose plant health from a photograph
        </h1>
        <p className="mt-1.5 text-sm sm:text-base text-[#5B685C] dark:text-[#98A89C] max-w-2xl">
          Capture a clear close-up of affected leaves, stems, or soil. Get preliminary species identification, likely causes, treatment guidance, and matching remedies.
        </p>
      </div>

      {/* Camera / Upload Panel */}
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

        {/* Right: Results */}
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

                  <p className="rounded-xl bg-[#F2F7F1] dark:bg-[#19241D] p-3 text-xs text-[#4C594D] dark:text-[#A9B9AC] leading-relaxed">
                    <strong>Disclaimer:</strong> {result.disclaimer}
                  </p>
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Recommended Marketplace Remedies */}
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

      {/* Saved Scan History */}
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
    </div>
  );
};

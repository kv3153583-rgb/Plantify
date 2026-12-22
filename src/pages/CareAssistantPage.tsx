import React, { useState, useMemo, useRef } from 'react';
import {
  Plus,
  Droplets,
  FlaskConical,
  Trash2,
  Sparkles,
  CalendarDays,
  Ruler,
  Loader2,
  X,
  Upload,
  Leaf,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { CarePlant } from '../types';
import { fetchJson } from '../lib/apiClient';

function daysBetween(fromIsoDate: string, toDate = new Date()): number {
  const from = new Date(`${fromIsoDate}T00:00:00`);
  const to = new Date(toDate.toISOString().slice(0, 10) + 'T00:00:00');
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

interface CareAdvice {
  summary: string;
  wateringTip: string;
  lightTip: string;
  fertilizerTip: string;
  watchOutFor: string;
  recommendedWateringDays: number;
}

export const CareAssistantPage: React.FC = () => {
  const {
    carePlants,
    addCarePlant,
    deleteCarePlant,
    markWatered,
    markFertilized,
    addGrowthLog,
    showToast,
  } = useApp();

  const [addOpen, setAddOpen] = useState(false);
  const [nickname, setNickname] = useState('');
  const [species, setSpecies] = useState('');
  const [location, setLocation] = useState('Living room window');
  const [waterDays, setWaterDays] = useState(5);
  const [fertDays, setFertDays] = useState(21);
  const [notes, setNotes] = useState('');
  const [photoThumb, setPhotoThumb] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const [growthTargetId, setGrowthTargetId] = useState<string | null>(null);
  const [heightCm, setHeightCm] = useState('45');
  const [growthNote, setGrowthNote] = useState('');

  const [advicePlantId, setAdvicePlantId] = useState<string | null>(null);
  const [adviceLoading, setAdviceLoading] = useState(false);
  const [adviceMap, setAdviceMap] = useState<Record<string, CareAdvice>>({});

  // Calendar grid (current month)
  const calendarData = useMemo(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth();
    const monthLabel = today.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const eventsByDay: Record<number, { type: 'water' | 'fertilize'; name: string }[]> = {};

    carePlants.forEach((p) => {
      // Plot upcoming watering and fertilizing dates across current month
      let nextW = addDays(p.lastWateredDate, p.wateringIntervalDays);
      for (let k = 0; k < 10; k++) {
        const d = new Date(`${nextW}T00:00:00`);
        if (d.getMonth() === month && d.getFullYear() === year) {
          const day = d.getDate();
          eventsByDay[day] = eventsByDay[day] || [];
          eventsByDay[day].push({ type: 'water', name: p.nickname });
        }
        nextW = addDays(nextW, p.wateringIntervalDays);
      }
      const nextF = addDays(p.lastFertilizedDate, p.fertilizerIntervalDays);
      const df = new Date(`${nextF}T00:00:00`);
      if (df.getMonth() === month && df.getFullYear() === year) {
        const day = df.getDate();
        eventsByDay[day] = eventsByDay[day] || [];
        eventsByDay[day].push({ type: 'fertilize', name: p.nickname });
      }
    });

    return { monthLabel, firstDay, daysInMonth, todayDate: today.getDate(), eventsByDay };
  }, [carePlants]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 260 / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setPhotoThumb(canvas.toDataURL('image/jpeg', 0.65));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);
    await addCarePlant({
      nickname: nickname.trim(),
      species: species.trim(),
      location: location.trim(),
      imageThumb: photoThumb || undefined,
      wateringIntervalDays: Number(waterDays) || 5,
      fertilizerIntervalDays: Number(fertDays) || 21,
      lastWateredDate: today,
      lastFertilizedDate: today,
      notes: notes.trim(),
    });
    setAddOpen(false);
    setNickname('');
    setSpecies('');
    setNotes('');
    setPhotoThumb('');
  };

  const handleGrowthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!growthTargetId) return;
    await addGrowthLog(growthTargetId, Number(heightCm) || 30, growthNote);
    setGrowthTargetId(null);
    setGrowthNote('');
  };

  const requestAdvice = async (plant: CarePlant) => {
    setAdvicePlantId(plant.id);
    setAdviceLoading(true);
    try {
      const data = await fetchJson<{
        summary: string;
        wateringTip: string;
        lightTip: string;
        fertilizerTip: string;
        watchOutFor: string;
        recommendedWateringDays: number;
      }>('/api/ai/care-advice', {
        method: 'POST',
        body: JSON.stringify({
          nickname: plant.nickname,
          species: plant.species,
          location: plant.location,
          wateringIntervalDays: plant.wateringIntervalDays,
          notes: plant.notes,
        }),
      }, 35000);
      setAdviceMap((prev) => ({ ...prev, [plant.id]: data }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to fetch care instructions.', 'error');
    } finally {
      setAdviceLoading(false);
    }
  };

  const dueCount = carePlants.filter(
    (p) => daysBetween(p.lastWateredDate) >= p.wateringIntervalDays
  ).length;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#4F8A5B]">Plant Care Assistant</p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
            Your personal plant collection
          </h1>
          <p className="mt-1 text-sm text-[#5B685C] dark:text-[#98A89C] tabular-nums">
            {carePlants.length} plant{carePlants.length === 1 ? '' : 's'} tracked · {dueCount} due for watering today
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#174E38] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#113C2B] shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add a Plant
        </button>
      </div>

      {/* Collection Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {carePlants.map((plant) => {
          const daysSinceWater = daysBetween(plant.lastWateredDate);
          const waterDueIn = plant.wateringIntervalDays - daysSinceWater;
          const daysSinceFert = daysBetween(plant.lastFertilizedDate);
          const fertDueIn = plant.fertilizerIntervalDays - daysSinceFert;
          const advice = adviceMap[plant.id];

          return (
            <article
              key={plant.id}
              className="rounded-3xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5 space-y-4"
            >
              <div className="flex gap-4">
                {plant.imageThumb ? (
                  <img
                    src={plant.imageThumb}
                    alt={plant.nickname}
                    className="h-20 w-20 rounded-2xl object-cover shrink-0 border border-[#E3ECE1]"
                  />
                ) : (
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[#F2F7F1] dark:bg-[#1C2821] text-[#174E38] dark:text-[#86C493]">
                    <Leaf className="h-8 w-8" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-display text-xl font-semibold text-[#242824] dark:text-[#EDF3EE] truncate">
                        {plant.nickname}
                      </h2>
                      <p className="text-xs italic text-[#617062] dark:text-[#8E9F92] truncate">
                        {plant.species} · {plant.location}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCarePlant(plant.id)}
                      aria-label={`Remove ${plant.nickname}`}
                      className="text-[#7C897D] hover:text-rose-600 p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums">
                    <span className={waterDueIn <= 0 ? 'font-semibold text-amber-700 dark:text-amber-400' : 'text-[#4C594D] dark:text-[#A9B9AC]'}>
                      {waterDueIn <= 0 ? 'Water today' : `Water in ${waterDueIn}d`}
                    </span>
                    <span className={fertDueIn <= 0 ? 'font-semibold text-[#174E38] dark:text-[#86C493]' : 'text-[#4C594D] dark:text-[#A9B9AC]'}>
                      {fertDueIn <= 0 ? 'Fertilize due' : `Fertilize in ${fertDueIn}d`}
                    </span>
                  </div>
                </div>
              </div>

              {plant.notes && (
                <p className="text-xs text-[#5B685C] dark:text-[#98A89C]">{plant.notes}</p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => markWatered(plant.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2F7F1] dark:bg-[#1E2B23] px-3 py-2 text-xs font-medium text-[#174E38] dark:text-[#9AD4A5] hover:bg-[#E4EFE2]"
                >
                  <Droplets className="h-3.5 w-3.5" />
                  Mark Watered
                </button>
                <button
                  type="button"
                  onClick={() => markFertilized(plant.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2F7F1] dark:bg-[#1E2B23] px-3 py-2 text-xs font-medium text-[#174E38] dark:text-[#9AD4A5] hover:bg-[#E4EFE2]"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  Mark Fertilized
                </button>
                <button
                  type="button"
                  onClick={() => setGrowthTargetId(plant.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3 py-2 text-xs font-medium hover:border-[#174E38]"
                >
                  <Ruler className="h-3.5 w-3.5" />
                  Log Growth
                </button>
                <button
                  type="button"
                  disabled={adviceLoading && advicePlantId === plant.id}
                  onClick={() => requestAdvice(plant)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3 py-2 text-xs font-medium text-[#174E38] dark:text-[#9AD4A5] hover:border-[#174E38]"
                >
                  {adviceLoading && advicePlantId === plant.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Care Tips
                </button>
              </div>

              {advice && (
                <div className="rounded-2xl bg-[#F2F7F1] dark:bg-[#18231C] p-3.5 text-xs space-y-1.5 text-[#2F3B30] dark:text-[#DCE6DE]">
                  <p className="font-semibold text-[#174E38] dark:text-[#94D19F]">{advice.summary}</p>
                  <p><strong>Water:</strong> {advice.wateringTip}</p>
                  <p><strong>Light:</strong> {advice.lightTip}</p>
                  <p><strong>Feed:</strong> {advice.fertilizerTip}</p>
                </div>
              )}

              {plant.growthLogs.length > 0 && (
                <div className="border-t border-[#E3ECE1] dark:border-[#233028] pt-3 space-y-1.5">
                  <p className="text-xs font-medium text-[#617062] dark:text-[#8E9F92]">Recent growth history</p>
                  {plant.growthLogs.slice(0, 3).map((log) => (
                    <div key={log.id} className="flex items-center justify-between text-xs gap-2">
                      <span className="text-[#4C594D] dark:text-[#A9B9AC] truncate">{log.note || 'Height check'}</span>
                      <span className="shrink-0 tabular-nums text-[#242824] dark:text-[#EDF3EE]">
                        {log.heightCm} cm · {log.date}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </section>

      {/* Calendar Care Schedule */}
      <section className="rounded-3xl border border-[#E3ECE1] dark:border-[#233028] bg-white dark:bg-[#161E19] p-5 sm:p-7 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-[#174E38] dark:text-[#86C493]" />
            <h2 className="font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
              {calendarData.monthLabel} schedule
            </h2>
          </div>
          <div className="hidden sm:flex items-center gap-4 text-xs text-[#5B685C] dark:text-[#98A89C]">
            <span><strong className="text-[#174E38] dark:text-[#86C493]">W</strong> = Water</span>
            <span><strong className="text-amber-700 dark:text-amber-400">F</strong> = Fertilize</span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-[#6B776C] pb-1">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: calendarData.firstDay }).map((_, i) => (
            <div key={`empty-${i}`} className="h-14 sm:h-16 rounded-xl" />
          ))}
          {Array.from({ length: calendarData.daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const events = calendarData.eventsByDay[day] || [];
            const isToday = day === calendarData.todayDate;
            return (
              <div
                key={day}
                className={`h-14 sm:h-16 rounded-xl border p-1.5 flex flex-col justify-between text-xs ${
                  isToday
                    ? 'border-[#174E38] bg-[#F2F7F1] dark:bg-[#1D2B22]'
                    : 'border-[#EEF3ED] dark:border-[#212D25]'
                }`}
              >
                <span className={`tabular-nums font-medium ${isToday ? 'text-[#174E38] dark:text-[#9AD4A5]' : 'text-[#4C594D] dark:text-[#A9B9AC]'}`}>
                  {day}
                </span>
                <div className="flex flex-wrap gap-0.5 overflow-hidden">
                  {events.slice(0, 3).map((ev, i) => (
                    <span
                      key={i}
                      title={`${ev.type === 'water' ? 'Water' : 'Fertilize'} ${ev.name}`}
                      className={`text-[10px] font-bold px-1 rounded ${
                        ev.type === 'water'
                          ? 'bg-[#174E38]/15 text-[#174E38] dark:text-[#94D19F]'
                          : 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {ev.type === 'water' ? 'W' : 'F'}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Add Plant Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#D9E5D6] dark:border-[#2B3830] bg-white dark:bg-[#161E19] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-xl font-semibold">Add a plant</h3>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1 rounded-lg hover:bg-[#F2F7F1]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="space-y-3">
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
              <div className="flex items-center gap-3">
                {photoThumb ? (
                  <img src={photoThumb} alt="Preview" className="h-14 w-14 rounded-xl object-cover" />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#F2F7F1] text-[#174E38]">
                    <Leaf className="h-6 w-6" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] px-3 py-2 text-xs font-medium"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload photo
                </button>
              </div>
              <input
                type="text"
                required
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Plant nickname (e.g., Study Snake Plant)"
                className="w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm focus:border-[#174E38] focus:outline-none"
              />
              <input
                type="text"
                required
                value={species}
                onChange={(e) => setSpecies(e.target.value)}
                placeholder="Species (e.g., Dracaena trifasciata)"
                className="w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm focus:border-[#174E38] focus:outline-none"
              />
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Location (e.g., East balcony)"
                className="w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm focus:border-[#174E38] focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-[#5B685C]">
                  Water every (days)
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={waterDays}
                    onChange={(e) => setWaterDays(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm text-[#242824] dark:text-[#EDF3EE]"
                  />
                </label>
                <label className="text-xs text-[#5B685C]">
                  Fertilize every (days)
                  <input
                    type="number"
                    min={7}
                    max={365}
                    value={fertDays}
                    onChange={(e) => setFertDays(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm text-[#242824] dark:text-[#EDF3EE]"
                  />
                </label>
              </div>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional care notes..."
                className="w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm focus:border-[#174E38] focus:outline-none"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-[#174E38] py-2.5 text-sm font-semibold text-white hover:bg-[#113C2B]"
              >
                Save to Collection
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Growth Log Modal */}
      {growthTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[#D9E5D6] dark:border-[#2B3830] bg-white dark:bg-[#161E19] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-semibold mb-3">Record plant growth</h3>
            <form onSubmit={handleGrowthSubmit} className="space-y-3">
              <label className="block text-xs text-[#5B685C]">
                Current height (cm)
                <input
                  type="number"
                  required
                  min={1}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm text-[#242824] dark:text-[#EDF3EE]"
                />
              </label>
              <input
                type="text"
                value={growthNote}
                onChange={(e) => setGrowthNote(e.target.value)}
                placeholder="Note (e.g., 2 new leaves opened)"
                className="w-full rounded-xl border border-[#D4E0D1] dark:border-[#2B3830] bg-transparent px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setGrowthTargetId(null)}
                  className="flex-1 rounded-xl border border-[#D4E0D1] py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-[#174E38] py-2 text-sm font-medium text-white"
                >
                  Save Log
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

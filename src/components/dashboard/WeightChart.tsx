import { useState, type FormEvent } from 'react';
import { Check, ChevronDown, ChevronUp, Plus, Trash2, X } from 'lucide-react';
import { RPE_LABELS, type RpeRating, type WeightEntry, type WorkoutLog } from '../../types/workout';
import { useBackHandler } from '../../utils/backNavigation';

interface WeightChartProps {
  entries: WeightEntry[];
  logs: WorkoutLog[];
  startWeightKg: number;
  targetWeightKg: number;
  onAddWeight: (weightKg: number) => void;
  onDeleteWeight: (id: string) => void;
}

const DAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'];

function formatDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function WeightChart({
  entries,
  logs,
  startWeightKg,
  targetWeightKg,
  onAddWeight,
  onDeleteWeight,
}: WeightChartProps) {
  const latest = entries[entries.length - 1];
  const currentWeight = latest ? latest.weightKg : startWeightKg;

  const [inputVal, setInputVal] = useState(currentWeight.toFixed(1));
  const [showInput, setShowInput] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  useBackHandler(showInput, () => setShowInput(false));
  useBackHandler(showHistory, () => setShowHistory(false));

  const isGainGoal = targetWeightKg > startWeightKg;
  const isMaintainGoal = Math.abs(targetWeightKg - startWeightKg) < 0.05;
  const totalDelta = Math.max(0.1, Math.abs(startWeightKg - targetWeightKg));
  const achievedDelta = isGainGoal
    ? currentWeight - startWeightKg
    : startWeightKg - currentWeight;
  const progressPct = isMaintainGoal
    ? Math.abs(currentWeight - targetWeightKg) <= 0.5
      ? 100
      : Math.max(0, Math.round(100 - Math.abs(currentWeight - targetWeightKg) * 20))
    : Math.min(100, Math.max(0, Math.round((achievedDelta / totalDelta) * 100)));

  const diffToTarget = Math.round((targetWeightKg - currentWeight) * 10) / 10;
  const remainingLabel =
    Math.abs(diffToTarget) < 0.05
      ? '목표 달성'
      : diffToTarget < 0
        ? `${diffToTarget.toFixed(1)}kg`
        : `+${diffToTarget.toFixed(1)}kg`;

  // Goal ring SVG math
  const ringSize = 68;
  const ringStroke = 6;
  const ringR = (ringSize - ringStroke) / 2;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - Math.max(0.03, progressPct / 100));

  // Sparkline SVG math
  const visible = entries.slice(-12);
  const weights = visible.map((w) => w.weightKg);
  const minW = Math.min(targetWeightKg - 0.5, ...weights) - 0.5;
  const maxW = Math.max(startWeightKg + 0.5, ...weights) + 0.5;
  const rangeW = Math.max(2, maxW - minW);

  const chartW = 280;
  const chartH = 56;
  const padX = 10;
  const padY = 8;

  const points = visible.map((e, idx) => ({
    x: visible.length <= 1 ? chartW / 2 : padX + (idx / (visible.length - 1)) * (chartW - padX * 2),
    y: chartH - padY - ((e.weightKg - minW) / rangeW) * (chartH - padY * 2),
    entry: e,
  }));

  const linePath =
    points.length > 1
      ? points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
      : '';
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${chartH} L ${points[0].x.toFixed(1)} ${chartH} Z`
      : '';
  const goalY = chartH - padY - ((targetWeightKg - minW) / rangeW) * (chartH - padY * 2);

  // Weekly 7-day strip
  const today = new Date();
  const todayKey = formatDateKey(today);
  const jsDay = today.getDay();
  const monday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + (jsDay === 0 ? -6 : 1 - jsDay),
  );
  const completedDates = new Set(logs.map((l) => formatDateKey(new Date(l.dateIso))));
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key = formatDateKey(d);
    return {
      label: DAY_LABELS[i],
      key,
      isToday: key === todayKey,
      done: completedDates.has(key),
    };
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(inputVal);
    if (Number.isNaN(parsed) || parsed < 30 || parsed > 200) return;
    onAddWeight(parsed);
    setShowInput(false);
  };

  return (
    <section className="rounded-3xl border border-slate-800/90 bg-slate-900/90 p-4 space-y-4">
      {/* Top Visual Row: Goal Ring + Big Weight + Quick Add */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          {/* Circular Goal Ring */}
          <div className="relative flex items-center justify-center shrink-0">
            <svg width={ringSize} height={ringSize} className="-rotate-90">
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={ringR}
                fill="none"
                stroke="#1e293b"
                strokeWidth={ringStroke}
              />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={ringR}
                fill="none"
                stroke="#10b981"
                strokeWidth={ringStroke}
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="absolute text-xs font-extrabold text-emerald-300">{progressPct}%</span>
          </div>

          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-black tracking-tight text-white tabular-nums">
                {currentWeight.toFixed(1)}
              </span>
              <span className="text-xs font-semibold text-slate-400">kg</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold">
              <span className="text-slate-400">→ {targetWeightKg}kg</span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                {remainingLabel}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowInput((v) => !v)}
          aria-label="체중 입력"
          className={`flex h-10 w-10 items-center justify-center rounded-2xl border transition ${
            showInput
              ? 'bg-slate-800 border-slate-700 text-slate-300'
              : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
          }`}
        >
          {showInput ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
        </button>
      </div>

      {/* Expandable Inline Weight Input */}
      {showInput && (
        <div className="space-y-2 rounded-2xl bg-slate-950/90 border border-slate-800 p-2.5">
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="number"
              step="0.1"
              min="30"
              max="200"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950"
            >
              저장
            </button>
          </form>
          {entries.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto pt-1">
              {[...entries]
                .reverse()
                .slice(0, 5)
                .map((item) => {
                  const d = new Date(item.dateIso);
                  return (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1.5 shrink-0 rounded-lg bg-slate-900 px-2 py-1 text-[11px] text-slate-300"
                    >
                      {d.getMonth() + 1}/{d.getDate()} · {item.weightKg}kg
                      <button
                        type="button"
                        onClick={() => onDeleteWeight(item.id)}
                        className="text-slate-500 hover:text-rose-400"
                        aria-label="삭제"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* Minimal Sparkline */}
      <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-14 overflow-visible">
        <defs>
          <linearGradient id="sparkArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line
          x1={0}
          y1={goalY}
          x2={chartW}
          y2={goalY}
          stroke="#10b981"
          strokeWidth="1"
          strokeDasharray="3 3"
          opacity="0.45"
        />
        {areaPath && <path d={areaPath} fill="url(#sparkArea)" />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#34d399"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {points.map((p, idx) => (
          <circle
            key={p.entry.id}
            cx={p.x}
            cy={p.y}
            r={idx === points.length - 1 ? 3.8 : 2.2}
            fill={idx === points.length - 1 ? '#34d399' : '#0f172a'}
            stroke="#34d399"
            strokeWidth="1.6"
          />
        ))}
      </svg>

      {/* Weekly 7-Day Visual Strip + Optional Recent History Toggle */}
      <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
        <div className="flex items-end gap-2">
          <div className="flex-1 grid grid-cols-7 gap-1">
            {weekDays.map((day) => (
              <div key={day.key} className="flex flex-col items-center gap-1.5">
                <span
                  className={`text-[10px] font-semibold ${day.isToday ? 'text-white' : 'text-slate-500'}`}
                >
                  {day.label}
                </span>
                <div
                  className={`flex ${
                    logs.length > 0 ? 'h-6 w-6 sm:h-7 sm:w-7' : 'h-7 w-7'
                  } items-center justify-center rounded-full transition ${
                    day.done
                      ? 'bg-emerald-500 text-slate-950'
                      : day.isToday
                        ? 'border-2 border-emerald-400/70 bg-slate-800'
                        : 'bg-slate-950 border border-slate-800'
                  }`}
                >
                  {day.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
              </div>
            ))}
          </div>

          {logs.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                showHistory
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>기록 {logs.length}</span>
              {showHistory ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          )}
        </div>

        {showHistory && logs.length > 0 && (
          <div className="space-y-1.5 pt-0.5">
            {logs.slice(0, 5).map((log) => {
              const d = new Date(log.dateIso);
              const dateText = `${d.getMonth() + 1}/${d.getDate()}`;
              const mins = Math.max(1, Math.round(log.durationSec / 60));
              const rpeColor: Record<RpeRating, string> = {
                easy: 'bg-emerald-500/15 text-emerald-300',
                moderate: 'bg-sky-500/15 text-sky-300',
                hard: 'bg-amber-500/15 text-amber-300',
              };
              return (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/80 px-2.5 py-1.5"
                >
                  <span className="shrink-0 font-mono text-[11px] text-slate-500">{dateText}</span>
                  <span className="flex-1 truncate text-xs font-bold text-slate-200">
                    {log.routineTitle}
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold text-slate-400">
                    {mins}분
                  </span>
                  <span
                    className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${rpeColor[log.rpe]}`}
                  >
                    {RPE_LABELS[log.rpe].label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

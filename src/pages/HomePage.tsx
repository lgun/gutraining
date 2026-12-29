import { useMemo, useState } from 'react';
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BookOpen,
  Play,
  RefreshCw,
  TrendingUp,
  X,
} from 'lucide-react';
import { EXERCISE_MAP } from '../data/exercises';
import { useWorkoutStore } from '../store/useWorkoutStore';
import { type ConditionOption, type DurationOption, type Exercise } from '../types/workout';
import {
  calculateMuscleFatigue,
  generateSmartRoutine,
  getPresetRoutines,
} from '../utils/recommender';
import { BodyMuscleGraphic } from '../components/dashboard/BodyMuscleGraphic';
import { WeightChart } from '../components/dashboard/WeightChart';
import { HybridPostureViewer } from '../components/posture/HybridPostureViewer';
import { PostureThumbnail } from '../components/posture/PostureThumbnail';

const DURATIONS: DurationOption[] = [10, 20, 30];

const CONDITIONS: { id: ConditionOption; label: string; icon: typeof BatteryFull }[] = [
  { id: 'good', label: '좋음', icon: BatteryFull },
  { id: 'normal', label: '보통', icon: BatteryCharging },
  { id: 'tired', label: '피곤', icon: BatteryLow },
];

export function HomePage() {
  const {
    logs,
    weightEntries,
    settings,
    selectedDuration,
    selectedCondition,
    setSelectedDuration,
    setSelectedCondition,
    startRoutine,
    openExerciseInLab,
    addWeightEntry,
    deleteWeightEntry,
  } = useWorkoutStore();

  const [previewItem, setPreviewItem] = useState<{
    exercise: Exercise;
    reps: number | null;
    workSec: number;
  } | null>(null);
  const [variantIndex, setVariantIndex] = useState(0);

  const fatigue = useMemo(() => calculateMuscleFatigue(logs), [logs]);

  const smartRoutine = useMemo(
    () =>
      generateSmartRoutine({
        durationMinutes: selectedDuration,
        condition: selectedCondition,
        logs,
        hasKettlebell: settings.hasKettlebell,
        kettlebellWeightKg: settings.kettlebellWeightKg,
        variantIndex,
      }),
    [
      selectedDuration,
      selectedCondition,
      logs,
      settings.hasKettlebell,
      settings.kettlebellWeightKg,
      variantIndex,
    ],
  );

  const presetRoutines = useMemo(
    () => getPresetRoutines(logs, settings.hasKettlebell, settings.kettlebellWeightKg),
    [logs, settings.hasKettlebell, settings.kettlebellWeightKg],
  );

  const dateLabel = new Intl.DateTimeFormat('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  }).format(new Date());

  return (
    <div className="space-y-4 pb-24">
      {/* Minimal Header */}
      <header className="flex items-center justify-between pt-1 px-0.5">
        <h1 className="text-xl font-black tracking-tight text-white">GuTraining</h1>
        <span className="text-xs font-semibold text-slate-400">{dateLabel}</span>
      </header>

      {/* Progress & Attendance Card */}
      <WeightChart
        entries={weightEntries}
        logs={logs}
        startWeightKg={settings.startWeightKg}
        targetWeightKg={settings.targetWeightKg}
        onAddWeight={(kg) => addWeightEntry(kg)}
        onDeleteWeight={deleteWeightEntry}
      />

      {/* Step-by-Step Today's Workout Builder */}
      <section className="rounded-3xl border border-slate-800/90 bg-slate-900/90 p-4 space-y-4">
        {/* Step 1: 시간 */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-[11px] font-black text-emerald-300">
              1
            </span>
            <span className="text-xs font-bold text-slate-200">시간</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-950 p-1 border border-slate-800">
            {DURATIONS.map((mins) => {
              const active = selectedDuration === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setSelectedDuration(mins)}
                  className={`rounded-xl py-2 text-sm font-extrabold transition ${
                    active
                      ? 'bg-emerald-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mins}분
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: 컨디션 */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-[11px] font-black text-emerald-300">
              2
            </span>
            <span className="text-xs font-bold text-slate-200">컨디션</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {CONDITIONS.map(({ id, label, icon: Icon }) => {
              const active = selectedCondition === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedCondition(id)}
                  className={`flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-bold border transition ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-400 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 3: 오늘의 루틴 (그림 & 진행 정보 중심) */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-black text-slate-950">
                3
              </span>
              <span className="text-sm font-extrabold text-white">{smartRoutine.title}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setVariantIndex((v) => v + 1)}
                aria-label="다른 조합 추천"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 px-2 py-0.5 text-slate-300 hover:text-white transition"
              >
                <RefreshCw className="w-3 h-3 text-emerald-400" />
                교체
              </button>
              <span className="rounded-lg bg-slate-800 px-2 py-0.5 text-slate-200">
                {smartRoutine.rounds}R
              </span>
              <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                {smartRoutine.estimatedMinutes}분
              </span>
            </div>
          </div>

          {/* Visual Body Muscle Map */}
          <BodyMuscleGraphic fatigue={fatigue} targetMuscles={smartRoutine.targetMuscles} />

          {/* Visual Exercise Thumbnail Carousel */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {smartRoutine.items.map((item, idx) => {
              const ex = EXERCISE_MAP[item.exerciseId];
              if (!ex) return null;
              return (
                <button
                  key={`${item.exerciseId}-${idx}`}
                  type="button"
                  onClick={() =>
                    setPreviewItem({ exercise: ex, reps: item.reps, workSec: item.workSec })
                  }
                  className="shrink-0 w-36 rounded-2xl border border-slate-800 hover:border-emerald-500/50 bg-slate-950/90 p-2.5 flex flex-col justify-between text-left transition active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-slate-500">{idx + 1}</span>
                    {item.progressionNote ? (
                      <span className="inline-flex items-center gap-0.5 font-bold text-emerald-400">
                        <TrendingUp className="w-3 h-3" />
                        {item.progressionNote}
                      </span>
                    ) : ex.equipment === 'kettlebell_16kg' ? (
                      <span className="font-bold text-amber-300">
                        {settings.kettlebellWeightKg}kg
                      </span>
                    ) : null}
                  </div>
                  <PostureThumbnail exercise={ex} className="w-full h-24 my-1" />
                  <div className="text-xs font-bold text-slate-100 truncate">{ex.name}</div>
                  <div className="text-[11px] font-mono text-emerald-400">
                    {item.reps ? `${item.reps}회` : `${item.workSec}초`}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => startRoutine(smartRoutine)}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            운동 시작
          </button>
        </div>
      </section>

      {/* Quick Presets (Visual 2-Column Tiles) */}
      <section className="grid grid-cols-2 gap-2.5">
        {presetRoutines.map((preset) => {
          const thumbEx = EXERCISE_MAP[preset.items[0]?.exerciseId ?? 'bw_plank'];
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => startRoutine(preset)}
              className="rounded-3xl border border-slate-800/90 bg-slate-900/90 hover:border-emerald-500/40 p-3 text-left transition active:scale-[0.98]"
            >
              {thumbEx && <PostureThumbnail exercise={thumbEx} className="w-full h-24 mb-1.5" />}
              <div className="text-xs font-extrabold text-white truncate">{preset.title}</div>
              <div className="mt-0.5 text-[11px] font-semibold text-emerald-400">
                {preset.subtitle}
              </div>
            </button>
          );
        })}
      </section>

      {/* Interactive 3D Exercise Preview Bottom Sheet */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 backdrop-blur-sm"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border-t border-x border-slate-800 bg-slate-900 p-4 pb-6 space-y-3.5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-700" />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-base font-black text-white truncate">
                  {previewItem.exercise.name}
                </h3>
                <span className="shrink-0 rounded-lg bg-emerald-500/15 px-2 py-0.5 text-xs font-extrabold text-emerald-300">
                  {previewItem.reps ? `${previewItem.reps}회` : `${previewItem.workSec}초`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="닫기"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <HybridPostureViewer exercise={previewItem.exercise} compact />

            <div className="flex flex-wrap gap-1.5">
              {previewItem.exercise.postureGuide.oneLineSummary
                .split('·')
                .map((s) => s.trim())
                .map((kw, i) => (
                  <span
                    key={i}
                    className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200"
                  >
                    {kw}
                  </span>
                ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-2xl border border-slate-700 bg-slate-800 hover:bg-slate-700 py-3 text-xs font-extrabold text-slate-200 transition"
              >
                닫기
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = previewItem.exercise.id;
                  setPreviewItem(null);
                  openExerciseInLab(id);
                }}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 py-3 text-xs font-black text-slate-950 transition"
              >
                <BookOpen className="w-3.5 h-3.5" />
                가이드 보기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

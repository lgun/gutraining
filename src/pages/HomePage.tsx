import { useMemo, useState } from 'react';
import {
  Ban,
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
import {
  ROUTINE_PHASE_LABELS,
  type ConditionOption,
  type DurationOption,
  type Exercise,
  type RoutineExerciseItem,
  type RoutinePhase,
} from '../types/workout';
import { useBackHandler } from '../utils/backNavigation';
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

const PHASE_BADGE_STYLES: Record<RoutinePhase, string> = {
  warmup: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  main: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  cooldown: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
};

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
    toggleExcludedExercise,
    addWeightEntry,
    deleteWeightEntry,
  } = useWorkoutStore();

  const [previewItem, setPreviewItem] = useState<{
    exercise: Exercise;
    reps: number | null;
    workSec: number;
    phase: RoutinePhase;
  } | null>(null);
  const [variantIndex, setVariantIndex] = useState(0);
  const [stageFilter, setStageFilter] = useState<'all' | RoutinePhase>('all');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useBackHandler(Boolean(previewItem), () => setPreviewItem(null));

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 2400);
  };

  const fatigue = useMemo(() => calculateMuscleFatigue(logs), [logs]);

  const smartRoutine = useMemo(
    () =>
      generateSmartRoutine({
        durationMinutes: selectedDuration,
        condition: selectedCondition,
        logs,
        hasKettlebell: settings.hasKettlebell,
        kettlebellWeightKg: settings.kettlebellWeightKg,
        excludedExerciseIds: settings.excludedExerciseIds,
        variantIndex,
      }),
    [
      selectedDuration,
      selectedCondition,
      logs,
      settings.hasKettlebell,
      settings.kettlebellWeightKg,
      settings.excludedExerciseIds,
      variantIndex,
    ],
  );

  const presetRoutines = useMemo(
    () =>
      getPresetRoutines(
        logs,
        settings.hasKettlebell,
        settings.kettlebellWeightKg,
        settings.excludedExerciseIds,
      ),
    [
      logs,
      settings.hasKettlebell,
      settings.kettlebellWeightKg,
      settings.excludedExerciseIds,
    ],
  );

  // 3단계(웜업 → 본 운동 → 스트레칭) 전체 미리보기 목록
  const stagedItems = useMemo(() => {
    const combined: { item: RoutineExerciseItem; phase: RoutinePhase }[] = [
      ...(smartRoutine.warmupItems ?? []).map((item) => ({
        item,
        phase: 'warmup' as const,
      })),
      ...smartRoutine.items.map((item) => ({
        item,
        phase: 'main' as const,
      })),
      ...(smartRoutine.cooldownItems ?? []).map((item) => ({
        item,
        phase: 'cooldown' as const,
      })),
    ];
    if (stageFilter === 'all') return combined;
    return combined.filter((entry) => entry.phase === stageFilter);
  }, [smartRoutine, stageFilter]);

  const dateLabel = new Intl.DateTimeFormat('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  }).format(new Date());

  const phaseSummary = smartRoutine.phaseSummary;

  return (
    <div className="space-y-4 pb-32">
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

      {/* Step-by-Step Today's 3-Stage Course Builder */}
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

        {/* Step 3: 오늘의 3단계 자동 코스 */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-black text-slate-950">
                3
              </span>
              <span className="text-sm font-extrabold text-white truncate">
                {smartRoutine.title}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold shrink-0">
              <button
                type="button"
                onClick={() => setVariantIndex((v) => v + 1)}
                aria-label="다른 조합 추천"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 px-2 py-0.5 text-slate-300 hover:text-white transition"
              >
                <RefreshCw className="w-3 h-3 text-emerald-400" />
                교체
              </button>
              <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                총 {smartRoutine.estimatedMinutes}분
              </span>
            </div>
          </div>

          {/* 3-Stage Course Timeline Pills (웜업 · 본 운동 · 스트레칭) */}
          {phaseSummary && (
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  {
                    id: 'warmup' as const,
                    step: '1',
                    label: '웜업',
                    meta: `${phaseSummary.warmupMin}분`,
                    activeCls: 'border-amber-400 bg-amber-500/15 text-amber-200',
                    dotCls: 'bg-amber-400',
                  },
                  {
                    id: 'main' as const,
                    step: '2',
                    label: '본 운동',
                    meta: `${phaseSummary.mainMin}분 · ${smartRoutine.rounds}R`,
                    activeCls: 'border-emerald-400 bg-emerald-500/15 text-emerald-200',
                    dotCls: 'bg-emerald-400',
                  },
                  {
                    id: 'cooldown' as const,
                    step: '3',
                    label: '스트레칭',
                    meta: `${phaseSummary.cooldownMin}분`,
                    activeCls: 'border-sky-400 bg-sky-500/15 text-sky-200',
                    dotCls: 'bg-sky-400',
                  },
                ] as const
              ).map((stage) => {
                const selected = stageFilter === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setStageFilter(selected ? 'all' : stage.id)}
                    className={`rounded-2xl border px-2.5 py-2 text-left transition ${
                      selected
                        ? stage.activeCls
                        : 'border-slate-800 bg-slate-950/90 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className={`h-1.5 w-1.5 rounded-full ${stage.dotCls}`} />
                      <span className="text-[11px] font-extrabold">{stage.label}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] font-mono text-slate-400">{stage.meta}</div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Visual Body Muscle Map */}
          <BodyMuscleGraphic fatigue={fatigue} targetMuscles={smartRoutine.targetMuscles} />

          {/* Visual Exercise Thumbnail Carousel */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {stagedItems.map(({ item, phase }, idx) => {
              const ex = EXERCISE_MAP[item.exerciseId];
              if (!ex) return null;
              return (
                <button
                  key={`${phase}-${item.exerciseId}-${idx}`}
                  type="button"
                  onClick={() =>
                    setPreviewItem({
                      exercise: ex,
                      reps: item.reps,
                      workSec: item.workSec,
                      phase,
                    })
                  }
                  className="shrink-0 w-36 rounded-2xl border border-slate-800 hover:border-emerald-500/50 bg-slate-950/90 p-2.5 flex flex-col justify-between text-left transition active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <span
                      className={`rounded-md border px-1.5 py-0.5 font-extrabold leading-none ${PHASE_BADGE_STYLES[phase]}`}
                    >
                      {ROUTINE_PHASE_LABELS[phase]}
                    </span>
                    {item.progressionNote ? (
                      <span className="inline-flex items-center gap-0.5 font-bold text-emerald-400">
                        <TrendingUp className="w-3 h-3" />
                        {item.progressionNote}
                      </span>
                    ) : ex.equipment === 'kettlebell_16kg' ? (
                      <span className="font-bold text-amber-300">
                        {settings.kettlebellWeightKg}kg
                      </span>
                    ) : ex.requiresProp ? (
                      <span className="font-bold text-slate-400">
                        {ex.requiresProp === 'wall' ? '벽' : '의자'}
                      </span>
                    ) : null}
                  </div>
                  <PostureThumbnail exercise={ex} className="w-full h-24 my-1" />
                  <div className="text-xs font-bold text-slate-100 truncate">{ex.name}</div>
                  <div className="text-[11px] font-mono text-emerald-400">
                    {item.reps ? `${item.reps}회 · ${item.workSec}초` : `${item.workSec}초`}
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
            {smartRoutine.estimatedMinutes}분 코스 시작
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
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl border-t border-x border-slate-800 bg-slate-900 p-4 pb-8 space-y-3.5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-700" />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`shrink-0 rounded-lg border px-2 py-0.5 text-[10px] font-extrabold ${PHASE_BADGE_STYLES[previewItem.phase]}`}
                >
                  {ROUTINE_PHASE_LABELS[previewItem.phase]}
                </span>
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

            <div className="grid grid-cols-3 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  const target = previewItem.exercise;
                  toggleExcludedExercise(target.id);
                  setPreviewItem(null);
                  showToast(`${target.name} 추천 제외 · 코스를 교체했어요`);
                }}
                className="flex items-center justify-center gap-1 rounded-2xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 py-3 text-xs font-extrabold text-rose-300 transition"
              >
                <Ban className="w-3.5 h-3.5" />
                추천 제외
              </button>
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
                가이드
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="pointer-events-none fixed bottom-24 inset-x-0 z-50 flex justify-center px-4">
          <div className="rounded-full border border-slate-700 bg-slate-900/95 px-4 py-2 text-xs font-bold text-emerald-300 shadow-xl backdrop-blur-md">
            {toastMsg}
          </div>
        </div>
      )}
    </div>
  );
}

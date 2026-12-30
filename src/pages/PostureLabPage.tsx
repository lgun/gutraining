import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Ban, Play, Volume2, Wind } from 'lucide-react';
import { EXERCISES } from '../data/exercises';
import { useWorkoutStore } from '../store/useWorkoutStore';
import {
  MUSCLE_LABELS,
  type EquipmentType,
  type Exercise,
  type MuscleGroup,
} from '../types/workout';
import { speakKorean, stopSpeech } from '../utils/audio';
import { HybridPostureViewer } from '../components/posture/HybridPostureViewer';
import { PostureThumbnail } from '../components/posture/PostureThumbnail';
import { ALL_MUSCLES } from '../utils/recommender';

type GuideStepTab = 'setup' | 'steps' | 'tips';

type LabFilter = 'all' | EquipmentType | 'mobility';

export function PostureLabPage() {
  const {
    startRoutine,
    selectedLabExerciseId,
    setSelectedLabExerciseId,
    toggleExcludedExercise,
    settings,
  } = useWorkoutStore();

  const [equipmentFilter, setEquipmentFilter] = useState<LabFilter>(() =>
    settings.hasKettlebell ? 'all' : 'bodyweight',
  );
  const [muscleFilter, setMuscleFilter] = useState<'all' | MuscleGroup>('all');
  const [guideTab, setGuideTab] = useState<GuideStepTab>('setup');
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => {
    const target = EXERCISES.find((e) => e.id === selectedLabExerciseId);
    if (!target) return;
    const isMobility = target.phase === 'warmup' || target.phase === 'cooldown';
    if (isMobility && equipmentFilter !== 'mobility' && equipmentFilter !== 'all') {
      setEquipmentFilter('mobility');
    } else if (!isMobility && equipmentFilter === 'mobility') {
      setEquipmentFilter('all');
    } else if (!isMobility && equipmentFilter !== 'all' && target.equipment !== equipmentFilter) {
      setEquipmentFilter('all');
    }
    if (muscleFilter !== 'all' && !target.targetMuscles.includes(muscleFilter)) {
      setMuscleFilter('all');
    }
    setGuideTab('setup');
  }, [selectedLabExerciseId]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    return EXERCISES.filter((ex) => {
      const isMobility = ex.phase === 'warmup' || ex.phase === 'cooldown';
      if (equipmentFilter === 'mobility') {
        if (!isMobility) return false;
      } else if (equipmentFilter === 'kettlebell_16kg') {
        if (ex.equipment !== 'kettlebell_16kg') return false;
      } else if (equipmentFilter === 'bodyweight') {
        if (ex.equipment !== 'bodyweight' || isMobility) return false;
      }
      if (muscleFilter !== 'all' && !ex.targetMuscles.includes(muscleFilter)) return false;
      return true;
    });
  }, [equipmentFilter, muscleFilter]);

  const selectedExercise: Exercise =
    filtered.find((e) => e.id === selectedLabExerciseId) ?? filtered[0] ?? EXERCISES[0];

  const handleSpeakGuide = (ex: Exercise) => {
    if (speakingId === ex.id) {
      stopSpeech();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(ex.id);
    speakKorean(`${ex.name}. ${ex.postureGuide.ttsCue}`, true, 1.0);
    setTimeout(() => setSpeakingId((cur) => (cur === ex.id ? null : cur)), 7000);
  };

  const handlePracticeSingle = (ex: Exercise) => {
    startRoutine({
      id: `practice_${ex.id}`,
      title: `${ex.name}`,
      subtitle: '3세트',
      reason: '',
      durationMinutes: 10,
      rounds: 1,
      roundRestSec: 0,
      items: [
        {
          exerciseId: ex.id,
          workSec: ex.defaultWorkSec,
          restSec: ex.defaultRestSec,
          reps: ex.defaultReps,
          sets: 3,
        },
      ],
      estimatedMinutes: Math.max(2, Math.round((3 * (ex.defaultWorkSec + ex.defaultRestSec)) / 60)),
      targetMuscles: ex.primaryMuscles,
    });
  };

  const keywords = selectedExercise.postureGuide.oneLineSummary.split('·').map((s) => s.trim());

  return (
    <div className="space-y-4 pb-32">
      {/* Compact Header & Equipment Segmented Toggle */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <h1 className="text-xl font-black text-white shrink-0">동작</h1>
        <div className="inline-flex rounded-xl bg-slate-900 p-0.5 border border-slate-800">
          {(
            [
              { id: 'all', label: '전체' },
              ...(settings.hasKettlebell
                ? [{ id: 'kettlebell_16kg' as const, label: `${settings.kettlebellWeightKg}kg` }]
                : [{ id: 'kettlebell_16kg' as const, label: '케틀벨' }]),
              { id: 'bodyweight', label: '맨몸' },
              { id: 'mobility', label: '스트레칭' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setEquipmentFilter(tab.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                equipmentFilter === tab.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Muscle Chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setMuscleFilter('all')}
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
            muscleFilter === 'all'
              ? 'bg-white text-slate-950'
              : 'bg-slate-900 text-slate-400 border border-slate-800'
          }`}
        >
          전체
        </button>
        {ALL_MUSCLES.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMuscleFilter(m)}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
              muscleFilter === m
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-900 text-slate-400 border border-slate-800'
            }`}
          >
            {MUSCLE_LABELS[m]}
          </button>
        ))}
      </div>

      {/* Visual Exercise Picker Carousel */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {filtered.map((ex) => {
          const active = ex.id === selectedExercise.id;
          const isExcluded = settings.excludedExerciseIds.includes(ex.id);
          return (
            <button
              key={ex.id}
              type="button"
              onClick={() => {
                setSelectedLabExerciseId(ex.id);
                setGuideTab('setup');
              }}
              className={`shrink-0 w-32 rounded-2xl p-2 text-left border transition ${
                active
                  ? 'bg-emerald-500/15 border-emerald-400'
                  : isExcluded
                    ? 'bg-slate-900/50 border-rose-500/30 opacity-65'
                    : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
              }`}
            >
              <PostureThumbnail exercise={ex} className="w-full h-20" />
              <div className="mt-1 text-[11px] font-bold text-white truncate">{ex.name}</div>
              <div className="mt-0.5 flex items-center justify-between text-[10px]">
                <span className="text-slate-400">
                  {MUSCLE_LABELS[ex.primaryMuscles[0]]}
                </span>
                {isExcluded ? (
                  <span className="font-bold text-rose-400">제외됨</span>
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
            </button>
          );
        })}
      </div>

      {/* Selected Exercise Hero */}
      <article className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-lg font-black text-white truncate">{selectedExercise.name}</h2>
              {selectedExercise.requiresProp && (
                <span className="shrink-0 rounded-md bg-slate-800 border border-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                  {selectedExercise.requiresProp === 'wall' ? '벽 필요' : '의자 필요'}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {selectedExercise.targetMuscles.map((m) => (
                <span
                  key={m}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                    selectedExercise.primaryMuscles.includes(m)
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {MUSCLE_LABELS[m]}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => toggleExcludedExercise(selectedExercise.id)}
              aria-label={
                settings.excludedExerciseIds.includes(selectedExercise.id)
                  ? '추천 제외 해제'
                  : '추천에서 제외'
              }
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 h-9 text-xs font-bold border transition ${
                settings.excludedExerciseIds.includes(selectedExercise.id)
                  ? 'bg-rose-500/20 border-rose-400/60 text-rose-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-rose-300'
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
              {settings.excludedExerciseIds.includes(selectedExercise.id) ? '제외됨' : '제외'}
            </button>
            <button
              type="button"
              onClick={() => handleSpeakGuide(selectedExercise)}
              aria-label="음성 가이드"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                speakingId === selectedExercise.id
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-slate-900 border-slate-800 text-emerald-400'
              }`}
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handlePracticeSingle(selectedExercise)}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 h-9 text-xs font-black text-slate-950 transition"
            >
              <Play className="w-3.5 h-3.5 fill-slate-950" />
              연습
            </button>
          </div>
        </div>

        {/* Visual Posture Viewer */}
        <HybridPostureViewer exercise={selectedExercise} />

        {/* 3 Visual Keyword Chips */}
        <div className="flex flex-wrap gap-1.5">
          {keywords.map((kw, i) => (
            <span
              key={i}
              className="rounded-xl bg-slate-900 border border-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200"
            >
              {kw}
            </span>
          ))}
        </div>

        {/* Step-by-Step Compact Tabbed Guide */}
        <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-3.5 space-y-3">
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-950 p-1 border border-slate-800">
            {(
              [
                { id: 'setup', num: '1', label: '준비' },
                { id: 'steps', num: '2', label: '동작' },
                { id: 'tips', num: '3', label: '주의' },
              ] as const
            ).map((t) => {
              const active = guideTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setGuideTab(t.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold transition ${
                    active ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  <span className="text-[10px] opacity-80">{t.num}</span>
                  {t.label}
                </button>
              );
            })}
          </div>

          {guideTab === 'setup' && (
            <ol className="space-y-2">
              {selectedExercise.postureGuide.setup.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-emerald-400">
                    {idx + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          )}

          {guideTab === 'steps' && (
            <div className="space-y-2.5">
              <ol className="space-y-2">
                {selectedExercise.postureGuide.steps.map((line, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-300">
                      {idx + 1}
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ol>
              <div className="flex items-center gap-2 rounded-xl bg-sky-500/10 border border-sky-500/20 px-3 py-2 text-[11px] text-sky-200">
                <Wind className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>{selectedExercise.postureGuide.breathing}</span>
              </div>
            </div>
          )}

          {guideTab === 'tips' && (
            <ul className="space-y-2">
              {selectedExercise.postureGuide.commonMistakes.map((tip, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs text-amber-100 leading-relaxed"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </article>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { EXERCISE_MAP } from '../data/exercises';
import { useWorkoutStore } from '../store/useWorkoutStore';
import {
  ROUTINE_PHASE_LABELS,
  RPE_LABELS,
  type CompletedExerciseLog,
  type RoutinePhase,
  type RpeRating,
} from '../types/workout';
import {
  playCountdownTick,
  playMetronomeBeat,
  playRestStart,
  playSideSwitchCue,
  playWorkoutComplete,
  playWorkStart,
  speakKorean,
  stopSpeech,
  unlockAudio,
} from '../utils/audio';
import { useBackHandler } from '../utils/backNavigation';
import {
  setScreenKeepAwake,
  triggerHapticImpact,
  triggerHapticSuccess,
} from '../utils/native';
import {
  flattenRoutineToSteps,
  generateSmartRoutine,
  getPresetRoutines,
} from '../utils/recommender';
import { CircularTimer } from '../components/player/CircularTimer';
import { HybridPostureViewer } from '../components/posture/HybridPostureViewer';
import { PostureThumbnail } from '../components/posture/PostureThumbnail';

type PlayerPhase = 'ready' | 'work' | 'rest' | 'completed';

const READY_SECONDS = 5;

const STAGE_ORDER: Record<RoutinePhase, number> = {
  warmup: 1,
  main: 2,
  cooldown: 3,
};

const STAGE_PILL_STYLE: Record<RoutinePhase, string> = {
  warmup: 'bg-amber-500/15 border-amber-400/40 text-amber-300',
  main: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300',
  cooldown: 'bg-sky-500/15 border-sky-400/40 text-sky-300',
};

const STAGE_BAR_ACTIVE: Record<RoutinePhase, string> = {
  warmup: 'bg-amber-400',
  main: 'bg-emerald-400',
  cooldown: 'bg-sky-400',
};

export function WorkoutPlayerPage() {
  const {
    activeRoutine,
    logs,
    settings,
    selectedDuration,
    selectedCondition,
    startRoutine,
    clearActiveRoutine,
    addWorkoutLog,
    updateSettings,
    toggleExcludedExercise,
    setActiveTab,
  } = useWorkoutStore();

  const steps = useMemo(
    () => (activeRoutine ? flattenRoutineToSteps(activeRoutine) : []),
    [activeRoutine],
  );

  const hasMultiStage = useMemo(() => {
    const phases = new Set(steps.map((s) => s.phase));
    return phases.size > 1;
  }, [steps]);

  const [stepIdx, setStepIdx] = useState(0);
  const [phase, setPhase] = useState<PlayerPhase>('ready');
  const [secondsLeft, setSecondsLeft] = useState(READY_SECONDS);
  const [restTotalSec, setRestTotalSec] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [selectedRpe, setSelectedRpe] = useState<RpeRating>('moderate');
  const [elapsedTotalSec, setElapsedTotalSec] = useState(0);
  const [showSideSwitchPill, setShowSideSwitchPill] = useState(false);
  const [showStopConfirm, setShowStopConfirm] = useState(false);
  const [playerToast, setPlayerToast] = useState<string | null>(null);

  const beatCountRef = useRef(0);
  const sideSwitchFiredStepRef = useRef(-1);
  const sideSwitchTimerRef = useRef<number | null>(null);
  const wasRunningBeforeStopRef = useRef(false);

  const handleOpenStopConfirm = () => {
    wasRunningBeforeStopRef.current = isRunning;
    setIsRunning(false);
    setShowStopConfirm(true);
  };

  const handleResumeFromStop = () => {
    setShowStopConfirm(false);
    setIsRunning(wasRunningBeforeStopRef.current);
  };

  // 안드로이드 뒤로가기: 운동 중에는 종료 확인창 표시, 확인창 열려있으면 닫기, 완료 화면에서는 홈 복귀
  useBackHandler(Boolean(activeRoutine) && phase !== 'completed' && !showStopConfirm, () => {
    handleOpenStopConfirm();
  });
  useBackHandler(showStopConfirm, () => {
    handleResumeFromStop();
  });
  useBackHandler(Boolean(activeRoutine) && phase === 'completed', () => {
    clearActiveRoutine();
    setActiveTab('home');
  });

  useEffect(() => {
    if (!activeRoutine || steps.length === 0) {
      setIsRunning(false);
      return;
    }
    unlockAudio();
    sideSwitchFiredStepRef.current = -1;
    setStepIdx(0);
    setPhase('ready');
    setSecondsLeft(READY_SECONDS);
    setRestTotalSec(0);
    setElapsedTotalSec(0);
    setShowSideSwitchPill(false);
    setShowStopConfirm(false);
    setIsRunning(true);

    const firstStep = steps[0];
    const firstEx = EXERCISE_MAP[firstStep.exerciseId];
    if (firstEx) {
      const stagePrefix =
        firstStep.phase === 'warmup'
          ? '1단계 웜업을 시작합니다. '
          : firstStep.phase === 'cooldown'
            ? '마무리 스트레칭입니다. '
            : '';
      speakKorean(`${stagePrefix}${firstEx.name}, 준비하세요.`, settings.ttsEnabled);
    }

    return () => {
      if (sideSwitchTimerRef.current !== null) {
        window.clearTimeout(sideSwitchTimerRef.current);
        sideSwitchTimerRef.current = null;
      }
      stopSpeech();
      setScreenKeepAwake(false);
    };
  }, [activeRoutine?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const shouldKeepAwake = Boolean(
      activeRoutine && isRunning && phase !== 'completed' && settings.keepAwakeEnabled,
    );
    setScreenKeepAwake(shouldKeepAwake);
    return () => {
      setScreenKeepAwake(false);
    };
  }, [activeRoutine, isRunning, phase, settings.keepAwakeEnabled]);

  const currentStep = steps[stepIdx];
  const nextStep = steps[stepIdx + 1];
  const currentExercise = currentStep ? EXERCISE_MAP[currentStep.exerciseId] : undefined;
  const nextExercise = nextStep ? EXERCISE_MAP[nextStep.exerciseId] : undefined;

  useEffect(() => {
    if (!activeRoutine || !isRunning || phase === 'completed' || !currentStep) return;

    const timer = window.setInterval(() => {
      setElapsedTotalSec((e) => e + 1);
      setSecondsLeft((prev) => {
        if (prev > 1) {
          const nextVal = prev - 1;
          if (nextVal <= 3) {
            playCountdownTick(settings.sfxEnabled);
            triggerHapticImpact(settings.hapticsEnabled, 'light');
          }
          return nextVal;
        }
        return 0;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeRoutine, isRunning, phase, currentStep, settings.sfxEnabled, settings.hapticsEnabled]);

  useEffect(() => {
    if (!activeRoutine || !isRunning || phase === 'completed' || secondsLeft > 0 || !currentStep) {
      return;
    }

    if (phase === 'ready') {
      setPhase('work');
      setSecondsLeft(currentStep.workSec);
      playWorkStart(settings.sfxEnabled);
      triggerHapticImpact(settings.hapticsEnabled, 'heavy');
      if (currentExercise) {
        speakKorean(`시작! ${currentExercise.postureGuide.ttsCue}`, settings.ttsEnabled);
      }
      return;
    }

    if (phase === 'work') {
      if (stepIdx >= steps.length - 1) {
        setPhase('completed');
        setIsRunning(false);
        playWorkoutComplete(settings.sfxEnabled);
        triggerHapticSuccess(settings.hapticsEnabled);
        speakKorean('코스 완료! 오늘도 정말 수고하셨습니다.', settings.ttsEnabled);
        return;
      }

      if (currentStep.restSec > 0) {
        setPhase('rest');
        setSecondsLeft(currentStep.restSec);
        setRestTotalSec(currentStep.restSec);
        playRestStart(settings.sfxEnabled);
        triggerHapticImpact(settings.hapticsEnabled, 'medium');
        const nextName = nextExercise ? nextExercise.name : '다음 동작';
        if (nextStep && nextStep.phase !== currentStep.phase) {
          if (nextStep.phase === 'main') {
            speakKorean(`웜업 완료! 잠시 후 본 운동, ${nextName}을 시작합니다.`, settings.ttsEnabled);
          } else if (nextStep.phase === 'cooldown') {
            speakKorean(`본 운동 완료! 이제 마무리 스트레칭, ${nextName}으로 근육을 풀어주세요.`, settings.ttsEnabled);
          } else {
            speakKorean(`휴식. 다음은 ${nextName}`, settings.ttsEnabled);
          }
        } else {
          speakKorean(`휴식. 다음은 ${nextName}`, settings.ttsEnabled);
        }
      } else {
        const nextIdx = stepIdx + 1;
        sideSwitchFiredStepRef.current = -1;
        setStepIdx(nextIdx);
        setPhase('work');
        setSecondsLeft(steps[nextIdx].workSec);
        playWorkStart(settings.sfxEnabled);
        triggerHapticImpact(settings.hapticsEnabled, 'heavy');
      }
      return;
    }

    if (phase === 'rest') {
      const nextIdx = stepIdx + 1;
      if (nextIdx >= steps.length) {
        setPhase('completed');
        setIsRunning(false);
        return;
      }
      sideSwitchFiredStepRef.current = -1;
      setStepIdx(nextIdx);
      setPhase('work');
      setSecondsLeft(steps[nextIdx].workSec);
      playWorkStart(settings.sfxEnabled);
      triggerHapticImpact(settings.hapticsEnabled, 'heavy');
      const ex = EXERCISE_MAP[steps[nextIdx].exerciseId];
      if (ex) {
        speakKorean(`시작! ${ex.postureGuide.ttsCue}`, settings.ttsEnabled);
      }
    }
  }, [
    secondsLeft,
    phase,
    isRunning,
    stepIdx,
    steps,
    activeRoutine,
    currentStep,
    nextStep,
    currentExercise,
    nextExercise,
    settings.sfxEnabled,
    settings.hapticsEnabled,
    settings.ttsEnabled,
  ]);

  useEffect(() => {
    if (
      !activeRoutine ||
      !isRunning ||
      phase !== 'work' ||
      !currentStep ||
      !currentExercise?.isUnilateral
    ) {
      return;
    }
    const halfway = Math.floor(currentStep.workSec / 2);
    if (halfway > 0 && secondsLeft === halfway && sideSwitchFiredStepRef.current !== stepIdx) {
      sideSwitchFiredStepRef.current = stepIdx;
      playSideSwitchCue(settings.sfxEnabled);
      triggerHapticImpact(settings.hapticsEnabled, 'heavy');
      speakKorean('절반입니다! 반대쪽 교대하세요', settings.ttsEnabled);
      setShowSideSwitchPill(true);
      if (sideSwitchTimerRef.current !== null) {
        window.clearTimeout(sideSwitchTimerRef.current);
      }
      sideSwitchTimerRef.current = window.setTimeout(() => {
        setShowSideSwitchPill(false);
        sideSwitchTimerRef.current = null;
      }, 3000);
    }
  }, [
    activeRoutine,
    isRunning,
    phase,
    secondsLeft,
    stepIdx,
    currentStep,
    currentExercise?.isUnilateral,
    settings.sfxEnabled,
    settings.hapticsEnabled,
    settings.ttsEnabled,
  ]);

  useEffect(() => {
    if (phase !== 'work') {
      setShowSideSwitchPill(false);
    }
  }, [phase, stepIdx]);

  useEffect(() => {
    if (
      !activeRoutine ||
      !isRunning ||
      phase !== 'work' ||
      !settings.metronomeEnabled ||
      !currentExercise?.tempoBpm
    ) {
      return;
    }
    const intervalMs = Math.round(60000 / currentExercise.tempoBpm);
    beatCountRef.current = 0;
    const id = window.setInterval(() => {
      beatCountRef.current += 1;
      playMetronomeBeat(true, beatCountRef.current % 4 === 1);
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [activeRoutine, isRunning, phase, settings.metronomeEnabled, currentExercise?.tempoBpm]);

  const handleSkipNext = () => {
    if (!activeRoutine || steps.length === 0) return;
    unlockAudio();
    if (stepIdx >= steps.length - 1) {
      setPhase('completed');
      setIsRunning(false);
      playWorkoutComplete(settings.sfxEnabled);
      return;
    }
    const nextIdx = stepIdx + 1;
    sideSwitchFiredStepRef.current = -1;
    setShowSideSwitchPill(false);
    setStepIdx(nextIdx);
    setPhase('work');
    setSecondsLeft(steps[nextIdx].workSec);
  };

  const handleExcludeCurrentExercise = () => {
    if (!currentExercise) return;
    const targetId = currentExercise.id;
    const targetName = currentExercise.name;
    if (!settings.excludedExerciseIds.includes(targetId)) {
      toggleExcludedExercise(targetId);
    }
    const msg = `${targetName} 추천 제외 · 다음 동작으로 이동`;
    setPlayerToast(msg);
    window.setTimeout(() => setPlayerToast((cur) => (cur === msg ? null : cur)), 2400);

    // 현재 루틴의 남은 동일 동작도 건너뛰어 다음 종목으로 매끄럽게 이동
    const nextDifferentIdx = steps.findIndex((s, i) => i > stepIdx && s.exerciseId !== targetId);
    if (nextDifferentIdx === -1) {
      setPhase('completed');
      setIsRunning(false);
      playWorkoutComplete(settings.sfxEnabled);
      return;
    }
    sideSwitchFiredStepRef.current = -1;
    setShowSideSwitchPill(false);
    setStepIdx(nextDifferentIdx);
    setPhase('work');
    setSecondsLeft(steps[nextDifferentIdx].workSec);
  };

  const handleSkipPrev = () => {
    if (!activeRoutine || steps.length === 0) return;
    const prevIdx = Math.max(0, stepIdx - 1);
    sideSwitchFiredStepRef.current = -1;
    setShowSideSwitchPill(false);
    setStepIdx(prevIdx);
    setPhase('work');
    setSecondsLeft(steps[prevIdx].workSec);
  };

  const handleAddRest15 = () => {
    setSecondsLeft((prev) => prev + 15);
    setRestTotalSec((prev) => Math.max(prev, currentStep?.restSec ?? 0) + 15);
  };

  const handleSkipRest = () => {
    if (!activeRoutine || steps.length === 0) return;
    unlockAudio();
    const nextIdx = stepIdx + 1;
    if (nextIdx >= steps.length) {
      setPhase('completed');
      setIsRunning(false);
      playWorkoutComplete(settings.sfxEnabled);
      triggerHapticSuccess(settings.hapticsEnabled);
      return;
    }
    sideSwitchFiredStepRef.current = -1;
    setShowSideSwitchPill(false);
    setStepIdx(nextIdx);
    setPhase('work');
    setSecondsLeft(steps[nextIdx].workSec);
    setIsRunning(true);
    playWorkStart(settings.sfxEnabled);
    triggerHapticImpact(settings.hapticsEnabled, 'heavy');
    const ex = EXERCISE_MAP[steps[nextIdx].exerciseId];
    if (ex) {
      speakKorean(`시작! ${ex.postureGuide.ttsCue}`, settings.ttsEnabled);
    }
  };

  const handleFinishNow = () => {
    stopSpeech();
    setShowStopConfirm(false);
    setPhase('completed');
    setIsRunning(false);
  };

  const handleDiscardWorkout = () => {
    stopSpeech();
    setShowStopConfirm(false);
    setIsRunning(false);
    clearActiveRoutine();
    setActiveTab('home');
  };

  const handleSaveLog = () => {
    if (!activeRoutine) return;

    const performedSteps = steps.slice(0, Math.min(steps.length, stepIdx + 1));
    const map = new Map<string, CompletedExerciseLog>();
    for (const st of performedSteps) {
      const existing = map.get(st.exerciseId);
      if (existing) {
        existing.setsCompleted += 1;
      } else {
        map.set(st.exerciseId, {
          exerciseId: st.exerciseId,
          setsCompleted: 1,
          repsPerSet: st.reps,
          workSec: st.workSec,
        });
      }
    }

    addWorkoutLog({
      id: `log_${Date.now()}`,
      dateIso: new Date().toISOString(),
      routineId: activeRoutine.id,
      routineTitle: activeRoutine.title,
      durationSec: Math.max(60, elapsedTotalSec),
      rpe: selectedRpe,
      completedExercises: Array.from(map.values()),
      targetMuscles: activeRoutine.targetMuscles,
    });

    clearActiveRoutine();
    setActiveTab('home');
  };

  // 대기 상태: 3단계 풀코스 원터치 시작
  if (!activeRoutine || !currentStep || !currentExercise) {
    const quickSmart = generateSmartRoutine({
      durationMinutes: selectedDuration,
      condition: selectedCondition,
      logs,
      hasKettlebell: settings.hasKettlebell,
      kettlebellWeightKg: settings.kettlebellWeightKg,
      excludedExerciseIds: settings.excludedExerciseIds,
    });
    const presets = getPresetRoutines(
      logs,
      settings.hasKettlebell,
      settings.kettlebellWeightKg,
      settings.excludedExerciseIds,
    );
    const heroEx = EXERCISE_MAP[quickSmart.items[0]?.exerciseId ?? 'bw_squat'];
    const ps = quickSmart.phaseSummary;

    return (
      <div className="space-y-4 pb-32">
        <header className="pt-1">
          <h1 className="text-xl font-black text-white">운동</h1>
        </header>

        <div className="rounded-3xl border border-emerald-500/30 bg-slate-900/90 p-4 space-y-3">
          {heroEx && <PostureThumbnail exercise={heroEx} className="w-full h-40" />}
          <div className="flex items-center justify-between gap-2">
            <div className="text-base font-black text-white truncate">{quickSmart.title}</div>
            <span className="shrink-0 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300">
              총 {quickSmart.estimatedMinutes}분
            </span>
          </div>
          {ps && (
            <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold">
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 py-1.5 text-amber-300">
                웜업 {ps.warmupMin}분
              </div>
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 py-1.5 text-emerald-300">
                본 운동 {ps.mainMin}분
              </div>
              <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 py-1.5 text-sky-300">
                스트레칭 {ps.cooldownMin}분
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => startRoutine(quickSmart)}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 py-3.5 text-sm font-black text-slate-950 transition"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            {quickSmart.estimatedMinutes}분 코스 시작
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {presets.map((p) => {
            const thumbEx = EXERCISE_MAP[p.items[0]?.exerciseId ?? 'bw_plank'];
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => startRoutine(p)}
                className="rounded-3xl border border-slate-800 bg-slate-900/90 hover:border-emerald-500/40 p-3 text-left transition"
              >
                {thumbEx && <PostureThumbnail exercise={thumbEx} className="w-full h-24 mb-1.5" />}
                <div className="text-xs font-extrabold text-white truncate">{p.title}</div>
                <div className="text-[11px] font-semibold text-emerald-400 mt-0.5">{p.subtitle}</div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // 운동 완료 + 1-Tap RPE 선택
  if (phase === 'completed') {
    const mins = Math.max(1, Math.round(elapsedTotalSec / 60));
    return (
      <div className="space-y-5 pb-12 pt-6">
        <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-b from-emerald-950/40 to-slate-900 p-6 text-center space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="text-2xl font-black text-white">코스 완료!</h1>
          <div className="flex items-center justify-center gap-3 text-sm font-bold">
            <span className="rounded-xl bg-slate-950 px-3 py-1.5 text-emerald-300">{mins}분</span>
            <span className="rounded-xl bg-slate-950 px-3 py-1.5 text-slate-200">
              {Math.min(steps.length, stepIdx + 1)}단계 완료
            </span>
          </div>
        </div>

        <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
          <div className="text-center text-xs font-bold text-slate-300">오늘 강도는 어땠나요?</div>
          <div className="grid grid-cols-3 gap-2">
            {(['easy', 'moderate', 'hard'] as RpeRating[]).map((rpe) => {
              const active = selectedRpe === rpe;
              return (
                <button
                  key={rpe}
                  type="button"
                  onClick={() => setSelectedRpe(rpe)}
                  className={`rounded-2xl py-3.5 px-2 border text-center transition ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-400 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-sm font-black">{RPE_LABELS[rpe].label}</div>
                  <div className="text-[10px] mt-1 text-emerald-300/80">{RPE_LABELS[rpe].desc}</div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleSaveLog}
            className="w-full rounded-2xl bg-emerald-500 hover:bg-emerald-400 py-3.5 text-sm font-black text-slate-950 transition"
          >
            기록 저장
          </button>
        </section>
      </div>
    );
  }

  const totalPhaseSeconds =
    phase === 'ready'
      ? READY_SECONDS
      : phase === 'work'
        ? currentStep.workSec
        : Math.max(1, restTotalSec || currentStep.restSec);

  const activeVisualExercise = phase === 'rest' && nextExercise ? nextExercise : currentExercise;
  const keywords = activeVisualExercise.postureGuide.oneLineSummary
    .split('·')
    .map((s) => s.trim());

  const currentStage = currentStep.phase;
  const stageBadgeText = hasMultiStage
    ? currentStage === 'main'
      ? `${STAGE_ORDER[currentStage]}/3 ${ROUTINE_PHASE_LABELS[currentStage]} · R${currentStep.round}/${currentStep.totalRounds}`
      : `${STAGE_ORDER[currentStage]}/3 ${ROUTINE_PHASE_LABELS[currentStage]}`
    : `R${currentStep.round}/${currentStep.totalRounds}`;

  return (
    <div className="space-y-2.5 pb-10">
      {/* 3-Stage Color-Coded Progress Bar */}
      <div className="pt-1 space-y-2">
        <div className="flex gap-0.5">
          {steps.map((s, idx) => (
            <div
              key={s.stepIndex}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                idx < stepIdx
                  ? STAGE_BAR_ACTIVE[s.phase]
                  : idx === stepIdx
                    ? phase === 'rest'
                      ? 'bg-white/75'
                      : STAGE_BAR_ACTIVE[s.phase]
                    : 'bg-slate-800'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={handleOpenStopConfirm}
              aria-label="나가기"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:text-white"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span
              className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-black ${STAGE_PILL_STYLE[currentStage]}`}
            >
              {stageBadgeText}
            </span>
            <span className="text-xs font-bold text-slate-400 tabular-nums">
              {stepIdx + 1}/{steps.length}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => updateSettings({ ttsEnabled: !settings.ttsEnabled })}
              aria-label="음성"
              className={`rounded-lg p-1.5 border ${
                settings.ttsEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-900 border-slate-800 text-slate-500'
              }`}
            >
              {settings.ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ metronomeEnabled: !settings.metronomeEnabled })}
              aria-label="메트로놈"
              className={`rounded-lg p-1.5 border ${
                settings.metronomeEnabled
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-slate-900 border-slate-800 text-slate-500'
              }`}
            >
              <Music className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ hapticsEnabled: !settings.hapticsEnabled })}
              aria-label="진동"
              className={`rounded-lg p-1.5 border ${
                settings.hapticsEnabled
                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                  : 'bg-slate-900 border-slate-800 text-slate-500'
              }`}
            >
              <Vibrate className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleOpenStopConfirm}
              aria-label="종료"
              className="rounded-lg p-1.5 border border-rose-500/30 bg-rose-500/10 text-rose-300"
            >
              <Square className="w-4 h-4 fill-rose-300" />
            </button>
          </div>
        </div>
      </div>

      {/* Live Visual Animation Hero */}
      <HybridPostureViewer exercise={activeVisualExercise} compact />

      {/* Title + Circular Timer + Controls */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-3.5 flex flex-col items-center space-y-2.5">
        <div className="text-center">
          <div className="flex items-center justify-center gap-1.5">
            <h2 className="text-lg font-black text-white">
              {phase === 'rest'
                ? nextStep && nextStep.phase !== currentStep.phase
                  ? `${ROUTINE_PHASE_LABELS[nextStep.phase]} 준비`
                  : '휴식'
                : currentExercise.name}
            </h2>
            {phase !== 'rest' && currentStep.reps && (
              <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-xs font-extrabold text-emerald-300">
                {currentStep.reps}회
              </span>
            )}
            {phase !== 'rest' && (
              <button
                type="button"
                onClick={handleExcludeCurrentExercise}
                aria-label="이 동작 추천 제외"
                title="이 동작 추천 제외 후 건너뛰기"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/80 hover:border-rose-500/40 hover:text-rose-300 px-2 py-0.5 text-[10px] font-bold text-slate-400 transition"
              >
                <Ban className="w-3 h-3" />
                제외
              </button>
            )}
          </div>
          {showSideSwitchPill ? (
            <div className="mt-1.5 flex justify-center">
              <span className="inline-flex items-center rounded-full bg-emerald-500 px-3 py-0.5 text-xs font-black text-slate-950 shadow-md shadow-emerald-500/30 animate-pulse">
                ↔ 반대쪽 교대
              </span>
            </div>
          ) : (
            <div className="mt-1 flex flex-wrap justify-center gap-1">
              {keywords.map((kw, i) => (
                <span
                  key={i}
                  className="rounded-lg bg-slate-950 px-2 py-0.5 text-[10px] font-semibold text-slate-300"
                >
                  {kw}
                </span>
              ))}
            </div>
          )}
        </div>

        <CircularTimer
          compact
          secondsLeft={secondsLeft}
          totalSeconds={totalPhaseSeconds}
          phase={phase}
          label={phase === 'ready' ? '준비' : phase === 'work' ? 'GO' : 'REST'}
          sublabel={
            phase === 'work' && currentExercise.tempoBpm && settings.metronomeEnabled
              ? `${currentExercise.tempoBpm} BPM`
              : undefined
          }
        />

        {phase === 'rest' && (
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleAddRest15}
              className="rounded-full border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-3.5 py-1.5 text-xs font-extrabold text-sky-300 transition active:scale-95"
            >
              +15초
            </button>
            <button
              type="button"
              onClick={handleSkipRest}
              className="rounded-full bg-emerald-500 hover:bg-emerald-400 px-4 py-1.5 text-xs font-black text-slate-950 transition active:scale-95"
            >
              건너뛰기
            </button>
          </div>
        )}

        {/* Transport Controls */}
        <div className="flex items-center justify-center gap-4 pt-0.5">
          <button
            type="button"
            onClick={handleSkipPrev}
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            aria-label="이전"
          >
            <SkipBack className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              unlockAudio();
              setIsRunning((r) => !r);
            }}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/25 active:scale-95 transition"
            aria-label={isRunning ? '일시정지' : '재생'}
          >
            {isRunning ? (
              <Pause className="w-6 h-6 fill-slate-950" />
            ) : (
              <Play className="w-6 h-6 fill-slate-950 ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleSkipNext}
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            aria-label="다음"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>
      </section>

      {/* Next Up Visual Pill */}
      {nextExercise && nextStep && (
        <div className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 px-3 py-2">
          <PostureThumbnail exercise={nextExercise} className="w-20 h-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase text-slate-500">NEXT</span>
              {hasMultiStage && (
                <span
                  className={`rounded border px-1.5 py-0.5 text-[9px] font-extrabold leading-none ${STAGE_PILL_STYLE[nextStep.phase]}`}
                >
                  {ROUTINE_PHASE_LABELS[nextStep.phase]}
                </span>
              )}
            </div>
            <div className="text-xs font-extrabold text-slate-100 truncate mt-0.5">
              {nextExercise.name}
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-slate-400">
            {nextStep.reps ? `${nextStep.reps}회` : `${nextStep.workSec}s`}
          </span>
        </div>
      )}

      {/* Accidental Stop Confirmation Overlay */}
      {showStopConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 pb-8"
          onClick={handleResumeFromStop}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-900 p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-center text-sm font-black text-white">운동을 종료할까요?</div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleResumeFromStop}
                className="rounded-2xl bg-emerald-500 hover:bg-emerald-400 py-3 text-xs font-black text-slate-950 transition"
              >
                계속하기
              </button>
              <button
                type="button"
                onClick={handleFinishNow}
                className="rounded-2xl border border-slate-700 bg-slate-800 hover:bg-slate-700 py-3 text-xs font-extrabold text-white transition"
              >
                지금 완료
              </button>
              <button
                type="button"
                onClick={handleDiscardWorkout}
                className="rounded-2xl border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 py-3 text-xs font-extrabold text-rose-300 transition"
              >
                취소
              </button>
            </div>
          </div>
        </div>
      )}

      {playerToast && (
        <div className="pointer-events-none fixed bottom-8 inset-x-0 z-50 flex justify-center px-4">
          <div className="rounded-full border border-slate-700 bg-slate-900/95 px-4 py-2 text-xs font-bold text-emerald-300 shadow-xl backdrop-blur-md">
            {playerToast}
          </div>
        </div>
      )}
    </div>
  );
}

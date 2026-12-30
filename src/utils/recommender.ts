import {
  COOLDOWN_EXERCISES,
  EXERCISE_MAP,
  MAIN_EXERCISES,
  WARMUP_EXERCISES,
} from '../data/exercises';
import type {
  ConditionOption,
  DurationOption,
  Exercise,
  MuscleFatigueMap,
  MuscleGroup,
  RoutineExerciseItem,
  RoutinePhase,
  RoutinePhaseSummary,
  RpeRating,
  WorkoutLog,
  WorkoutRoutine,
} from '../types/workout';
import { MUSCLE_LABELS } from '../types/workout';

export const ALL_MUSCLES: MuscleGroup[] = ['legs', 'glutes', 'back', 'chest', 'shoulders', 'core'];
const COOLDOWN_HOURS = 48;
const PHASE_TRANSITION_REST_SEC = 15;

const RPE_FATIGUE_MULTIPLIER: Record<RpeRating, number> = {
  easy: 0.8,
  moderate: 1.0,
  hard: 1.25,
};

const DIFFICULTY_FATIGUE_MULTIPLIER: Record<1 | 2 | 3, number> = {
  1: 0.85,
  2: 1.0,
  3: 1.2,
};

/**
 * 최근 48시간 이내의 운동 기록을 분석해 근육군별 피로도(0~100%)를 계산한다.
 * (웜업·쿨다운 스트레칭은 회복/가동성 단계이므로 피로도 누적에서 제외)
 */
export function calculateMuscleFatigue(
  logs: WorkoutLog[],
  now: Date = new Date(),
): MuscleFatigueMap {
  const fatigue: MuscleFatigueMap = {
    legs: 0,
    glutes: 0,
    back: 0,
    chest: 0,
    shoulders: 0,
    core: 0,
  };

  const nowMs = now.getTime();

  for (const log of logs) {
    const logMs = new Date(log.dateIso).getTime();
    if (Number.isNaN(logMs)) continue;

    const hoursAgo = (nowMs - logMs) / (1000 * 60 * 60);
    if (hoursAgo < 0 || hoursAgo >= COOLDOWN_HOURS) continue;

    const decay = Math.max(0, 1 - hoursAgo / COOLDOWN_HOURS);
    const rpeMult = RPE_FATIGUE_MULTIPLIER[log.rpe] ?? 1.0;

    for (const completed of log.completedExercises) {
      const exercise = EXERCISE_MAP[completed.exerciseId];
      if (!exercise) continue;
      if (exercise.phase === 'warmup' || exercise.phase === 'cooldown') continue;

      const equipMult = exercise.equipment === 'kettlebell_16kg' ? 1.38 : 1.0;
      const diffMult = DIFFICULTY_FATIGUE_MULTIPLIER[exercise.difficulty];
      const volumeFactor = Math.min(2.2, Math.max(0.6, completed.setsCompleted / 3));

      for (const muscle of exercise.targetMuscles) {
        const isPrimary = exercise.primaryMuscles.includes(muscle);
        const baseLoad = isPrimary ? 34 : 16;
        fatigue[muscle] += baseLoad * equipMult * diffMult * rpeMult * volumeFactor * decay;
      }
    }
  }

  for (const muscle of ALL_MUSCLES) {
    fatigue[muscle] = Math.min(100, Math.round(fatigue[muscle]));
  }

  return fatigue;
}

export interface OverloadAdjustment {
  repDelta: number;
  workSecDelta: number;
  restSecDelta: number;
  shouldAddRound: boolean;
  consecutiveEasyCount: number;
  note?: string;
}

/**
 * 특정 운동에 대해 최근 2회 연속 '쉬움(easy)' 기록이 있는지 확인해 점진적 과부하를 계산한다.
 */
export function getProgressiveOverloadForExercise(
  exerciseId: string,
  logs: WorkoutLog[],
): OverloadAdjustment {
  const relevantLogs = [...logs]
    .filter((log) => log.completedExercises.some((item) => item.exerciseId === exerciseId))
    .sort((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());

  let consecutiveEasy = 0;
  for (const log of relevantLogs) {
    if (log.rpe === 'easy') {
      consecutiveEasy += 1;
    } else {
      break;
    }
  }

  if (consecutiveEasy >= 2) {
    const exercise = EXERCISE_MAP[exerciseId];
    const isHold = exercise?.defaultReps === null;
    const steps = Math.min(3, Math.floor(consecutiveEasy / 2));
    const repDelta = isHold ? 0 : 2 * steps;
    const workSecDelta = isHold ? 5 * steps : 0;
    const restSecDelta = -5;

    return {
      repDelta,
      workSecDelta,
      restSecDelta,
      shouldAddRound: true,
      consecutiveEasyCount: consecutiveEasy,
      note: isHold ? `+${workSecDelta}초` : `+${repDelta}회`,
    };
  }

  return {
    repDelta: 0,
    workSecDelta: 0,
    restSecDelta: 0,
    shouldAddRound: false,
    consecutiveEasyCount: consecutiveEasy,
  };
}

/**
 * 최근 2회 연속 전체 세션이 '쉬움(easy)'인지 확인하여 라운드 증가를 제안할지 결정한다.
 */
export function hasConsecutiveEasySessions(logs: WorkoutLog[]): boolean {
  if (logs.length < 2) return false;
  const sorted = [...logs].sort(
    (a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime(),
  );
  return sorted[0].rpe === 'easy' && sorted[1].rpe === 'easy';
}

export function computePhaseSummary(
  warmupItems: RoutineExerciseItem[] | undefined,
  mainItems: RoutineExerciseItem[],
  rounds: number,
  roundRestSec: number,
  cooldownItems: RoutineExerciseItem[] | undefined,
): RoutinePhaseSummary {
  const wu = warmupItems ?? [];
  const cd = cooldownItems ?? [];

  let warmupSec = 0;
  wu.forEach((item, idx) => {
    const isLast = idx === wu.length - 1;
    warmupSec += item.sets * item.workSec + (isLast ? PHASE_TRANSITION_REST_SEC : item.sets * item.restSec);
  });

  let mainSec = 0;
  for (let r = 0; r < rounds; r++) {
    mainItems.forEach((item, idx) => {
      for (let s = 0; s < item.sets; s++) {
        const isLastOfRound = idx === mainItems.length - 1 && s === item.sets - 1;
        const isVeryLastMain = isLastOfRound && r === rounds - 1;
        const restAfter = isVeryLastMain
          ? cd.length > 0
            ? PHASE_TRANSITION_REST_SEC
            : 0
          : isLastOfRound
            ? roundRestSec
            : item.restSec;
        mainSec += item.workSec + restAfter;
      }
    });
  }

  let cooldownSec = 0;
  cd.forEach((item, idx) => {
    const isLast = idx === cd.length - 1;
    cooldownSec += item.sets * item.workSec + (isLast ? 0 : item.sets * item.restSec);
  });

  return {
    warmupSec,
    mainSec,
    cooldownSec,
    warmupMin: wu.length > 0 ? Math.max(1, Math.round(warmupSec / 60)) : 0,
    mainMin: Math.max(1, Math.round(mainSec / 60)),
    cooldownMin: cd.length > 0 ? Math.max(1, Math.round(cooldownSec / 60)) : 0,
  };
}

export function estimateRoutineMinutes(
  items: RoutineExerciseItem[],
  rounds: number,
  roundRestSec: number,
  warmupItems?: RoutineExerciseItem[],
  cooldownItems?: RoutineExerciseItem[],
): number {
  const summary = computePhaseSummary(warmupItems, items, rounds, roundRestSec, cooldownItems);
  const totalSec = summary.warmupSec + summary.mainSec + summary.cooldownSec;
  return Math.max(1, Math.round(totalSec / 60));
}

export interface FlattenedStep {
  stepIndex: number;
  phase: RoutinePhase;
  phaseStepIndex: number;
  phaseTotalSteps: number;
  exerciseId: string;
  round: number;
  totalRounds: number;
  setNumber: number;
  totalSets: number;
  workSec: number;
  restSec: number;
  reps: number | null;
  progressionNote?: string;
}

/**
 * 3단계 코스(웜업 → 본 운동 → 스트레칭)를 플레이어가 순차 실행할 수 있는 평탄화된 스텝 배열로 변환한다.
 */
export function flattenRoutineToSteps(routine: WorkoutRoutine): FlattenedStep[] {
  const steps: FlattenedStep[] = [];
  let idx = 0;

  const warmupItems = routine.warmupItems ?? [];
  const cooldownItems = routine.cooldownItems ?? [];

  // Stage 1: Warmup (1회 순차)
  const warmupTotal = warmupItems.reduce((sum, it) => sum + it.sets, 0);
  let wuCursor = 0;
  for (let i = 0; i < warmupItems.length; i++) {
    const item = warmupItems[i];
    for (let s = 1; s <= item.sets; s++) {
      const isLastWarmup = i === warmupItems.length - 1 && s === item.sets;
      steps.push({
        stepIndex: idx++,
        phase: 'warmup',
        phaseStepIndex: wuCursor++,
        phaseTotalSteps: warmupTotal,
        exerciseId: item.exerciseId,
        round: 1,
        totalRounds: 1,
        setNumber: s,
        totalSets: item.sets,
        workSec: item.workSec,
        restSec: isLastWarmup ? PHASE_TRANSITION_REST_SEC : item.restSec,
        reps: item.reps,
      });
    }
  }

  // Stage 2: Main Workout (rounds회 순환)
  const mainTotal =
    routine.rounds * routine.items.reduce((sum, it) => sum + it.sets, 0);
  let mainCursor = 0;
  for (let round = 1; round <= routine.rounds; round++) {
    for (let itemIdx = 0; itemIdx < routine.items.length; itemIdx++) {
      const item = routine.items[itemIdx];
      for (let setNum = 1; setNum <= item.sets; setNum++) {
        const isLastStepOfRound =
          itemIdx === routine.items.length - 1 && setNum === item.sets;
        const isVeryLastMainStep = isLastStepOfRound && round === routine.rounds;

        const restAfter = isVeryLastMainStep
          ? cooldownItems.length > 0
            ? PHASE_TRANSITION_REST_SEC
            : 0
          : isLastStepOfRound
            ? routine.roundRestSec
            : item.restSec;

        steps.push({
          stepIndex: idx++,
          phase: 'main',
          phaseStepIndex: mainCursor++,
          phaseTotalSteps: mainTotal,
          exerciseId: item.exerciseId,
          round,
          totalRounds: routine.rounds,
          setNumber: setNum,
          totalSets: item.sets,
          workSec: item.workSec,
          restSec: restAfter,
          reps: item.reps,
          progressionNote: item.progressionNote,
        });
      }
    }
  }

  // Stage 3: Cooldown Stretching (1회 순차)
  const cooldownTotal = cooldownItems.reduce((sum, it) => sum + it.sets, 0);
  let cdCursor = 0;
  for (let i = 0; i < cooldownItems.length; i++) {
    const item = cooldownItems[i];
    for (let s = 1; s <= item.sets; s++) {
      const isVeryLast = i === cooldownItems.length - 1 && s === item.sets;
      steps.push({
        stepIndex: idx++,
        phase: 'cooldown',
        phaseStepIndex: cdCursor++,
        phaseTotalSteps: cooldownTotal,
        exerciseId: item.exerciseId,
        round: 1,
        totalRounds: 1,
        setNumber: s,
        totalSets: item.sets,
        workSec: item.workSec,
        restSec: isVeryLast ? 0 : item.restSec,
        reps: item.reps,
      });
    }
  }

  return steps;
}

function collectTargetMuscles(items: RoutineExerciseItem[]): MuscleGroup[] {
  const set = new Set<MuscleGroup>();
  for (const item of items) {
    const ex = EXERCISE_MAP[item.exerciseId];
    if (!ex) continue;
    for (const m of ex.primaryMuscles) set.add(m);
  }
  return Array.from(set);
}

function buildItemWithOverload(
  exercise: Exercise,
  logs: WorkoutLog[],
  baseRestOffset = 0,
  sets = 1,
): RoutineExerciseItem {
  const overload = getProgressiveOverloadForExercise(exercise.id, logs);
  const workSec = exercise.defaultWorkSec + overload.workSecDelta;
  const restSec = Math.max(10, exercise.defaultRestSec + baseRestOffset + overload.restSecDelta);
  const reps = exercise.defaultReps !== null ? exercise.defaultReps + overload.repDelta : null;

  return {
    exerciseId: exercise.id,
    workSec,
    restSec,
    reps,
    sets,
    phase: 'main',
    progressionNote: overload.note,
  };
}

type SplitFocus =
  | 'upper_core_recovery'
  | 'lower_core_split'
  | 'core_gentle'
  | 'full_body_fatburn';

function buildWarmupItems(
  durationMinutes: DurationOption,
  focus: SplitFocus,
  excludedSet: ReadonlySet<string> = new Set(),
  variantIndex = 0,
): RoutineExerciseItem[] {
  const orderedIds =
    focus === 'upper_core_recovery'
      ? [
          'wu_arm_circles',
          'wu_scapular_warmup',
          'wu_cat_cow',
          'wu_hip_hinge_reach',
          'wu_squat_reach',
          'wu_dynamic_march',
        ]
      : focus === 'lower_core_split'
        ? [
            'wu_hip_hinge_reach',
            'wu_squat_reach',
            'wu_dynamic_march',
            'wu_cat_cow',
            'wu_arm_circles',
            'wu_scapular_warmup',
          ]
        : [
            'wu_cat_cow',
            'wu_squat_reach',
            'wu_arm_circles',
            'wu_hip_hinge_reach',
            'wu_dynamic_march',
            'wu_scapular_warmup',
          ];

  const count = durationMinutes === 10 ? 3 : 4;
  const workSec = durationMinutes === 10 ? 30 : durationMinutes === 20 ? 35 : 45;
  const restSec = 10;

  const shift = variantIndex > 0 ? variantIndex % orderedIds.length : 0;
  const rotatedIds = [...orderedIds.slice(shift), ...orderedIds.slice(0, shift)];

  const allowed = rotatedIds
    .map((id) => EXERCISE_MAP[id])
    .filter((ex): ex is Exercise => Boolean(ex) && !excludedSet.has(ex.id));
  const pool = allowed.length > 0 ? allowed : WARMUP_EXERCISES;

  return pool.slice(0, Math.min(count, pool.length)).map((ex) => ({
    exerciseId: ex.id,
    workSec,
    restSec,
    reps: null,
    sets: 1,
    phase: 'warmup',
  }));
}

function buildCooldownItems(
  durationMinutes: DurationOption,
  focus: SplitFocus,
  excludedSet: ReadonlySet<string> = new Set(),
  variantIndex = 0,
): RoutineExerciseItem[] {
  const orderedIds =
    focus === 'upper_core_recovery'
      ? [
          'cd_child_pose',
          'cd_chest_opener',
          'cd_cobra_stretch',
          'cd_knee_to_chest',
          'cd_hamstring_stretch',
          'cd_hip_flexor_stretch',
        ]
      : focus === 'lower_core_split'
        ? [
            'cd_hamstring_stretch',
            'cd_hip_flexor_stretch',
            'cd_knee_to_chest',
            'cd_child_pose',
            'cd_cobra_stretch',
            'cd_chest_opener',
          ]
        : [
            'cd_child_pose',
            'cd_hamstring_stretch',
            'cd_hip_flexor_stretch',
            'cd_cobra_stretch',
            'cd_knee_to_chest',
            'cd_chest_opener',
          ];

  const count = durationMinutes === 10 ? 3 : 4;
  const workSec = durationMinutes === 10 ? 35 : durationMinutes === 20 ? 40 : 50;
  const restSec = durationMinutes === 30 ? 10 : 5;

  const shift = variantIndex > 0 ? variantIndex % orderedIds.length : 0;
  const rotatedIds = [...orderedIds.slice(shift), ...orderedIds.slice(0, shift)];

  const allowed = rotatedIds
    .map((id) => EXERCISE_MAP[id])
    .filter((ex): ex is Exercise => Boolean(ex) && !excludedSet.has(ex.id));
  const pool = allowed.length > 0 ? allowed : COOLDOWN_EXERCISES;

  return pool.slice(0, Math.min(count, pool.length)).map((ex) => ({
    exerciseId: ex.id,
    workSec,
    restSec,
    reps: null,
    sets: 1,
    phase: 'cooldown',
  }));
}

/**
 * 선택한 목표 시간(10분/20분/30분)에 정확히 맞도록 본 운동의 세트 시간·휴식·라운드 휴식을 자동 보정한다.
 */
function calibrateCourseDuration(
  warmupItems: RoutineExerciseItem[],
  mainItems: RoutineExerciseItem[],
  rounds: number,
  roundRestSec: number,
  cooldownItems: RoutineExerciseItem[],
  targetTotalSec: number,
): { items: RoutineExerciseItem[]; roundRestSec: number; summary: RoutinePhaseSummary } {
  const items = mainItems.map((it) => ({ ...it }));
  let adjRoundRest = roundRestSec;

  const getTotal = () => {
    const s = computePhaseSummary(warmupItems, items, rounds, adjRoundRest, cooldownItems);
    return { s, total: s.warmupSec + s.mainSec + s.cooldownSec };
  };

  for (let pass = 0; pass < 16; pass++) {
    const { total } = getTotal();
    const diff = targetTotalSec - total;
    if (Math.abs(diff) <= 18) break;

    if (diff > 0) {
      // 시간이 부족하면 본 운동 작업 시간(최대 55초) → 세트 휴식(최대 25초) → 라운드 휴식(최대 60초) 순으로 확장
      let changed = false;
      for (const it of items) {
        if (getTotal().total >= targetTotalSec - 12) break;
        if (it.workSec < 55) {
          it.workSec = Math.min(55, it.workSec + 5);
          changed = true;
        }
      }
      if (getTotal().total < targetTotalSec - 15) {
        for (const it of items) {
          if (getTotal().total >= targetTotalSec - 12) break;
          if (it.restSec < 25) {
            it.restSec = Math.min(25, it.restSec + 5);
            changed = true;
          }
        }
      }
      if (getTotal().total < targetTotalSec - 15 && rounds > 1 && adjRoundRest < 60) {
        adjRoundRest = Math.min(60, adjRoundRest + 5);
        changed = true;
      }
      if (!changed) break;
    } else {
      // 시간이 넘치면 라운드 휴식(최소 20초) → 세트 휴식(최소 10초) → 작업 시간(최소 30초) 순으로 조절
      let changed = false;
      if (rounds > 1 && adjRoundRest > 20) {
        adjRoundRest = Math.max(20, adjRoundRest - 5);
        changed = true;
      }
      if (getTotal().total > targetTotalSec + 15) {
        for (const it of items) {
          if (getTotal().total <= targetTotalSec + 12) break;
          if (it.restSec > 10) {
            it.restSec = Math.max(10, it.restSec - 5);
            changed = true;
          }
        }
      }
      if (getTotal().total > targetTotalSec + 15) {
        for (const it of items) {
          if (getTotal().total <= targetTotalSec + 12) break;
          if (it.workSec > 30) {
            it.workSec = Math.max(30, it.workSec - 5);
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
  }

  return {
    items,
    roundRestSec: adjRoundRest,
    summary: computePhaseSummary(warmupItems, items, rounds, adjRoundRest, cooldownItems),
  };
}

/**
 * 고정 프리셋 루틴 2종 (보유 장비 여부에 따라 케틀벨 / 맨몸 서킷 + 웜업·스트레칭 자동 구성, 플랭크 × 10 단독 유지)
 */
export function getPresetRoutines(
  logs: WorkoutLog[] = [],
  hasKettlebell = true,
  kettlebellWeightKg = 16,
  excludedExerciseIds: string[] = [],
): WorkoutRoutine[] {
  const excludedSet = new Set(excludedExerciseIds);
  const preferredCircuitIds = hasKettlebell
    ? [
        'kb_goblet_squat',
        'kb_two_hand_swing',
        'kb_rdl',
        'kb_one_arm_row',
        'bw_plank',
        'kb_sumo_deadlift',
        'kb_floor_press',
        'kb_halo',
        'bw_deadbug',
      ]
    : [
        'bw_squat',
        'bw_reverse_lunge',
        'bw_pushup',
        'bw_superman_ytw',
        'bw_plank',
        'bw_sumo_squat',
        'bw_wide_pushup',
        'bw_shoulder_tap',
        'bw_deadbug',
      ];

  const mainCircuitPool = preferredCircuitIds
    .map((id) => EXERCISE_MAP[id])
    .filter((ex): ex is Exercise => Boolean(ex) && !excludedSet.has(ex.id));

  const mainCircuitExercises =
    mainCircuitPool.length >= 3
      ? mainCircuitPool.slice(0, 5)
      : preferredCircuitIds
          .slice(0, 5)
          .map((id) => EXERCISE_MAP[id])
          .filter((ex): ex is Exercise => Boolean(ex));

  const rawCircuitItems = mainCircuitExercises.map((ex) => buildItemWithOverload(ex, logs, 0, 1));

  const circuitWarmup = buildWarmupItems(20, 'full_body_fatburn', excludedSet);
  const circuitCooldown = buildCooldownItems(20, 'full_body_fatburn', excludedSet);
  const calibratedCircuit = calibrateCourseDuration(
    circuitWarmup,
    rawCircuitItems,
    3,
    45,
    circuitCooldown,
    20 * 60,
  );
  const circuitTotalSec =
    calibratedCircuit.summary.warmupSec +
    calibratedCircuit.summary.mainSec +
    calibratedCircuit.summary.cooldownSec;

  const mainCircuitRoutine: WorkoutRoutine = {
    id: hasKettlebell ? 'preset_kb_standard_circuit' : 'preset_bw_standard_circuit',
    title: hasKettlebell ? `${kettlebellWeightKg}kg 서킷 + 플랭크` : '맨몸 서킷 + 플랭크',
    subtitle: '20분 · 3단계 풀코스',
    reason: '웜업 · 전신 서킷 · 스트레칭',
    isPreset: true,
    durationMinutes: 20,
    rounds: 3,
    roundRestSec: calibratedCircuit.roundRestSec,
    warmupItems: circuitWarmup,
    items: calibratedCircuit.items,
    cooldownItems: circuitCooldown,
    phaseSummary: calibratedCircuit.summary,
    estimatedMinutes: Math.max(1, Math.round(circuitTotalSec / 60)),
    targetMuscles: collectTargetMuscles(calibratedCircuit.items),
  };

  const plankEx = EXERCISE_MAP['bw_plank'];
  const plankOverload = getProgressiveOverloadForExercise('bw_plank', logs);
  const plankItem: RoutineExerciseItem = {
    exerciseId: plankEx.id,
    workSec: 30 + plankOverload.workSecDelta,
    restSec: Math.max(8, 10 + (plankOverload.restSecDelta < 0 ? -2 : 0)),
    reps: null,
    sets: 10,
    phase: 'main',
    progressionNote: plankOverload.note,
  };

  const plankSummary = computePhaseSummary(undefined, [plankItem], 1, 0, undefined);

  const plankSoloRoutine: WorkoutRoutine = {
    id: 'preset_plank_10x',
    title: '플랭크 × 10',
    subtitle: '30초 / 휴식 10초',
    reason: '코어 집중',
    isPreset: true,
    durationMinutes: 10,
    rounds: 1,
    roundRestSec: 0,
    items: [plankItem],
    phaseSummary: plankSummary,
    estimatedMinutes: estimateRoutineMinutes([plankItem], 1, 0),
    targetMuscles: ['core'],
  };

  return [mainCircuitRoutine, plankSoloRoutine];
}

/**
 * 부위별 피로도 + 2-Tap 컨디션 체크 + 보유 장비 + 점진적 과부하 기반
 * 3단계 자동 코스 (웜업 → 본 운동 → 스트레칭) 스마트 추천 엔진
 */
export function generateSmartRoutine(params: {
  durationMinutes: DurationOption;
  condition: ConditionOption;
  logs: WorkoutLog[];
  hasKettlebell?: boolean;
  kettlebellWeightKg?: number;
  /** 비선호/환경 제약으로 추천에서 제외할 운동 ID 목록 */
  excludedExerciseIds?: string[];
  /** 다른 조합 셔플 인덱스 (0 = 기본 최적 추천, 1+ = 균형 잡힌 대안 조합) */
  variantIndex?: number;
  now?: Date;
}): WorkoutRoutine {
  const {
    durationMinutes,
    condition,
    logs,
    hasKettlebell = true,
    kettlebellWeightKg = 16,
    excludedExerciseIds = [],
    variantIndex = 0,
    now = new Date(),
  } = params;
  const excludedSet = new Set(excludedExerciseIds);
  const fatigue = calculateMuscleFatigue(logs, now);

  // 최근 7일(168시간) 내 수행한 본 운동 종목 다양성 순환 페널티 계산
  const recencyPenalty = new Map<string, number>();
  const nowMs = now.getTime();
  const recent7dLogs = [...logs]
    .filter((l) => {
      const ms = new Date(l.dateIso).getTime();
      if (Number.isNaN(ms)) return false;
      const hrs = (nowMs - ms) / (1000 * 60 * 60);
      return hrs >= 0 && hrs < 168;
    })
    .sort((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());

  recent7dLogs.forEach((log, logRank) => {
    const stepPenalty = logRank === 0 ? 28 : 12;
    for (const item of log.completedExercises) {
      const prev = recencyPenalty.get(item.exerciseId) ?? 0;
      recencyPenalty.set(item.exerciseId, Math.min(40, prev + stepPenalty));
    }
  });

  // 본 운동 후보군 (웜업/스트레칭 제외 + 보유 장비 필터 + 사용자 비선호/제외 필터)
  const equipmentFiltered = hasKettlebell
    ? MAIN_EXERCISES
    : MAIN_EXERCISES.filter((ex) => ex.equipment === 'bodyweight');
  const nonExcluded = equipmentFiltered.filter((ex) => !excludedSet.has(ex.id));
  const availableExercises = nonExcluded.length >= 3 ? nonExcluded : equipmentFiltered;

  const lowerFatigue = Math.max(fatigue.legs, fatigue.glutes);
  const upperFatigue = Math.max(fatigue.chest, fatigue.shoulders, fatigue.back);
  const coreFatigue = fatigue.core;

  let focus: SplitFocus;
  let title: string;
  let subtitle: string;
  let reason: string;

  if (condition === 'tired') {
    focus = lowerFatigue >= 45 ? 'upper_core_recovery' : 'core_gentle';
    title = focus === 'upper_core_recovery' ? '상체 · 코어 리커버리' : '코어 · 컨디셔닝';
    subtitle = `${durationMinutes}분 · 3단계 풀코스`;
    reason = lowerFatigue >= 45 ? `하체 회복 (${lowerFatigue}%)` : '컨디션 회복 중심';
  } else if (lowerFatigue >= 45 && lowerFatigue >= upperFatigue + 10) {
    focus = 'upper_core_recovery';
    title = '상체 · 코어 분할';
    subtitle = `${durationMinutes}분 · 3단계 풀코스`;
    const fatiguedLabels = (['legs', 'glutes', 'back'] as MuscleGroup[])
      .filter((m) => fatigue[m] >= 40)
      .map((m) => `${MUSCLE_LABELS[m]} ${fatigue[m]}%`)
      .join(' · ');
    reason = `${fatiguedLabels || `하체 ${lowerFatigue}%`} 회복 중 → 상체·코어 집중`;
  } else if (upperFatigue >= 50 && lowerFatigue < 40) {
    focus = 'lower_core_split';
    title =
      condition === 'good' && hasKettlebell
        ? `${kettlebellWeightKg}kg 하체 · 둔근`
        : '하체 · 코어 분할';
    subtitle = `${durationMinutes}분 · 3단계 풀코스`;
    reason = `상체 회복 중 (${upperFatigue}%) → 하체·둔근 집중`;
  } else {
    focus = 'full_body_fatburn';
    title =
      condition === 'good'
        ? hasKettlebell
          ? `${kettlebellWeightKg}kg 전신 서킷`
          : '전신 고강도 서킷'
        : hasKettlebell
          ? '전신 밸런스 서킷'
          : '맨몸 전신 서킷';
    subtitle = `${durationMinutes}분 · 3단계 풀코스`;
    reason = coreFatigue >= 55 ? `코어 회복 중 (${coreFatigue}%) → 대근육 중심` : '전 부위 컨디션 최적';
  }

  const exerciseCount = durationMinutes === 10 ? 3 : durationMinutes === 20 ? 5 : 6;
  let rounds = durationMinutes === 10 ? 2 : durationMinutes === 20 ? 3 : 4;
  let roundRestSec = durationMinutes === 10 ? 25 : durationMinutes === 20 ? 40 : 45;
  const restOffset = durationMinutes === 10 ? 0 : 0;

  const globalEasyBoost = hasConsecutiveEasySessions(logs) && condition !== 'tired';
  if (globalEasyBoost) {
    rounds += 1;
    roundRestSec = Math.max(20, roundRestSec - 10);
    reason += ' · +1R 업그레이드';
  }

  const scored = availableExercises.map((ex) => {
    let score = 100;

    if (condition === 'tired') {
      if (ex.equipment === 'kettlebell_16kg') score -= 120;
      if (ex.difficulty === 3) score -= 25;
      if (ex.difficulty === 1) score += 15;
    } else if (condition === 'good') {
      if (ex.equipment === 'kettlebell_16kg') score += 35;
      if (ex.difficulty >= 2) score += 10;
    } else {
      if (ex.equipment === 'kettlebell_16kg') score += 10;
    }

    if (focus === 'upper_core_recovery') {
      if (ex.category === 'upper' || ex.category === 'core') {
        score += 45;
      } else {
        score -= 70;
      }
      if (ex.equipment === 'bodyweight' && (ex.category === 'upper' || ex.category === 'core')) {
        score += 25;
      }
      if (fatigue.back >= 40 && ex.id === 'kb_one_arm_row') {
        score -= 40;
      }
    } else if (focus === 'lower_core_split') {
      if (ex.category === 'lower' || ex.category === 'core') {
        score += 40;
      } else if (ex.category === 'full_body') {
        score += 15;
      } else {
        score -= 60;
      }
    } else if (focus === 'core_gentle') {
      if (ex.category === 'core') score += 40;
      else if (ex.difficulty === 1) score += 25;
    } else {
      if (ex.category === 'full_body' || ex.category === 'lower') score += 20;
      if (ex.category === 'upper' || ex.category === 'core') score += 12;
    }

    const primaryAvgFatigue =
      ex.primaryMuscles.reduce((sum, m) => sum + fatigue[m], 0) /
      Math.max(1, ex.primaryMuscles.length);
    score -= primaryAvgFatigue * 0.9;

    if (
      focus === 'upper_core_recovery' &&
      [
        'bw_pushup',
        'bw_superman_ytw',
        'bw_reverse_snow_angel',
        'bw_plank',
        'bw_side_plank',
        'bw_deadbug',
        'bw_pike_pushup',
        'bw_birddog',
      ].includes(ex.id)
    ) {
      score += 18;
    }

    score -= recencyPenalty.get(ex.id) ?? 0;

    if (variantIndex > 0) {
      let hash = 0;
      for (let i = 0; i < ex.id.length; i++) {
        hash = (hash * 31 + ex.id.charCodeAt(i)) % 997;
      }
      const jitter = ((hash + variantIndex * 73) % 41) - 20;
      score += jitter;
    }

    return { exercise: ex, score };
  }).sort((a, b) => b.score - a.score);

  const picked: Exercise[] = [];
  const pickedIds = new Set<string>();

  const tryPick = (predicate: (ex: Exercise) => boolean) => {
    const found = scored.find((entry) => !pickedIds.has(entry.exercise.id) && predicate(entry.exercise));
    if (found) {
      picked.push(found.exercise);
      pickedIds.add(found.exercise.id);
    }
  };

  if (focus === 'upper_core_recovery') {
    tryPick((ex) => ex.category === 'upper' && ex.equipment === 'bodyweight' && ex.targetMuscles.includes('chest'));
    tryPick((ex) => ex.category === 'upper' && ex.equipment === 'bodyweight' && ex.targetMuscles.includes('back'));
    tryPick((ex) => ex.category === 'core' && ex.equipment === 'bodyweight');
    if (exerciseCount >= 4) {
      tryPick((ex) => ex.category === 'core' && ex.id !== 'bw_plank');
    }
    if (exerciseCount >= 5) {
      tryPick((ex) => ex.category === 'upper');
    }
  } else if (focus === 'full_body_fatburn') {
    if (condition === 'good' && hasKettlebell) {
      tryPick((ex) => ex.equipment === 'kettlebell_16kg' && ex.category === 'lower');
      tryPick((ex) => ex.equipment === 'kettlebell_16kg' && ex.category === 'full_body');
      tryPick((ex) => ex.equipment === 'kettlebell_16kg' && ex.category === 'upper');
      if (exerciseCount >= 4) tryPick((ex) => ex.category === 'core');
      if (exerciseCount >= 5) tryPick((ex) => ex.equipment === 'kettlebell_16kg' || ex.category === 'upper');
    } else if (!hasKettlebell) {
      tryPick((ex) => ex.category === 'lower' && ex.difficulty >= (condition === 'good' ? 2 : 1));
      tryPick((ex) => ex.category === 'upper' && ex.targetMuscles.includes('chest'));
      tryPick((ex) => ex.category === 'upper' && ex.targetMuscles.includes('back'));
      if (exerciseCount >= 4) tryPick((ex) => ex.category === 'core');
      if (exerciseCount >= 5) tryPick((ex) => ex.category === 'lower');
    } else {
      tryPick((ex) => ex.equipment === 'kettlebell_16kg');
      tryPick((ex) => ex.equipment === 'bodyweight' && ex.category === 'upper');
      tryPick((ex) => ex.equipment === 'kettlebell_16kg' && ex.category !== picked[0]?.category);
      if (exerciseCount >= 4) tryPick((ex) => ex.equipment === 'bodyweight' && ex.category === 'core');
      if (exerciseCount >= 5) tryPick((ex) => ex.equipment === 'bodyweight' && ex.category === 'lower');
    }
  } else if (focus === 'lower_core_split') {
    if (condition !== 'tired') {
      tryPick((ex) => ex.equipment === 'kettlebell_16kg' && ex.category === 'lower');
    }
    tryPick((ex) => ex.category === 'lower' && ex.equipment === 'bodyweight');
    tryPick((ex) => ex.category === 'core');
  } else {
    tryPick((ex) => ex.id === 'bw_deadbug' || ex.category === 'core');
    tryPick((ex) => ex.id === 'bw_glute_bridge' || ex.category === 'lower');
    tryPick((ex) => ex.id === 'bw_superman_ytw' || ex.category === 'upper');
  }

  for (const entry of scored) {
    if (picked.length >= exerciseCount) break;
    if (pickedIds.has(entry.exercise.id)) continue;
    if (condition === 'tired' && entry.exercise.equipment === 'kettlebell_16kg') continue;
    picked.push(entry.exercise);
    pickedIds.add(entry.exercise.id);
  }

  picked.sort((a, b) => {
    const order = (ex: Exercise) => (ex.category === 'core' ? 2 : ex.equipment === 'kettlebell_16kg' ? 0 : 1);
    return order(a) - order(b);
  });

  const rawMainItems = picked.map((ex) => buildItemWithOverload(ex, logs, restOffset, 1));
  const warmupItems = buildWarmupItems(durationMinutes, focus, excludedSet, variantIndex);
  const cooldownItems = buildCooldownItems(durationMinutes, focus, excludedSet, variantIndex);

  // 선택한 시간(10분/20분/30분)을 3단계 전체 합계가 정확히 채우도록 자동 보정
  const targetSec = durationMinutes * 60;
  const calibrated = calibrateCourseDuration(
    warmupItems,
    rawMainItems,
    rounds,
    roundRestSec,
    cooldownItems,
    targetSec,
  );
  const totalSec =
    calibrated.summary.warmupSec + calibrated.summary.mainSec + calibrated.summary.cooldownSec;

  return {
    id: `smart_${focus}_${durationMinutes}_${condition}_${hasKettlebell ? `kb${kettlebellWeightKg}` : 'bw'}_v${variantIndex}`,
    title,
    subtitle,
    reason,
    durationMinutes,
    condition,
    rounds,
    roundRestSec: calibrated.roundRestSec,
    warmupItems,
    items: calibrated.items,
    cooldownItems,
    phaseSummary: calibrated.summary,
    estimatedMinutes: Math.max(1, Math.round(totalSec / 60)),
    targetMuscles: collectTargetMuscles(calibrated.items),
  };
}

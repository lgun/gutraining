import { EXERCISES, EXERCISE_MAP } from '../data/exercises';
import type {
  ConditionOption,
  DurationOption,
  Exercise,
  MuscleFatigueMap,
  MuscleGroup,
  RoutineExerciseItem,
  RpeRating,
  WorkoutLog,
  WorkoutRoutine,
} from '../types/workout';
import { MUSCLE_LABELS } from '../types/workout';

export const ALL_MUSCLES: MuscleGroup[] = ['legs', 'glutes', 'back', 'chest', 'shoulders', 'core'];
const COOLDOWN_HOURS = 48;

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
    // 미래 로그나 48시간이 지난 로그는 쿨다운 완료로 간주
    if (hoursAgo < 0 || hoursAgo >= COOLDOWN_HOURS) continue;

    const decay = Math.max(0, 1 - hoursAgo / COOLDOWN_HOURS);
    const rpeMult = RPE_FATIGUE_MULTIPLIER[log.rpe] ?? 1.0;

    for (const completed of log.completedExercises) {
      const exercise = EXERCISE_MAP[completed.exerciseId];
      if (!exercise) continue;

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

export function estimateRoutineMinutes(
  items: RoutineExerciseItem[],
  rounds: number,
  roundRestSec: number,
): number {
  let singleRoundSec = 0;
  for (const item of items) {
    singleRoundSec += item.sets * (item.workSec + item.restSec);
  }
  const totalSec = singleRoundSec * rounds + Math.max(0, rounds - 1) * roundRestSec;
  return Math.max(1, Math.round(totalSec / 60));
}

export interface FlattenedStep {
  stepIndex: number;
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
 * 루틴을 플레이어가 순차 실행할 수 있는 평탄화된 스텝 배열로 변환한다.
 */
export function flattenRoutineToSteps(routine: WorkoutRoutine): FlattenedStep[] {
  const steps: FlattenedStep[] = [];
  let idx = 0;

  for (let round = 1; round <= routine.rounds; round++) {
    for (let itemIdx = 0; itemIdx < routine.items.length; itemIdx++) {
      const item = routine.items[itemIdx];
      for (let setNum = 1; setNum <= item.sets; setNum++) {
        const isLastStepOfRound =
          itemIdx === routine.items.length - 1 && setNum === item.sets;
        const isVeryLastStep = isLastStepOfRound && round === routine.rounds;

        const restAfter = isVeryLastStep
          ? 0
          : isLastStepOfRound
            ? routine.roundRestSec
            : item.restSec;

        steps.push({
          stepIndex: idx++,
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
    progressionNote: overload.note,
  };
}

/**
 * 고정 프리셋 루틴 2종 (보유 장비 여부에 따라 케틀벨 / 맨몸 서킷 자동 구성)
 */
export function getPresetRoutines(
  logs: WorkoutLog[] = [],
  hasKettlebell = true,
  kettlebellWeightKg = 16,
): WorkoutRoutine[] {
  const mainCircuitIds = hasKettlebell
    ? ['kb_goblet_squat', 'kb_two_hand_swing', 'kb_rdl', 'kb_one_arm_row', 'bw_plank']
    : ['bw_squat', 'bw_reverse_lunge', 'bw_pushup', 'bw_superman_ytw', 'bw_plank'];

  const circuitItems = mainCircuitIds
    .map((id) => EXERCISE_MAP[id])
    .filter((ex): ex is Exercise => Boolean(ex))
    .map((ex) => buildItemWithOverload(ex, logs, 0, 1));

  const mainCircuitRoutine: WorkoutRoutine = {
    id: hasKettlebell ? 'preset_kb_standard_circuit' : 'preset_bw_standard_circuit',
    title: hasKettlebell ? `${kettlebellWeightKg}kg 서킷 + 플랭크` : '맨몸 서킷 + 플랭크',
    subtitle: '3라운드 · 5종목',
    reason: '전신 · 코어 균형',
    isPreset: true,
    durationMinutes: 20,
    rounds: 3,
    roundRestSec: 45,
    items: circuitItems,
    estimatedMinutes: estimateRoutineMinutes(circuitItems, 3, 45),
    targetMuscles: collectTargetMuscles(circuitItems),
  };

  const plankEx = EXERCISE_MAP['bw_plank'];
  const plankOverload = getProgressiveOverloadForExercise('bw_plank', logs);
  const plankItem: RoutineExerciseItem = {
    exerciseId: plankEx.id,
    workSec: 30 + plankOverload.workSecDelta,
    restSec: Math.max(8, 10 + (plankOverload.restSecDelta < 0 ? -2 : 0)),
    reps: null,
    sets: 10,
    progressionNote: plankOverload.note,
  };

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
    estimatedMinutes: estimateRoutineMinutes([plankItem], 1, 0),
    targetMuscles: ['core'],
  };

  return [mainCircuitRoutine, plankSoloRoutine];
}

/**
 * 부위별 피로도 + 2-Tap 컨디션 체크 + 보유 장비 + 점진적 과부하 기반 스마트 루틴 추천 엔진
 */
export function generateSmartRoutine(params: {
  durationMinutes: DurationOption;
  condition: ConditionOption;
  logs: WorkoutLog[];
  hasKettlebell?: boolean;
  kettlebellWeightKg?: number;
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
    variantIndex = 0,
    now = new Date(),
  } = params;
  const fatigue = calculateMuscleFatigue(logs, now);

  // 최근 7일(168시간) 내 수행한 종목 다양성 순환 페널티 계산 (매 세션 동일 종목 반복 방지)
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

  // 보유 장비 필터: 케틀벨이 없으면 맨몸 운동만 후보군에 포함
  const availableExercises = hasKettlebell
    ? EXERCISES
    : EXERCISES.filter((ex) => ex.equipment === 'bodyweight');

  const lowerFatigue = Math.max(fatigue.legs, fatigue.glutes);
  const upperFatigue = Math.max(fatigue.chest, fatigue.shoulders, fatigue.back);
  const coreFatigue = fatigue.core;

  type SplitFocus = 'upper_core_recovery' | 'lower_core_split' | 'core_gentle' | 'full_body_fatburn';
  let focus: SplitFocus;
  let title: string;
  let subtitle: string;
  let reason: string;

  if (condition === 'tired') {
    focus = lowerFatigue >= 45 ? 'upper_core_recovery' : 'core_gentle';
    title = focus === 'upper_core_recovery' ? '상체 · 코어 리커버리' : '코어 · 컨디셔닝';
    subtitle = `${durationMinutes}분 · 가벼운 강도`;
    reason = lowerFatigue >= 45 ? `하체 회복 (${lowerFatigue}%)` : '컨디션 회복 중심';
  } else if (lowerFatigue >= 45 && lowerFatigue >= upperFatigue + 10) {
    focus = 'upper_core_recovery';
    title = '상체 · 코어 분할';
    subtitle = `${durationMinutes}분 · 하체 회복`;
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
    subtitle = `${durationMinutes}분 · 상체 회복`;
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
    subtitle = `${durationMinutes}분`;
    reason = coreFatigue >= 55 ? `코어 회복 중 (${coreFatigue}%) → 대근육 중심` : '전 부위 컨디션 최적';
  }

  const exerciseCount = durationMinutes === 10 ? 3 : durationMinutes === 20 ? 5 : 6;
  let rounds = durationMinutes === 10 ? 2 : durationMinutes === 20 ? 3 : 4;
  let roundRestSec = durationMinutes === 10 ? 25 : durationMinutes === 20 ? 40 : 45;
  let restOffset = durationMinutes === 10 ? -5 : 0;

  const globalEasyBoost = hasConsecutiveEasySessions(logs) && condition !== 'tired';
  if (globalEasyBoost) {
    rounds += 1;
    roundRestSec = Math.max(20, roundRestSec - 10);
    reason += ' · +1R 업그레이드';
  }

  const scored = availableExercises.map((ex) => {
    let score = 100;

    // 1) 컨디션 기반 장비 적합성
    if (condition === 'tired') {
      if (ex.equipment === 'kettlebell_16kg') score -= 120;
      if (ex.difficulty === 3) score -= 25;
      if (ex.difficulty === 1) score += 15;
    } else if (condition === 'good') {
      if (ex.equipment === 'kettlebell_16kg') score += 35;
      if (ex.difficulty >= 2) score += 10;
    } else {
      // normal: 케틀벨 + 맨몸 혼합
      if (ex.equipment === 'kettlebell_16kg') score += 10;
    }

    // 2) 분할 포커스 적합성
    if (focus === 'upper_core_recovery') {
      if (ex.category === 'upper' || ex.category === 'core') {
        score += 45;
      } else {
        score -= 70;
      }
      // 하체 피로도가 높을 때 상체 무소음 맨몸 + 코어 최우선
      if (ex.equipment === 'bodyweight' && (ex.category === 'upper' || ex.category === 'core')) {
        score += 25;
      }
      // 등 피로도도 높다면 16kg 로우보다 푸시업/Y-T-W/데드버그/플랭크 우대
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
      // full_body_fatburn
      if (ex.category === 'full_body' || ex.category === 'lower') score += 20;
      if (ex.category === 'upper' || ex.category === 'core') score += 12;
    }

    // 3) 근육군 피로도 페널티 (48시간 쿨다운 반영)
    const primaryAvgFatigue =
      ex.primaryMuscles.reduce((sum, m) => sum + fatigue[m], 0) /
      Math.max(1, ex.primaryMuscles.length);
    score -= primaryAvgFatigue * 0.9;

    // 4) 특정 대표 동작 가산점 (가독성과 루틴 완성도 향상)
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

    // 5) 최근 7일 수행 종목 순환 페널티 (피로가 풀려도 매번 같은 조합만 나오지 않게 순환)
    score -= recencyPenalty.get(ex.id) ?? 0;

    // 6) 사용자 '다른 조합' 셔플 요청 시 결정론적 가중치 순환
    if (variantIndex > 0) {
      let hash = 0;
      for (let i = 0; i < ex.id.length; i++) {
        hash = (hash * 31 + ex.id.charCodeAt(i)) % 997;
      }
      const jitter = ((hash + variantIndex * 73) % 41) - 20; // -20 .. +20
      score += jitter;
    }

    return { exercise: ex, score };
  }).sort((a, b) => b.score - a.score);

  // 다양성 보장을 위해 카테고리 균형을 맞추며 선택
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
    // 상체(가슴/어깨 + 등) + 코어 균형 확보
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
      // 케틀벨 메인 최소 3개 포함
      tryPick((ex) => ex.equipment === 'kettlebell_16kg' && ex.category === 'lower');
      tryPick((ex) => ex.equipment === 'kettlebell_16kg' && ex.category === 'full_body');
      tryPick((ex) => ex.equipment === 'kettlebell_16kg' && ex.category === 'upper');
      if (exerciseCount >= 4) tryPick((ex) => ex.category === 'core');
      if (exerciseCount >= 5) tryPick((ex) => ex.equipment === 'kettlebell_16kg' || ex.category === 'upper');
    } else if (!hasKettlebell) {
      // 케틀벨 없음: 하체 + 상체(밀기/당기기) + 코어 균형 맨몸 서킷
      tryPick((ex) => ex.category === 'lower' && ex.difficulty >= (condition === 'good' ? 2 : 1));
      tryPick((ex) => ex.category === 'upper' && ex.targetMuscles.includes('chest'));
      tryPick((ex) => ex.category === 'upper' && ex.targetMuscles.includes('back'));
      if (exerciseCount >= 4) tryPick((ex) => ex.category === 'core');
      if (exerciseCount >= 5) tryPick((ex) => ex.category === 'lower');
    } else {
      // normal: 케틀벨과 맨몸 혼합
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
    // core_gentle
    tryPick((ex) => ex.id === 'bw_deadbug' || ex.category === 'core');
    tryPick((ex) => ex.id === 'bw_glute_bridge' || ex.category === 'lower');
    tryPick((ex) => ex.id === 'bw_superman_ytw' || ex.category === 'upper');
  }

  // 남은 슬롯을 최고 점수 순으로 채움 (tired 컨디션은 절대 16kg 케틀벨 미포함)
  for (const entry of scored) {
    if (picked.length >= exerciseCount) break;
    if (pickedIds.has(entry.exercise.id)) continue;
    if (condition === 'tired' && entry.exercise.equipment === 'kettlebell_16kg') continue;
    picked.push(entry.exercise);
    pickedIds.add(entry.exercise.id);
  }

  // 코어/홀드 동작을 루틴 후반부에 배치하여 자연스러운 흐름 구성
  picked.sort((a, b) => {
    const order = (ex: Exercise) => (ex.category === 'core' ? 2 : ex.equipment === 'kettlebell_16kg' ? 0 : 1);
    return order(a) - order(b);
  });

  const items = picked.map((ex) => buildItemWithOverload(ex, logs, restOffset, 1));

  return {
    id: `smart_${focus}_${durationMinutes}_${condition}_${hasKettlebell ? `kb${kettlebellWeightKg}` : 'bw'}_v${variantIndex}`,
    title,
    subtitle,
    reason,
    durationMinutes,
    condition,
    rounds,
    roundRestSec,
    items,
    estimatedMinutes: estimateRoutineMinutes(items, rounds, roundRestSec),
    targetMuscles: collectTargetMuscles(items),
  };
}

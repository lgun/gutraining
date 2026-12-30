import { describe, expect, it } from 'vitest';
import { EXERCISE_MAP } from '../data/exercises';
import type { WorkoutLog } from '../types/workout';
import {
  calculateMuscleFatigue,
  flattenRoutineToSteps,
  generateSmartRoutine,
  getPresetRoutines,
  getProgressiveOverloadForExercise,
} from './recommender';

const BASE_NOW = new Date('2026-12-28T10:00:00.000Z');

function hoursBefore(hours: number): string {
  return new Date(BASE_NOW.getTime() - hours * 60 * 60 * 1000).toISOString();
}

describe('Smart Recommendation Engine', () => {
  it('calculates muscle fatigue with 48-hour cooldown decay', () => {
    const recentLog: WorkoutLog = {
      id: 'log-1',
      dateIso: hoursBefore(16), // 어제 (16시간 전)
      routineId: 'kb-lower',
      routineTitle: '16kg 하체·스윙',
      durationSec: 1200,
      rpe: 'hard',
      targetMuscles: ['legs', 'glutes', 'back'],
      completedExercises: [
        { exerciseId: 'kb_goblet_squat', setsCompleted: 3, repsPerSet: 12, workSec: 40 },
        { exerciseId: 'kb_two_hand_swing', setsCompleted: 3, repsPerSet: 15, workSec: 40 },
      ],
    };

    const expiredLog: WorkoutLog = {
      id: 'log-old',
      dateIso: hoursBefore(50), // 48시간 경과 → 0% 반영
      routineId: 'upper',
      routineTitle: '상체 푸시업',
      durationSec: 900,
      rpe: 'hard',
      targetMuscles: ['chest', 'shoulders'],
      completedExercises: [
        { exerciseId: 'bw_pushup', setsCompleted: 4, repsPerSet: 12, workSec: 35 },
      ],
    };

    const fatigue = calculateMuscleFatigue([recentLog, expiredLog], BASE_NOW);

    expect(fatigue.legs).toBeGreaterThan(50);
    expect(fatigue.glutes).toBeGreaterThan(60);
    expect(fatigue.back).toBeGreaterThan(30);
    // 50시간 전 가슴 운동은 48시간 쿨다운이 끝나 피로도 0
    expect(fatigue.chest).toBe(0);
    expect(fatigue.shoulders).toBe(0);
  });

  it('recommends upper-body zero-noise + core split when lower body was heavily trained yesterday', () => {
    const yesterdayKbLog: WorkoutLog = {
      id: 'log-yesterday',
      dateIso: hoursBefore(18),
      routineId: 'kb-heavy',
      routineTitle: '16kg 스윙 & 고블릿 스쿼트',
      durationSec: 1200,
      rpe: 'moderate',
      targetMuscles: ['legs', 'glutes', 'back'],
      completedExercises: [
        { exerciseId: 'kb_goblet_squat', setsCompleted: 4, repsPerSet: 12, workSec: 40 },
        { exerciseId: 'kb_two_hand_swing', setsCompleted: 4, repsPerSet: 15, workSec: 40 },
        { exerciseId: 'kb_rdl', setsCompleted: 3, repsPerSet: 12, workSec: 40 },
      ],
    };

    const routine = generateSmartRoutine({
      durationMinutes: 20,
      condition: 'normal',
      logs: [yesterdayKbLog],
      now: BASE_NOW,
    });

    expect(routine.title).toContain('상체');
    expect(routine.reason).toContain('상체·코어');
    // 추천된 모든 운동은 층간소음 Zero이며, 상체/코어 위주여야 한다
    const categories = routine.items.map((i) => EXERCISE_MAP[i.exerciseId].category);
    expect(categories.every((c) => c === 'upper' || c === 'core')).toBe(true);
    expect(routine.items.every((i) => EXERCISE_MAP[i.exerciseId].isZeroNoise)).toBe(true);
  });

  it('respects tired condition by excluding 16kg kettlebell exercises completely', () => {
    const routine = generateSmartRoutine({
      durationMinutes: 10,
      condition: 'tired',
      logs: [],
      now: BASE_NOW,
    });

    expect(routine.items.length).toBe(3);
    expect(
      routine.items.every((item) => EXERCISE_MAP[item.exerciseId].equipment === 'bodyweight'),
    ).toBe(true);
  });

  it('prioritizes 16kg kettlebell exercises when condition is good and muscles are fresh', () => {
    const routine = generateSmartRoutine({
      durationMinutes: 20,
      condition: 'good',
      logs: [],
      now: BASE_NOW,
    });

    const kbCount = routine.items.filter(
      (item) => EXERCISE_MAP[item.exerciseId].equipment === 'kettlebell_16kg',
    ).length;
    expect(kbCount).toBeGreaterThanOrEqual(3);
    expect(routine.rounds).toBe(3);
  });

  it('applies progressive overload (+2 reps, shorter rest, +1 round) after 2 consecutive easy logs', () => {
    const easyLogs: WorkoutLog[] = [
      {
        id: 'e1',
        dateIso: hoursBefore(180),
        routineId: 'r1',
        routineTitle: '루틴 1',
        durationSec: 1100,
        rpe: 'easy',
        targetMuscles: ['legs', 'glutes'],
        completedExercises: [
          { exerciseId: 'kb_goblet_squat', setsCompleted: 3, repsPerSet: 12, workSec: 40 },
          { exerciseId: 'bw_plank', setsCompleted: 3, repsPerSet: null, workSec: 30 },
        ],
      },
      {
        id: 'e2',
        dateIso: hoursBefore(230),
        routineId: 'r2',
        routineTitle: '루틴 2',
        durationSec: 1100,
        rpe: 'easy',
        targetMuscles: ['legs', 'glutes'],
        completedExercises: [
          { exerciseId: 'kb_goblet_squat', setsCompleted: 3, repsPerSet: 12, workSec: 40 },
          { exerciseId: 'bw_plank', setsCompleted: 3, repsPerSet: null, workSec: 30 },
        ],
      },
    ];

    const squatOverload = getProgressiveOverloadForExercise('kb_goblet_squat', easyLogs);
    expect(squatOverload.repDelta).toBe(2);
    expect(squatOverload.restSecDelta).toBe(-5);
    expect(squatOverload.note).toContain('+2회');

    const plankOverload = getProgressiveOverloadForExercise('bw_plank', easyLogs);
    expect(plankOverload.workSecDelta).toBe(5);

    const routine = generateSmartRoutine({
      durationMinutes: 20,
      condition: 'good',
      logs: easyLogs,
      now: BASE_NOW,
    });

    // 기본 20분 3라운드 + 2회 연속 쉬움으로 4라운드 제안
    expect(routine.rounds).toBe(4);
    const squatItem = routine.items.find((i) => i.exerciseId === 'kb_goblet_squat');
    expect(squatItem?.reps).toBe((EXERCISE_MAP['kb_goblet_squat'].defaultReps ?? 0) + 2);
  });

  it('preserves both fixed preset routines including Plank 30s/10s x 10', () => {
    const presets = getPresetRoutines([]);
    expect(presets).toHaveLength(2);

    const plankPreset = presets.find((p) => p.id === 'preset_plank_10x');
    expect(plankPreset).toBeDefined();
    expect(plankPreset!.items[0].workSec).toBe(30);
    expect(plankPreset!.items[0].restSec).toBe(10);
    expect(plankPreset!.items[0].sets).toBe(10);

    const steps = flattenRoutineToSteps(plankPreset!);
    expect(steps).toHaveLength(10);
    expect(steps[0].restSec).toBe(10);
    expect(steps[9].restSec).toBe(0);
  });

  it('strictly excludes all kettlebell exercises when user has no kettlebell (universal mode)', () => {
    for (const condition of ['good', 'normal', 'tired'] as const) {
      const routine = generateSmartRoutine({
        durationMinutes: 20,
        condition,
        logs: [],
        hasKettlebell: false,
        now: BASE_NOW,
      });

      expect(routine.items.length).toBe(5);
      expect(
        routine.items.every((item) => EXERCISE_MAP[item.exerciseId].equipment === 'bodyweight'),
      ).toBe(true);
    }

    const bwPresets = getPresetRoutines([], false);
    expect(bwPresets).toHaveLength(2);
    expect(bwPresets[0].title).toContain('맨몸');
    expect(
      bwPresets[0].items.every((item) => EXERCISE_MAP[item.exerciseId].equipment === 'bodyweight'),
    ).toBe(true);
  });

  it('reflects custom kettlebell weight (e.g. 12kg) dynamically in routine titles', () => {
    const routine = generateSmartRoutine({
      durationMinutes: 20,
      condition: 'good',
      logs: [],
      hasKettlebell: true,
      kettlebellWeightKg: 12,
      now: BASE_NOW,
    });
    expect(routine.title).toContain('12kg');

    const presets = getPresetRoutines([], true, 12);
    expect(presets[0].title).toContain('12kg');
  });

  it('rotates fresh bodyweight exercises over 7 days and supports variantIndex shuffle', () => {
    const firstRoutine = generateSmartRoutine({
      durationMinutes: 20,
      condition: 'normal',
      logs: [],
      hasKettlebell: false,
      now: BASE_NOW,
    });

    // 52시간 전(48시간 피로도 쿨다운 완료, 7일 순환 범위 내)에 firstRoutine을 수행했다고 가정
    const prevLog: WorkoutLog = {
      id: 'bw-prev',
      dateIso: hoursBefore(52),
      routineId: firstRoutine.id,
      routineTitle: firstRoutine.title,
      durationSec: 1200,
      rpe: 'moderate',
      targetMuscles: firstRoutine.targetMuscles,
      completedExercises: firstRoutine.items.map((item) => ({
        exerciseId: item.exerciseId,
        setsCompleted: 3,
        repsPerSet: item.reps,
        workSec: item.workSec,
      })),
    };

    const nextRoutine = generateSmartRoutine({
      durationMinutes: 20,
      condition: 'normal',
      logs: [prevLog],
      hasKettlebell: false,
      now: BASE_NOW,
    });

    const firstIds = firstRoutine.items.map((i) => i.exerciseId);
    const nextIds = nextRoutine.items.map((i) => i.exerciseId);
    // 7일 다양성 순환으로 직전과 똑같은 종목 세트가 반복되지 않아야 한다
    expect(nextIds).not.toEqual(firstIds);
    expect(nextIds.every((id) => EXERCISE_MAP[id].equipment === 'bodyweight')).toBe(true);

    // 셔플 버튼(variantIndex) 변경 시 대안 조합 생성 확인
    const shuffled = generateSmartRoutine({
      durationMinutes: 20,
      condition: 'normal',
      logs: [],
      hasKettlebell: false,
      variantIndex: 1,
      now: BASE_NOW,
    });
    expect(shuffled.items.map((i) => i.exerciseId)).not.toEqual(firstIds);
    expect(shuffled.items.every((i) => EXERCISE_MAP[i.exerciseId].equipment === 'bodyweight')).toBe(true);
  });

  it('builds complete 3-stage courses (warmup -> main -> cooldown) matching exact selected 10/20/30 min duration', () => {
    for (const durationMinutes of [10, 20, 30] as const) {
      for (const condition of ['good', 'normal', 'tired'] as const) {
        for (const hasKettlebell of [true, false]) {
          const routine = generateSmartRoutine({
            durationMinutes,
            condition,
            logs: [],
            hasKettlebell,
            now: BASE_NOW,
          });

          // 3단계 모두 포함 확인
          expect(routine.warmupItems?.length).toBeGreaterThanOrEqual(3);
          expect(routine.items.length).toBeGreaterThanOrEqual(3);
          expect(routine.cooldownItems?.length).toBeGreaterThanOrEqual(3);
          expect(routine.phaseSummary).toBeDefined();

          // 평탄화 순서 검증: warmup -> main -> cooldown
          const steps = flattenRoutineToSteps(routine);
          const phases = steps.map((s) => s.phase);
          const firstMainIdx = phases.indexOf('main');
          const firstCoolIdx = phases.indexOf('cooldown');
          expect(firstMainIdx).toBeGreaterThan(0);
          expect(firstCoolIdx).toBeGreaterThan(firstMainIdx);
          expect(phases.slice(0, firstMainIdx).every((p) => p === 'warmup')).toBe(true);
          expect(phases.slice(firstMainIdx, firstCoolIdx).every((p) => p === 'main')).toBe(true);
          expect(phases.slice(firstCoolIdx).every((p) => p === 'cooldown')).toBe(true);

          // 실제 플레이어 전체 수행 시간이 선택한 시간(10/20/30분)과 정확히 일치 (±1분 이내)
          const totalSec = steps.reduce((sum, s) => sum + s.workSec + s.restSec, 0);
          expect(Math.round(totalSec / 60)).toBe(durationMinutes);
          expect(routine.estimatedMinutes).toBe(durationMinutes);
        }
      }
    }
  });

  it('strictly excludes user-marked non-preferred / prop-constrained exercises (e.g. Wall Sit) across all courses', () => {
    const excluded = ['bw_wall_sit', 'bw_bulgarian_split_squat', 'bw_chair_dips', 'wu_cat_cow', 'cd_child_pose'];
    for (const variantIndex of [0, 1, 2, 3, 4]) {
      for (const condition of ['good', 'normal', 'tired'] as const) {
        const routine = generateSmartRoutine({
          durationMinutes: 20,
          condition,
          logs: [],
          hasKettlebell: false,
          excludedExerciseIds: excluded,
          variantIndex,
          now: BASE_NOW,
        });
        const allIds = [
          ...(routine.warmupItems ?? []).map((i) => i.exerciseId),
          ...routine.items.map((i) => i.exerciseId),
          ...(routine.cooldownItems ?? []).map((i) => i.exerciseId),
        ];
        for (const exId of excluded) {
          expect(allIds).not.toContain(exId);
        }
      }
    }

    const presets = getPresetRoutines([], true, 16, ['kb_rdl', 'wu_cat_cow']);
    const presetIds = [
      ...(presets[0].warmupItems ?? []).map((i) => i.exerciseId),
      ...presets[0].items.map((i) => i.exerciseId),
    ];
    expect(presetIds).not.toContain('kb_rdl');
    expect(presetIds).not.toContain('wu_cat_cow');
  });
});

export type EquipmentType = 'kettlebell_16kg' | 'bodyweight';

export type MuscleGroup = 'legs' | 'glutes' | 'back' | 'chest' | 'shoulders' | 'core';

export type ExerciseCategory = 'lower' | 'upper' | 'core' | 'full_body' | 'warmup' | 'cooldown';

export type RoutinePhase = 'warmup' | 'main' | 'cooldown';

export type Difficulty = 1 | 2 | 3;

export type PoseArchetype =
  | 'goblet_squat'
  | 'kb_swing'
  | 'kb_rdl'
  | 'kb_row'
  | 'kb_suitcase_march'
  | 'bw_squat'
  | 'reverse_lunge'
  | 'glute_bridge'
  | 'wall_sit'
  | 'bulgarian_split_squat'
  | 'pushup'
  | 'knee_pushup'
  | 'pike_pushup'
  | 'chair_dips'
  | 'superman_ytw'
  | 'plank'
  | 'slow_mountain_climber'
  | 'deadbug'
  | 'birddog'
  | 'hollow_body_hold'
  | 'reverse_snow_angel'
  | 'side_plank'
  | 'single_leg_glute_bridge'
  | 'sumo_squat'
  | 'inchworm'
  | 'cat_cow'
  | 'arm_circles'
  | 'hip_hinge_reach'
  | 'dynamic_march'
  | 'child_pose'
  | 'hamstring_stretch'
  | 'knee_to_chest'
  | 'chest_opener'
  | 'kb_sumo_deadlift'
  | 'kb_halo'
  | 'kb_floor_press'
  | 'kb_goblet_lunge'
  | 'side_lunge'
  | 'calf_raise'
  | 'bw_good_morning'
  | 'diamond_pushup'
  | 'wide_pushup'
  | 'shoulder_tap'
  | 'bicycle_crunch'
  | 'leg_raise'
  | 'squat_reach'
  | 'scapular_warmup'
  | 'cobra_stretch'
  | 'hip_flexor_stretch';

export interface PostureGuide {
  setup: string[];
  steps: string[];
  breathing: string;
  commonMistakes: string[];
  ttsCue: string;
  oneLineSummary: string;
  alignmentLabels: {
    spine: string;
    hingeOrAngle: string;
    kneeOrLimb: string;
  };
}

export interface Exercise {
  id: string;
  name: string;
  englishName: string;
  equipment: EquipmentType;
  category: ExerciseCategory;
  /** 운동 단계 (기본값 'main', 웜업/스트레칭 구분) */
  phase?: RoutinePhase;
  targetMuscles: MuscleGroup[];
  primaryMuscles: MuscleGroup[];
  difficulty: Difficulty;
  /** 층간소음 Zero 제약: 모든 운동은 반드시 true */
  isZeroNoise: true;
  /** 시간 기반(홀드/인터벌) 또는 반복 기반 */
  isHold?: boolean;
  /** 편측(좌우 교대) 운동 여부 */
  isUnilateral?: boolean;
  /** 벽 또는 의자/소파 등 보조 공간/소품 필요 여부 */
  requiresProp?: 'wall' | 'chair';
  defaultWorkSec: number;
  defaultRestSec: number;
  defaultReps: number | null;
  tempoBpm?: number;
  poseArchetype: PoseArchetype;
  postureGuide: PostureGuide;
}

export type DurationOption = 10 | 20 | 30;
export type ConditionOption = 'good' | 'normal' | 'tired';
export type RpeRating = 'easy' | 'moderate' | 'hard';

export interface RoutineExerciseItem {
  exerciseId: string;
  workSec: number;
  restSec: number;
  reps: number | null;
  sets: number;
  phase?: RoutinePhase;
  progressionNote?: string;
}

export interface RoutinePhaseSummary {
  warmupSec: number;
  mainSec: number;
  cooldownSec: number;
  warmupMin: number;
  mainMin: number;
  cooldownMin: number;
}

export interface WorkoutRoutine {
  id: string;
  title: string;
  subtitle: string;
  reason: string;
  isPreset?: boolean;
  durationMinutes: DurationOption;
  condition?: ConditionOption;
  rounds: number;
  roundRestSec: number;
  /** 1단계 웜업 동작 (1회 순차 진행) */
  warmupItems?: RoutineExerciseItem[];
  /** 2단계 본 운동 동작 (rounds회 순환 진행) */
  items: RoutineExerciseItem[];
  /** 3단계 마무리 스트레칭 동작 (1회 순차 진행) */
  cooldownItems?: RoutineExerciseItem[];
  phaseSummary?: RoutinePhaseSummary;
  estimatedMinutes: number;
  targetMuscles: MuscleGroup[];
}

export interface CompletedExerciseLog {
  exerciseId: string;
  setsCompleted: number;
  repsPerSet: number | null;
  workSec: number;
}

export interface WorkoutLog {
  id: string;
  dateIso: string;
  routineId: string;
  routineTitle: string;
  durationSec: number;
  rpe: RpeRating;
  completedExercises: CompletedExerciseLog[];
  targetMuscles: MuscleGroup[];
}

export interface WeightEntry {
  id: string;
  dateIso: string;
  weightKg: number;
}

export type MuscleFatigueMap = Record<MuscleGroup, number>;

export interface NotificationSchedule {
  enabled: boolean;
  /** 0 = 일요일, 1 = 월요일 ... 6 = 토요일 */
  days: number[];
  hour: number;
  minute: number;
}

export interface AppSettings {
  onboardingCompleted: boolean;
  hasKettlebell: boolean;
  kettlebellWeightKg: number;
  /** 사용자가 비선호/환경 제약(예: 벽 없음)으로 추천에서 제외한 운동 ID 목록 */
  excludedExerciseIds: string[];
  ttsEnabled: boolean;
  sfxEnabled: boolean;
  metronomeEnabled: boolean;
  hapticsEnabled: boolean;
  keepAwakeEnabled: boolean;
  heightCm: number;
  startWeightKg: number;
  targetWeightKg: number;
  notification: NotificationSchedule;
}

export type AppTab = 'home' | 'lab' | 'player' | 'settings';

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  legs: '하체',
  glutes: '둔근',
  back: '등',
  chest: '가슴',
  shoulders: '어깨',
  core: '코어',
};

export const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  kettlebell_16kg: '케틀벨',
  bodyweight: '맨몸',
};

export const ROUTINE_PHASE_LABELS: Record<RoutinePhase, string> = {
  warmup: '웜업',
  main: '본 운동',
  cooldown: '스트레칭',
};

export const CONDITION_LABELS: Record<ConditionOption, { label: string; desc: string }> = {
  good: { label: '좋음', desc: '강하게' },
  normal: { label: '보통', desc: '밸런스' },
  tired: { label: '피곤', desc: '가볍게' },
};

export const RPE_LABELS: Record<RpeRating, { label: string; desc: string }> = {
  easy: { label: '쉬움', desc: '+강도 추천' },
  moderate: { label: '적당', desc: '유지' },
  hard: { label: '힘듦', desc: '회복 우선' },
};

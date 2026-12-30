import { create } from 'zustand';
import { EXERCISES } from '../data/exercises';
import type {
  AppSettings,
  AppTab,
  ConditionOption,
  DurationOption,
  NotificationSchedule,
  WeightEntry,
  WorkoutLog,
  WorkoutRoutine,
} from '../types/workout';
import { readJsonStorage, writeJsonStorage } from '../utils/storage';

const STORAGE_KEY = 'gutraining_state_v1';

interface PersistedState {
  logs: WorkoutLog[];
  weightEntries: WeightEntry[];
  settings: AppSettings;
  selectedDuration: DurationOption;
  selectedCondition: ConditionOption;
}

const DEFAULT_SETTINGS: AppSettings = {
  onboardingCompleted: false,
  hasKettlebell: true,
  kettlebellWeightKg: 16,
  excludedExerciseIds: [],
  ttsEnabled: true,
  sfxEnabled: true,
  metronomeEnabled: false,
  hapticsEnabled: true,
  keepAwakeEnabled: true,
  heightCm: 170,
  startWeightKg: 75.0,
  targetWeightKg: 68.0,
  notification: {
    enabled: false,
    days: [1, 3, 5],
    hour: 20,
    minute: 0,
  },
};

function createInitialPersistedState(): PersistedState {
  const todayIso = new Date().toISOString();
  const fallback: PersistedState = {
    logs: [],
    weightEntries: [
      {
        id: 'weight_initial',
        dateIso: todayIso,
        weightKg: DEFAULT_SETTINGS.startWeightKg,
      },
    ],
    settings: DEFAULT_SETTINGS,
    selectedDuration: 20,
    selectedCondition: 'normal',
  };

  const loaded = readJsonStorage<Partial<PersistedState>>(STORAGE_KEY, {});
  return {
    logs: Array.isArray(loaded.logs) ? loaded.logs : fallback.logs,
    weightEntries:
      Array.isArray(loaded.weightEntries) && loaded.weightEntries.length > 0
        ? loaded.weightEntries
        : fallback.weightEntries,
    settings: {
      ...DEFAULT_SETTINGS,
      ...(loaded.settings ?? {}),
      excludedExerciseIds: Array.isArray(loaded.settings?.excludedExerciseIds)
        ? loaded.settings.excludedExerciseIds
        : [],
      notification: {
        ...DEFAULT_SETTINGS.notification,
        ...(loaded.settings?.notification ?? {}),
      },
    },
    selectedDuration: loaded.selectedDuration ?? fallback.selectedDuration,
    selectedCondition: loaded.selectedCondition ?? fallback.selectedCondition,
  };
}

export interface OnboardingPayload {
  currentWeightKg: number;
  targetWeightKg: number;
  heightCm: number;
  hasKettlebell: boolean;
  kettlebellWeightKg: number;
  notification?: NotificationSchedule;
}

interface WorkoutStoreState extends PersistedState {
  activeTab: AppTab;
  tabHistory: AppTab[];
  activeRoutine: WorkoutRoutine | null;
  selectedLabExerciseId: string;
  setActiveTab: (tab: AppTab) => void;
  goBackTab: () => boolean;
  setSelectedLabExerciseId: (id: string) => void;
  openExerciseInLab: (id: string) => void;
  setSelectedDuration: (duration: DurationOption) => void;
  setSelectedCondition: (condition: ConditionOption) => void;
  startRoutine: (routine: WorkoutRoutine) => void;
  clearActiveRoutine: () => void;
  addWorkoutLog: (log: WorkoutLog) => void;
  addWeightEntry: (weightKg: number, dateIso?: string) => void;
  deleteWeightEntry: (id: string) => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  toggleExcludedExercise: (exerciseId: string) => void;
  setPropExcluded: (prop: 'wall' | 'chair', exclude: boolean) => void;
  updateNotification: (partial: Partial<NotificationSchedule>) => void;
  completeOnboarding: (payload: OnboardingPayload) => void;
  reopenOnboarding: () => void;
  resetAllData: () => void;
}

const initialPersisted = createInitialPersistedState();

function persistSlice(state: PersistedState): void {
  writeJsonStorage<PersistedState>(STORAGE_KEY, {
    logs: state.logs,
    weightEntries: state.weightEntries,
    settings: state.settings,
    selectedDuration: state.selectedDuration,
    selectedCondition: state.selectedCondition,
  });
}

export const useWorkoutStore = create<WorkoutStoreState>((set) => ({
  ...initialPersisted,
  activeTab: 'home',
  tabHistory: [],
  activeRoutine: null,
  selectedLabExerciseId: initialPersisted.settings.hasKettlebell
    ? EXERCISES[0].id
    : EXERCISES.find((e) => e.equipment === 'bodyweight')?.id ?? EXERCISES[0].id,

  setActiveTab: (nextTab) =>
    set((state) => {
      if (state.activeTab === nextTab) return state;
      const nextHistory =
        nextTab === 'home'
          ? []
          : [...state.tabHistory.filter((t) => t !== nextTab), state.activeTab].slice(-6);
      return { activeTab: nextTab, tabHistory: nextHistory };
    }),

  goBackTab: () => {
    let handled = false;
    set((state) => {
      if (state.tabHistory.length > 0) {
        const nextHistory = [...state.tabHistory];
        const prevTab = nextHistory.pop()!;
        handled = true;
        return { activeTab: prevTab, tabHistory: nextHistory };
      }
      if (state.activeTab !== 'home') {
        handled = true;
        return { activeTab: 'home', tabHistory: [] };
      }
      return state;
    });
    return handled;
  },

  setSelectedLabExerciseId: (selectedLabExerciseId) => set({ selectedLabExerciseId }),

  openExerciseInLab: (id) =>
    set((state) => ({
      selectedLabExerciseId: id,
      activeTab: 'lab',
      tabHistory:
        state.activeTab === 'lab'
          ? state.tabHistory
          : [...state.tabHistory.filter((t) => t !== 'lab'), state.activeTab].slice(-6),
    })),

  setSelectedDuration: (selectedDuration) =>
    set((state) => {
      const next = { ...state, selectedDuration };
      persistSlice(next);
      return { selectedDuration };
    }),

  setSelectedCondition: (selectedCondition) =>
    set((state) => {
      const next = { ...state, selectedCondition };
      persistSlice(next);
      return { selectedCondition };
    }),

  startRoutine: (routine) =>
    set((state) => ({
      activeRoutine: routine,
      activeTab: 'player',
      tabHistory:
        state.activeTab === 'player'
          ? state.tabHistory
          : [...state.tabHistory.filter((t) => t !== 'player'), state.activeTab].slice(-6),
    })),

  clearActiveRoutine: () => set({ activeRoutine: null }),

  addWorkoutLog: (log) =>
    set((state) => {
      const logs = [log, ...state.logs];
      const next = { ...state, logs };
      persistSlice(next);
      return { logs };
    }),

  addWeightEntry: (weightKg, dateIso = new Date().toISOString()) =>
    set((state) => {
      const clamped = Math.round(Math.min(250, Math.max(25, weightKg)) * 10) / 10;
      const entry: WeightEntry = {
        id: `w_${Date.now()}`,
        dateIso,
        weightKg: clamped,
      };
      const weightEntries = [...state.weightEntries, entry].sort(
        (a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime(),
      );
      const next = { ...state, weightEntries };
      persistSlice(next);
      return { weightEntries };
    }),

  deleteWeightEntry: (id) =>
    set((state) => {
      if (state.weightEntries.length <= 1) return state;
      const weightEntries = state.weightEntries.filter((w) => w.id !== id);
      const next = { ...state, weightEntries };
      persistSlice(next);
      return { weightEntries };
    }),

  updateSettings: (partial) =>
    set((state) => {
      const settings = { ...state.settings, ...partial };
      const next = { ...state, settings };
      persistSlice(next);
      return { settings };
    }),

  toggleExcludedExercise: (exerciseId) =>
    set((state) => {
      const current = state.settings.excludedExerciseIds ?? [];
      const exists = current.includes(exerciseId);
      const excludedExerciseIds = exists
        ? current.filter((id) => id !== exerciseId)
        : [...current, exerciseId];
      const settings: AppSettings = { ...state.settings, excludedExerciseIds };
      const next = { ...state, settings };
      persistSlice(next);
      return { settings };
    }),

  setPropExcluded: (prop, exclude) =>
    set((state) => {
      const propIds = EXERCISES.filter((ex) => ex.requiresProp === prop).map((ex) => ex.id);
      const current = new Set(state.settings.excludedExerciseIds ?? []);
      for (const id of propIds) {
        if (exclude) current.add(id);
        else current.delete(id);
      }
      const settings: AppSettings = {
        ...state.settings,
        excludedExerciseIds: Array.from(current),
      };
      const next = { ...state, settings };
      persistSlice(next);
      return { settings };
    }),

  updateNotification: (partial) =>
    set((state) => {
      const settings: AppSettings = {
        ...state.settings,
        notification: { ...state.settings.notification, ...partial },
      };
      const next = { ...state, settings };
      persistSlice(next);
      return { settings };
    }),

  completeOnboarding: (payload) =>
    set((state) => {
      const startKg = Math.round(Math.min(250, Math.max(25, payload.currentWeightKg)) * 10) / 10;
      const targetKg = Math.round(Math.min(250, Math.max(25, payload.targetWeightKg)) * 10) / 10;
      const heightCm = Math.round(Math.min(240, Math.max(110, payload.heightCm)));

      const settings: AppSettings = {
        ...state.settings,
        onboardingCompleted: true,
        hasKettlebell: payload.hasKettlebell,
        kettlebellWeightKg: payload.kettlebellWeightKg,
        heightCm,
        startWeightKg: startKg,
        targetWeightKg: targetKg,
        notification: payload.notification ?? state.settings.notification,
      };

      // 초기 체중 기록이 없거나 초기 1건만 있을 때는 새 시작 체중으로 맞춤, 기존 이력이 있으면 오늘 기록 추가
      const weightEntries: WeightEntry[] =
        state.logs.length === 0 && state.weightEntries.length <= 1
          ? [
              {
                id: 'weight_initial',
                dateIso: new Date().toISOString(),
                weightKg: startKg,
              },
            ]
          : [
              ...state.weightEntries,
              {
                id: `w_${Date.now()}`,
                dateIso: new Date().toISOString(),
                weightKg: startKg,
              },
            ];

      const defaultLabId = payload.hasKettlebell
        ? EXERCISES[0].id
        : EXERCISES.find((e) => e.equipment === 'bodyweight')?.id ?? EXERCISES[0].id;

      const next: PersistedState = {
        logs: state.logs,
        weightEntries,
        settings,
        selectedDuration: state.selectedDuration,
        selectedCondition: state.selectedCondition,
      };
      persistSlice(next);
      return {
        ...next,
        activeTab: 'home',
        activeRoutine: null,
        selectedLabExerciseId: defaultLabId,
      };
    }),

  reopenOnboarding: () =>
    set((state) => {
      const settings: AppSettings = { ...state.settings, onboardingCompleted: false };
      const next = { ...state, settings };
      persistSlice(next);
      return { settings };
    }),

  resetAllData: () =>
    set(() => {
      const fresh: PersistedState = {
        logs: [],
        weightEntries: [
          {
            id: 'weight_initial',
            dateIso: new Date().toISOString(),
            weightKg: DEFAULT_SETTINGS.startWeightKg,
          },
        ],
        settings: DEFAULT_SETTINGS,
        selectedDuration: 20,
        selectedCondition: 'normal',
      };
      persistSlice(fresh);
      return { ...fresh, activeRoutine: null, activeTab: 'home' };
    }),
}));

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Dumbbell, Minus, Plus, User } from 'lucide-react';
import { EXERCISE_MAP } from '../data/exercises';
import { useWorkoutStore } from '../store/useWorkoutStore';
import { useBackHandler } from '../utils/backNavigation';
import { PostureThumbnail } from '../components/posture/PostureThumbnail';

const KB_WEIGHT_OPTIONS = [8, 12, 16, 20, 24];

export function OnboardingPage() {
  const { settings, weightEntries, completeOnboarding } = useWorkoutStore();
  const latestKg = weightEntries[weightEntries.length - 1]?.weightKg ?? settings.startWeightKg;

  const [step, setStep] = useState<1 | 2>(1);
  const [currentKg, setCurrentKg] = useState<number>(latestKg);
  const [targetKg, setTargetKg] = useState<number>(settings.targetWeightKg);
  const [heightCm, setHeightCm] = useState<number>(settings.heightCm);
  const [hasKettlebell, setHasKettlebell] = useState<boolean>(settings.hasKettlebell);
  const [kbWeightKg, setKbWeightKg] = useState<number>(settings.kettlebellWeightKg);

  useBackHandler(step === 2, () => setStep(1));

  const delta = Math.round((targetKg - currentKg) * 10) / 10;
  const goalBadge =
    delta < 0
      ? `${delta.toFixed(1)}kg 감량`
      : delta > 0
        ? `+${delta.toFixed(1)}kg 증량`
        : '현재 체중 유지';

  const adjust = (setter: React.Dispatch<React.SetStateAction<number>>, diff: number) => {
    setter((prev) => Math.round(Math.min(250, Math.max(25, prev + diff)) * 10) / 10);
  };

  const handleFinish = () => {
    completeOnboarding({
      currentWeightKg: currentKg,
      targetWeightKg: targetKg,
      heightCm,
      hasKettlebell,
      kettlebellWeightKg: kbWeightKg,
    });
  };

  const kbThumb = EXERCISE_MAP['kb_goblet_squat'];
  const bwThumb = EXERCISE_MAP['bw_squat'];

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col justify-between px-4 pt-6 pb-10 max-w-lg mx-auto">
      <div className="space-y-6">
        {/* Header & 2-Step Progress Bar */}
        <header className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-lg font-black tracking-tight text-white">GuTraining</span>
            <span className="text-xs font-bold text-emerald-400">{step} / 2</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="h-1.5 rounded-full bg-emerald-400" />
            <div
              className={`h-1.5 rounded-full transition-colors ${
                step >= 2 ? 'bg-emerald-400' : 'bg-slate-800'
              }`}
            />
          </div>
        </header>

        {/* STEP 1: 현재 체중 & 목표 체중 */}
        {step === 1 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-black text-white">목표 설정</h1>
              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 text-xs font-extrabold text-emerald-300">
                {goalBadge}
              </span>
            </div>

            {/* 현재 체중 */}
            <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4 space-y-2.5">
              <div className="text-xs font-bold text-slate-400">현재 체중</div>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => adjust(setCurrentKg, -0.5)}
                  aria-label="현재 체중 0.5kg 감소"
                  className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 active:scale-95 transition"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="flex items-baseline justify-center gap-1">
                  <input
                    type="number"
                    step="0.1"
                    min="25"
                    max="250"
                    value={currentKg}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) setCurrentKg(v);
                    }}
                    aria-label="현재 체중"
                    className="w-24 bg-transparent text-center text-3xl font-black text-white tabular-nums focus:outline-none"
                  />
                  <span className="text-sm font-bold text-slate-400">kg</span>
                </div>
                <button
                  type="button"
                  onClick={() => adjust(setCurrentKg, 0.5)}
                  aria-label="현재 체중 0.5kg 증가"
                  className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 active:scale-95 transition"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 목표 체중 */}
            <div className="rounded-3xl border border-emerald-500/30 bg-slate-900/90 p-4 space-y-2.5">
              <div className="text-xs font-bold text-emerald-400">목표 체중</div>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => adjust(setTargetKg, -0.5)}
                  aria-label="목표 체중 0.5kg 감소"
                  className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 active:scale-95 transition"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="flex items-baseline justify-center gap-1">
                  <input
                    type="number"
                    step="0.1"
                    min="25"
                    max="250"
                    value={targetKg}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) setTargetKg(v);
                    }}
                    aria-label="목표 체중"
                    className="w-24 bg-transparent text-center text-3xl font-black text-emerald-300 tabular-nums focus:outline-none"
                  />
                  <span className="text-sm font-bold text-slate-400">kg</span>
                </div>
                <button
                  type="button"
                  onClick={() => adjust(setTargetKg, 0.5)}
                  aria-label="목표 체중 0.5kg 증가"
                  className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 active:scale-95 transition"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 키 */}
            <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3">
              <span className="text-xs font-bold text-slate-400">키</span>
              <div className="flex items-baseline gap-1">
                <input
                  type="number"
                  min="110"
                  max="240"
                  value={heightCm}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!Number.isNaN(v)) setHeightCm(v);
                  }}
                  aria-label="키 (cm)"
                  className="w-16 bg-transparent text-right text-lg font-black text-white tabular-nums focus:outline-none"
                />
                <span className="text-xs font-semibold text-slate-500">cm</span>
              </div>
            </div>
          </section>
        )}

        {/* STEP 2: 장비 유무 (케틀벨 / 맨몸) */}
        {step === 2 && (
          <section className="space-y-4">
            <h1 className="text-2xl font-black text-white">케틀벨이 있나요?</h1>

            <div className="grid grid-cols-2 gap-3">
              {/* 케틀벨 있음 */}
              <button
                type="button"
                onClick={() => setHasKettlebell(true)}
                className={`relative rounded-3xl border p-3.5 text-left transition active:scale-[0.98] ${
                  hasKettlebell
                    ? 'bg-emerald-500/15 border-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.14)]'
                    : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                }`}
              >
                {hasKettlebell && (
                  <span className="absolute top-3 right-3 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
                {kbThumb && <PostureThumbnail exercise={kbThumb} className="w-full h-28 mb-2.5" />}
                <div className="flex items-center gap-1.5">
                  <Dumbbell className="w-4 h-4 text-amber-300" />
                  <span className="text-sm font-black text-white">케틀벨 있음</span>
                </div>
                <div className="mt-1 text-[11px] font-semibold text-slate-400">
                  케틀벨 + 맨몸 루틴
                </div>
              </button>

              {/* 맨몸만 */}
              <button
                type="button"
                onClick={() => setHasKettlebell(false)}
                className={`relative rounded-3xl border p-3.5 text-left transition active:scale-[0.98] ${
                  !hasKettlebell
                    ? 'bg-emerald-500/15 border-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.14)]'
                    : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                }`}
              >
                {!hasKettlebell && (
                  <span className="absolute top-3 right-3 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
                {bwThumb && <PostureThumbnail exercise={bwThumb} className="w-full h-28 mb-2.5" />}
                <div className="flex items-center gap-1.5">
                  <User className="w-4 h-4 text-sky-300" />
                  <span className="text-sm font-black text-white">장비 없음</span>
                </div>
                <div className="mt-1 text-[11px] font-semibold text-slate-400">
                  맨몸 루틴만 구성
                </div>
              </button>
            </div>

            {/* 케틀벨 무게 선택 (있음 선택 시에만 노출) */}
            {hasKettlebell && (
              <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4 space-y-2.5">
                <div className="text-xs font-bold text-slate-400">케틀벨 무게</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {KB_WEIGHT_OPTIONS.map((kg) => {
                    const active = kbWeightKg === kg;
                    return (
                      <button
                        key={kg}
                        type="button"
                        onClick={() => setKbWeightKg(kg)}
                        className={`rounded-xl py-2.5 text-xs font-extrabold border transition ${
                          active
                            ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {kg}kg
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Bottom CTA */}
      <div className="pt-6">
        {step === 1 ? (
          <button
            type="button"
            onClick={() => setStep(2)}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] py-4 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition"
          >
            다음
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setStep(1)}
              aria-label="이전 단계"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 text-slate-300 hover:text-white"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleFinish}
              className="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] py-4 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              시작하기
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

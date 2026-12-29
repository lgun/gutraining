let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockAudio(): void {
  getAudioContext();
}

export function playTone(
  frequency: number,
  durationMs: number,
  volume = 0.22,
  type: OscillatorType = 'sine',
  delaySec = 0,
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.02);
}

export function playCountdownTick(enabled: boolean): void {
  if (!enabled) return;
  playTone(660, 110, 0.2, 'triangle');
}

export function playWorkStart(enabled: boolean): void {
  if (!enabled) return;
  playTone(587.33, 120, 0.24, 'triangle', 0);
  playTone(880, 220, 0.26, 'triangle', 0.11);
}

export function playRestStart(enabled: boolean): void {
  if (!enabled) return;
  playTone(659.25, 130, 0.2, 'sine', 0);
  playTone(440, 220, 0.2, 'sine', 0.12);
}

export function playSideSwitchCue(enabled: boolean): void {
  if (!enabled) return;
  playTone(783.99, 90, 0.24, 'triangle', 0);
  playTone(987.77, 90, 0.25, 'triangle', 0.09);
  playTone(1318.51, 180, 0.27, 'triangle', 0.18);
}

export function playWorkoutComplete(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 140, 0.24, 'triangle', 0);
  playTone(659.25, 140, 0.24, 'triangle', 0.13);
  playTone(783.99, 160, 0.24, 'triangle', 0.26);
  playTone(1046.5, 340, 0.28, 'triangle', 0.4);
}

export function playMetronomeBeat(enabled: boolean, accent = false): void {
  if (!enabled) return;
  playTone(accent ? 980 : 720, 48, accent ? 0.16 : 0.1, 'sine');
}

/**
 * Web Speech API 한국어 TTS 자세 코칭
 */
export function speakKorean(text: string, enabled: boolean, rate = 1.04): void {
  if (!enabled) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    utterance.rate = rate;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const koVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ko'));
    if (koVoice) {
      utterance.voice = koVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // 일부 웹뷰 환경에서 speechSynthesis 예외 방지
  }
}

export function stopSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

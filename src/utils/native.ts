import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { KeepAwake } from '@capacitor-community/keep-awake';
import type { NotificationSchedule } from '../types/workout';

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export async function triggerHapticImpact(
  enabled: boolean,
  style: 'light' | 'medium' | 'heavy' = 'medium',
): Promise<void> {
  if (!enabled) return;
  try {
    if (isNativeApp()) {
      const impactMap = {
        light: ImpactStyle.Light,
        medium: ImpactStyle.Medium,
        heavy: ImpactStyle.Heavy,
      };
      await Haptics.impact({ style: impactMap[style] });
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(style === 'heavy' ? 60 : style === 'medium' ? 35 : 18);
    }
  } catch {
    // ignore unsupported device
  }
}

export async function triggerHapticSuccess(enabled: boolean): Promise<void> {
  if (!enabled) return;
  try {
    if (isNativeApp()) {
      await Haptics.notification({ type: NotificationType.Success });
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([40, 60, 80]);
    }
  } catch {
    // ignore
  }
}

export async function setScreenKeepAwake(active: boolean): Promise<void> {
  try {
    if (isNativeApp()) {
      if (active) {
        await KeepAwake.keepAwake();
      } else {
        await KeepAwake.allowSleep();
      }
    }
  } catch {
    // ignore in browser
  }
}

const REMINDER_BASE_ID = 7000;

export interface NotificationResult {
  ok: boolean;
  message: string;
}

/**
 * 요일/시간별 로컬 푸시 알림 예약 (Capacitor Local Notifications)
 */
export async function syncWorkoutReminders(
  schedule: NotificationSchedule,
): Promise<NotificationResult> {
  if (!isNativeApp()) {
    if (!schedule.enabled) {
      return { ok: true, message: '웹 프리뷰: 운동 리마인더가 해제되었습니다.' };
    }
    return {
      ok: true,
      message: `웹 프리뷰: 매주 선택 요일 ${String(schedule.hour).padStart(2, '0')}:${String(schedule.minute).padStart(2, '0')} 설정이 저장되었습니다. (Android/iOS 앱 빌드 시 네이티브 푸시 예약)`,
    };
  }

  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') {
      return { ok: false, message: '알림 권한이 거부되었습니다. 기기 설정에서 알림을 허용해 주세요.' };
    }

    // 기존 GuTraining 리마인더 제거
    const pending = await LocalNotifications.getPending();
    const toCancel = pending.notifications
      .filter((n) => n.id >= REMINDER_BASE_ID && n.id < REMINDER_BASE_ID + 20)
      .map((n) => ({ id: n.id }));

    if (toCancel.length > 0) {
      await LocalNotifications.cancel({ notifications: toCancel });
    }

    if (!schedule.enabled || schedule.days.length === 0) {
      return { ok: true, message: '예약된 운동 알림을 모두 해제했습니다.' };
    }

    // Capacitor weekday: 1 = Sunday ... 7 = Saturday
    const notifications = schedule.days.map((dayIndex) => ({
      id: REMINDER_BASE_ID + dayIndex,
      title: 'GuTraining',
      body: '오늘의 운동을 시작할 시간입니다.',
      schedule: {
        on: {
          weekday: dayIndex + 1,
          hour: schedule.hour,
          minute: schedule.minute,
        },
        allowWhileIdle: true,
      },
    }));

    await LocalNotifications.schedule({ notifications });

    return {
      ok: true,
      message: `${schedule.days.length}개 요일 ${String(schedule.hour).padStart(2, '0')}:${String(schedule.minute).padStart(2, '0')} 로컬 푸시 알림이 예약되었습니다.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `알림 예약 중 오류가 발생했습니다: ${err instanceof Error ? err.message : '알 수 없는 오류'}`,
    };
  }
}

/**
 * 3초 후 테스트 푸시 알림 발송
 */
export async function sendTestWorkoutNotification(): Promise<NotificationResult> {
  if (!isNativeApp()) {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const perm =
          Notification.permission === 'granted'
            ? 'granted'
            : await Notification.requestPermission();
        if (perm === 'granted') {
          setTimeout(() => {
            new Notification('GuTraining', {
              body: '오늘의 루틴이 준비되었습니다.',
            });
          }, 1500);
          return { ok: true, message: '테스트 알림을 보냈습니다.' };
        }
      } catch {
        // fallback below
      }
    }
    return {
      ok: true,
      message: '테스트 알림 시뮬레이션 완료! (네이티브 Android/iOS 앱에서는 3초 뒤 시스템 푸시로 도착합니다)',
    };
  }

  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') {
      return { ok: false, message: '알림 권한이 필요합니다.' };
    }

    await LocalNotifications.schedule({
      notifications: [
        {
          id: REMINDER_BASE_ID + 99,
          title: 'GuTraining',
          body: '오늘의 운동을 시작할 시간입니다.',
          schedule: { at: new Date(Date.now() + 3000) },
        },
      ],
    });

    return { ok: true, message: '3초 뒤 기기에 테스트 푸시 알림이 도착합니다.' };
  } catch (err) {
    return {
      ok: false,
      message: `테스트 알림 실패: ${err instanceof Error ? err.message : '오류'}`,
    };
  }
}

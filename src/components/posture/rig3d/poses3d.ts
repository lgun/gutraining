import * as THREE from 'three';
import type { PoseArchetype } from '../../../types/workout';

const D = Math.PI / 180;

export type Vec3Tuple = [number, number, number];

export interface IKFrame {
  /** 골반 중심 월드 좌표 (m) */
  pelvis: Vec3Tuple;
  /** 몸통 전후 기울기 (rad): 0=직립, +90°=엎드림(머리 +Z), -90°=누움(머리 -Z) */
  torsoPitch: number;
  /** 몸통 좌우 롤 기울기 (rad, 사이드 플랭크 등 측면 동작용) */
  torsoRoll?: number;
  /** 목/머리 보정 기울기 (rad) */
  headPitch?: number;

  // 발목(발) 목표 월드 좌표
  lAnkle: Vec3Tuple;
  rAnkle: Vec3Tuple;
  // 무릎 굽힘 방향 폴 벡터
  lKneePole: Vec3Tuple;
  rKneePole: Vec3Tuple;

  // 손 목표 월드 좌표
  lHand: Vec3Tuple;
  rHand: Vec3Tuple;
  // 팔꿈치 굽힘 방향 폴 벡터
  lElbowPole: Vec3Tuple;
  rElbowPole: Vec3Tuple;

  /** 선택적 16kg 케틀벨 손잡이 중심 월드 좌표 */
  kettlebell?: Vec3Tuple;
  /** 선택적 16kg 케틀벨 회전 오일러 각 (XYZ, rad) */
  kbRot?: Vec3Tuple;

  /** 왼발·오른발 발목 피치 회전 (rad, X축 회전: 0=바닥 평탄, +80°=발끝 지지, +175°=발등 밀착, -85°=천장 향함) */
  lFootPitch?: number;
  rFootPitch?: number;
}

export interface ExerciseIKDef {
  goingCue: string;
  holdCue: string;
  returnCue: string;
  prop?: 'wall' | 'chair';
  alternating?: boolean;
  /** 스윙 등 원호 궤적이 필요한 경우 중간 프레임에서 Z/Y 아크 보정 */
  kbArcOffset?: Vec3Tuple;
  /** 리버스 스노우 엔젤 등 양팔이 좌우 대칭 원호로 벌어지는 경우 중간 아크 보정 (X는 좌우 대칭 적용) */
  handArcOffset?: Vec3Tuple;
  defaultCamera: Vec3Tuple;
  cameraTarget: Vec3Tuple;
  start: IKFrame;
  peak: IKFrame;
}

export const POSES_3D: Record<PoseArchetype, ExerciseIKDef> = {
  // 1. 고블릿 스쿼트 (발 100% 고정, 케틀벨 흉부 전방 무간섭 밀착)
  goblet_squat: {
    goingCue: '천천히 앉기 · 들숨',
    holdCue: '무릎 정렬 유지',
    returnCue: '뒤꿈치 밀어 기립 · 날숨',
    defaultCamera: [2.15, 1.35, 2.05],
    cameraTarget: [0, 0.78, 0.02],
    start: {
      pelvis: [0, 0.85, 0],
      torsoPitch: 4 * D,
      lAnkle: [-0.17, 0.055, 0],
      rAnkle: [0.17, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [-0.3, 0.1, 1],
      rKneePole: [0.3, 0.1, 1],
      lHand: [-0.09, 1.21, 0.26],
      rHand: [0.09, 1.21, 0.26],
      lElbowPole: [-0.35, -1, 0.2],
      rElbowPole: [0.35, -1, 0.2],
      kettlebell: [0, 1.24, 0.27],
      kbRot: [-8 * D, 0, 0],
    },
    peak: {
      pelvis: [0, 0.46, -0.18],
      torsoPitch: 22 * D,
      headPitch: -14 * D,
      lAnkle: [-0.17, 0.055, 0],
      rAnkle: [0.17, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [-0.35, 0.15, 1],
      rKneePole: [0.35, 0.15, 1],
      lHand: [-0.09, 0.79, 0.23],
      rHand: [0.09, 0.79, 0.23],
      lElbowPole: [-0.35, -1, 0.25],
      rElbowPole: [0.35, -1, 0.25],
      kettlebell: [0, 0.82, 0.24],
      kbRot: [-14 * D, 0, 0],
    },
  },

  // 2. 투핸드 케틀벨 스윙 (발 고정 + 케틀벨 진자 원호 궤적 & 원심력 정렬)
  kb_swing: {
    goingCue: '힙 스냅 폭발 · 날숨',
    holdCue: '복부·둔근 락아웃',
    returnCue: '힙 힌지로 받기 · 들숨',
    kbArcOffset: [0, -0.12, 0.14],
    defaultCamera: [2.45, 1.25, 1.75],
    cameraTarget: [0, 0.82, 0.08],
    start: {
      pelvis: [0, 0.75, -0.22],
      torsoPitch: 56 * D,
      headPitch: -22 * D,
      lAnkle: [-0.19, 0.055, 0],
      rAnkle: [0.19, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [-0.2, 0.1, 1],
      rKneePole: [0.2, 0.1, 1],
      lHand: [-0.06, 0.56, -0.12],
      rHand: [0.06, 0.56, -0.12],
      lElbowPole: [-0.2, -0.4, -0.8],
      rElbowPole: [0.2, -0.4, -0.8],
      kettlebell: [0, 0.53, -0.14],
      // 오른손 좌표계: +X 회전은 아래(-Y) 매달린 벨을 뒤(-Z)로 기울여 백스윙 팔 연장선과 일치
      kbRot: [38 * D, 0, 0],
    },
    peak: {
      pelvis: [0, 0.88, 0.02],
      torsoPitch: 0,
      lAnkle: [-0.19, 0.055, 0],
      rAnkle: [0.19, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [-0.2, 0.1, 1],
      rKneePole: [0.2, 0.1, 1],
      lHand: [-0.06, 1.28, 0.52],
      rHand: [0.06, 1.28, 0.52],
      lElbowPole: [-0.3, -1, 0],
      rElbowPole: [0.3, -1, 0],
      kettlebell: [0, 1.27, 0.54],
      // -78° X 회전은 벨을 전방(+Z) 수평선으로 뻗어 원심력 진자 연장선 형성
      kbRot: [-78 * D, 0, 0],
    },
  },

  // 3. 케틀벨 루마니안 데드리프트 (발 고정 + 엉덩이 수평 후방 힌지 + 수직 하중)
  kb_rdl: {
    goingCue: '엉덩이 뒤로 밀기 · 들숨',
    holdCue: '햄스트링 신전 유지',
    returnCue: '둔근 조여 기립 · 날숨',
    defaultCamera: [2.4, 1.25, 1.75],
    cameraTarget: [0, 0.78, 0],
    start: {
      pelvis: [0, 0.85, 0],
      torsoPitch: 3 * D,
      lAnkle: [-0.13, 0.055, 0],
      rAnkle: [0.13, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.06, 0.81, 0.17],
      rHand: [0.06, 0.81, 0.17],
      lElbowPole: [-0.2, 0, -1],
      rElbowPole: [0.2, 0, -1],
      kettlebell: [0, 0.78, 0.17],
      kbRot: [0, 0, 0],
    },
    peak: {
      pelvis: [0, 0.77, -0.24],
      torsoPitch: 70 * D,
      headPitch: -18 * D,
      lAnkle: [-0.13, 0.055, 0],
      rAnkle: [0.13, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.06, 0.44, 0.17],
      rHand: [0.06, 0.44, 0.17],
      lElbowPole: [-0.2, 0.1, -1],
      rElbowPole: [0.2, 0.1, -1],
      kettlebell: [0, 0.41, 0.17],
      kbRot: [0, 0, 0],
    },
  },

  // 4. 케틀벨 원암 로우 (양발·지지팔 완전 고정, 손잡이 전후 평행 그립)
  kb_row: {
    goingCue: '골반 방향 당기기 · 날숨',
    holdCue: '광배근 1초 수축',
    returnCue: '천천히 이완 · 들숨',
    defaultCamera: [2.35, 1.2, 1.85],
    cameraTarget: [0, 0.76, 0.05],
    start: {
      pelvis: [0, 0.74, -0.08],
      torsoPitch: 50 * D,
      headPitch: -18 * D,
      lAnkle: [-0.15, 0.055, 0.3],
      rAnkle: [0.15, 0.055, -0.34],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [-0.1, 0.1, 1],
      rKneePole: [0.1, 0.1, 1],
      lHand: [-0.15, 0.62, 0.2],
      rHand: [0.24, 0.53, 0.27],
      lElbowPole: [-0.4, 0.2, -0.8],
      rElbowPole: [0.35, 0.5, -0.85],
      kettlebell: [0.25, 0.5, 0.27],
      kbRot: [0, Math.PI / 2, 0],
    },
    peak: {
      pelvis: [0, 0.74, -0.08],
      torsoPitch: 50 * D,
      headPitch: -18 * D,
      lAnkle: [-0.15, 0.055, 0.3],
      rAnkle: [0.15, 0.055, -0.34],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [-0.1, 0.1, 1],
      rKneePole: [0.1, 0.1, 1],
      lHand: [-0.15, 0.62, 0.2],
      rHand: [0.26, 0.78, -0.02],
      lElbowPole: [-0.4, 0.2, -0.8],
      rElbowPole: [0.35, 0.9, -0.7],
      kettlebell: [0.27, 0.75, -0.02],
      kbRot: [0, Math.PI / 2, 0],
    },
  },

  // 5. 케틀벨 수트케이스 홀드 / 마치 (수트케이스 전후 그립 + 체측 무간섭)
  kb_suitcase_march: {
    goingCue: '무릎 90° 천천히 거상',
    holdCue: '척추 수직 · 복사근 고정',
    returnCue: '부드럽게 착지',
    alternating: true,
    defaultCamera: [1.55, 1.3, 2.45],
    cameraTarget: [0, 0.88, 0],
    start: {
      pelvis: [0, 0.855, 0],
      torsoPitch: 0,
      lAnkle: [-0.12, 0.055, 0],
      rAnkle: [0.12, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.42, 1.06, 0.04],
      rHand: [0.29, 0.82, 0.01],
      lElbowPole: [-0.6, -0.6, -0.5],
      rElbowPole: [0.4, 0, -0.8],
      kettlebell: [0.3, 0.79, 0.01],
      kbRot: [0, Math.PI / 2, 0],
    },
    peak: {
      pelvis: [0, 0.855, 0],
      torsoPitch: 0,
      lAnkle: [-0.12, 0.44, 0.36],
      rAnkle: [0.12, 0.055, 0],
      lFootPitch: 12 * D,
      rFootPitch: 0,
      lKneePole: [0, 0.35, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.44, 1.08, 0.04],
      rHand: [0.29, 0.82, 0.01],
      lElbowPole: [-0.6, -0.6, -0.5],
      rElbowPole: [0.4, 0, -0.8],
      kettlebell: [0.3, 0.79, 0.01],
      kbRot: [0, Math.PI / 2, 0],
    },
  },

  // 6. 맨몸 스쿼트 (발 고정)
  bw_squat: {
    goingCue: '천천히 앉기 · 들숨',
    holdCue: '허벅지 평행 정지',
    returnCue: '발바닥 밀어 기립 · 날숨',
    defaultCamera: [2.2, 1.3, 2.05],
    cameraTarget: [0, 0.78, 0.04],
    start: {
      pelvis: [0, 0.85, 0],
      torsoPitch: 4 * D,
      lAnkle: [-0.16, 0.055, 0],
      rAnkle: [0.16, 0.055, 0],
      lKneePole: [-0.25, 0.1, 1],
      rKneePole: [0.25, 0.1, 1],
      lHand: [-0.2, 1.24, 0.48],
      rHand: [0.2, 1.24, 0.48],
      lElbowPole: [-0.2, -1, 0],
      rElbowPole: [0.2, -1, 0],
    },
    peak: {
      pelvis: [0, 0.47, -0.19],
      torsoPitch: 24 * D,
      headPitch: -15 * D,
      lAnkle: [-0.16, 0.055, 0],
      rAnkle: [0.16, 0.055, 0],
      lKneePole: [-0.3, 0.15, 1],
      rKneePole: [0.3, 0.15, 1],
      lHand: [-0.2, 0.86, 0.46],
      rHand: [0.2, 0.86, 0.46],
      lElbowPole: [-0.2, -1, 0],
      rElbowPole: [0.2, -1, 0],
    },
  },

  // 7. 리버스 런지 (앞발 고정 + 뒷발 후방 스텝)
  reverse_lunge: {
    goingCue: '뒤로 발 빼며 하강 · 들숨',
    holdCue: '앞·뒤 무릎 90°',
    returnCue: '앞발 밀어 복귀 · 날숨',
    alternating: true,
    defaultCamera: [2.45, 1.25, 1.85],
    cameraTarget: [0, 0.78, 0],
    start: {
      pelvis: [0, 0.85, 0.18],
      torsoPitch: 2 * D,
      lAnkle: [-0.13, 0.055, 0.18],
      rAnkle: [0.13, 0.055, 0.18],
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.22, 0.96, 0.24],
      rHand: [0.22, 0.96, 0.24],
      lElbowPole: [-0.7, -0.2, -0.7],
      rElbowPole: [0.7, -0.2, -0.7],
    },
    peak: {
      pelvis: [0, 0.52, -0.06],
      torsoPitch: 8 * D,
      lAnkle: [-0.13, 0.055, 0.3],
      rAnkle: [0.13, 0.055, -0.48],
      lKneePole: [0, 0.15, 1],
      rKneePole: [0, -0.15, 1],
      lHand: [-0.22, 0.65, 0.04],
      rHand: [0.22, 0.65, 0.04],
      lElbowPole: [-0.7, -0.2, -0.7],
      rElbowPole: [0.7, -0.2, -0.7],
    },
  },

  // 8. 글루트 브릿지 (어깨·손·양발 100% 매트 고정, 골반만 수직 상승)
  glute_bridge: {
    goingCue: '엉덩이 천장으로 UP · 날숨',
    holdCue: '둔근 2초 수축',
    returnCue: '천천히 내리기 · 들숨',
    defaultCamera: [2.25, 1.0, 1.75],
    cameraTarget: [0, 0.26, 0.05],
    start: {
      pelvis: [0, 0.1, 0.14],
      torsoPitch: -88 * D,
      lAnkle: [-0.13, 0.055, 0.44],
      rAnkle: [0.13, 0.055, 0.44],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 1, 0.25],
      rKneePole: [0, 1, 0.25],
      lHand: [-0.26, 0.05, 0.04],
      rHand: [0.26, 0.05, 0.04],
      lElbowPole: [-0.85, 0.2, -0.15],
      rElbowPole: [0.85, 0.2, -0.15],
    },
    peak: {
      pelvis: [0, 0.34, 0.07],
      torsoPitch: -121 * D,
      headPitch: 28 * D,
      lAnkle: [-0.13, 0.055, 0.44],
      rAnkle: [0.13, 0.055, 0.44],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 1, 0.35],
      rKneePole: [0, 1, 0.35],
      lHand: [-0.26, 0.05, 0.08],
      rHand: [0.26, 0.05, 0.08],
      lElbowPole: [-0.85, 0.2, -0.15],
      rElbowPole: [0.85, 0.2, -0.15],
    },
  },

  // 9. 월 싯 (벽 밀착 + 발 고정)
  wall_sit: {
    goingCue: '벽 밀착 90° 착석',
    holdCue: '등척성 90° 홀드',
    returnCue: '편안한 호흡 유지',
    prop: 'wall',
    defaultCamera: [2.3, 1.2, 1.95],
    cameraTarget: [0, 0.68, 0.12],
    start: {
      pelvis: [0, 0.68, -0.06],
      torsoPitch: 0,
      lAnkle: [-0.14, 0.055, 0.38],
      rAnkle: [0.14, 0.055, 0.38],
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.2, 1.02, 0.34],
      rHand: [0.2, 1.02, 0.34],
      lElbowPole: [-0.2, -1, 0],
      rElbowPole: [0.2, -1, 0],
    },
    peak: {
      pelvis: [0, 0.46, -0.06],
      torsoPitch: 0,
      lAnkle: [-0.14, 0.055, 0.38],
      rAnkle: [0.14, 0.055, 0.38],
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.2, 0.84, 0.38],
      rHand: [0.2, 0.84, 0.38],
      lElbowPole: [-0.2, -1, 0],
      rElbowPole: [0.2, -1, 0],
    },
  },

  // 10. 불가리안 스플릿 스쿼트 (앞발 바닥 고정 + 뒷발 발등 의자 안착)
  bulgarian_split_squat: {
    goingCue: '앞다리 하강 · 들숨',
    holdCue: '체중 80% 앞다리 집중',
    returnCue: '앞뒤꿈치 기립 · 날숨',
    prop: 'chair',
    defaultCamera: [2.4, 1.2, 1.95],
    cameraTarget: [0, 0.72, 0],
    start: {
      pelvis: [0, 0.8, 0.05],
      torsoPitch: 10 * D,
      lAnkle: [-0.13, 0.055, 0.34],
      rAnkle: [0.13, 0.49, -0.36],
      lFootPitch: 0,
      rFootPitch: 138 * D,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, -0.25, 1],
      lHand: [-0.14, 1.02, 0.32],
      rHand: [0.14, 1.02, 0.32],
      lElbowPole: [-0.55, -0.65, -0.5],
      rElbowPole: [0.55, -0.65, -0.5],
    },
    peak: {
      pelvis: [0, 0.48, 0.02],
      torsoPitch: 16 * D,
      lAnkle: [-0.13, 0.055, 0.34],
      rAnkle: [0.13, 0.49, -0.36],
      lFootPitch: 0,
      rFootPitch: 138 * D,
      lKneePole: [0, 0.15, 1],
      rKneePole: [0, -0.3, 1],
      lHand: [-0.14, 0.74, 0.34],
      rHand: [0.14, 0.74, 0.34],
      lElbowPole: [-0.55, -0.65, -0.5],
      rElbowPole: [0.55, -0.65, -0.5],
    },
  },

  // 11. 푸시업 (양손 & 양발끝 100% 매트 고정, 팔꿈치 45° 후방 굴곡)
  pushup: {
    goingCue: '팔꿈치 45° 하강 · 들숨',
    holdCue: '가슴 바닥 직전',
    returnCue: '바닥 밀어 올리기 · 날숨',
    defaultCamera: [2.25, 0.98, 1.85],
    cameraTarget: [0, 0.28, -0.05],
    start: {
      pelvis: [0, 0.39, -0.02],
      torsoPitch: 67 * D,
      headPitch: -18 * D,
      lAnkle: [-0.12, 0.155, -0.84],
      rAnkle: [0.12, 0.155, -0.84],
      lFootPitch: 80 * D,
      rFootPitch: 80 * D,
      lKneePole: [0, 0.2, 0.3],
      rKneePole: [0, 0.2, 0.3],
      lHand: [-0.28, 0.035, 0.44],
      rHand: [0.28, 0.035, 0.44],
      lElbowPole: [-0.75, 0.5, -0.75],
      rElbowPole: [0.75, 0.5, -0.75],
    },
    peak: {
      pelvis: [0, 0.23, 0.0],
      torsoPitch: 82 * D,
      headPitch: -14 * D,
      lAnkle: [-0.12, 0.155, -0.84],
      rAnkle: [0.12, 0.155, -0.84],
      lFootPitch: 80 * D,
      rFootPitch: 80 * D,
      lKneePole: [0, 0.2, 0.3],
      rKneePole: [0, 0.2, 0.3],
      lHand: [-0.28, 0.035, 0.44],
      rHand: [0.28, 0.035, 0.44],
      lElbowPole: [-0.75, 0.6, -0.75],
      rElbowPole: [0.75, 0.6, -0.75],
    },
  },

  // 12. 니(무릎) 푸시업 (양손 & 양무릎 매트 고정)
  knee_pushup: {
    goingCue: '머리~무릎 일직선 하강 · 들숨',
    holdCue: '가슴 수축 유지',
    returnCue: '밀어 올리기 · 날숨',
    defaultCamera: [2.2, 0.98, 1.85],
    cameraTarget: [0, 0.28, -0.02],
    start: {
      pelvis: [0, 0.34, -0.08],
      torsoPitch: 64 * D,
      headPitch: -16 * D,
      lAnkle: [-0.12, 0.34, -0.74],
      rAnkle: [0.12, 0.34, -0.74],
      lFootPitch: -145 * D,
      rFootPitch: -145 * D,
      lKneePole: [0, -1, 0.15],
      rKneePole: [0, -1, 0.15],
      lHand: [-0.28, 0.035, 0.38],
      rHand: [0.28, 0.035, 0.38],
      lElbowPole: [-0.75, 0.5, -0.75],
      rElbowPole: [0.75, 0.5, -0.75],
    },
    peak: {
      pelvis: [0, 0.19, -0.04],
      torsoPitch: 80 * D,
      headPitch: -14 * D,
      lAnkle: [-0.12, 0.34, -0.74],
      rAnkle: [0.12, 0.34, -0.74],
      lFootPitch: -145 * D,
      rFootPitch: -145 * D,
      lKneePole: [0, -1, 0.15],
      rKneePole: [0, -1, 0.15],
      lHand: [-0.28, 0.035, 0.38],
      rHand: [0.28, 0.035, 0.38],
      lElbowPole: [-0.75, 0.6, -0.75],
      rElbowPole: [0.75, 0.6, -0.75],
    },
  },

  // 13. 파이크 푸시업 (손 & 발끝 100% 고정, 역 V자 수직 프레스)
  pike_pushup: {
    goingCue: '정수리 사선 하강 · 들숨',
    holdCue: '어깨 삼각근 최대 부하',
    returnCue: '수직 밀어 올리기 · 날숨',
    defaultCamera: [2.25, 1.1, 1.85],
    cameraTarget: [0, 0.48, 0],
    start: {
      pelvis: [0, 0.78, -0.12],
      torsoPitch: 132 * D,
      lAnkle: [-0.15, 0.155, -0.52],
      rAnkle: [0.15, 0.155, -0.52],
      lFootPitch: 76 * D,
      rFootPitch: 76 * D,
      lKneePole: [0, 0.2, 1],
      rKneePole: [0, 0.2, 1],
      lHand: [-0.25, 0.035, 0.44],
      rHand: [0.25, 0.035, 0.44],
      lElbowPole: [-0.65, 0.4, -0.75],
      rElbowPole: [0.65, 0.4, -0.75],
    },
    peak: {
      pelvis: [0, 0.67, -0.02],
      torsoPitch: 138 * D,
      lAnkle: [-0.15, 0.155, -0.52],
      rAnkle: [0.15, 0.155, -0.52],
      lFootPitch: 76 * D,
      rFootPitch: 76 * D,
      lKneePole: [0, 0.2, 1],
      rKneePole: [0, 0.2, 1],
      lHand: [-0.25, 0.035, 0.44],
      rHand: [0.25, 0.035, 0.44],
      lElbowPole: [-0.65, 0.55, -0.75],
      rElbowPole: [0.65, 0.55, -0.75],
    },
  },

  // 14. 체어 딥스 (양손 의자 고정 + 양발 바닥 고정)
  chair_dips: {
    goingCue: '등 수직 하강 · 들숨',
    holdCue: '팔꿈치 90° 제한',
    returnCue: '삼두 밀어 올리기 · 날숨',
    prop: 'chair',
    defaultCamera: [2.3, 1.1, 1.85],
    cameraTarget: [0, 0.54, 0.06],
    start: {
      pelvis: [0, 0.48, 0.04],
      torsoPitch: 4 * D,
      lAnkle: [-0.13, 0.055, 0.56],
      rAnkle: [0.13, 0.055, 0.56],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.6, 1],
      rKneePole: [0, 0.6, 1],
      lHand: [-0.22, 0.49, -0.22],
      rHand: [0.22, 0.49, -0.22],
      lElbowPole: [-0.2, 0.4, -1],
      rElbowPole: [0.2, 0.4, -1],
    },
    peak: {
      pelvis: [0, 0.25, 0.04],
      torsoPitch: 6 * D,
      lAnkle: [-0.13, 0.055, 0.56],
      rAnkle: [0.13, 0.055, 0.56],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.7, 1],
      rKneePole: [0, 0.7, 1],
      lHand: [-0.22, 0.49, -0.22],
      rHand: [0.22, 0.49, -0.22],
      lElbowPole: [-0.2, 0.6, -1],
      rElbowPole: [0.2, 0.6, -1],
    },
  },

  // 15. 슈퍼맨 로우 / Y-T-W 레이즈 (복부 매트 밀착 고정, 발등 후방 신전)
  superman_ytw: {
    goingCue: 'Y → W 날개뼈 수축 · 날숨',
    holdCue: '등 중앙 1초 조이기',
    returnCue: '천천히 팔 뻗기 · 들숨',
    defaultCamera: [2.1, 1.1, 1.85],
    cameraTarget: [0, 0.18, 0.04],
    start: {
      pelvis: [0, 0.12, -0.06],
      torsoPitch: 88 * D,
      lAnkle: [-0.14, 0.09, -0.9],
      rAnkle: [0.14, 0.09, -0.9],
      lFootPitch: 176 * D,
      rFootPitch: 176 * D,
      lKneePole: [0, -0.35, 0],
      rKneePole: [0, -0.35, 0],
      lHand: [-0.34, 0.13, 0.86],
      rHand: [0.34, 0.13, 0.86],
      lElbowPole: [-0.8, 0.3, 0],
      rElbowPole: [0.8, 0.3, 0],
    },
    peak: {
      pelvis: [0, 0.12, -0.06],
      torsoPitch: 74 * D,
      headPitch: -10 * D,
      lAnkle: [-0.14, 0.25, -0.88],
      rAnkle: [0.14, 0.25, -0.88],
      lFootPitch: 168 * D,
      rFootPitch: 168 * D,
      lKneePole: [0, -0.35, 0],
      rKneePole: [0, -0.35, 0],
      lHand: [-0.35, 0.28, 0.42],
      rHand: [0.35, 0.28, 0.42],
      lElbowPole: [-0.7, 0.5, -0.8],
      rElbowPole: [0.7, 0.5, -0.8],
    },
  },

  // 16. 플랭크 (전완 & 발끝 100% 매트 고정, 다리 일직선 + 직각 포암 플랭크)
  plank: {
    goingCue: '골반 말기 · 복압 강화',
    holdCue: '머리~발끝 일직선 홀드',
    returnCue: '일정한 호흡 유지',
    defaultCamera: [2.2, 0.92, 1.8],
    cameraTarget: [0, 0.24, -0.04],
    start: {
      pelvis: [0, 0.28, -0.02],
      torsoPitch: 84 * D,
      headPitch: -10 * D,
      lAnkle: [-0.12, 0.155, -0.85],
      rAnkle: [0.12, 0.155, -0.85],
      lFootPitch: 80 * D,
      rFootPitch: 80 * D,
      lKneePole: [0, 0.2, 0.3],
      rKneePole: [0, 0.2, 0.3],
      lHand: [-0.18, 0.04, 0.56],
      rHand: [0.18, 0.04, 0.56],
      lElbowPole: [-0.08, -1, -0.55],
      rElbowPole: [0.08, -1, -0.55],
    },
    peak: {
      pelvis: [0, 0.31, -0.02],
      torsoPitch: 82 * D,
      headPitch: -10 * D,
      lAnkle: [-0.12, 0.155, -0.85],
      rAnkle: [0.12, 0.155, -0.85],
      lFootPitch: 80 * D,
      rFootPitch: 80 * D,
      lKneePole: [0, 0.2, 0.3],
      rKneePole: [0, 0.2, 0.3],
      lHand: [-0.18, 0.04, 0.56],
      rHand: [0.18, 0.04, 0.56],
      lElbowPole: [-0.08, -1, -0.55],
      rElbowPole: [0.08, -1, -0.55],
    },
  },

  // 17. 슬로우 마운틴 클라이머 (양손·골반 완전 고정, 지지다리 일직선 + 무릎 교대 당김)
  slow_mountain_climber: {
    goingCue: '무릎 가슴으로 당김 · 날숨',
    holdCue: '복부 1초 수축',
    returnCue: '천천히 교대 · 들숨',
    alternating: true,
    defaultCamera: [2.25, 0.98, 1.8],
    cameraTarget: [0, 0.32, -0.04],
    start: {
      pelvis: [0, 0.44, -0.02],
      torsoPitch: 74 * D,
      headPitch: -16 * D,
      lAnkle: [-0.12, 0.155, -0.83],
      rAnkle: [0.12, 0.155, -0.83],
      lFootPitch: 80 * D,
      rFootPitch: 80 * D,
      lKneePole: [0, 0.15, 0.3],
      rKneePole: [0, 0.15, 0.3],
      lHand: [-0.22, 0.035, 0.39],
      rHand: [0.22, 0.035, 0.39],
      lElbowPole: [-0.2, 0.2, -1],
      rElbowPole: [0.2, 0.2, -1],
    },
    peak: {
      pelvis: [0, 0.44, -0.02],
      torsoPitch: 74 * D,
      headPitch: -16 * D,
      lAnkle: [-0.12, 0.3, -0.12],
      rAnkle: [0.12, 0.155, -0.83],
      lFootPitch: 55 * D,
      rFootPitch: 80 * D,
      lKneePole: [-0.15, -0.1, 1],
      rKneePole: [0, 0.15, 0.3],
      lHand: [-0.22, 0.035, 0.39],
      rHand: [0.22, 0.035, 0.39],
      lElbowPole: [-0.2, 0.2, -1],
      rElbowPole: [0.2, 0.2, -1],
    },
  },

  // 18. 데드버그 (등·허리 100% 매트 고정, 교차 팔·다리만 신전)
  deadbug: {
    goingCue: '교차 팔·다리 신전 · 날숨',
    holdCue: '허리 매트 완전 밀착',
    returnCue: '90° 테이블탑 복귀 · 들숨',
    alternating: true,
    defaultCamera: [2.2, 1.15, 1.85],
    cameraTarget: [0, 0.28, 0.0],
    start: {
      pelvis: [0, 0.1, 0.1],
      torsoPitch: -90 * D,
      lAnkle: [-0.13, 0.5, 0.48],
      rAnkle: [0.13, 0.5, 0.48],
      lFootPitch: -85 * D,
      rFootPitch: -85 * D,
      lKneePole: [0, 1, -0.2],
      rKneePole: [0, 1, -0.2],
      lHand: [-0.2, 0.62, -0.38],
      rHand: [0.2, 0.62, -0.38],
      lElbowPole: [-0.2, 0, 1],
      rElbowPole: [0.2, 0, 1],
    },
    peak: {
      pelvis: [0, 0.1, 0.1],
      torsoPitch: -90 * D,
      // 왼다리 뻗고 오른팔 머리 위로 (교차)
      lAnkle: [-0.13, 0.17, 0.88],
      rAnkle: [0.13, 0.5, 0.48],
      lFootPitch: -75 * D,
      rFootPitch: -85 * D,
      lKneePole: [0, 1, 0],
      rKneePole: [0, 1, -0.2],
      lHand: [-0.2, 0.62, -0.38],
      rHand: [0.2, 0.18, -0.88],
      lElbowPole: [-0.2, 0, 1],
      rElbowPole: [0.2, -0.2, 1],
    },
  },

  // 19. 버드독 (몸통 수평 고정, 지지 손·무릎 매트 고정 + 발등 후방 밀착)
  birddog: {
    goingCue: '교차 팔·다리 수평 뻗기 · 날숨',
    holdCue: '2초 균형 정지',
    returnCue: '네발기기 복귀 · 들숨',
    alternating: true,
    defaultCamera: [2.3, 1.1, 1.85],
    cameraTarget: [0, 0.36, 0.0],
    start: {
      pelvis: [0, 0.46, -0.22],
      torsoPitch: 90 * D,
      headPitch: -12 * D,
      lAnkle: [-0.13, 0.06, -0.62],
      rAnkle: [0.13, 0.06, -0.62],
      lFootPitch: 176 * D,
      rFootPitch: 176 * D,
      lKneePole: [0, -1, 0.1],
      rKneePole: [0, -1, 0.1],
      lHand: [-0.19, 0.035, 0.26],
      rHand: [0.19, 0.035, 0.26],
      lElbowPole: [-0.2, 0.2, -1],
      rElbowPole: [0.2, 0.2, -1],
    },
    peak: {
      pelvis: [0, 0.46, -0.22],
      torsoPitch: 90 * D,
      headPitch: -12 * D,
      // 왼다리 수평 후방 완전 일직선 신전 + 오른팔 수평 전방
      lAnkle: [-0.13, 0.45, -1.08],
      rAnkle: [0.13, 0.06, -0.62],
      lFootPitch: 174 * D,
      rFootPitch: 176 * D,
      lKneePole: [0, -0.2, 0],
      rKneePole: [0, -1, 0.1],
      lHand: [-0.19, 0.035, 0.26],
      rHand: [0.19, 0.46, 0.78],
      lElbowPole: [-0.2, 0.2, -1],
      rElbowPole: [0.2, -0.5, 0],
    },
  },

  // 20. 할로우 바디 홀드 (요추 매트 밀착 고정, 발끝 다리선 따라 포인)
  hollow_body_hold: {
    goingCue: '날개뼈·다리 동시 거상',
    holdCue: '요추 매트 압착 홀드',
    returnCue: '바나나 곡선 유지',
    defaultCamera: [2.25, 1.05, 1.85],
    cameraTarget: [0, 0.25, 0.02],
    start: {
      pelvis: [0, 0.1, 0.06],
      torsoPitch: -82 * D,
      lAnkle: [-0.12, 0.42, 0.56],
      rAnkle: [0.12, 0.42, 0.56],
      lFootPitch: -26 * D,
      rFootPitch: -26 * D,
      lKneePole: [0, 1, 0],
      rKneePole: [0, 1, 0],
      lHand: [-0.2, 0.36, 0.02],
      rHand: [0.2, 0.36, 0.02],
      lElbowPole: [-0.3, -1, 0],
      rElbowPole: [0.3, -1, 0],
    },
    peak: {
      pelvis: [0, 0.1, 0.06],
      torsoPitch: -68 * D,
      headPitch: 18 * D,
      lAnkle: [-0.11, 0.34, 0.82],
      rAnkle: [0.11, 0.34, 0.82],
      lFootPitch: -18 * D,
      rFootPitch: -18 * D,
      lKneePole: [0, 1, 0],
      rKneePole: [0, 1, 0],
      lHand: [-0.19, 0.46, -0.84],
      rHand: [0.19, 0.46, -0.84],
      lElbowPole: [-0.2, -0.6, 0],
      rElbowPole: [0.2, -0.6, 0],
    },
  },

  // 21. 리버스 스노우 엔젤 (엎드린 채 양팔 180° 넓은 반원 스윕)
  reverse_snow_angel: {
    goingCue: '양팔 큰 반원 스윕 · 날숨',
    holdCue: '등 상부·어깨 1초 수축',
    returnCue: '엉덩이 옆으로 천천히 복귀 · 들숨',
    handArcOffset: [0.34, 0.04, 0.02],
    defaultCamera: [1.9, 1.5, 1.85],
    cameraTarget: [0, 0.18, 0.12],
    start: {
      pelvis: [0, 0.12, -0.06],
      torsoPitch: 86 * D,
      lAnkle: [-0.14, 0.09, -0.9],
      rAnkle: [0.14, 0.09, -0.9],
      lFootPitch: 176 * D,
      rFootPitch: 176 * D,
      lKneePole: [0, -0.35, 0],
      rKneePole: [0, -0.35, 0],
      lHand: [-0.3, 0.16, -0.08],
      rHand: [0.3, 0.16, -0.08],
      lElbowPole: [-0.8, 0.3, -0.2],
      rElbowPole: [0.8, 0.3, -0.2],
    },
    peak: {
      pelvis: [0, 0.12, -0.06],
      torsoPitch: 78 * D,
      headPitch: -8 * D,
      lAnkle: [-0.14, 0.11, -0.9],
      rAnkle: [0.14, 0.11, -0.9],
      lFootPitch: 176 * D,
      rFootPitch: 176 * D,
      lKneePole: [0, -0.35, 0],
      rKneePole: [0, -0.35, 0],
      lHand: [-0.26, 0.24, 0.84],
      rHand: [0.26, 0.24, 0.84],
      lElbowPole: [-0.8, 0.3, 0.2],
      rElbowPole: [0.8, 0.3, 0.2],
    },
  },

  // 22. 사이드 플랭크 (우측 전완 매트 지지 + 측면 사선 직선 홀드)
  side_plank: {
    goingCue: '아래 옆구리 천장으로 UP',
    holdCue: '측면 사선 일직선 홀드',
    returnCue: '복사근 긴장 유지',
    defaultCamera: [0.15, 1.08, 3.25],
    cameraTarget: [-0.08, 0.62, 0.0],
    start: {
      pelvis: [-0.08, 0.41, 0],
      torsoPitch: 0,
      torsoRoll: -72 * D,
      lAnkle: [-0.88, 0.15, 0.02],
      rAnkle: [-0.88, 0.07, 0.0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [0.26, 1.15, 0],
      rHand: [0.4, 0.05, 0.24],
      lElbowPole: [-0.2, 0, -1],
      rElbowPole: [0.05, -1, -0.6],
    },
    peak: {
      pelvis: [-0.08, 0.45, 0],
      torsoPitch: 0,
      torsoRoll: -69 * D,
      lAnkle: [-0.88, 0.16, 0.02],
      rAnkle: [-0.88, 0.07, 0.0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [0.24, 1.2, 0],
      rHand: [0.4, 0.05, 0.24],
      lElbowPole: [-0.2, 0, -1],
      rElbowPole: [0.05, -1, -0.6],
    },
  },

  // 23. 싱글레그 글루트 브릿지 (어깨·손·지지발 고정, 한쪽 다리 대각 신전)
  single_leg_glute_bridge: {
    goingCue: '한쪽 둔근으로 골반 UP · 날숨',
    holdCue: '골반 수평 1초 정지',
    returnCue: '천천히 내리기 · 들숨',
    defaultCamera: [2.25, 1.05, 1.8],
    cameraTarget: [0, 0.32, 0.12],
    start: {
      pelvis: [0, 0.11, 0.14],
      torsoPitch: -88 * D,
      lAnkle: [-0.13, 0.5, 0.76],
      rAnkle: [0.13, 0.055, 0.44],
      lFootPitch: -24 * D,
      rFootPitch: 0,
      lKneePole: [0, 1, 0],
      rKneePole: [0, 1, 0.25],
      lHand: [-0.26, 0.05, 0.06],
      rHand: [0.26, 0.05, 0.06],
      lElbowPole: [-1, 0.25, -0.1],
      rElbowPole: [1, 0.25, -0.1],
    },
    peak: {
      pelvis: [0, 0.34, 0.07],
      torsoPitch: -120 * D,
      headPitch: 26 * D,
      lAnkle: [-0.13, 0.7, 0.68],
      rAnkle: [0.13, 0.055, 0.44],
      lFootPitch: -24 * D,
      rFootPitch: 0,
      lKneePole: [0, 1, 0],
      rKneePole: [0, 1, 0.35],
      lHand: [-0.26, 0.05, 0.06],
      rHand: [0.26, 0.05, 0.06],
      lElbowPole: [-1, 0.25, -0.1],
      rElbowPole: [1, 0.25, -0.1],
    },
  },

  // 24. 스모 스쿼트 (와이드 스탠스 양발 고정, 무릎 바깥쪽 개방)
  sumo_squat: {
    goingCue: '무릎 바깥쪽으로 수직 하강 · 들숨',
    holdCue: '내전근·둔근 수축 정지',
    returnCue: '발바닥 밀어 기립 · 날숨',
    defaultCamera: [1.5, 1.3, 2.45],
    cameraTarget: [0, 0.76, 0],
    start: {
      pelvis: [0, 0.81, 0],
      torsoPitch: 3 * D,
      lAnkle: [-0.3, 0.055, 0],
      rAnkle: [0.3, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [-0.7, 0.1, 1],
      rKneePole: [0.7, 0.1, 1],
      lHand: [-0.07, 1.13, 0.22],
      rHand: [0.07, 1.13, 0.22],
      lElbowPole: [-0.45, -1, 0.2],
      rElbowPole: [0.45, -1, 0.2],
    },
    peak: {
      pelvis: [0, 0.46, -0.14],
      torsoPitch: 12 * D,
      headPitch: -8 * D,
      lAnkle: [-0.3, 0.055, 0],
      rAnkle: [0.3, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [-0.75, 0.15, 1],
      rKneePole: [0.75, 0.15, 1],
      lHand: [-0.07, 0.8, 0.22],
      rHand: [0.07, 0.8, 0.22],
      lElbowPole: [-0.45, -1, 0.25],
      rElbowPole: [0.45, -1, 0.25],
    },
  },

  // 25. 인치웜 (양발 뒤쪽 고정, 양손으로 하이 플랭크까지 워크아웃)
  inchworm: {
    goingCue: '양손 앞으로 워크아웃 · 날숨',
    holdCue: '하이 플랭크 1초 고정',
    returnCue: '발 쪽으로 걸어 복귀 · 들숨',
    defaultCamera: [2.4, 1.15, 1.9],
    cameraTarget: [0, 0.42, 0.06],
    start: {
      pelvis: [0, 0.78, -0.44],
      torsoPitch: 145 * D,
      lAnkle: [-0.14, 0.055, -0.44],
      rAnkle: [0.14, 0.055, -0.44],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.2, 0.04, -0.1],
      rHand: [0.2, 0.04, -0.1],
      lElbowPole: [-0.3, 0.2, -1],
      rElbowPole: [0.3, 0.2, -1],
    },
    peak: {
      pelvis: [0, 0.37, 0.32],
      torsoPitch: 68 * D,
      headPitch: -16 * D,
      lAnkle: [-0.14, 0.155, -0.5],
      rAnkle: [0.14, 0.155, -0.5],
      lFootPitch: 78 * D,
      rFootPitch: 78 * D,
      lKneePole: [0, 0.2, 0.3],
      rKneePole: [0, 0.2, 0.3],
      lHand: [-0.22, 0.035, 0.74],
      rHand: [0.22, 0.035, 0.74],
      lElbowPole: [-0.2, 0.2, -1],
      rElbowPole: [0.2, 0.2, -1],
    },
  },

  // 26. 캣-카우 (웜업: 네발기기 척추 굴곡·신전)
  cat_cow: {
    goingCue: '가슴 열기 · 들숨',
    holdCue: '척추 부드럽게 신전',
    returnCue: '등 둥글게 말기 · 날숨',
    defaultCamera: [2.2, 1.05, 1.75],
    cameraTarget: [0, 0.34, -0.05],
    start: {
      pelvis: [0, 0.48, -0.26],
      torsoPitch: 86 * D,
      headPitch: 22 * D,
      lAnkle: [-0.13, 0.075, -0.64],
      rAnkle: [0.13, 0.075, -0.64],
      lFootPitch: 155 * D,
      rFootPitch: 155 * D,
      lKneePole: [0, -0.2, 1],
      rKneePole: [0, -0.2, 1],
      lHand: [-0.18, 0.035, 0.2],
      rHand: [0.18, 0.035, 0.2],
      lElbowPole: [-0.15, 0.1, -1],
      rElbowPole: [0.15, 0.1, -1],
    },
    peak: {
      pelvis: [0, 0.46, -0.26],
      torsoPitch: 74 * D,
      headPitch: -24 * D,
      lAnkle: [-0.13, 0.075, -0.64],
      rAnkle: [0.13, 0.075, -0.64],
      lFootPitch: 155 * D,
      rFootPitch: 155 * D,
      lKneePole: [0, -0.2, 1],
      rKneePole: [0, -0.2, 1],
      lHand: [-0.18, 0.035, 0.2],
      rHand: [0.18, 0.035, 0.2],
      lElbowPole: [-0.15, 0.1, -1],
      rElbowPole: [0.15, 0.1, -1],
    },
  },

  // 27. 암 서클 & 가슴 열기 (웜업: 어깨 크게 원 그리기)
  arm_circles: {
    goingCue: '양팔 크게 원 그리기 · 들숨',
    holdCue: '어깨·가슴 활짝 열기',
    returnCue: '부드럽게 내리기 · 날숨',
    handArcOffset: [0.22, 0.12, 0.08],
    defaultCamera: [1.85, 1.35, 2.35],
    cameraTarget: [0, 0.95, 0],
    start: {
      pelvis: [0, 0.85, 0],
      torsoPitch: 0,
      lAnkle: [-0.14, 0.055, 0],
      rAnkle: [0.14, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.34, 0.88, 0.12],
      rHand: [0.34, 0.88, 0.12],
      lElbowPole: [-0.5, 0, -0.8],
      rElbowPole: [0.5, 0, -0.8],
    },
    peak: {
      pelvis: [0, 0.85, 0],
      torsoPitch: -4 * D,
      lAnkle: [-0.14, 0.055, 0],
      rAnkle: [0.14, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.3, 1.66, 0.14],
      rHand: [0.3, 1.66, 0.14],
      lElbowPole: [-0.7, -0.2, -0.6],
      rElbowPole: [0.7, -0.2, -0.6],
    },
  },

  // 28. 굿모닝 & 오버헤드 리치 (웜업: 힙 힌지 + 전신 신전)
  hip_hinge_reach: {
    goingCue: '엉덩이 뒤로 힙 힌지 · 들숨',
    holdCue: '햄스트링 가볍게 신전',
    returnCue: '기립 & 천장 리치 · 날숨',
    defaultCamera: [2.25, 1.28, 2.05],
    cameraTarget: [0, 0.86, 0.02],
    start: {
      pelvis: [0, 0.85, 0],
      torsoPitch: -4 * D,
      lAnkle: [-0.14, 0.055, 0],
      rAnkle: [0.14, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.24, 1.68, 0.12],
      rHand: [0.24, 1.68, 0.12],
      lElbowPole: [-0.5, 0, -0.8],
      rElbowPole: [0.5, 0, -0.8],
    },
    peak: {
      pelvis: [0, 0.78, -0.22],
      torsoPitch: 64 * D,
      headPitch: -15 * D,
      lAnkle: [-0.14, 0.055, 0],
      rAnkle: [0.14, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.16, 0.52, 0.28],
      rHand: [0.16, 0.52, 0.28],
      lElbowPole: [-0.3, 0.2, -0.9],
      rElbowPole: [0.3, 0.2, -0.9],
    },
  },

  // 29. 슬로우 하이니 마치 (웜업: 무소음 교대 무릎 거상)
  dynamic_march: {
    goingCue: '무릎 90° 거상 · 날숨',
    holdCue: '중심 잡고 1초 정지',
    returnCue: '사뿐히 교대 착지 · 들숨',
    alternating: true,
    defaultCamera: [1.85, 1.28, 2.3],
    cameraTarget: [0, 0.86, 0],
    start: {
      pelvis: [0, 0.85, 0],
      torsoPitch: 0,
      lAnkle: [-0.12, 0.055, 0],
      rAnkle: [0.12, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.22, 0.9, 0.14],
      rHand: [0.22, 0.9, 0.14],
      lElbowPole: [-0.3, -0.2, -0.9],
      rElbowPole: [0.3, -0.2, -0.9],
    },
    peak: {
      pelvis: [0, 0.85, 0],
      torsoPitch: 0,
      lAnkle: [-0.12, 0.44, 0.34],
      rAnkle: [0.12, 0.055, 0],
      lFootPitch: 12 * D,
      rFootPitch: 0,
      lKneePole: [0, 0.35, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.22, 0.94, -0.14],
      rHand: [0.2, 1.18, 0.34],
      lElbowPole: [-0.3, -0.2, -0.9],
      rElbowPole: [0.3, -0.3, -0.9],
    },
  },

  // 30. 차일드 포즈 (쿨다운: 등·광배근·어깨 이완)
  child_pose: {
    goingCue: '엉덩이 뒤꿈치 밀착 · 날숨',
    holdCue: '등·어깨 깊은 이완 호흡',
    returnCue: '천천히 호흡 유지 · 들숨',
    defaultCamera: [2.15, 0.95, 1.75],
    cameraTarget: [0, 0.22, -0.1],
    start: {
      pelvis: [0, 0.34, -0.46],
      torsoPitch: 74 * D,
      headPitch: 12 * D,
      lAnkle: [-0.15, 0.075, -0.58],
      rAnkle: [0.15, 0.075, -0.58],
      lFootPitch: 162 * D,
      rFootPitch: 162 * D,
      lKneePole: [-0.18, 0.05, 1],
      rKneePole: [0.18, 0.05, 1],
      lHand: [-0.18, 0.035, 0.22],
      rHand: [0.18, 0.035, 0.22],
      lElbowPole: [-0.2, 0.3, -0.8],
      rElbowPole: [0.2, 0.3, -0.8],
    },
    peak: {
      pelvis: [0, 0.24, -0.54],
      torsoPitch: 86 * D,
      headPitch: 14 * D,
      lAnkle: [-0.15, 0.075, -0.58],
      rAnkle: [0.15, 0.075, -0.58],
      lFootPitch: 166 * D,
      rFootPitch: 166 * D,
      lKneePole: [-0.22, 0.08, 1],
      rKneePole: [0.22, 0.08, 1],
      lHand: [-0.18, 0.035, 0.32],
      rHand: [0.18, 0.035, 0.32],
      lElbowPole: [-0.25, 0.35, -0.8],
      rElbowPole: [0.25, 0.35, -0.8],
    },
  },

  // 31. 시티드 햄스트링 스트레칭 (쿨다운: 앉아서 전굴)
  hamstring_stretch: {
    goingCue: '가슴 펴고 전굴 · 날숨',
    holdCue: '허벅지 뒤쪽 시원하게 유지',
    returnCue: '부드럽게 호흡 · 들숨',
    defaultCamera: [2.2, 1.05, 1.85],
    cameraTarget: [0, 0.32, 0.08],
    start: {
      pelvis: [0, 0.13, -0.26],
      torsoPitch: 6 * D,
      lAnkle: [-0.12, 0.075, 0.5],
      rAnkle: [0.12, 0.075, 0.5],
      lFootPitch: -15 * D,
      rFootPitch: -15 * D,
      lKneePole: [0, 1, 0.2],
      rKneePole: [0, 1, 0.2],
      lHand: [-0.2, 0.26, 0.16],
      rHand: [0.2, 0.26, 0.16],
      lElbowPole: [-0.4, -0.2, -0.8],
      rElbowPole: [0.4, -0.2, -0.8],
    },
    peak: {
      pelvis: [0, 0.13, -0.26],
      torsoPitch: 48 * D,
      headPitch: 12 * D,
      lAnkle: [-0.12, 0.075, 0.5],
      rAnkle: [0.12, 0.075, 0.5],
      lFootPitch: -15 * D,
      rFootPitch: -15 * D,
      lKneePole: [0, 1, 0.2],
      rKneePole: [0, 1, 0.2],
      lHand: [-0.14, 0.16, 0.44],
      rHand: [0.14, 0.16, 0.44],
      lElbowPole: [-0.35, -0.1, -0.8],
      rElbowPole: [0.35, -0.1, -0.8],
    },
  },

  // 32. 누워서 둔근·허리 스트레칭 (쿨다운: 한쪽 무릎 가슴 당기기)
  knee_to_chest: {
    goingCue: '무릎 가슴으로 당기기 · 날숨',
    holdCue: '둔근·요추 이완 호흡',
    returnCue: '천천히 내려 교대 · 들숨',
    alternating: true,
    defaultCamera: [2.15, 1.0, 1.75],
    cameraTarget: [0, 0.22, 0.04],
    start: {
      pelvis: [0, 0.12, 0.06],
      torsoPitch: -88 * D,
      lAnkle: [-0.14, 0.06, 0.46],
      rAnkle: [0.14, 0.06, 0.46],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 1, 0.3],
      rKneePole: [0, 1, 0.3],
      lHand: [-0.24, 0.05, 0.04],
      rHand: [0.24, 0.05, 0.04],
      lElbowPole: [-0.8, 0.2, -0.2],
      rElbowPole: [0.8, 0.2, -0.2],
    },
    peak: {
      pelvis: [0, 0.12, 0.06],
      torsoPitch: -88 * D,
      lAnkle: [-0.14, 0.36, 0.16],
      rAnkle: [0.14, 0.06, 0.46],
      lFootPitch: -35 * D,
      rFootPitch: 0,
      lKneePole: [-0.1, 1, -0.2],
      rKneePole: [0, 1, 0.3],
      lHand: [-0.16, 0.4, 0.04],
      rHand: [0.02, 0.4, 0.04],
      lElbowPole: [-0.7, 0.2, -0.4],
      rElbowPole: [0.5, 0.2, -0.4],
    },
  },

  // 33. 가슴·어깨 오픈 스트레칭 (쿨다운: 선 자세 흉부 개방)
  chest_opener: {
    goingCue: '가슴 활짝 열기 · 들숨',
    holdCue: '어깨·쇄골 이완 유지',
    returnCue: '긴장 내려놓기 · 날숨',
    defaultCamera: [2.0, 1.3, 2.25],
    cameraTarget: [0, 0.92, 0],
    start: {
      pelvis: [0, 0.85, 0],
      torsoPitch: 0,
      lAnkle: [-0.14, 0.055, 0],
      rAnkle: [0.14, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.24, 0.9, 0.14],
      rHand: [0.24, 0.9, 0.14],
      lElbowPole: [-0.4, -0.2, -0.8],
      rElbowPole: [0.4, -0.2, -0.8],
    },
    peak: {
      pelvis: [0, 0.85, 0],
      torsoPitch: -8 * D,
      headPitch: -8 * D,
      lAnkle: [-0.14, 0.055, 0],
      rAnkle: [0.14, 0.055, 0],
      lFootPitch: 0,
      rFootPitch: 0,
      lKneePole: [0, 0.1, 1],
      rKneePole: [0, 0.1, 1],
      lHand: [-0.24, 0.84, -0.24],
      rHand: [0.24, 0.84, -0.24],
      lElbowPole: [-0.35, -0.45, -0.85],
      rElbowPole: [0.35, -0.45, -0.85],
    },
  },
};

function mirrorVecX(v: Vec3Tuple): Vec3Tuple {
  return [-v[0], v[1], v[2]];
}

export function mirrorIKFrame(f: IKFrame): IKFrame {
  return {
    ...f,
    lAnkle: mirrorVecX(f.rAnkle),
    rAnkle: mirrorVecX(f.lAnkle),
    lFootPitch: f.rFootPitch,
    rFootPitch: f.lFootPitch,
    lKneePole: mirrorVecX(f.rKneePole),
    rKneePole: mirrorVecX(f.lKneePole),
    lHand: mirrorVecX(f.rHand),
    rHand: mirrorVecX(f.lHand),
    lElbowPole: mirrorVecX(f.rElbowPole),
    rElbowPole: mirrorVecX(f.lElbowPole),
    kettlebell: f.kettlebell,
    kbRot: f.kbRot,
  };
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): THREE.Vector3 {
  return new THREE.Vector3(
    lerpNum(a[0], b[0], t),
    lerpNum(a[1], b[1], t),
    lerpNum(a[2], b[2], t),
  );
}

export interface EvaluatedIKFrame {
  pelvis: THREE.Vector3;
  torsoPitch: number;
  torsoRoll: number;
  headPitch: number;
  lAnkle: THREE.Vector3;
  rAnkle: THREE.Vector3;
  lFootPitch: number;
  rFootPitch: number;
  lKneePole: THREE.Vector3;
  rKneePole: THREE.Vector3;
  lHand: THREE.Vector3;
  rHand: THREE.Vector3;
  lElbowPole: THREE.Vector3;
  rElbowPole: THREE.Vector3;
  kettlebell?: THREE.Vector3;
  kbRot?: Vec3Tuple;
}

export function evaluateIKFrame(
  def: ExerciseIKDef,
  t: number,
  mirrored: boolean,
): EvaluatedIKFrame {
  const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const s = def.start;
  const p = mirrored && def.alternating ? mirrorIKFrame(def.peak) : def.peak;

  const lHand = lerpVec3(s.lHand, p.lHand, ease);
  const rHand = lerpVec3(s.rHand, p.rHand, ease);
  const kettlebell =
    s.kettlebell && p.kettlebell ? lerpVec3(s.kettlebell, p.kettlebell, ease) : undefined;
  const kbRot: Vec3Tuple | undefined = kettlebell
    ? [
        lerpNum(s.kbRot?.[0] ?? 0, p.kbRot?.[0] ?? 0, ease),
        lerpNum(s.kbRot?.[1] ?? 0, p.kbRot?.[1] ?? 0, ease),
        lerpNum(s.kbRot?.[2] ?? 0, p.kbRot?.[2] ?? 0, ease),
      ]
    : undefined;

  // 원호 궤적 보정 (예: 케틀벨 스윙의 자연스러운 진자 아크)
  if (def.kbArcOffset && kettlebell) {
    const arcWeight = 4 * ease * (1 - ease); // 0 at ends, 1 at midpoint
    const dx = def.kbArcOffset[0] * arcWeight;
    const dy = def.kbArcOffset[1] * arcWeight;
    const dz = def.kbArcOffset[2] * arcWeight;
    kettlebell.x += dx;
    kettlebell.y += dy;
    kettlebell.z += dz;
    lHand.x += dx;
    lHand.y += dy;
    lHand.z += dz;
    rHand.x += dx;
    rHand.y += dy;
    rHand.z += dz;
  }

  // 양팔 좌우 대칭 원호 보정 (예: 리버스 스노우 엔젤)
  if (def.handArcOffset) {
    const arcWeight = 4 * ease * (1 - ease);
    lHand.x -= def.handArcOffset[0] * arcWeight;
    lHand.y += def.handArcOffset[1] * arcWeight;
    lHand.z += def.handArcOffset[2] * arcWeight;
    rHand.x += def.handArcOffset[0] * arcWeight;
    rHand.y += def.handArcOffset[1] * arcWeight;
    rHand.z += def.handArcOffset[2] * arcWeight;
  }

  return {
    pelvis: lerpVec3(s.pelvis, p.pelvis, ease),
    torsoPitch: lerpNum(s.torsoPitch, p.torsoPitch, ease),
    torsoRoll: lerpNum(s.torsoRoll ?? 0, p.torsoRoll ?? 0, ease),
    headPitch: lerpNum(s.headPitch ?? 0, p.headPitch ?? 0, ease),
    lAnkle: lerpVec3(s.lAnkle, p.lAnkle, ease),
    rAnkle: lerpVec3(s.rAnkle, p.rAnkle, ease),
    lFootPitch: lerpNum(s.lFootPitch ?? 0, p.lFootPitch ?? 0, ease),
    rFootPitch: lerpNum(s.rFootPitch ?? 0, p.rFootPitch ?? 0, ease),
    lKneePole: lerpVec3(s.lKneePole, p.lKneePole, ease).normalize(),
    rKneePole: lerpVec3(s.rKneePole, p.rKneePole, ease).normalize(),
    lHand,
    rHand,
    lElbowPole: lerpVec3(s.lElbowPole, p.lElbowPole, ease).normalize(),
    rElbowPole: lerpVec3(s.rElbowPole, p.rElbowPole, ease).normalize(),
    kettlebell,
    kbRot,
  };
}

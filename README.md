# GuTraining — 개인 맞춤형 홈트레이닝 앱

React + TypeScript + Three.js + Capacitor 기반으로 제작된 홈트레이닝 모바일/웹 앱입니다.  
첫 실행 시 현재 체중·목표 체중·케틀벨 보유 여부 및 중량을 설정해 누구나 자신에게 맞는 루틴으로 바로 시작할 수 있습니다.

---

## 주요 기능

- **맞춤 초기 설정:** 현재/목표 체중(감량·증량·유지 자동 계산), 키, 케틀벨 유무 및 중량(`8/12/16/20/24kg`) 설정
- **25종 홈트레이닝 라이브러리:** 케틀벨 5종 + 맨몸 하체·상체·코어 20종(충격·점프 없는 매트 동작)
- **스마트 루틴 추천 엔진 (`src/utils/recommender.ts`):**
  - 최근 48시간 근육군 피로도 분석 및 회복 분할 추천
  - 시간(`10분`/`20분`/`30분`) × 컨디션(`좋음`/`보통`/`피곤함`) 2-Tap 즉시 생성
  - 최근 7일 동작 다양성 로테이션 및 1-Tap `교체` 셔플
  - RPE(체감 난이도) 기반 점진적 과부하 자동 제안
  - 원터치 프리셋 루틴 (`서킷 + 플랭크`, `플랭크 × 10`)
- **실시간 360° 3D 인체 자세 뷰어 (`src/components/posture/`):**
  - 2-Bone Analytical IK 엔진으로 관절 길이 변형 없이 25종 전 동작을 실시간 구동
  - 360° 자유 회전, `45°`/`측면`/`정면`/`후면` 원터치 시점 전환, 프레임 탐색, `0.5x` 슬로우모션, 자세 보조선 토글
- **실전 운동 플레이어:**
  - 원형 타이머, 준비/운동/휴식(`+15초`, `건너뛰기`) 자동 전환, 편측 동작 절반 시점 좌/우 교대 안내
  - Web Audio 비프음·메트로놈, 한국어 TTS 코칭, 진동(`@capacitor/haptics`), 화면 꺼짐 방지(`@capacitor-community/keep-awake`), 로컬 푸시 알림(`@capacitor/local-notifications`)

---

## 로컬 실행 및 빌드

```bash
npm install
npm run dev      # 웹 개발 서버
npm test         # 추천 엔진 + 3D IK 생체역학 테스트 (12 tests)
npm run build    # TypeScript + Vite 프로덕션 빌드
```

## 3D 인체 모델 설정 (선택)
- `public/models/athlete_base.glb`에 표준 Mixamo 52~65-본 휴머노이드 `.glb` 모델(예: [OpenGame GCD](https://opengame.io/gcd) 캐릭터)을 배치하면 실시간 2-Bone IK로 자동 리타게팅됩니다.
- 파일이 없을 경우 내장 프로시저럴 3D 모델로 자동 폴백됩니다.

## Android APK 빌드

```bash
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
# 출력: android/app/build/outputs/apk/debug/app-debug.apk
```

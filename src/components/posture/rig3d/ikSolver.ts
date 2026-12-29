import * as THREE from 'three';

export interface TwoBoneIKResult {
  mid: THREE.Vector3;
  end: THREE.Vector3;
}

/**
 * 3D 2-Bone Analytical Inverse Kinematics (코사인 제2법칙 기반).
 * - start: 루트 관절 위치 (어깨 또는 고관절)
 * - target: 목표 끝점 위치 (손 또는 발목)
 * - pole: 중간 관절(무릎/팔꿈치)이 굽혀질 방향을 지정하는 폴 벡터(월드 방향)
 * - len1: 상부 뼈 길이 (허벅지 또는 상완) — 절대 변하지 않음
 * - len2: 하부 뼈 길이 (정강이 또는 전완) — 절대 변하지 않음
 *
 * 반환되는 mid와 end는 |mid - start| === len1, |end - mid| === len2 를
 * 수학적으로 100% 보장한다 (관절 길이 변형 0%).
 */
export function solveTwoBoneIK(
  start: THREE.Vector3,
  target: THREE.Vector3,
  poleDirection: THREE.Vector3,
  len1: number,
  len2: number,
): TwoBoneIKResult {
  const toTarget = new THREE.Vector3().subVectors(target, start);
  const rawDist = toTarget.length();

  const minReach = Math.abs(len1 - len2) + 0.01;
  const maxReach = len1 + len2 - 0.002;
  const d = Math.min(maxReach, Math.max(minReach, rawDist));

  const dir =
    rawDist > 1e-5
      ? toTarget.clone().divideScalar(rawDist)
      : new THREE.Vector3(0, -1, 0);

  // poleDirection에서 dir 방향 성분을 제거해 직교 굽힘 평면(bendAxis) 생성
  const bendDir = poleDirection
    .clone()
    .addScaledVector(dir, -poleDirection.dot(dir));

  if (bendDir.lengthSq() < 1e-6) {
    // 폴 벡터가 dir과 평행한 퇴화 케이스 안전 폴백
    const fallback = Math.abs(dir.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    bendDir.copy(fallback).addScaledVector(dir, -fallback.dot(dir));
  }
  bendDir.normalize();

  // 코사인 제2법칙: cos(alpha) = (len1^2 + d^2 - len2^2) / (2 * len1 * d)
  const cosAlpha = THREE.MathUtils.clamp(
    (len1 * len1 + d * d - len2 * len2) / (2 * len1 * d),
    -1,
    1,
  );
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  const mid = start
    .clone()
    .addScaledVector(dir, len1 * cosAlpha)
    .addScaledVector(bendDir, len1 * sinAlpha);

  const end = start.clone().addScaledVector(dir, d);

  return { mid, end };
}

/**
 * 두 월드 좌표(a -> b)를 잇는 3D 세그먼트 메시의 위치와 회전 쿼터니언을 정렬한다.
 * 세그먼트 지오메트리는 로컬 원점(0,0,0)에서 (0, -length, 0) 방향으로 뻗어 있다고 가정한다.
 */
const DOWN_AXIS = new THREE.Vector3(0, -1, 0);
const TEMP_DIR = new THREE.Vector3();

export function orientLimbSegment(
  mesh: THREE.Object3D,
  from: THREE.Vector3,
  to: THREE.Vector3,
): void {
  mesh.position.copy(from);
  TEMP_DIR.subVectors(to, from);
  if (TEMP_DIR.lengthSq() > 1e-8) {
    TEMP_DIR.normalize();
    mesh.quaternion.setFromUnitVectors(DOWN_AXIS, TEMP_DIR);
  }
}

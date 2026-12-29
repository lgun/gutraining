import type { Vec2 } from './poseData';

/**
 * 두 관절 사이를 실제 인체 근육 곡선(대퇴사두/종아리/이두/삼두의 볼록함과 관절 테이퍼)을 반영한
 * 유기적 3차/2차 베지어 실루엣 패스로 생성한다.
 */
export function sculptedLimbPath(
  a: Vec2,
  b: Vec2,
  rStart: number,
  rEnd: number,
  bulgeFront = 0.22,
  bulgeBack = 0.14,
  bulgePos = 0.36,
): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  // 단위 방향 & 법선 벡터
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const p1x = a.x + nx * rStart;
  const p1y = a.y + ny * rStart;
  const p2x = b.x + nx * rEnd;
  const p2y = b.y + ny * rEnd;
  const p3x = b.x - nx * rEnd;
  const p3y = b.y - ny * rEnd;
  const p4x = a.x - nx * rStart;
  const p4y = a.y - ny * rStart;

  const midR = rStart + (rEnd - rStart) * bulgePos;
  const ctrl1x = a.x + dx * bulgePos + nx * (midR * (1 + bulgeFront));
  const ctrl1y = a.y + dy * bulgePos + ny * (midR * (1 + bulgeFront));
  const ctrl2x = a.x + dx * (1 - bulgePos * 0.65) - nx * (midR * (1 + bulgeBack));
  const ctrl2y = a.y + dy * (1 - bulgePos * 0.65) - ny * (midR * (1 + bulgeBack));

  return [
    `M ${p1x.toFixed(1)} ${p1y.toFixed(1)}`,
    `Q ${ctrl1x.toFixed(1)} ${ctrl1y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`,
    `A ${rEnd.toFixed(1)} ${rEnd.toFixed(1)} 0 0 0 ${p3x.toFixed(1)} ${p3y.toFixed(1)}`,
    `Q ${ctrl2x.toFixed(1)} ${ctrl2y.toFixed(1)} ${p4x.toFixed(1)} ${p4y.toFixed(1)}`,
    `A ${rStart.toFixed(1)} ${rStart.toFixed(1)} 0 0 0 ${p1x.toFixed(1)} ${p1y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

/**
 * 가슴 곡선, 잘록한 허리, 등·광배근 실루엣을 표현하는 해부학적 상체 패스
 */
export function sculptedTorsoPath(shoulder: Vec2, hip: Vec2): string {
  const dx = hip.x - shoulder.x;
  const dy = hip.y - shoulder.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const rTopFront = 15.5;
  const rTopBack = 14.5;
  const rWaistFront = 10.2;
  const rWaistBack = 10.6;
  const rHipFront = 11.8;
  const rHipBack = 14.2;

  const sF = { x: shoulder.x + nx * rTopFront, y: shoulder.y + ny * rTopFront };
  const sB = { x: shoulder.x - nx * rTopBack, y: shoulder.y - ny * rTopBack };
  const cChest = {
    x: shoulder.x + dx * 0.28 + nx * (rTopFront + 2.5),
    y: shoulder.y + dy * 0.28 + ny * (rTopFront + 2.5),
  };
  const wF = {
    x: shoulder.x + dx * 0.68 + nx * rWaistFront,
    y: shoulder.y + dy * 0.68 + ny * rWaistFront,
  };
  const hF = { x: hip.x + nx * rHipFront, y: hip.y + ny * rHipFront };
  const hB = { x: hip.x - nx * rHipBack, y: hip.y - ny * rHipBack };
  const wB = {
    x: shoulder.x + dx * 0.65 - nx * rWaistBack,
    y: shoulder.y + dy * 0.65 - ny * rWaistBack,
  };
  const cLat = {
    x: shoulder.x + dx * 0.26 - nx * (rTopBack + 2),
    y: shoulder.y + dy * 0.26 - ny * (rTopBack + 2),
  };

  return [
    `M ${sF.x.toFixed(1)} ${sF.y.toFixed(1)}`,
    `Q ${cChest.x.toFixed(1)} ${cChest.y.toFixed(1)} ${wF.x.toFixed(1)} ${wF.y.toFixed(1)}`,
    `L ${hF.x.toFixed(1)} ${hF.y.toFixed(1)}`,
    `A 13 13 0 0 0 ${hB.x.toFixed(1)} ${hB.y.toFixed(1)}`,
    `Q ${wB.x.toFixed(1)} ${wB.y.toFixed(1)} ${cLat.x.toFixed(1)} ${cLat.y.toFixed(1)}`,
    `Q ${(sB.x - nx * 1.5).toFixed(1)} ${(sB.y - ny * 1.5).toFixed(1)} ${sB.x.toFixed(1)} ${sB.y.toFixed(1)}`,
    `A 15 15 0 0 0 ${sF.x.toFixed(1)} ${sF.y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

/**
 * 허벅지 상단 58%를 덮는 슬림 컴프레션 쇼츠 패스
 */
export function shortsSegmentPath(hip: Vec2, knee: Vec2): string {
  const end = {
    x: hip.x + (knee.x - hip.x) * 0.58,
    y: hip.y + (knee.y - hip.y) * 0.58,
  };
  return sculptedLimbPath(hip, end, 12.6, 9.6, 0.24, 0.22, 0.35);
}

/**
 * 반팔 소매(어깨~팔꿈치 상단 48%) 패스
 */
export function sleeveSegmentPath(shoulder: Vec2, elbow: Vec2): string {
  const end = {
    x: shoulder.x + (elbow.x - shoulder.x) * 0.48,
    y: shoulder.y + (elbow.y - shoulder.y) * 0.48,
  };
  return sculptedLimbPath(shoulder, end, 8.6, 6.8, 0.16, 0.16, 0.4);
}

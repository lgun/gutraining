import * as THREE from 'three';
import type { MuscleGroup, PoseArchetype } from '../../../types/workout';
import { orientLimbSegment, solveTwoBoneIK } from './ikSolver';
import { evaluateIKFrame, type EvaluatedIKFrame, type ExerciseIKDef } from './poses3d';

/**
 * 100% 고정 해부학 뼈 길이 (미터, 신장 ~1.69m 기준)
 * 모든 프레임에서 solveTwoBoneIK가 이 길이를 엄격히 유지한다.
 */
export const BONE_LENGTHS = {
  TORSO: 0.48,
  NECK: 0.08,
  HEAD_R: 0.098,
  HIP_HALF_W: 0.115,
  SHOULDER_HALF_W: 0.205,
  THIGH: 0.42,
  SHIN: 0.4,
  UPPER_ARM: 0.29,
  FOREARM: 0.26,
} as const;

const SHELL_OFFSET = 0.0075;

const TRAJECTORY_POSES: ReadonlySet<PoseArchetype> = new Set<PoseArchetype>([
  'kb_swing',
  'goblet_squat',
  'bw_squat',
  'kb_rdl',
]);

function createSculptedSegment(
  length: number,
  profile: [number, number][],
  scaleX = 1,
  scaleZ = 1,
  radialSegments = 22,
  phiStart = 0,
  phiLength = Math.PI * 2,
): THREE.BufferGeometry {
  const pts = profile.map(([t, r]) => new THREE.Vector2(Math.max(0.002, r), -t * length));
  const geom = new THREE.LatheGeometry(pts, radialSegments, phiStart, phiLength);
  geom.scale(scaleX, 1, scaleZ);
  geom.computeVertexNormals();
  return geom;
}

function createSculptedTorso(
  height: number,
  profile: [number, number][],
  scaleX = 1.28,
  scaleZ = 0.8,
  radialSegments = 28,
  phiStart = 0,
  phiLength = Math.PI * 2,
): THREE.BufferGeometry {
  const pts = profile.map(([t, r]) => new THREE.Vector2(Math.max(0.002, r), t * height));
  const geom = new THREE.LatheGeometry(pts, radialSegments, phiStart, phiLength);
  geom.scale(scaleX, 1, scaleZ);
  geom.computeVertexNormals();
  return geom;
}

/**
 * 기본 2D 프로파일에서 특정 [tMin, tMax] 구간을 샘플링해
 * 표면에서 정확히 offset(기본 0.004m)만 띄운 슬림 해부학 하이라이트 쉘 생성.
 */
function sampleProfileRadius(profile: [number, number][], t: number): number {
  if (t <= profile[0][0]) return profile[0][1];
  for (let i = 0; i < profile.length - 1; i++) {
    const [t0, r0] = profile[i];
    const [t1, r1] = profile[i + 1];
    if (t >= t0 && t <= t1) {
      const u = (t - t0) / Math.max(1e-6, t1 - t0);
      return r0 + (r1 - r0) * u;
    }
  }
  return profile[profile.length - 1][1];
}

function createContourShellProfile(
  baseProfile: [number, number][],
  tMin: number,
  tMax: number,
  offset = SHELL_OFFSET,
  samples = 8,
): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const t = tMin + (tMax - tMin) * u;
    const baseR = sampleProfileRadius(baseProfile, t);
    // 상·하단 경계는 표면에 매끄럽게 밀착되도록 미세 테이퍼 적용
    const edgeFade = Math.sin(u * Math.PI);
    const rOffset = offset * (0.25 + 0.75 * Math.pow(edgeFade, 0.35));
    out.push([t, baseR + rOffset]);
  }
  return out;
}

/**
 * 발목 원점(0,0,0) 기준의 컨투어드 애슬레틱 슈즈/발 지오메트리 생성
 * - 바닥(밑창) y = -0.040 (ankle.y = 0.055일 때 매트 상면 0.015에 정확히 안착)
 * - 발뒤꿈치 z = -0.048, 발끝 z = +0.155
 */
function createContouredFootGeometries(): {
  upperGeom: THREE.BufferGeometry;
  soleGeom: THREE.BufferGeometry;
} {
  // YZ 측면 실루엣을 그린 뒤 X축으로 압출 -> 회전 정렬
  const upperShape = new THREE.Shape();
  upperShape.moveTo(-0.046, -0.031);
  upperShape.lineTo(-0.052, -0.008);
  upperShape.quadraticCurveTo(-0.048, 0.014, -0.028, 0.014); // 뒤꿈치 힐 카운터
  upperShape.lineTo(0.024, 0.008); // 발목 칼라
  upperShape.quadraticCurveTo(0.072, -0.003, 0.118, -0.014); // 완만한 발등(인스텝)
  upperShape.quadraticCurveTo(0.152, -0.019, 0.153, -0.031); // 토박스
  upperShape.lineTo(-0.046, -0.031);

  const upperGeom = new THREE.ExtrudeGeometry(upperShape, {
    depth: 0.056,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.007,
    bevelSegments: 4,
    curveSegments: 10,
  });
  // ExtrudeGeometry는 XY 평면 -> Z로 돌출. rotateY(-PI/2) 하면 shape.x -> +Z, shape.y -> +Y, depth(Z) -> -X
  upperGeom.translate(0, 0, -0.028);
  upperGeom.rotateY(-Math.PI / 2);
  upperGeom.computeVertexNormals();

  // 밑창(아웃솔) 레이어: 하단 y = -0.040 ~ -0.030
  const soleShape = new THREE.Shape();
  soleShape.moveTo(-0.049, -0.04);
  soleShape.lineTo(0.146, -0.04);
  soleShape.quadraticCurveTo(0.157, -0.039, 0.158, -0.031);
  soleShape.lineTo(-0.051, -0.031);
  soleShape.quadraticCurveTo(-0.054, -0.036, -0.049, -0.04);

  const soleGeom = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.064,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.003,
    bevelSegments: 3,
    curveSegments: 8,
  });
  soleGeom.translate(0, 0, -0.032);
  soleGeom.rotateY(-Math.PI / 2);
  soleGeom.computeVertexNormals();

  return { upperGeom, soleGeom };
}

/**
 * 5개 손가락(검지·중지·약지·소지 + 엄지)과 손바닥/손목이 뚜렷이 구분되는 해부학적 3D 손.
 * 로컬 좌표: 원점 (0, 0, 0) = 손목 관절, -Y 방향 = 손가락 끝 방향, +Z = 손등/손바닥 두께.
 */
function createSculptedHand(side: -1 | 1, skinMat: THREE.Material): THREE.Group {
  const handGroup = new THREE.Group();

  // 손목 관절 캡
  const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), skinMat);
  wrist.scale.set(1.12, 0.85, 0.72);
  handGroup.add(wrist);

  // 해부학적 손바닥(Palm: 손목 쪽 좁고 너클 쪽 넓어지는 사다리꼴 둥근 형태)
  const palmShape = new THREE.Shape();
  palmShape.moveTo(-0.026, -0.004);
  palmShape.lineTo(0.026, -0.004);
  palmShape.quadraticCurveTo(0.036, -0.032, 0.034, -0.068);
  palmShape.quadraticCurveTo(0.0, -0.076, -0.034, -0.068);
  palmShape.quadraticCurveTo(-0.036, -0.032, -0.026, -0.004);

  const palmGeom = new THREE.ExtrudeGeometry(palmShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 3,
  });
  palmGeom.translate(0, 0, -0.008);
  palmGeom.computeVertexNormals();
  const palmMesh = new THREE.Mesh(palmGeom, skinMat);
  palmMesh.castShadow = true;
  handGroup.add(palmMesh);

  // 4개 개별 손가락 (검지 · 중지 · 약지 · 소지 — 실제 길이 비율 & 미세 자연 굴곡)
  const fingerSpecs: { x: number; len: number; r: number; splay: number }[] = [
    { x: -side * 0.025, len: 0.056, r: 0.0074, splay: -side * 0.07 }, // 검지
    { x: -side * 0.008, len: 0.063, r: 0.0076, splay: -side * 0.015 }, // 중지
    { x: side * 0.01, len: 0.058, r: 0.0072, splay: side * 0.035 }, // 약지
    { x: side * 0.026, len: 0.046, r: 0.0064, splay: side * 0.09 }, // 소지
  ];

  for (const f of fingerSpecs) {
    const fGeom = new THREE.CapsuleGeometry(f.r, Math.max(0.01, f.len - f.r * 2), 5, 8);
    const fMesh = new THREE.Mesh(fGeom, skinMat);
    fMesh.position.set(f.x, -0.068 - f.len * 0.48, 0.002);
    fMesh.rotation.set(0.14, 0, f.splay);
    fMesh.castShadow = true;
    handGroup.add(fMesh);
  }

  // 엄지(Thumb: 내측에서 자연스럽게 벌어지는 2마디 느낌의 볼륨 + 원위지)
  const thumbPad = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), skinMat);
  thumbPad.scale.set(1.0, 1.35, 0.85);
  thumbPad.position.set(-side * 0.028, -0.028, 0.007);
  handGroup.add(thumbPad);

  const thumbGeom = new THREE.CapsuleGeometry(0.0082, 0.034, 5, 8);
  const thumbMesh = new THREE.Mesh(thumbGeom, skinMat);
  thumbMesh.position.set(-side * 0.043, -0.052, 0.01);
  thumbMesh.rotation.set(0.24, 0, -side * 0.52);
  thumbMesh.castShadow = true;
  handGroup.add(thumbMesh);

  return handGroup;
}

export interface AlignmentGuideOptions {
  visible: boolean;
  poseArchetype: PoseArchetype;
  def: ExerciseIKDef;
}

export interface AthleticRig3D {
  root: THREE.Group;
  applyIKFrame: (
    frame: EvaluatedIKFrame,
    activeMuscles: MuscleGroup[],
    primaryMuscles: MuscleGroup[],
    contractionIntensity: number,
    prop?: 'wall' | 'chair',
    guides?: AlignmentGuideOptions,
  ) => void;
  dispose: () => void;
}

export function buildAthleticRig(): AthleticRig3D {
  const root = new THREE.Group();

  // Materials
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc9a38b,
    roughness: 0.52,
    metalness: 0.04,
  });

  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0x222b3a,
    roughness: 0.72,
    metalness: 0.08,
  });

  const shortsMat = new THREE.MeshStandardMaterial({
    color: 0x313e52,
    roughness: 0.74,
    metalness: 0.06,
  });

  const footUpperMat = new THREE.MeshStandardMaterial({
    color: 0x3b485e,
    roughness: 0.6,
    metalness: 0.08,
  });

  const footSoleMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.55,
    metalness: 0.12,
  });

  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.18,
    metalness: 0.45,
    emissive: 0x064e3b,
    emissiveIntensity: 0.22,
  });

  const visorRimMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });

  const frontAccentMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.45,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const backSeamMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.85,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const makeGlowMat = () =>
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0,
      transparent: true,
      opacity: 0,
      roughness: 0.28,
      metalness: 0.12,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });

  const muscleMaterials: Record<MuscleGroup, THREE.MeshStandardMaterial> = {
    legs: makeGlowMat(),
    glutes: makeGlowMat(),
    back: makeGlowMat(),
    chest: makeGlowMat(),
    shoulders: makeGlowMat(),
    core: makeGlowMat(),
  };

  // === 1. TORSO RIG (Pelvis -> Torso -> Neck -> Minimalist Head) ===
  const torsoPivot = new THREE.Group();
  root.add(torsoPivot);

  const pelvisProfile: [number, number][] = [
    [0, 0.08],
    [0.25, 0.132],
    [0.72, 0.138],
    [1, 0.125],
  ];
  const pelvisMesh = new THREE.Mesh(
    createSculptedTorso(0.16, pelvisProfile, 1.22, 0.86),
    shortsMat,
  );
  pelvisMesh.position.y = -0.07;
  pelvisMesh.castShadow = true;
  torsoPivot.add(pelvisMesh);

  // Glutes sleek anatomical highlight shell (+0.004m contour on posterior pelvis)
  const glutesGlow = new THREE.Mesh(
    createSculptedTorso(
      0.16,
      createContourShellProfile(pelvisProfile, 0.14, 0.88, SHELL_OFFSET, 8),
      1.22,
      0.86,
      20,
      Math.PI * 0.62,
      Math.PI * 0.76,
    ),
    muscleMaterials.glutes,
  );
  glutesGlow.position.y = -0.07;
  glutesGlow.renderOrder = 3;
  torsoPivot.add(glutesGlow);

  // V-Taper Athletic Torso
  const torsoProfile: [number, number][] = [
    [0, 0.124],
    [0.24, 0.118],
    [0.54, 0.144],
    [0.8, 0.168],
    [0.95, 0.155],
    [1.0, 0.068],
  ];
  const torsoMesh = new THREE.Mesh(
    createSculptedTorso(BONE_LENGTHS.TORSO, torsoProfile, 1.28, 0.78),
    shirtMat,
  );
  torsoMesh.castShadow = true;
  torsoPivot.add(torsoMesh);

  // === FRONT vs BACK VISUAL ORIENTATION CUES (Unmistakable at any 360° angle) ===
  // 1) Front (+Z): Athletic chest stripe & lower-collar neckline
  const frontCollarMesh = new THREE.Mesh(
    createSculptedTorso(
      BONE_LENGTHS.TORSO,
      createContourShellProfile(torsoProfile, 0.88, 0.99, 0.0035, 5),
      1.28,
      0.78,
      16,
      -Math.PI * 0.24,
      Math.PI * 0.48,
    ),
    skinMat,
  );
  torsoPivot.add(frontCollarMesh);

  const frontChestStripe = new THREE.Mesh(
    createSculptedTorso(
      BONE_LENGTHS.TORSO,
      createContourShellProfile(torsoProfile, 0.67, 0.74, 0.0038, 4),
      1.28,
      0.78,
      20,
      -Math.PI * 0.34,
      Math.PI * 0.68,
    ),
    frontAccentMat,
  );
  torsoPivot.add(frontChestStripe);

  // Front waistband drawstring bar (+Z on pelvis)
  const frontWaistTag = new THREE.Mesh(
    createSculptedTorso(
      0.16,
      createContourShellProfile(pelvisProfile, 0.76, 0.94, 0.0038, 3),
      1.22,
      0.86,
      12,
      -Math.PI * 0.14,
      Math.PI * 0.28,
    ),
    frontAccentMat,
  );
  frontWaistTag.position.y = -0.07;
  torsoPivot.add(frontWaistTag);

  // 2) Back (-Z): Center-back vertical athletic seam stripe
  const backSpineSeam = new THREE.Mesh(
    createSculptedTorso(
      BONE_LENGTHS.TORSO,
      createContourShellProfile(torsoProfile, 0.08, 0.94, 0.0035, 8),
      1.28,
      0.78,
      8,
      Math.PI - 0.1,
      0.2,
    ),
    backSeamMat,
  );
  torsoPivot.add(backSpineSeam);

  // Core sleek anatomical highlight shell (anterior lower/mid torso, +0.004m)
  const coreGlow = new THREE.Mesh(
    createSculptedTorso(
      BONE_LENGTHS.TORSO,
      createContourShellProfile(torsoProfile, 0.08, 0.54, SHELL_OFFSET, 8),
      1.28,
      0.78,
      20,
      -Math.PI * 0.36,
      Math.PI * 0.72,
    ),
    muscleMaterials.core,
  );
  coreGlow.renderOrder = 3;
  torsoPivot.add(coreGlow);

  // Chest sleek anatomical highlight shell (anterior upper torso, +0.004m)
  const chestGlow = new THREE.Mesh(
    createSculptedTorso(
      BONE_LENGTHS.TORSO,
      createContourShellProfile(torsoProfile, 0.56, 0.9, SHELL_OFFSET, 8),
      1.28,
      0.78,
      20,
      -Math.PI * 0.42,
      Math.PI * 0.84,
    ),
    muscleMaterials.chest,
  );
  chestGlow.renderOrder = 3;
  torsoPivot.add(chestGlow);

  // Back sleek anatomical highlight shell (posterior mid/upper torso, +0.004m)
  const backGlow = new THREE.Mesh(
    createSculptedTorso(
      BONE_LENGTHS.TORSO,
      createContourShellProfile(torsoProfile, 0.22, 0.92, SHELL_OFFSET, 10),
      1.28,
      0.78,
      22,
      Math.PI * 0.56,
      Math.PI * 0.88,
    ),
    muscleMaterials.back,
  );
  backGlow.renderOrder = 3;
  torsoPivot.add(backGlow);

  // Neck & Featureless Minimalist Head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, BONE_LENGTHS.TORSO, 0);
  torsoPivot.add(headPivot);

  const neckMesh = new THREE.Mesh(
    createSculptedTorso(
      BONE_LENGTHS.NECK,
      [
        [0, 0.056],
        [0.5, 0.048],
        [1, 0.046],
      ],
      1,
      1,
    ),
    skinMat,
  );
  neckMesh.castShadow = true;
  headPivot.add(neckMesh);

  const headGeom = new THREE.SphereGeometry(BONE_LENGTHS.HEAD_R, 24, 20);
  headGeom.scale(0.86, 1.14, 0.96);
  const headMesh = new THREE.Mesh(headGeom, skinMat);
  headMesh.position.set(0, BONE_LENGTHS.NECK + 0.092, 0.008);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Minimalist Front Visor Band (+Z) + Subtle Chin/Nose Orientation (No creepy face, instant facing clarity!)
  const visorGeom = new THREE.SphereGeometry(
    BONE_LENGTHS.HEAD_R + 0.003,
    24,
    12,
    Math.PI * 0.22, // phiStart: SphereGeometry +Z is at phi = PI/2
    Math.PI * 0.56, // centered on +Z front brow
    Math.PI * 0.36, // thetaStart: eye/brow level
    Math.PI * 0.2,  // slim sleek visor band height
  );
  visorGeom.scale(0.86, 1.14, 0.98);
  const visorMesh = new THREE.Mesh(visorGeom, visorMat);
  visorMesh.position.copy(headMesh.position);
  headPivot.add(visorMesh);

  // Subtle emerald hairline trim at bottom of visor (+Z)
  const visorRimGeom = new THREE.SphereGeometry(
    BONE_LENGTHS.HEAD_R + 0.004,
    24,
    6,
    Math.PI * 0.26,
    Math.PI * 0.48,
    Math.PI * 0.545,
    Math.PI * 0.028,
  );
  visorRimGeom.scale(0.86, 1.14, 0.98);
  const visorRimMesh = new THREE.Mesh(visorRimGeom, visorRimMat);
  visorRimMesh.position.copy(headMesh.position);
  headPivot.add(visorRimMesh);

  // === 1B. 3D SPINE NEUTRAL ALIGNMENT GUIDE (Attached to torsoPivot) ===
  const spineGuideGroup = new THREE.Group();
  const spineLineMat = new THREE.MeshStandardMaterial({
    color: 0x6ee7b7,
    emissive: 0x10b981,
    emissiveIntensity: 1.35,
    transparent: true,
    opacity: 0.82,
    roughness: 0.25,
    depthTest: false,
    depthWrite: false,
  });
  const spineNodeMat = new THREE.MeshStandardMaterial({
    color: 0xa7f3d0,
    emissive: 0x34d399,
    emissiveIntensity: 1.5,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
  });

  const spineLen = BONE_LENGTHS.TORSO + BONE_LENGTHS.NECK + 0.02;
  const spineRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, spineLen, 12),
    spineLineMat,
  );
  spineRod.position.set(0, spineLen * 0.5 - 0.02, 0);
  spineRod.renderOrder = 12;
  spineGuideGroup.add(spineRod);

  const spineNodeGeom = new THREE.SphereGeometry(0.013, 12, 10);
  for (const ny of [-0.015, BONE_LENGTHS.TORSO * 0.52, BONE_LENGTHS.TORSO + BONE_LENGTHS.NECK]) {
    const node = new THREE.Mesh(spineNodeGeom, spineNodeMat);
    node.position.set(0, ny, 0);
    node.renderOrder = 13;
    spineGuideGroup.add(node);
  }
  spineGuideGroup.visible = false;
  torsoPivot.add(spineGuideGroup);

  // Local socket anchors on torso for exact world hip & shoulder positions
  const lHipSocket = new THREE.Object3D();
  lHipSocket.position.set(-BONE_LENGTHS.HIP_HALF_W, -0.03, 0);
  torsoPivot.add(lHipSocket);

  const rHipSocket = new THREE.Object3D();
  rHipSocket.position.set(BONE_LENGTHS.HIP_HALF_W, -0.03, 0);
  torsoPivot.add(rHipSocket);

  const lShSocket = new THREE.Object3D();
  lShSocket.position.set(-BONE_LENGTHS.SHOULDER_HALF_W, BONE_LENGTHS.TORSO - 0.045, 0);
  torsoPivot.add(lShSocket);

  const rShSocket = new THREE.Object3D();
  rShSocket.position.set(BONE_LENGTHS.SHOULDER_HALF_W, BONE_LENGTHS.TORSO - 0.045, 0);
  torsoPivot.add(rShSocket);

  // === 2. WORLD-ORIENTED IK LIMB SEGMENTS (Zero stretch, zero Z-fighting!) ===
  function createLegVisuals() {
    const thighGroup = new THREE.Group();
    // Hip cap slightly recessed vs pelvis to prevent coplanar shorts z-fighting
    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.086, 16, 14), shortsMat);
    thighGroup.add(hipCap);

    // Lower bare thigh starts cleanly at shorts hem (0.48..0.99) -> ZERO skin-under-shorts Z-fighting!
    const thighProfile: [number, number][] = [
      [0.48, 0.075],
      [0.56, 0.078],
      [0.78, 0.062],
      [0.98, 0.052],
    ];
    const thighMesh = new THREE.Mesh(
      createSculptedSegment(BONE_LENGTHS.THIGH, thighProfile, 0.95, 1.04),
      skinMat,
    );
    thighMesh.castShadow = true;
    thighGroup.add(thighMesh);

    const shortsSleeve = new THREE.Mesh(
      createSculptedSegment(
        BONE_LENGTHS.THIGH * 0.54,
        [
          [0, 0.092],
          [0.35, 0.095],
          [0.88, 0.084],
          [1, 0.079],
        ],
        0.97,
        1.06,
      ),
      shortsMat,
    );
    shortsSleeve.castShadow = true;
    thighGroup.add(shortsSleeve);

    // Sleek contoured thigh muscle highlight shell (+SHELL_OFFSET outside shorts/thigh)
    const thighShellProfile: [number, number][] = [
      [0.14, 0.095 + SHELL_OFFSET * 0.4],
      [0.32, 0.095 + SHELL_OFFSET],
      [0.54, 0.085 + SHELL_OFFSET],
      [0.74, 0.066 + SHELL_OFFSET],
      [0.88, 0.058 + SHELL_OFFSET * 0.3],
    ];
    const legGlow = new THREE.Mesh(
      createSculptedSegment(BONE_LENGTHS.THIGH, thighShellProfile, 0.97, 1.06, 22),
      muscleMaterials.legs,
    );
    legGlow.renderOrder = 3;
    thighGroup.add(legGlow);
    root.add(thighGroup);

    const shinGroup = new THREE.Group();
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.0515, 16, 14), skinMat);
    shinGroup.add(kneeCap);

    // Shin starts slightly below kneeCap center (0.02..0.98) -> zero coplanar ring z-fighting
    const shinMesh = new THREE.Mesh(
      createSculptedSegment(
        BONE_LENGTHS.SHIN,
        [
          [0.02, 0.05],
          [0.24, 0.063],
          [0.54, 0.053],
          [0.86, 0.036],
          [0.98, 0.034],
        ],
        0.92,
        1.05,
      ),
      skinMat,
    );
    shinMesh.castShadow = true;
    shinGroup.add(shinMesh);
    root.add(shinGroup);

    // Contoured athletic shoe/foot anchored cleanly at ankle joint (0, 0, 0)
    const footGroup = new THREE.Group();
    const ankleCap = new THREE.Mesh(new THREE.SphereGeometry(0.0335, 14, 12), skinMat);
    footGroup.add(ankleCap);

    const { upperGeom, soleGeom } = createContouredFootGeometries();
    const upperMesh = new THREE.Mesh(upperGeom, footUpperMat);
    upperMesh.castShadow = true;
    footGroup.add(upperMesh);

    const soleMesh = new THREE.Mesh(soleGeom, footSoleMat);
    soleMesh.castShadow = true;
    footGroup.add(soleMesh);
    root.add(footGroup);

    return { thighGroup, shinGroup, footGroup };
  }

  function createArmVisuals(side: -1 | 1) {
    const upperGroup = new THREE.Group();
    const shCap = new THREE.Mesh(new THREE.SphereGeometry(0.063, 16, 14), shirtMat);
    upperGroup.add(shCap);

    // Sleek contoured deltoid highlight shell
    const shGlowCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.063 + SHELL_OFFSET, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      muscleMaterials.shoulders,
    );
    shGlowCap.renderOrder = 3;
    upperGroup.add(shGlowCap);

    const shGlowSleeve = new THREE.Mesh(
      createSculptedSegment(
        BONE_LENGTHS.UPPER_ARM * 0.42,
        [
          [0.04, 0.061 + SHELL_OFFSET],
          [0.55, 0.061 + SHELL_OFFSET],
          [0.98, 0.055 + SHELL_OFFSET * 0.3],
        ],
        1.0,
        1.05,
        18,
      ),
      muscleMaterials.shoulders,
    );
    shGlowSleeve.renderOrder = 3;
    upperGroup.add(shGlowSleeve);

    // Bare lower upper-arm starts cleanly at sleeve hem (0.44..0.98) -> ZERO skin-under-sleeve Z-fighting!
    const upperMesh = new THREE.Mesh(
      createSculptedSegment(
        BONE_LENGTHS.UPPER_ARM,
        [
          [0.44, 0.051],
          [0.54, 0.053],
          [0.74, 0.047],
          [0.98, 0.04],
        ],
        0.96,
        1.04,
      ),
      skinMat,
    );
    upperMesh.castShadow = true;
    upperGroup.add(upperMesh);

    const sleeve = new THREE.Mesh(
      createSculptedSegment(
        BONE_LENGTHS.UPPER_ARM * 0.48,
        [
          [0, 0.061],
          [0.5, 0.061],
          [1.0, 0.054],
        ],
        1,
        1.05,
      ),
      shirtMat,
    );
    sleeve.castShadow = true;
    upperGroup.add(sleeve);
    root.add(upperGroup);

    const foreGroup = new THREE.Group();
    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.0395, 14, 12), skinMat);
    foreGroup.add(elbowCap);

    const foreMesh = new THREE.Mesh(
      createSculptedSegment(
        BONE_LENGTHS.FOREARM,
        [
          [0.03, 0.039],
          [0.24, 0.045],
          [0.72, 0.034],
          [0.98, 0.026],
        ],
        0.95,
        1.02,
      ),
      skinMat,
    );
    foreMesh.castShadow = true;
    foreGroup.add(foreMesh);
    root.add(foreGroup);

    // Independent world-oriented 5-finger hand anchored strictly at wrist (armIK.end)
    const handGroup = createSculptedHand(side, skinMat);
    root.add(handGroup);

    return { upperGroup, foreGroup, handGroup };
  }

  const leftLeg = createLegVisuals();
  const rightLeg = createLegVisuals();
  const leftArm = createArmVisuals(-1);
  const rightArm = createArmVisuals(1);

  // === 3. 16kg CAST-IRON KETTLEBELL ===
  const kbGroup = new THREE.Group();
  const kbIronMat = new THREE.MeshStandardMaterial({
    color: 0x161d29,
    roughness: 0.35,
    metalness: 0.62,
  });
  const kbRingMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });

  const kbBody = new THREE.Mesh(
    createSculptedSegment(
      0.195,
      [
        [0, 0.038],
        [0.18, 0.092],
        [0.52, 0.11],
        [0.86, 0.092],
        [1.0, 0.066],
      ],
      1,
      1,
      24,
    ),
    kbIronMat,
  );
  kbBody.position.y = -0.05;
  kbBody.castShadow = true;
  kbGroup.add(kbBody);

  const kbHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.072, 0.016, 12, 24, Math.PI * 1.18),
    kbIronMat,
  );
  kbHandle.rotation.z = -Math.PI * 0.09;
  kbHandle.position.y = -0.035;
  kbHandle.castShadow = true;
  kbGroup.add(kbHandle);

  const kbRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.005, 8, 24), kbRingMat);
  kbRing.rotation.x = Math.PI / 2;
  kbRing.position.y = -0.072;
  kbGroup.add(kbRing);

  kbGroup.visible = false;
  root.add(kbGroup);

  // === 3B. 3D TRAJECTORY GUIDE CURVE (Kettlebell Swing / Squat / RDL) ===
  const trajectoryGroup = new THREE.Group();
  trajectoryGroup.visible = false;
  root.add(trajectoryGroup);

  const trajectoryMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.05,
    transparent: true,
    opacity: 0.52,
    roughness: 0.3,
    depthWrite: false,
  });
  const trajectoryMarkerMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.2,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  let cachedTrajectoryPose: PoseArchetype | null = null;
  let trajectoryTubeMesh: THREE.Mesh | null = null;
  const startMarker = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), trajectoryMarkerMat);
  const peakMarker = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), trajectoryMarkerMat);
  trajectoryGroup.add(startMarker, peakMarker);

  function ensureTrajectoryCurve(poseArchetype: PoseArchetype, def: ExerciseIKDef) {
    if (cachedTrajectoryPose === poseArchetype) return;
    cachedTrajectoryPose = poseArchetype;

    if (trajectoryTubeMesh) {
      trajectoryGroup.remove(trajectoryTubeMesh);
      trajectoryTubeMesh.geometry.dispose();
      trajectoryTubeMesh = null;
    }

    if (!TRAJECTORY_POSES.has(poseArchetype)) {
      startMarker.visible = false;
      peakMarker.visible = false;
      return;
    }

    const pts: THREE.Vector3[] = [];
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const f = evaluateIKFrame(def, i / steps, false);
      const pt = f.kettlebell ? f.kettlebell.clone() : f.pelvis.clone();
      pts.push(pt);
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeom = new THREE.TubeGeometry(curve, 36, 0.0042, 8, false);
    trajectoryTubeMesh = new THREE.Mesh(tubeGeom, trajectoryMat);
    trajectoryGroup.add(trajectoryTubeMesh);

    startMarker.position.copy(pts[0]);
    peakMarker.position.copy(pts[pts.length - 1]);
    startMarker.visible = true;
    peakMarker.visible = true;
  }

  // === 4. STUDIO PROPS (WALL & CHAIR) ===
  const propMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.82,
    metalness: 0.1,
  });

  const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.0, 0.12), propMat);
  wallMesh.position.set(0, 1.0, -0.24);
  wallMesh.visible = false;
  root.add(wallMesh);

  const chairGroup = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.44), propMat);
  seat.position.set(0, 0.44, -0.44);
  chairGroup.add(seat);
  const legGeom = new THREE.BoxGeometry(0.05, 0.44, 0.05);
  for (const [lx, lz] of [
    [-0.23, -0.26],
    [0.23, -0.26],
    [-0.23, -0.62],
    [0.23, -0.62],
  ]) {
    const leg = new THREE.Mesh(legGeom, propMat);
    leg.position.set(lx, 0.22, lz);
    chairGroup.add(leg);
  }
  chairGroup.visible = false;
  root.add(chairGroup);

  // Temp vectors
  const lHipW = new THREE.Vector3();
  const rHipW = new THREE.Vector3();
  const lShW = new THREE.Vector3();
  const rShW = new THREE.Vector3();

  const applyIKFrame: AthleticRig3D['applyIKFrame'] = (
    frame,
    activeMuscles,
    primaryMuscles,
    contractionIntensity,
    prop,
    guides,
  ) => {
    // 1. Place torso pivot at exact world pelvis & pitch/roll (ZERO sliding/bobbing!)
    torsoPivot.position.copy(frame.pelvis);
    torsoPivot.rotation.set(frame.torsoPitch, 0, frame.torsoRoll);
    headPivot.rotation.set(frame.headPitch, 0, 0);
    torsoPivot.updateMatrixWorld(true);

    // 2. Read exact world socket positions
    lHipSocket.getWorldPosition(lHipW);
    rHipSocket.getWorldPosition(rHipW);
    lShSocket.getWorldPosition(lShW);
    rShSocket.getWorldPosition(rShW);

    // 3. Solve exact 2-Bone Analytical IK for all 4 limbs (100% constant bone lengths!)
    const lLegIK = solveTwoBoneIK(
      lHipW,
      frame.lAnkle,
      frame.lKneePole,
      BONE_LENGTHS.THIGH,
      BONE_LENGTHS.SHIN,
    );
    const rLegIK = solveTwoBoneIK(
      rHipW,
      frame.rAnkle,
      frame.rKneePole,
      BONE_LENGTHS.THIGH,
      BONE_LENGTHS.SHIN,
    );
    const lArmIK = solveTwoBoneIK(
      lShW,
      frame.lHand,
      frame.lElbowPole,
      BONE_LENGTHS.UPPER_ARM,
      BONE_LENGTHS.FOREARM,
    );
    const rArmIK = solveTwoBoneIK(
      rShW,
      frame.rHand,
      frame.rElbowPole,
      BONE_LENGTHS.UPPER_ARM,
      BONE_LENGTHS.FOREARM,
    );

    // 4. Orient sculpted limb segments strictly from solved joint to joint
    orientLimbSegment(leftLeg.thighGroup, lHipW, lLegIK.mid);
    orientLimbSegment(leftLeg.shinGroup, lLegIK.mid, lLegIK.end);
    leftLeg.footGroup.position.copy(lLegIK.end);
    leftLeg.footGroup.rotation.set(frame.lFootPitch, 0, 0);

    orientLimbSegment(rightLeg.thighGroup, rHipW, rLegIK.mid);
    orientLimbSegment(rightLeg.shinGroup, rLegIK.mid, rLegIK.end);
    rightLeg.footGroup.position.copy(rLegIK.end);
    rightLeg.footGroup.rotation.set(frame.rFootPitch, 0, 0);

    orientLimbSegment(leftArm.upperGroup, lShW, lArmIK.mid);
    orientLimbSegment(leftArm.foreGroup, lArmIK.mid, lArmIK.end);

    orientLimbSegment(rightArm.upperGroup, rShW, rArmIK.mid);
    orientLimbSegment(rightArm.foreGroup, rArmIK.mid, rArmIK.end);

    // Orient 5-finger hands cleanly: flat on mat when ground-supporting, forearm-aligned in air
    const placeHand = (handObj: THREE.Group, elbowPos: THREE.Vector3, wristPos: THREE.Vector3) => {
      handObj.position.copy(wristPos);
      if (wristPos.y <= 0.07) {
        // 바닥 지지 시 손바닥을 매트 표면에 평탄하게 접지 (매트 관통/색 깨짐 방지)
        handObj.position.y = Math.max(wristPos.y, 0.027);
        handObj.rotation.set(-Math.PI / 2, 0, 0);
      } else {
        orientLimbSegment(handObj, wristPos, wristPos.clone().add(wristPos.clone().sub(elbowPos)));
      }
    };
    placeHand(leftArm.handGroup, lArmIK.mid, lArmIK.end);
    placeHand(rightArm.handGroup, rArmIK.mid, rArmIK.end);

    // 5. Place 16kg Kettlebell accurately at handle anchor with dynamic Euler orientation
    if (frame.kettlebell) {
      kbGroup.visible = true;
      kbGroup.position.copy(frame.kettlebell);
      const [rx, ry, rz] = frame.kbRot ?? [0, 0, 0];
      kbGroup.rotation.set(rx, ry, rz);
    } else {
      kbGroup.visible = false;
    }

    // 6. Props
    wallMesh.visible = prop === 'wall';
    chairGroup.visible = prop === 'chair';

    // 7. Toggleable 3D Biomechanical Alignment Guides (Spine line + Trajectory curve)
    const showGuides = Boolean(guides?.visible);
    spineGuideGroup.visible = showGuides;
    if (showGuides && guides) {
      ensureTrajectoryCurve(guides.poseArchetype, guides.def);
      trajectoryGroup.visible = TRAJECTORY_POSES.has(guides.poseArchetype);
    } else {
      trajectoryGroup.visible = false;
    }

    // 8. Subtle contoured muscle activation glow (opacity <= 0.36, emissiveIntensity <= 0.9)
    const allKeys: MuscleGroup[] = ['legs', 'glutes', 'back', 'chest', 'shoulders', 'core'];
    for (const m of allKeys) {
      const mat = muscleMaterials[m];
      const active = activeMuscles.includes(m);
      const primary = primaryMuscles.includes(m);
      if (active) {
        mat.color.setHex(primary ? 0x34d399 : 0xfbbf24);
        mat.emissive.setHex(primary ? 0x10b981 : 0xf59e0b);
        mat.emissiveIntensity = Math.min(0.9, (primary ? 0.85 : 0.48) * contractionIntensity);
        mat.opacity = Math.min(0.36, (primary ? 0.34 : 0.2) * contractionIntensity);
      } else {
        mat.emissiveIntensity = 0;
        mat.opacity = 0;
      }
    }
  };

  const dispose = () => {
    const disposedGeoms = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!disposedGeoms.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeoms.add(obj.geometry);
        }
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => {
            if (!disposedMats.has(m)) {
              m.dispose();
              disposedMats.add(m);
            }
          });
        } else if (!disposedMats.has(obj.material)) {
          obj.material.dispose();
          disposedMats.add(obj.material);
        }
      }
    });
  };

  return { root, applyIKFrame, dispose };
}

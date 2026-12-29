import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MuscleGroup, PoseArchetype } from '../../../types/workout';
import { solveTwoBoneIK } from './ikSolver';
import { evaluateIKFrame, type EvaluatedIKFrame, type ExerciseIKDef } from './poses3d';

const TARGET_HEIGHT_M = 1.69;
const MAT_TOP_Y = 0.014;

const TRAJECTORY_POSES: ReadonlySet<PoseArchetype> = new Set<PoseArchetype>([
  'kb_swing',
  'goblet_squat',
  'bw_squat',
  'kb_rdl',
]);

/**
 * Twist-free world-space delta rotation using exact orthonormal basis alignment:
 * R_delta = M_target * M_rest^T
 * Maps world restDir -> worldDir AND world restRef -> orthogonalized worldRef.
 * Applying `desiredWorldQuat = R_delta * boneRestWorldQuat` works identically
 * on ANY humanoid GLB regardless of T-pose/A-pose, meters/cm, or Blender Z-up export.
 */
const _col2 = new THREE.Vector3();
const _col3 = new THREE.Vector3();
const _restCol2 = new THREE.Vector3();
const _restCol3 = new THREE.Vector3();
const _mRest = new THREE.Matrix4();
const _mWorld = new THREE.Matrix4();
const _mRot = new THREE.Matrix4();
const _qDelta = new THREE.Quaternion();
const _qWorld = new THREE.Quaternion();
const _qParent = new THREE.Quaternion();
const _qCurl = new THREE.Quaternion();

function computeBasisDeltaQuat(
  restDir: THREE.Vector3,
  restRef: THREE.Vector3,
  worldDir: THREE.Vector3,
  worldRef: THREE.Vector3,
  outQuat: THREE.Quaternion,
): THREE.Quaternion {
  // Rest orthonormal basis (orthogonalize restRef against restDir in case of A-pose / non-90deg bind)
  _restCol2.copy(restRef).addScaledVector(restDir, -restRef.dot(restDir));
  if (_restCol2.lengthSq() < 1e-6) {
    const fb = Math.abs(restDir.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    _restCol2.copy(fb).addScaledVector(restDir, -fb.dot(restDir));
  }
  _restCol2.normalize();
  _restCol3.crossVectors(restDir, _restCol2).normalize();
  _mRest.makeBasis(restDir, _restCol2, _restCol3);

  // Target orthonormal basis
  _col2.copy(worldRef).addScaledVector(worldDir, -worldRef.dot(worldDir));
  if (_col2.lengthSq() < 1e-6) {
    const fb = Math.abs(worldDir.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    _col2.copy(fb).addScaledVector(worldDir, -fb.dot(worldDir));
  }
  _col2.normalize();
  _col3.crossVectors(worldDir, _col2).normalize();
  _mWorld.makeBasis(worldDir, _col2, _col3);

  // R_delta = M_world * M_rest^T
  _mRest.transpose();
  _mRot.multiplyMatrices(_mWorld, _mRest);
  return outQuat.setFromRotationMatrix(_mRot);
}

function setBoneWorldQuaternion(bone: THREE.Bone, desiredWorldQuat: THREE.Quaternion): void {
  if (bone.parent) {
    bone.parent.getWorldQuaternion(_qParent);
    bone.quaternion.copy(_qParent.invert().multiply(desiredWorldQuat));
  } else {
    bone.quaternion.copy(desiredWorldQuat);
  }
  bone.updateMatrixWorld(true);
}

export interface SkinnedAthleteRig {
  root: THREE.Group;
  applyIKFrame: (
    frame: EvaluatedIKFrame,
    activeMuscles: MuscleGroup[],
    primaryMuscles: MuscleGroup[],
    contractionIntensity: number,
    prop?: 'wall' | 'chair',
    guides?: {
      visible: boolean;
      poseArchetype: PoseArchetype;
      def: ExerciseIKDef;
    },
  ) => void;
  dispose: () => void;
}

interface FingerRigEntry {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  localCurlAxis: THREE.Vector3;
}

interface LimbRestData {
  upperBone: THREE.Bone;
  lowerBone: THREE.Bone;
  endBone: THREE.Bone;
  upperRestWorldQuat: THREE.Quaternion;
  lowerRestWorldQuat: THREE.Quaternion;
  upperRestDir: THREE.Vector3;
  lowerRestDir: THREE.Vector3;
  restRef: THREE.Vector3;
  len1: number;
  len2: number;
}

interface HandRestData {
  bone: THREE.Bone;
  palmRefBone?: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  restWorldQuat: THREE.Quaternion;
  restFingerDir: THREE.Vector3;
  restPalmNormal: THREE.Vector3;
  fingers: FingerRigEntry[];
}

function createKettlebellMesh(): THREE.Group {
  const kbGroup = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x151b26,
    roughness: 0.34,
    metalness: 0.72,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.3,
  });

  const pts: [number, number][] = [
    [0, 0.036],
    [0.18, 0.09],
    [0.52, 0.108],
    [0.86, 0.09],
    [1.0, 0.065],
  ];
  const lathePts = pts.map(([t, r]) => new THREE.Vector2(r, -t * 0.19));
  const bodyGeom = new THREE.LatheGeometry(lathePts, 28);
  bodyGeom.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeom, ironMat);
  body.position.y = -0.048;
  body.castShadow = true;
  kbGroup.add(body);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.072, 0.015, 14, 28, Math.PI * 1.18),
    ironMat,
  );
  handle.rotation.z = -Math.PI * 0.09;
  handle.position.y = -0.035;
  handle.castShadow = true;
  kbGroup.add(handle);

  const accentRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.0045, 10, 28), ringMat);
  accentRing.rotation.x = Math.PI / 2;
  accentRing.position.y = -0.07;
  kbGroup.add(accentRing);

  return kbGroup;
}

/**
 * 실제 사람 3D 스키닝 애슬리트 모델(athlete_base.glb)을 로드하고,
 * 바인드 포즈 독립형 실시간 2-Bone Analytical IK 드라이버를 구성한다.
 */
export async function loadSkinnedAthleteRig(
  glbUrl = '/models/athlete_base.glb',
): Promise<SkinnedAthleteRig> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(glbUrl);

  const root = new THREE.Group();
  const facingWrapper = new THREE.Group();
  const modelScene = gltf.scene;
  facingWrapper.add(modelScene);
  root.add(facingWrapper);

  // Collect humanoid bones (supports both mixamorig* and unprefixed ReadyPlayerMe names)
  const norm = (s: string) => s.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const boneByName = new Map<string, THREE.Bone>();
  const allBones: THREE.Bone[] = [];

  modelScene.traverse((obj) => {
    if (obj instanceof THREE.Bone) {
      allBones.push(obj);
      const n = norm(obj.name);
      boneByName.set(n, obj);
      if (n.startsWith('mixamorig')) {
        boneByName.set(n.slice('mixamorig'.length), obj);
      }
    }
    if (obj instanceof THREE.SkinnedMesh || obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && 'envMapIntensity' in m) {
          (m as THREE.MeshStandardMaterial).envMapIntensity = 0.78;
        }
      }
    }
  });

  const reqBone = (name: string): THREE.Bone => {
    const key = norm(name);
    const b = boneByName.get(key) ?? boneByName.get(key.replace(/^mixamorig/, ''));
    if (!b) {
      throw new Error(
        `Missing required bone: ${name} (available: ${[...boneByName.keys()].slice(0, 12).join(', ')})`,
      );
    }
    return b;
  };

  const optBone = (name: string): THREE.Bone | undefined => {
    const key = norm(name);
    return boneByName.get(key) ?? boneByName.get(key.replace(/^mixamorig/, ''));
  };

  const hips = reqBone('Hips');
  const spine = reqBone('Spine');
  const spine1 = reqBone('Spine1');
  const spine2 = reqBone('Spine2');
  const neck = reqBone('Neck');
  const head = reqBone('Head');
  const leftUpLeg = reqBone('LeftUpLeg');
  const leftLeg = reqBone('LeftLeg');
  const leftFoot = reqBone('LeftFoot');
  const leftToe = optBone('LeftToeBase');
  const rightUpLeg = reqBone('RightUpLeg');
  const rightLeg = reqBone('RightLeg');
  const rightFoot = reqBone('RightFoot');
  const leftShoulder = optBone('LeftShoulder');
  const leftArm = reqBone('LeftArm');
  const leftForeArm = reqBone('LeftForeArm');
  const leftHand = reqBone('LeftHand');
  const rightShoulder = optBone('RightShoulder');
  const rightArm = reqBone('RightArm');
  const rightForeArm = reqBone('RightForeArm');
  const rightHand = reqBone('RightHand');

  // Auto-normalize height to ~1.69m and ensure the athlete faces +Z in rest pose
  root.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(modelScene);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const heightScale = TARGET_HEIGHT_M / (rawSize.y || 1.75);
  modelScene.scale.multiplyScalar(heightScale);
  root.updateMatrixWorld(true);

  if (leftToe) {
    const footZ = leftFoot.getWorldPosition(new THREE.Vector3()).z;
    const toeZ = leftToe.getWorldPosition(new THREE.Vector3()).z;
    if (toeZ < footZ) {
      facingWrapper.rotation.y = Math.PI;
      root.updateMatrixWorld(true);
    }
  }

  // Re-measure scaled rest bounding box so we know exact ankle-to-shoe-sole thickness
  const scaledBox = new THREE.Box3().setFromObject(modelScene);
  const wp = (b: THREE.Bone) => b.getWorldPosition(new THREE.Vector3());
  const wq = (b: THREE.Bone) => b.getWorldQuaternion(new THREE.Quaternion());

  const restAnkleToSole = Math.max(0.055, wp(leftFoot).y - scaledBox.min.y);
  const restPelvisToHipDrop = Math.max(0.01, wp(hips).y - wp(leftUpLeg).y);

  // Record rest local & world quaternions for all bones so non-identity bind poses never break!
  const restLocalQuat = new Map<THREE.Bone, THREE.Quaternion>();
  const restWorldQuat = new Map<THREE.Bone, THREE.Quaternion>();
  for (const b of allBones) {
    restLocalQuat.set(b, b.quaternion.clone());
    restWorldQuat.set(b, wq(b));
  }

  const FWD = new THREE.Vector3(0, 0, 1);
  const BACK = new THREE.Vector3(0, 0, -1);
  const DOWN = new THREE.Vector3(0, -1, 0);

  // Determine which anatomical side sits at +X vs -X in world space (facing +Z: Left is +X, Right is -X)
  const leftIsPlusX = wp(leftUpLeg).x >= 0;

  const buildLimbRest = (
    upperBone: THREE.Bone,
    lowerBone: THREE.Bone,
    endBone: THREE.Bone,
    restRef: THREE.Vector3,
  ): LimbRestData => {
    const p0 = wp(upperBone);
    const p1 = wp(lowerBone);
    const p2 = wp(endBone);
    return {
      upperBone,
      lowerBone,
      endBone,
      upperRestWorldQuat: wq(upperBone),
      lowerRestWorldQuat: wq(lowerBone),
      upperRestDir: p1.clone().sub(p0).normalize(),
      lowerRestDir: p2.clone().sub(p1).normalize(),
      restRef: restRef.clone(),
      len1: p0.distanceTo(p1),
      len2: p1.distanceTo(p2),
    };
  };

  const legPlusX = leftIsPlusX
    ? buildLimbRest(leftUpLeg, leftLeg, leftFoot, FWD)
    : buildLimbRest(rightUpLeg, rightLeg, rightFoot, FWD);
  const legMinusX = leftIsPlusX
    ? buildLimbRest(rightUpLeg, rightLeg, rightFoot, FWD)
    : buildLimbRest(leftUpLeg, leftLeg, leftFoot, FWD);

  const armPlusX = leftIsPlusX
    ? buildLimbRest(leftArm, leftForeArm, leftHand, BACK)
    : buildLimbRest(rightArm, rightForeArm, rightHand, BACK);
  const armMinusX = leftIsPlusX
    ? buildLimbRest(rightArm, rightForeArm, rightHand, BACK)
    : buildLimbRest(leftArm, leftForeArm, leftHand, BACK);

  // Build exact rest-pose hand & finger curl data dynamically from the mesh's own finger bones
  const buildHandRest = (handBone: THREE.Bone, sidePrefix: 'left' | 'right', isPlusXSide: boolean): HandRestData => {
    const handPos = wp(handBone);
    const mid1 = optBone(`${sidePrefix}HandMiddle1`) ?? optBone(`${sidePrefix}HandIndex1`);
    const thumb1 = optBone(`${sidePrefix}HandThumb1`);

    const restFingerDir = mid1
      ? wp(mid1).sub(handPos).normalize()
      : new THREE.Vector3(isPlusXSide ? 1 : -1, 0, 0);

    const thumbDir = thumb1
      ? wp(thumb1).sub(handPos).normalize()
      : new THREE.Vector3(0, 0, 1);

    // Palm outward normal in rest pose (verified: +X hand -> finger x thumb; -X hand -> thumb x finger)
    const restPalmNormal = isPlusXSide
      ? new THREE.Vector3().crossVectors(restFingerDir, thumbDir)
      : new THREE.Vector3().crossVectors(thumbDir, restFingerDir);
    if (restPalmNormal.lengthSq() < 1e-4) {
      restPalmNormal.set(0, -1, 0);
    } else {
      restPalmNormal.normalize();
    }

    // World axis that rotates restFingerDir -> restPalmNormal by positive angle
    const worldCurlAxis = new THREE.Vector3()
      .crossVectors(restFingerDir, restPalmNormal)
      .normalize();

    const fingers: FingerRigEntry[] = [];
    const fingerRegex = new RegExp(`^${sidePrefix}hand(index|middle|ring|pinky)[123]$`, 'i');
    for (const b of allBones) {
      const stripped = norm(b.name).replace(/^mixamorig/, '');
      if (fingerRegex.test(stripped)) {
        const invWorld = wq(b).invert();
        const localCurlAxis = worldCurlAxis.clone().applyQuaternion(invWorld).normalize();
        fingers.push({
          bone: b,
          restLocalQuat: b.quaternion.clone(),
          localCurlAxis,
        });
      }
    }

    return {
      bone: handBone,
      palmRefBone: mid1,
      restLocalQuat: handBone.quaternion.clone(),
      restWorldQuat: wq(handBone),
      restFingerDir,
      restPalmNormal,
      fingers,
    };
  };

  const handPlusX = leftIsPlusX
    ? buildHandRest(leftHand, 'left', true)
    : buildHandRest(rightHand, 'right', true);
  const handMinusX = leftIsPlusX
    ? buildHandRest(rightHand, 'right', false)
    : buildHandRest(leftHand, 'left', false);

  const footPlusX = leftIsPlusX ? leftFoot : rightFoot;
  const footMinusX = leftIsPlusX ? rightFoot : leftFoot;
  const footPlusXRestWorldQuat = wq(footPlusX);
  const footMinusXRestWorldQuat = wq(footMinusX);

  const hipsRestWorldQuat = wq(hips);
  const headRestWorldQuat = wq(head);
  const upperBodyResetBones: THREE.Bone[] = [
    spine,
    spine1,
    spine2,
    neck,
    head,
    ...(leftShoulder ? [leftShoulder] : []),
    ...(rightShoulder ? [rightShoulder] : []),
  ];

  // Subtle luminous target-muscle indicator rings (positioned dynamically in world meter space)
  const makeBeacon = (radius: number) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.35,
      transparent: true,
      opacity: 0,
      roughness: 0.2,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.006, 10, 32), mat);
    ring.visible = false;
    root.add(ring);
    return { ring, mat };
  };

  const beacons: Record<MuscleGroup, { ring: THREE.Mesh; mat: THREE.MeshStandardMaterial }> = {
    legs: makeBeacon(0.115),
    glutes: makeBeacon(0.175),
    back: makeBeacon(0.165),
    chest: makeBeacon(0.165),
    shoulders: makeBeacon(0.085),
    core: makeBeacon(0.145),
  };

  // 16kg Kettlebell
  const kbGroup = createKettlebellMesh();
  kbGroup.visible = false;
  root.add(kbGroup);

  // Studio Props (Wall & Chair)
  const propMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.14,
  });

  const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.0, 0.12), propMat);
  wallMesh.position.set(0, 1.0, -0.25);
  wallMesh.receiveShadow = true;
  wallMesh.visible = false;
  root.add(wallMesh);

  const chairGroup = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.44), propMat);
  seat.position.set(0, 0.44, -0.44);
  seat.receiveShadow = true;
  seat.castShadow = true;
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
    leg.castShadow = true;
    chairGroup.add(leg);
  }
  chairGroup.visible = false;
  root.add(chairGroup);

  // 3D Alignment Guides (Spine line behind back + Trajectory curve)
  const spineGuideLine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.52, 10),
    new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      emissive: 0x10b981,
      emissiveIntensity: 1.35,
      transparent: true,
      opacity: 0.8,
      depthTest: true,
      depthWrite: false,
    }),
  );
  spineGuideLine.visible = false;
  root.add(spineGuideLine);

  const trajectoryGroup = new THREE.Group();
  trajectoryGroup.visible = false;
  root.add(trajectoryGroup);
  let cachedTrajKey: PoseArchetype | null = null;
  const trajMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.15,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  function ensureTrajectory(poseArchetype: PoseArchetype, def: ExerciseIKDef) {
    if (cachedTrajKey === poseArchetype) return;
    while (trajectoryGroup.children.length > 0) {
      const ch = trajectoryGroup.children[0];
      trajectoryGroup.remove(ch);
      if (ch instanceof THREE.Mesh) ch.geometry.dispose();
    }
    cachedTrajKey = poseArchetype;
    if (!TRAJECTORY_POSES.has(poseArchetype)) return;

    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const f = evaluateIKFrame(def, i / 24, false);
      pts.push(
        poseArchetype === 'kb_swing' && f.kettlebell
          ? f.kettlebell.clone()
          : f.pelvis.clone().add(new THREE.Vector3(0, 0.05, 0)),
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.007, 8, false), trajMat);
    trajectoryGroup.add(tube);
  }

  // Reusable scratch objects (zero per-frame GC churn)
  const _hipsEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const _hipsDeltaQuat = new THREE.Quaternion();
  const _headPitchQuat = new THREE.Quaternion();
  const _footDeltaQuat = new THREE.Quaternion();
  const _dir1 = new THREE.Vector3();
  const _dir2 = new THREE.Vector3();
  const _tmpStart = new THREE.Vector3();
  const _tmpVec = new THREE.Vector3();
  const _tmpVec2 = new THREE.Vector3();
  const _tmpNeck = new THREE.Vector3();
  const _tmpPelvis = new THREE.Vector3();
  const _adjTarget = new THREE.Vector3();
  const _handFingerTarget = new THREE.Vector3();
  const _palmPlus = new THREE.Vector3();
  const _palmMinus = new THREE.Vector3();
  const _torsoBack = new THREE.Vector3();
  const _beaconUp = new THREE.Vector3(0, 1, 0);
  const _beaconBaseRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);

  function getPalmWorldCenter(hand: HandRestData, out: THREE.Vector3): THREE.Vector3 {
    hand.bone.getWorldPosition(out);
    if (hand.palmRefBone) {
      hand.palmRefBone.getWorldPosition(_tmpVec2);
      out.lerp(_tmpVec2, 0.55);
    }
    return out;
  }

  function solveLimbBones(
    limb: LimbRestData,
    targetWorld: THREE.Vector3,
    poleDir: THREE.Vector3,
  ): { mid: THREE.Vector3; end: THREE.Vector3 } {
    limb.upperBone.getWorldPosition(_tmpStart);
    const ik = solveTwoBoneIK(_tmpStart, targetWorld, poleDir, limb.len1, limb.len2);

    _dir1.subVectors(ik.mid, _tmpStart).normalize();
    computeBasisDeltaQuat(limb.upperRestDir, limb.restRef, _dir1, poleDir, _qDelta);
    _qWorld.copy(_qDelta).multiply(limb.upperRestWorldQuat);
    setBoneWorldQuaternion(limb.upperBone, _qWorld);

    _dir2.subVectors(ik.end, ik.mid).normalize();
    computeBasisDeltaQuat(limb.lowerRestDir, limb.restRef, _dir2, poleDir, _qDelta);
    _qWorld.copy(_qDelta).multiply(limb.lowerRestWorldQuat);
    setBoneWorldQuaternion(limb.lowerBone, _qWorld);

    return ik;
  }

  function poseHand(
    hand: HandRestData,
    flattenOnSurface: boolean,
    torsoRoll: number,
    curlAngle: number,
  ) {
    // Flatten palm cleanly onto yoga mat or chair seat when supporting body weight
    if (flattenOnSurface) {
      if (Math.abs(torsoRoll) > 0.5) {
        _handFingerTarget.set(torsoRoll < 0 ? -1 : 1, 0, 0);
      } else {
        _handFingerTarget.set(0, 0, 1);
      }
      computeBasisDeltaQuat(hand.restFingerDir, hand.restPalmNormal, _handFingerTarget, DOWN, _qDelta);
      _qWorld.copy(_qDelta).multiply(hand.restWorldQuat);
      setBoneWorldQuaternion(hand.bone, _qWorld);
    } else {
      hand.bone.quaternion.copy(hand.restLocalQuat);
      hand.bone.updateMatrixWorld(true);
    }

    // Curl fingers naturally inward toward palm (flat when supporting, firm fist on kettlebell handle)
    const effectiveCurl = flattenOnSurface ? 0.0 : curlAngle;
    for (const f of hand.fingers) {
      if (effectiveCurl > 0.001) {
        _qCurl.setFromAxisAngle(f.localCurlAxis, effectiveCurl);
        f.bone.quaternion.copy(f.restLocalQuat).multiply(_qCurl);
      } else {
        f.bone.quaternion.copy(f.restLocalQuat);
      }
    }
    hand.bone.updateMatrixWorld(true);
  }

  const applyIKFrame: SkinnedAthleteRig['applyIKFrame'] = (
    frame,
    activeMuscles,
    primaryMuscles,
    contractionIntensity,
    prop,
    guides,
  ) => {
    // 0. Restore true rest local quaternions for spine/neck/head/clavicles
    for (const b of upperBodyResetBones) {
      const rq = restLocalQuat.get(b);
      if (rq) b.quaternion.copy(rq);
    }

    // 1. Determine posture regime continuously (NO jump across pelvis.y thresholds!)
    const isSide = Math.abs(frame.torsoRoll) > 0.5;
    const isSupine = frame.torsoPitch < -0.8;
    const isHorizontal = Math.abs(frame.torsoPitch) > 0.9 || isSide;
    const isChairDip = prop === 'chair' && frame.rHand.y > 0.35 && frame.rHand.z < -0.1;

    const ankleLiftStanding = Math.max(0.03, restAnkleToSole + MAT_TOP_Y - 0.06);
    const yLift = isChairDip
      ? ankleLiftStanding * 0.65
      : !isHorizontal
        ? ankleLiftStanding + restPelvisToHipDrop * 0.35
        : isSide
          ? 0.012
          : isSupine
            ? 0.024
            : 0.028;

    // Prevent excessive shoulder hyper-pinch at the bottom of chair dips while keeping full 90° ROM
    const pelvisY = isChairDip ? Math.max(frame.pelvis.y, 0.31) : frame.pelvis.y;
    _tmpVec.set(frame.pelvis.x, pelvisY + yLift, frame.pelvis.z);
    if (hips.parent) {
      hips.parent.updateMatrixWorld(true);
      hips.parent.worldToLocal(_tmpVec);
    }
    hips.position.copy(_tmpVec);

    _hipsEuler.set(frame.torsoPitch, 0, frame.torsoRoll);
    _hipsDeltaQuat.setFromEuler(_hipsEuler);
    _qWorld.copy(_hipsDeltaQuat).multiply(hipsRestWorldQuat);
    setBoneWorldQuaternion(hips, _qWorld);

    // Subtle natural head pitch relative to torso orientation
    _headPitchQuat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), frame.headPitch);
    _qWorld.copy(_hipsDeltaQuat).multiply(_headPitchQuat).multiply(headRestWorldQuat);
    setBoneWorldQuaternion(head, _qWorld);
    root.updateMatrixWorld(true);

    // 2. Solve Legs (+X = frame.rAnkle, -X = frame.lAnkle)
    const isChairRearFoot = prop === 'chair' && !isChairDip;
    const adjustAnkleY = (rawY: number, isRearChairCandidate: boolean) => {
      if (isSide) {
        // Side-lying shoe outer edge thickness is ~0.045m, not upright ankle-to-sole height
        return rawY + 0.008;
      }
      if (isRearChairCandidate && isChairRearFoot && rawY > 0.35) {
        // Bulgarian split squat rear foot rests directly on top of chair seat (seat top = 0.47m)
        return 0.505;
      }
      if (rawY <= 0.12) {
        // Grounded foot: sit shoe sole cleanly flat on top of the yoga mat
        return Math.max(rawY + 0.035, MAT_TOP_Y + restAnkleToSole - 0.008);
      }
      return rawY + (!isHorizontal ? ankleLiftStanding : 0.025);
    };

    _adjTarget.set(frame.rAnkle.x, adjustAnkleY(frame.rAnkle.y, true), frame.rAnkle.z);
    solveLimbBones(legPlusX, _adjTarget, frame.rKneePole);

    _adjTarget.set(frame.lAnkle.x, adjustAnkleY(frame.lAnkle.y, false), frame.lAnkle.z);
    solveLimbBones(legMinusX, _adjTarget, frame.lKneePole);

    // Feet orientation (includes torsoRoll for side plank so outer shoe edge rests cleanly)
    const footRoll = isSide ? frame.torsoRoll : 0;
    _footDeltaQuat.setFromEuler(new THREE.Euler(frame.rFootPitch, 0, footRoll, 'XYZ'));
    _qWorld.copy(_footDeltaQuat).multiply(footPlusXRestWorldQuat);
    setBoneWorldQuaternion(footPlusX, _qWorld);

    _footDeltaQuat.setFromEuler(new THREE.Euler(frame.lFootPitch, 0, footRoll, 'XYZ'));
    _qWorld.copy(_footDeltaQuat).multiply(footMinusXRestWorldQuat);
    setBoneWorldQuaternion(footMinusX, _qWorld);

    // 3. Solve Arms (+X = frame.rHand, -X = frame.lHand)
    const handLift = !isHorizontal ? ankleLiftStanding : 0.025;
    const isGobletHold =
      Boolean(frame.kettlebell) &&
      !isHorizontal &&
      frame.rHand.distanceTo(frame.lHand) < 0.28 &&
      frame.rHand.y > 0.72 &&
      frame.rHand.z < 0.42;

    const adjustHandY = (rawY: number) => {
      if (isChairDip) return 0.482; // Rest palms flush on top of chair seat (seat top = 0.47m)
      if (rawY <= 0.065) return Math.max(MAT_TOP_Y + 0.016, rawY);
      // Lower goblet hands slightly so palms wrap directly onto the kettlebell horns in front of chest (not chin)
      if (isGobletHold) return rawY + handLift - 0.055;
      return rawY + handLift;
    };

    _adjTarget.set(frame.rHand.x, adjustHandY(frame.rHand.y), frame.rHand.z);
    solveLimbBones(armPlusX, _adjTarget, frame.rElbowPole);

    _adjTarget.set(frame.lHand.x, adjustHandY(frame.lHand.y), frame.lHand.z);
    solveLimbBones(armMinusX, _adjTarget, frame.lElbowPole);

    // Natural hand orientation + finger curl
    const curlAngle = frame.kettlebell ? 1.25 : 0.16;
    poseHand(handPlusX, frame.rHand.y <= 0.065 || isChairDip, frame.torsoRoll, curlAngle);
    poseHand(handMinusX, frame.lHand.y <= 0.065 || isChairDip, frame.torsoRoll, curlAngle);

    // 4. Kettlebell anchored directly to live solved palm centers so handle sits INSIDE closed fists!
    if (frame.kettlebell) {
      kbGroup.visible = true;
      getPalmWorldCenter(handPlusX, _palmPlus);
      getPalmWorldCenter(handMinusX, _palmMinus);
      const distLR = _palmPlus.distanceTo(_palmMinus);
      if (distLR < 0.34) {
        kbGroup.position.addVectors(_palmPlus, _palmMinus).multiplyScalar(0.5);
        kbGroup.position.y += isGobletHold ? -0.02 : 0.012;
      } else {
        kbGroup.position.copy(_palmPlus);
        kbGroup.position.y += 0.01;
      }
      const [rx, ry, rz] = frame.kbRot ?? [0, 0, 0];
      kbGroup.rotation.set(rx, ry, rz);
    } else {
      kbGroup.visible = false;
    }

    // 5. Props
    wallMesh.visible = prop === 'wall';
    chairGroup.visible = prop === 'chair';

    // 6. Clean Single Primary Target-Muscle Halo (only when alignment guides are ON, zero visual clutter!)
    const showGuides = Boolean(guides?.visible);
    const focusMuscle = primaryMuscles[0] ?? activeMuscles[0];
    const placeBeacon = (key: MuscleGroup, pos: THREE.Vector3, alignDir?: THREE.Vector3) => {
      const b = beacons[key];
      if (!showGuides || key !== focusMuscle) {
        b.ring.visible = false;
        return;
      }
      b.ring.visible = true;
      b.ring.position.copy(pos);
      if (alignDir && alignDir.lengthSq() > 1e-4) {
        b.ring.quaternion.setFromUnitVectors(_beaconUp, alignDir).multiply(_beaconBaseRot);
      } else {
        b.ring.quaternion.copy(_hipsDeltaQuat).multiply(_beaconBaseRot);
      }
      b.mat.color.setHex(0x34d399);
      b.mat.emissive.setHex(0x10b981);
      b.mat.opacity = 0.34 * contractionIntensity;
    };

    spine.getWorldPosition(_tmpVec);
    placeBeacon('core', _tmpVec);

    spine2.getWorldPosition(_tmpVec);
    placeBeacon('chest', _tmpVec);
    placeBeacon('back', _tmpVec);

    hips.getWorldPosition(_tmpVec);
    placeBeacon('glutes', _tmpVec);

    leftUpLeg.getWorldPosition(_tmpVec);
    leftLeg.getWorldPosition(_tmpVec2);
    _dir1.subVectors(_tmpVec2, _tmpVec).normalize();
    _tmpVec.lerp(_tmpVec2, 0.5);
    placeBeacon('legs', _tmpVec, _dir1);

    leftArm.getWorldPosition(_tmpVec);
    leftForeArm.getWorldPosition(_tmpVec2);
    _dir1.subVectors(_tmpVec2, _tmpVec).normalize();
    _tmpVec.lerp(_tmpVec2, 0.2);
    placeBeacon('shoulders', _tmpVec, _dir1);

    // 7. 3D Spine Guide (offset cleanly behind the back so it never cuts across the face!) & Trajectory
    spineGuideLine.visible = showGuides;
    if (showGuides && guides) {
      hips.getWorldPosition(_tmpPelvis);
      neck.getWorldPosition(_tmpNeck);
      _torsoBack.set(0, 0, -0.11).applyQuaternion(_hipsDeltaQuat);
      spineGuideLine.position.addVectors(_tmpPelvis, _tmpNeck).multiplyScalar(0.5).add(_torsoBack);
      _dir1.subVectors(_tmpNeck, _tmpPelvis).normalize();
      spineGuideLine.quaternion.setFromUnitVectors(_beaconUp, _dir1);
      ensureTrajectory(guides.poseArchetype, guides.def);
      trajectoryGroup.visible = TRAJECTORY_POSES.has(guides.poseArchetype);
    } else {
      trajectoryGroup.visible = false;
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => {
            if ('map' in m && m.map) (m.map as THREE.Texture).dispose();
            m.dispose();
          });
        } else {
          if ('map' in obj.material && obj.material.map) (obj.material.map as THREE.Texture).dispose();
          obj.material.dispose();
        }
      }
    });
  };

  return { root, applyIKFrame, dispose };
}

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../../../data/exercises';
import { BONE_LENGTHS } from './buildAthleticRig';
import { solveTwoBoneIK } from './ikSolver';
import { evaluateIKFrame, POSES_3D, type EvaluatedIKFrame } from './poses3d';

function solveFrameJoints(frame: EvaluatedIKFrame) {
  const torsoQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(frame.torsoPitch, 0, frame.torsoRoll),
  );
  const socketWorld = (local: [number, number, number]) =>
    new THREE.Vector3(...local).applyQuaternion(torsoQuat).add(frame.pelvis);

  const lHip = socketWorld([-BONE_LENGTHS.HIP_HALF_W, -0.03, 0]);
  const rHip = socketWorld([BONE_LENGTHS.HIP_HALF_W, -0.03, 0]);
  const lSh = socketWorld([-BONE_LENGTHS.SHOULDER_HALF_W, BONE_LENGTHS.TORSO - 0.045, 0]);
  const rSh = socketWorld([BONE_LENGTHS.SHOULDER_HALF_W, BONE_LENGTHS.TORSO - 0.045, 0]);

  const lLeg = solveTwoBoneIK(lHip, frame.lAnkle, frame.lKneePole, BONE_LENGTHS.THIGH, BONE_LENGTHS.SHIN);
  const rLeg = solveTwoBoneIK(rHip, frame.rAnkle, frame.rKneePole, BONE_LENGTHS.THIGH, BONE_LENGTHS.SHIN);
  const lArm = solveTwoBoneIK(lSh, frame.lHand, frame.lElbowPole, BONE_LENGTHS.UPPER_ARM, BONE_LENGTHS.FOREARM);
  const rArm = solveTwoBoneIK(rSh, frame.rHand, frame.rElbowPole, BONE_LENGTHS.UPPER_ARM, BONE_LENGTHS.FOREARM);

  return { lHip, rHip, lSh, rSh, lLeg, rLeg, lArm, rArm };
}

describe('3D Analytical 2-Bone IK Rig & Biomechanics', () => {
  it('maintains constant bone lengths, reachability, and zero underground clipping across all 20 exercises', () => {
    const sampleTs = [0, 0.25, 0.5, 0.75, 1.0];
    const reachErrors: string[] = [];
    const undergroundErrors: string[] = [];

    for (const ex of EXERCISES) {
      const def = POSES_3D[ex.poseArchetype];
      expect(def, `Missing 3D IK definition for ${ex.id}`).toBeDefined();

      for (const mirrored of def.alternating ? [false, true] : [false]) {
        for (const t of sampleTs) {
          const frame = evaluateIKFrame(def, t, mirrored);
          const { lHip, rHip, lSh, rSh, lLeg, rLeg, lArm, rArm } = solveFrameJoints(frame);

          // 1. Bone lengths constant within 0.0001m
          expect(Math.abs(lHip.distanceTo(lLeg.mid) - BONE_LENGTHS.THIGH)).toBeLessThan(0.0001);
          expect(Math.abs(lLeg.mid.distanceTo(lLeg.end) - BONE_LENGTHS.SHIN)).toBeLessThan(0.0001);
          expect(Math.abs(rHip.distanceTo(rLeg.mid) - BONE_LENGTHS.THIGH)).toBeLessThan(0.0001);
          expect(Math.abs(rLeg.mid.distanceTo(rLeg.end) - BONE_LENGTHS.SHIN)).toBeLessThan(0.0001);
          expect(Math.abs(lSh.distanceTo(lArm.mid) - BONE_LENGTHS.UPPER_ARM)).toBeLessThan(0.0001);
          expect(Math.abs(lArm.mid.distanceTo(lArm.end) - BONE_LENGTHS.FOREARM)).toBeLessThan(0.0001);
          expect(Math.abs(rSh.distanceTo(rArm.mid) - BONE_LENGTHS.UPPER_ARM)).toBeLessThan(0.0001);
          expect(Math.abs(rArm.mid.distanceTo(rArm.end) - BONE_LENGTHS.FOREARM)).toBeLessThan(0.0001);

          // 2. Reachability < 0.04m
          const reachChecks: [string, number][] = [
            ['lLeg', lLeg.end.distanceTo(frame.lAnkle)],
            ['rLeg', rLeg.end.distanceTo(frame.rAnkle)],
            ['lArm', lArm.end.distanceTo(frame.lHand)],
            ['rArm', rArm.end.distanceTo(frame.rHand)],
          ];
          for (const [label, err] of reachChecks) {
            if (err >= 0.04) {
              reachErrors.push(`${ex.id} (mirror=${mirrored}) t=${t} ${label} err=${err.toFixed(3)}m`);
            }
          }

          // 3. NO joint sinks underground (mid.y >= 0.01, end.y >= 0.01)
          const jointChecks: [string, THREE.Vector3][] = [
            ['lLeg.mid', lLeg.mid],
            ['lLeg.end', lLeg.end],
            ['rLeg.mid', rLeg.mid],
            ['rLeg.end', rLeg.end],
            ['lArm.mid', lArm.mid],
            ['lArm.end', lArm.end],
            ['rArm.mid', rArm.mid],
            ['rArm.end', rArm.end],
          ];
          for (const [label, v] of jointChecks) {
            expect(Number.isNaN(v.x)).toBe(false);
            expect(Number.isNaN(v.y)).toBe(false);
            expect(Number.isNaN(v.z)).toBe(false);
            if (v.y < 0.01) {
              undergroundErrors.push(`${ex.id} (mirror=${mirrored}) t=${t} ${label}.y=${v.y.toFixed(3)}m`);
            }
          }
        }
      }
    }

    expect(reachErrors).toEqual([]);
    expect(undergroundErrors).toEqual([]);
  });

  it('enforces accurate mat ground-contact for plank elbows, knee_pushup/birddog knees, and glute_bridge shoulders', () => {
    const sampleTs = [0, 0.25, 0.5, 0.75, 1.0];

    // Plank: elbows rest cleanly on mat (0.02 <= y <= 0.14)
    for (const t of sampleTs) {
      const { lArm, rArm } = solveFrameJoints(evaluateIKFrame(POSES_3D.plank, t, false));
      expect(lArm.mid.y).toBeGreaterThanOrEqual(0.02);
      expect(lArm.mid.y).toBeLessThanOrEqual(0.14);
      expect(rArm.mid.y).toBeGreaterThanOrEqual(0.02);
      expect(rArm.mid.y).toBeLessThanOrEqual(0.14);
    }

    // Knee pushup: both knees rest cleanly on mat (0.02 <= y <= 0.15)
    for (const t of sampleTs) {
      const { lLeg, rLeg } = solveFrameJoints(evaluateIKFrame(POSES_3D.knee_pushup, t, false));
      expect(lLeg.mid.y).toBeGreaterThanOrEqual(0.02);
      expect(lLeg.mid.y).toBeLessThanOrEqual(0.15);
      expect(rLeg.mid.y).toBeGreaterThanOrEqual(0.02);
      expect(rLeg.mid.y).toBeLessThanOrEqual(0.15);
    }

    // Bird-Dog: supporting knee rests cleanly on mat (0.02 <= y <= 0.15) for both sides
    for (const t of sampleTs) {
      const unmirrored = solveFrameJoints(evaluateIKFrame(POSES_3D.birddog, t, false));
      expect(unmirrored.rLeg.mid.y).toBeGreaterThanOrEqual(0.02);
      expect(unmirrored.rLeg.mid.y).toBeLessThanOrEqual(0.15);

      const mirrored = solveFrameJoints(evaluateIKFrame(POSES_3D.birddog, t, true));
      expect(mirrored.lLeg.mid.y).toBeGreaterThanOrEqual(0.02);
      expect(mirrored.lLeg.mid.y).toBeLessThanOrEqual(0.15);
    }

    // Glute Bridge: shoulders stay grounded on mat (0.07 <= sh.y <= 0.20) at t=0 and t=1
    for (const t of [0, 1]) {
      const { lSh, rSh } = solveFrameJoints(evaluateIKFrame(POSES_3D.glute_bridge, t, false));
      expect(lSh.y).toBeGreaterThanOrEqual(0.07);
      expect(lSh.y).toBeLessThanOrEqual(0.2);
      expect(rSh.y).toBeGreaterThanOrEqual(0.07);
      expect(rSh.y).toBeLessThanOrEqual(0.2);
    }
  });

  it('applies realistic per-pose foot pitch and dynamic 16kg kettlebell orientation', () => {
    // Planted feet = 0 floor slide & flat pitch
    const squatStart = evaluateIKFrame(POSES_3D.goblet_squat, 0, false);
    const squatPeak = evaluateIKFrame(POSES_3D.goblet_squat, 1, false);
    expect(squatStart.lAnkle.distanceTo(squatPeak.lAnkle)).toBe(0);
    expect(squatStart.rAnkle.distanceTo(squatPeak.rAnkle)).toBe(0);
    expect(squatStart.lFootPitch).toBe(0);
    expect(squatPeak.rFootPitch).toBe(0);

    // Pushup & Plank: toes planted on mat (+75°..+85°) with zero hand/foot sliding
    const pushStart = evaluateIKFrame(POSES_3D.pushup, 0, false);
    const pushPeak = evaluateIKFrame(POSES_3D.pushup, 1, false);
    expect(pushStart.lHand.distanceTo(pushPeak.lHand)).toBe(0);
    expect(pushStart.rHand.distanceTo(pushPeak.rHand)).toBe(0);
    expect(pushStart.lAnkle.distanceTo(pushPeak.lAnkle)).toBe(0);
    expect(pushStart.rAnkle.distanceTo(pushPeak.rAnkle)).toBe(0);
    expect(pushStart.lFootPitch).toBeGreaterThanOrEqual((75 * Math.PI) / 180);
    expect(pushStart.lFootPitch).toBeLessThanOrEqual((85 * Math.PI) / 180);

    const plankFrame = evaluateIKFrame(POSES_3D.plank, 0.5, false);
    expect(plankFrame.lFootPitch).toBeGreaterThanOrEqual((75 * Math.PI) / 180);
    expect(plankFrame.rFootPitch).toBeLessThanOrEqual((85 * Math.PI) / 180);

    // Kettlebell Swing: bell bottom follows centrifugal pendulum line (backward at t=0, forward at t=1)
    const swingStart = evaluateIKFrame(POSES_3D.kb_swing, 0, false);
    const swingPeak = evaluateIKFrame(POSES_3D.kb_swing, 1, false);
    const bellDirStart = new THREE.Vector3(0, -1, 0).applyEuler(new THREE.Euler(...(swingStart.kbRot ?? [0, 0, 0])));
    const bellDirPeak = new THREE.Vector3(0, -1, 0).applyEuler(new THREE.Euler(...(swingPeak.kbRot ?? [0, 0, 0])));
    expect(bellDirStart.z).toBeLessThan(-0.3);
    expect(bellDirPeak.z).toBeGreaterThan(0.85);

    // Kettlebell Row & Suitcase March: handle runs front-to-back (rotY = PI/2)
    const rowFrame = evaluateIKFrame(POSES_3D.kb_row, 0.5, false);
    const suitcaseFrame = evaluateIKFrame(POSES_3D.kb_suitcase_march, 0.5, false);
    expect(rowFrame.kbRot?.[1]).toBeCloseTo(Math.PI / 2, 4);
    expect(suitcaseFrame.kbRot?.[1]).toBeCloseTo(Math.PI / 2, 4);

    // Kettlebell RDL: hangs vertically down (0, 0, 0)
    const rdlFrame = evaluateIKFrame(POSES_3D.kb_rdl, 1, false);
    expect(rdlFrame.kbRot).toEqual([0, 0, 0]);
  });
});

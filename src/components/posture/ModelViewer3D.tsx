import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Eye, EyeOff, Pause, Play, Rotate3d } from 'lucide-react';
import type { Exercise } from '../../types/workout';
import { buildAthleticRig, type AthleticRig3D } from './rig3d/buildAthleticRig';
import { evaluateIKFrame, POSES_3D } from './rig3d/poses3d';
import { loadSkinnedAthleteRig, type SkinnedAthleteRig } from './rig3d/skinnedAthleteRig';

interface ModelViewer3DProps {
  exercise: Exercise;
  compact?: boolean;
  /** 선택적 외부 종목별 .glb 모델 URL */
  externalGlbUrl?: string;
}

type CameraPreset = 'iso' | 'side' | 'front' | 'back';

function evaluateRepCycle(u: number): { progress: number; stage: 'going' | 'hold' | 'return' } {
  if (u < 0.4) return { progress: u / 0.4, stage: 'going' };
  if (u < 0.58) return { progress: 1, stage: 'hold' };
  if (u < 0.92) return { progress: 1 - (u - 0.58) / 0.34, stage: 'return' };
  return { progress: 0, stage: 'return' };
}

export function ModelViewer3D({
  exercise,
  compact = false,
  externalGlbUrl,
}: ModelViewer3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const exerciseRef = useRef(exercise);

  const isPlayingRef = useRef(true);
  const slowMotionRef = useRef(false);
  const showGuidesRef = useRef(!compact);
  const cycleURef = useRef(0);
  const altSideRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(true);
  const [slowMotion, setSlowMotion] = useState(false);
  const [showGuides, setShowGuides] = useState(!compact);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('iso');
  const [scrubPct, setScrubPct] = useState(0);
  const [liveStage, setLiveStage] = useState<'going' | 'hold' | 'return'>('going');
  const [modelReady, setModelReady] = useState(false);

  const poseDef = POSES_3D[exercise.poseArchetype];

  useEffect(() => {
    exerciseRef.current = exercise;
    cycleURef.current = 0;
    altSideRef.current = false;
    setScrubPct(0);
    setCameraPreset('iso');

    const def = POSES_3D[exercise.poseArchetype];
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(...def.defaultCamera);
      controlsRef.current.target.set(...def.cameraTarget);
      controlsRef.current.update();
    }
  }, [exercise]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    slowMotionRef.current = slowMotion;
  }, [slowMotion]);

  useEffect(() => {
    showGuidesRef.current = showGuides;
  }, [showGuides]);

  const applyCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    const def = POSES_3D[exerciseRef.current.poseArchetype];
    const [tx, ty, tz] = def.cameraTarget;
    const dist = 2.75;

    if (preset === 'iso') {
      cam.position.set(...def.defaultCamera);
    } else if (preset === 'side') {
      cam.position.set(dist, ty + 0.32, tz + 0.04);
    } else if (preset === 'front') {
      cam.position.set(tx + 0.04, ty + 0.32, tz + dist);
    } else {
      cam.position.set(tx + 0.04, ty + 0.35, tz - dist);
    }
    ctrl.target.set(tx, ty, tz);
    ctrl.update();
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    setModelReady(false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0a101d');
    scene.fog = new THREE.Fog('#0a101d', 5.5, 13);

    const width = container.clientWidth || 340;
    const height = container.clientHeight || 320;

    const camera = new THREE.PerspectiveCamera(37, width / height, 0.1, 40);
    const initialDef = POSES_3D[exerciseRef.current.poseArchetype];
    camera.position.set(...initialDef.defaultCamera);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Studio IBL Environment (creates premium soft specular reflections on brushed titanium shell)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    // 3-Point Dark Fitness Studio Lighting (warm natural skin + clean rim separation)
    const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffaf5, 1.45);
    keyLight.position.set(2.4, 4.6, 3.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    const d = 2.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.00015;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.65);
    fillLight.position.set(-2.4, 2.2, 2.6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x34d399, 0.75);
    rimLight.position.set(-2.8, 2.6, -2.8);
    scene.add(rimLight);

    // Studio Floor Disc + Exercise Mat
    const floorMesh = new THREE.Mesh(
      new THREE.CircleGeometry(6, 48),
      new THREE.MeshStandardMaterial({ color: 0x0d1424, roughness: 0.85, metalness: 0.08 }),
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.008;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const grid = new THREE.PolarGridHelper(2.6, 8, 4, 48, 0x1e293b, 0x162033);
    grid.position.y = -0.004;
    scene.add(grid);

    const matMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.94, 0.014, 1.9),
      new THREE.MeshStandardMaterial({ color: 0x151e30, roughness: 0.82, metalness: 0.08 }),
    );
    matMesh.position.y = 0.007;
    matMesh.receiveShadow = true;
    scene.add(matMesh);

    const matBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.948, 0.015, 1.908)),
      new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.38 }),
    );
    matBorder.position.y = 0.0075;
    scene.add(matBorder);

    // OrbitControls (Full 360° rotation + zoom)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.45;
    controls.maxDistance = 5.0;
    controls.maxPolarAngle = Math.PI / 2.02;
    controls.target.set(...initialDef.cameraTarget);
    controls.update();
    controlsRef.current = controls;

    // Active rig: loads artist-sculpted 65-bone SkinnedMesh (athlete_base.glb), falls back to procedural if unavailable
    let activeRig: SkinnedAthleteRig | AthleticRig3D | null = null;
    let externalMixer: THREE.AnimationMixer | null = null;

    if (externalGlbUrl) {
      const loader = new GLTFLoader();
      loader.load(
        externalGlbUrl,
        (gltf) => {
          if (disposed) return;
          const extRoot = gltf.scene;
          const box = new THREE.Box3().setFromObject(extRoot);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const scale = 1.69 / (Math.max(size.x, size.y, size.z) || 1);
          extRoot.scale.setScalar(scale);
          extRoot.position.set(
            -center.x * scale,
            0.015 - box.min.y * scale,
            -center.z * scale,
          );
          scene.add(extRoot);
          if (gltf.animations.length > 0) {
            externalMixer = new THREE.AnimationMixer(extRoot);
            externalMixer.clipAction(gltf.animations[0]).play();
          }
          setModelReady(true);
        },
        undefined,
        () => {
          if (disposed) return;
          loadSkinnedAthleteRig()
            .then((rig) => {
              if (disposed) {
                rig.dispose();
                return;
              }
              activeRig = rig;
              scene.add(rig.root);
              setModelReady(true);
            })
            .catch(() => {
              if (disposed) return;
              activeRig = buildAthleticRig();
              scene.add(activeRig.root);
              setModelReady(true);
            });
        },
      );
    } else {
      loadSkinnedAthleteRig()
        .then((rig) => {
          if (disposed) {
            rig.dispose();
            return;
          }
          activeRig = rig;
          scene.add(rig.root);
          setModelReady(true);
        })
        .catch((err) => {
          console.error('[ModelViewer3D] SkinnedAthleteRig failed:', err);
          if (disposed) return;
          activeRig = buildAthleticRig();
          scene.add(activeRig.root);
          setModelReady(true);
        });
    }

    let lastTime = performance.now();
    let uiSyncAccum = 0;

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);

      const dtMs = Math.min(80, now - lastTime);
      lastTime = now;

      const ex = exerciseRef.current;
      const def = POSES_3D[ex.poseArchetype];

      if (externalMixer) {
        if (isPlayingRef.current) {
          externalMixer.update((dtMs / 1000) * (slowMotionRef.current ? 0.5 : 1));
        }
      } else if (activeRig) {
        if (isPlayingRef.current) {
          const repMs = slowMotionRef.current ? 5200 : 2800;
          cycleURef.current += dtMs / repMs;
          if (cycleURef.current >= 1) {
            cycleURef.current -= 1;
            if (def.alternating) {
              altSideRef.current = !altSideRef.current;
            }
          }
        }

        const { progress, stage } = evaluateRepCycle(cycleURef.current);
        const ikFrame = evaluateIKFrame(def, progress, altSideRef.current);
        const contractionIntensity = 0.25 + progress * 0.75;

        activeRig.applyIKFrame(
          ikFrame,
          ex.targetMuscles,
          ex.primaryMuscles,
          contractionIntensity,
          def.prop,
          {
            visible: showGuidesRef.current,
            poseArchetype: ex.poseArchetype,
            def,
          },
        );

        uiSyncAccum += dtMs;
        if (uiSyncAccum >= 66) {
          uiSyncAccum = 0;
          setScrubPct(Math.round(progress * 100));
          setLiveStage(stage);
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = container.clientWidth || 340;
      const h = container.clientHeight || 320;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      activeRig?.dispose();
      envTex.dispose();
      pmrem.dispose();
      floorMesh.geometry.dispose();
      matMesh.geometry.dispose();
      renderer.dispose();
      externalMixer = null;
    };
  }, [externalGlbUrl]);

  const liveCue =
    liveStage === 'hold'
      ? poseDef.holdCue
      : liveStage === 'going'
        ? poseDef.goingCue
        : poseDef.returnCue;

  return (
    <div className="rounded-3xl border border-slate-800/90 bg-[#0a101d] overflow-hidden shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
      <div className="relative">
        <div
          ref={containerRef}
          className={`w-full touch-none cursor-grab active:cursor-grabbing ${
            compact ? 'h-64 sm:h-72' : 'h-80 sm:h-96'
          }`}
          aria-label={`${exercise.name} 3D 자세 뷰어 (드래그하여 360도 회전)`}
        />

        {!modelReady && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0a101d]/80 text-xs font-bold text-emerald-300">
            3D 모델 준비 중...
          </div>
        )}

        {/* Top-Left Live Phase & Breathing Cue */}
        <div className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-1.5 rounded-full bg-slate-950/80 border border-slate-800 px-3 py-1 backdrop-blur-md">
          <span
            className={`h-2 w-2 rounded-full transition-colors ${
              liveStage === 'hold'
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : liveStage === 'going'
                  ? 'bg-sky-400'
                  : 'bg-amber-400'
            }`}
          />
          <span className="text-[11px] font-bold text-slate-100">{liveCue}</span>
        </div>

        {/* Top-Right 1-Tap 3D Camera Angle Presets */}
        <div className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-full bg-slate-950/80 border border-slate-800 p-0.5 backdrop-blur-md">
          {(
            [
              { id: 'iso', label: '45°' },
              { id: 'side', label: '측면' },
              { id: 'front', label: '정면' },
              { id: 'back', label: '후면' },
            ] as const
          ).map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => applyCameraPreset(cam.id)}
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                cameraPreset === cam.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {cam.label}
            </button>
          ))}
        </div>

        {/* Bottom-Left Alignment Guide Toggle */}
        <button
          type="button"
          onClick={() => setShowGuides((v) => !v)}
          aria-pressed={showGuides}
          className={`absolute bottom-2.5 left-3 z-10 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold border backdrop-blur-md transition ${
            showGuides
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : 'bg-slate-950/75 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          {showGuides ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
          보조선
        </button>

        {/* Subtle 360° Drag Hint */}
        <div className="pointer-events-none absolute bottom-2.5 right-3 z-10 inline-flex items-center gap-1 rounded-full bg-slate-950/65 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
          <Rotate3d className="w-3 h-3 text-emerald-400" />
          360° 회전
        </div>
      </div>

      {!compact && (
        <div className="px-3.5 py-2.5 flex items-center gap-2.5 border-t border-slate-800/80 bg-slate-950/75">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center justify-center h-8 w-8 shrink-0 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition"
            aria-label={isPlaying ? '일시정지' : '재생'}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-slate-950" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-slate-950 ml-0.5" />
            )}
          </button>

          <div className="flex-1 flex items-center gap-2">
            <span className="text-[10px] font-bold text-slate-500">시작</span>
            <input
              type="range"
              min={0}
              max={100}
              value={scrubPct}
              onChange={(e) => {
                setIsPlaying(false);
                isPlayingRef.current = false;
                const val = Number(e.target.value);
                setScrubPct(val);
                cycleURef.current = (val / 100) * 0.4;
              }}
              aria-label="동작 프레임 탐색"
              className="flex-1 h-1.5 accent-emerald-400 cursor-pointer"
            />
            <span className="text-[10px] font-bold text-emerald-400">수축</span>
          </div>

          <button
            type="button"
            onClick={() => setSlowMotion((s) => !s)}
            className={`shrink-0 rounded-xl px-2.5 h-8 text-xs font-bold border transition ${
              slowMotion
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                : 'bg-slate-800/80 border-slate-700 text-slate-300'
            }`}
          >
            {slowMotion ? '0.5x' : '1.0x'}
          </button>
        </div>
      )}
    </div>
  );
}

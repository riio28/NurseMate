import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useNurseMate } from '../context/NurseMateContext';

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null;
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function HolographicHeartCanvas({ bpm = 72 }: { bpm?: number }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const bpmRef = useRef(bpm);
  const { prefersReducedMotion } = useNurseMate();

  useEffect(() => {
    bpmRef.current = Math.min(180, Math.max(40, bpm));
  }, [bpm]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || prefersReducedMotion) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 280;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 0.15, 5.1);

    scene.add(new THREE.HemisphereLight(0xb8f135, 0x06100b, 0.9));
    const key = new THREE.DirectionalLight(0xf6f3ec, 1.8);
    key.position.set(3, 4, 4);
    scene.add(key);

    const coreGroup = new THREE.Group();
    scene.add(coreGroup);

    // Sculpted biometric cardiac core (multi-part composite group)
    const chamberGeo = new THREE.SphereGeometry(0.92, 32, 32);
    chamberGeo.scale(0.88, 1.15, 0.78);
    const chamberMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1B3B2F'),
      emissive: new THREE.Color('#22C55E'),
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.15,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.78,
    });
    const chamberMesh = new THREE.Mesh(chamberGeo, chamberMat);
    coreGroup.add(chamberMesh);

    // Holographic wireframe lattice
    const wireGeo = new THREE.IcosahedronGeometry(1.06, 2);
    wireGeo.scale(0.92, 1.18, 0.82);
    const wireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#B8F135'),
      wireframe: true,
      transparent: true,
      opacity: 0.38,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    coreGroup.add(wireMesh);

    // Arterial vessel arcs using TubeGeometry
    const curveA = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.2, 0.65, 0.1),
      new THREE.Vector3(-0.35, 1.28, 0.05),
      new THREE.Vector3(0.15, 1.48, -0.1),
      new THREE.Vector3(0.42, 1.05, -0.15),
    ]);
    const vesselAGeo = new THREE.TubeGeometry(curveA, 28, 0.11, 12, false);
    const vesselMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#9CB3A6'),
      emissive: new THREE.Color('#84CC16'),
      emissiveIntensity: 0.4,
      roughness: 0.25,
      metalness: 0.3,
    });
    const vesselA = new THREE.Mesh(vesselAGeo, vesselMat);
    coreGroup.add(vesselA);

    const curveB = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.28, 0.55, 0.12),
      new THREE.Vector3(0.55, 1.05, 0.2),
      new THREE.Vector3(0.85, 0.85, 0.05),
    ]);
    const vesselBGeo = new THREE.TubeGeometry(curveB, 20, 0.075, 10, false);
    const vesselB = new THREE.Mesh(vesselBGeo, vesselMat);
    coreGroup.add(vesselB);

    // Equatorial telemetry scan ring
    const scanGeo = new THREE.TorusGeometry(1.45, 0.012, 10, 96);
    const scanMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#B8F135'),
      transparent: true,
      opacity: 0.55,
    });
    const scanRing = new THREE.Mesh(scanGeo, scanMat);
    scanRing.rotation.x = Math.PI / 2.2;
    coreGroup.add(scanRing);

    let px = 0;
    let py = 0;
    const onMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      px = THREE.MathUtils.clamp(((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1, -1, 1);
      py = THREE.MathUtils.clamp(-(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1), -1, 1);
    };
    container.addEventListener('pointermove', onMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 280;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Double-lub-dub cardiac beat synced to real BPM
      const beatFreq = bpmRef.current / 60;
      const cycle = (elapsed * beatFreq) % 1;
      const lub = Math.exp(-Math.pow((cycle - 0.14) * 14, 2)) * 0.085;
      const dub = Math.exp(-Math.pow((cycle - 0.31) * 16, 2)) * 0.055;
      const beatScale = 1 + lub + dub;

      chamberMesh.scale.setScalar(beatScale);
      wireMesh.scale.setScalar(1 + (lub + dub) * 0.65);
      chamberMat.emissiveIntensity = 0.3 + (lub + dub) * 4.5;

      coreGroup.rotation.y = THREE.MathUtils.damp(
        coreGroup.rotation.y,
        elapsed * 0.32 + px * 0.7,
        4.5,
        delta,
      );
      coreGroup.rotation.x = THREE.MathUtils.damp(coreGroup.rotation.x, py * -0.35, 4.5, delta);
      scanRing.rotation.z += delta * 0.5;

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      container.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', onResize);

      chamberGeo.dispose();
      chamberMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      vesselAGeo.dispose();
      vesselBGeo.dispose();
      vesselMat.dispose();
      scanGeo.dispose();
      scanMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [prefersReducedMotion]);

  return (
    <div
      ref={mountRef}
      data-cursor="Vital Core"
      className="h-full w-full min-h-[240px]"
      aria-label={`Interactive 3D vital cardiac core pulsing at ${bpm} beats per minute`}
      role="img"
    />
  );
}

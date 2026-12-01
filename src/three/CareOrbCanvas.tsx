import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useNurseMate } from '../context/NurseMateContext';

const _vec3 = new THREE.Vector3();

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

function createParticleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(184,241,53,0.75)');
    grad.addColorStop(1, 'rgba(184,241,53,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function CareOrbCanvas({
  pointerNorm,
}: {
  pointerNorm?: { x: number; y: number };
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const { prefersReducedMotion } = useNurseMate();
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    if (pointerNorm) {
      pointerRef.current.x = pointerNorm.x;
      pointerRef.current.y = pointerNorm.y;
    }
  }, [pointerNorm]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    if (prefersReducedMotion) {
      setFallbackMode(true);
      return;
    }

    const isMobileViewport = window.innerWidth < 768;
    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackMode(true);
      return;
    }

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 620;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackMode(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();

    // Studio environment reflection for realistic liquid glass & speculars
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.05, 6.2);

    // Warm/cool studio rig + luminous emerald rim
    const hemi = new THREE.HemisphereLight(0xd9f99d, 0x05140c, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf6f3ec, 2.4);
    keyLight.position.set(4, 5, 5);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xb8f135, 5.2, 18, 1.5);
    rimLight.position.set(-2.5, 1.6, 2.2);
    scene.add(rimLight);

    const backLight = new THREE.PointLight(0x34d399, 3.6, 16, 1.6);
    backLight.position.set(2.4, -1.8, -2.4);
    scene.add(backLight);

    const nucleusGroup = new THREE.Group();
    scene.add(nucleusGroup);

    const uniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
    };

    // Part 1: Inner glowing energy core
    const innerGeo = new THREE.IcosahedronGeometry(0.66, 5);
    const innerMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#B8F135'),
      emissive: new THREE.Color('#65A30D'),
      emissiveIntensity: 1.15,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 1.0,
    });
    const innerCore = new THREE.Mesh(innerGeo, innerMat);
    nucleusGroup.add(innerCore);

    // Part 2: Organic liquid adaptive outer shell (cursor-reactive morphing!)
    const liquidGeo = new THREE.IcosahedronGeometry(1.12, isMobileViewport ? 28 : 48);
    const liquidMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#84CC16'),
      emissive: new THREE.Color('#14532D'),
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      iridescence: 0.85,
      iridescenceIOR: 1.38,
      transmission: isSoftwareGl ? 0 : 0.68,
      thickness: 1.35,
      ior: 1.44,
      attenuationColor: new THREE.Color('#B8F135'),
      transparent: isSoftwareGl,
      opacity: isSoftwareGl ? 0.88 : 1,
    });

    liquidMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uPulse = uniforms.uPulse;
      shader.uniforms.uMouse = uniforms.uMouse;
      shader.vertexShader = `
        uniform float uTime;
        uniform float uPulse;
        uniform vec2 uMouse;
        ${shader.vertexShader}
      `.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float n1 = sin(position.x * 3.1 + uTime * 1.45) * cos(position.y * 2.8 - uTime * 1.15) * sin(position.z * 3.4 + uTime * 0.9);
        float n2 = cos(position.y * 5.0 - uTime * 2.1 + position.x * 3.0) * 0.045;
        float mousePull = dot(normalize(position.xy + vec2(0.0001)), uMouse) * 0.095;
        float disp = n1 * (0.14 + uPulse * 0.08) + n2 + mousePull;
        transformed += normal * disp;`,
      );
    };
    const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
    nucleusGroup.add(liquidMesh);

    // Part 3: Precision thin orbital reticle ring
    const ringGeo = new THREE.TorusGeometry(1.62, 0.008, 12, 128);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#B8F135'),
      transparent: true,
      opacity: 0.45,
    });
    const orbitalRing = new THREE.Mesh(ringGeo, ringMat);
    orbitalRing.rotation.set(Math.PI / 2.7, 0.2, 0);
    nucleusGroup.add(orbitalRing);

    // Part 4: Secondary diagonal filament ring
    const ring2Geo = new THREE.TorusGeometry(1.92, 0.006, 12, 128);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#9CB3A6'),
      transparent: true,
      opacity: 0.3,
    });
    const orbitalRing2 = new THREE.Mesh(ring2Geo, ring2Mat);
    orbitalRing2.rotation.set(-Math.PI / 3.2, -0.5, 0.3);
    nucleusGroup.add(orbitalRing2);

    // Part 5: Dense swirling 3D particle halo cloud reacting to cursor!
    const particleCount = isMobileViewport ? 700 : 1850;
    const positions = new Float32Array(particleCount * 3);
    const basePositions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const speeds = new Float32Array(particleCount);

    const cLime = new THREE.Color('#B8F135');
    const cSage = new THREE.Color('#86EFAC');
    const cIvory = new THREE.Color('#ECFCCB');
    const tmpColor = new THREE.Color();

    for (let i = 0; i < particleCount; i++) {
      // Spherical shell distribution around the orb
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const radius = 1.48 + Math.pow(Math.random(), 1.6) * 2.1;

      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.sin(phi) * Math.sin(theta) * 0.85;
      const z = radius * Math.cos(phi);

      const i3 = i * 3;
      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;
      basePositions[i3] = x;
      basePositions[i3 + 1] = y;
      basePositions[i3 + 2] = z;

      speeds[i] = 0.25 + Math.random() * 0.65;

      const mixPick = Math.random();
      if (mixPick < 0.55) tmpColor.copy(cLime);
      else if (mixPick < 0.85) tmpColor.copy(cSage);
      else tmpColor.copy(cIvory);

      colors[i3] = tmpColor.r;
      colors[i3 + 1] = tmpColor.g;
      colors[i3 + 2] = tmpColor.b;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const particleTex = createParticleTexture();
    const particleMat = new THREE.PointsMaterial({
      size: isMobileViewport ? 0.055 : 0.042,
      map: particleTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const particleCloud = new THREE.Points(particleGeo, particleMat);
    scene.add(particleCloud);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Drag & cursor interaction
    let isDragging = false;
    let dragRotX = 0;
    let dragRotY = 0;
    let lastX = 0;
    let lastY = 0;
    let clickPulse = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      clickPulse = 1.0;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);
      pointerRef.current.x = THREE.MathUtils.clamp(nx, -1.2, 1.2);
      pointerRef.current.y = THREE.MathUtils.clamp(ny, -1.2, 1.2);

      if (isDragging) {
        dragRotY += (e.clientX - lastX) * 0.008;
        dragRotX += (e.clientY - lastY) * 0.008;
        lastX = e.clientX;
        lastY = e.clientY;
      }
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 620;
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

      clickPulse = THREE.MathUtils.damp(clickPulse, 0, 3.2, delta);
      uniforms.uTime.value = elapsed;
      uniforms.uPulse.value = clickPulse;

      const px = pointerRef.current.x;
      const py = pointerRef.current.y;
      uniforms.uMouse.value.x = THREE.MathUtils.damp(uniforms.uMouse.value.x, px, 6.0, delta);
      uniforms.uMouse.value.y = THREE.MathUtils.damp(uniforms.uMouse.value.y, py, 6.0, delta);

      // Nucleus smoothly follows cursor tilt & orbits gently
      const targetY = elapsed * 0.22 + px * 0.65 + dragRotY;
      const targetX = py * -0.45 + dragRotX;
      nucleusGroup.rotation.y = THREE.MathUtils.damp(nucleusGroup.rotation.y, targetY, 4.5, delta);
      nucleusGroup.rotation.x = THREE.MathUtils.damp(nucleusGroup.rotation.x, targetX, 4.5, delta);
      nucleusGroup.position.x = THREE.MathUtils.damp(nucleusGroup.position.x, px * 0.26, 3.8, delta);
      nucleusGroup.position.y = THREE.MathUtils.damp(
        nucleusGroup.position.y,
        py * 0.18 + Math.sin(elapsed * 0.9) * 0.06,
        3.8,
        delta,
      );

      // Camera subtle parallax drift
      camera.position.x = THREE.MathUtils.damp(camera.position.x, px * 0.35, 3.2, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, py * 0.25 + 0.05, 3.2, delta);
      camera.lookAt(0, 0, 0);

      // Orbital rings counter-rotate
      orbitalRing.rotation.z += delta * 0.16;
      orbitalRing2.rotation.z -= delta * 0.12;

      // Update swirling particle halo with cursor turbulence
      const posAttr = particleGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const cursorWorldX = px * 2.1;
      const cursorWorldY = py * 1.6;

      for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        const bx = basePositions[i3];
        const by = basePositions[i3 + 1];
        const bz = basePositions[i3 + 2];

        const angle = elapsed * 0.12 * speeds[i];
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);

        let rx = bx * cosA - bz * sinA;
        let ry = by + Math.sin(elapsed * speeds[i] + bx) * 0.08;
        let rz = bx * sinA + bz * cosA;

        // Cursor field swirl & gentle attraction/dispersion
        const dx = rx - cursorWorldX;
        const dy = ry - cursorWorldY;
        const distSq = dx * dx + dy * dy + 0.35;
        const influence = Math.min(0.45, 0.42 / distSq);
        rx += (dx * 0.35 - dy * 0.22) * influence + clickPulse * bx * 0.22;
        ry += (dy * 0.35 + dx * 0.22) * influence + clickPulse * by * 0.22;
        rz += clickPulse * bz * 0.22;

        arr[i3] = rx;
        arr[i3 + 1] = ry;
        arr[i3 + 2] = rz;
      }
      posAttr.needsUpdate = true;
      particleCloud.rotation.y = THREE.MathUtils.damp(particleCloud.rotation.y, px * 0.28, 3.0, delta);
      particleCloud.rotation.x = THREE.MathUtils.damp(particleCloud.rotation.x, -py * 0.2, 3.0, delta);

      // Move rim light subtly with pointer so specular highlights glide across the liquid orb
      _vec3.set(px * 3.4 - 1.5, py * 2.8 + 1.2, 2.4);
      rimLight.position.lerp(_vec3, 0.12);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);

      innerGeo.dispose();
      innerMat.dispose();
      liquidGeo.dispose();
      liquidMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      ring2Geo.dispose();
      ring2Mat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      particleTex.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [prefersReducedMotion]);

  if (fallbackMode) {
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        <div className="relative flex h-64 w-64 items-center justify-center rounded-full border border-[#B8F135]/35 bg-radial from-[#B8F135]/60 via-[#1B3B2F] to-[#060D09] shadow-[0_0_90px_rgba(184,241,53,0.28)] sm:h-80 sm:w-80">
          <div className="h-36 w-36 rounded-full bg-radial from-[#ECFCCB] via-[#B8F135] to-transparent opacity-80 blur-sm" />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      data-cursor="Interact"
      className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
      aria-label="Interactive 3D NurseMate liquid bio-nucleus and particle field"
      role="img"
    />
  );
}

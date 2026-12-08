/* Private Access System (Code: 33333) + Age Selection & Name Registration */
import * as THREE from 'three';
import { soundEngine } from './audio.js';
import { saveState } from './storage.js';

// PROTOTYPE SECURITY NOTE:
// For this frontend prototype, the access code check runs in client JavaScript.
// In production, always verify access codes on a secure backend server via HTTPS
// because secrets inside frontend JS can be inspected in browser DevTools.
const VALID_ACCESS_CODE = '33333';

const AGE_ILLUSTRATIONS = {
  '3-5': `
    <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <circle cx="60" cy="60" r="42" fill="rgba(255,255,255,0.22)"/>
      <rect x="34" y="42" width="52" height="44" rx="14" fill="#FFFBEB"/>
      <circle cx="48" cy="60" r="5" fill="#0F172A"/>
      <circle cx="72" cy="60" r="5" fill="#0F172A"/>
      <path d="M51 72C54 77 66 77 69 72" stroke="#F97316" stroke-width="4" stroke-linecap="round"/>
      <path d="M46 42L40 28L54 36" fill="#FBBF24"/>
      <path d="M74 42L80 28L66 36" fill="#FBBF24"/>
      <circle cx="92" cy="30" r="8" fill="#FDE047"/>
    </svg>`,
  '6-9': `
    <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <polygon points="60,16 98,38 98,82 60,104 22,82 22,38" fill="rgba(255,255,255,0.2)"/>
      <rect x="38" y="34" width="44" height="36" rx="8" fill="#ECFDF5"/>
      <rect x="45" y="45" width="30" height="12" rx="4" fill="#064E3B"/>
      <circle cx="53" cy="51" r="3" fill="#34D399"/>
      <circle cx="67" cy="51" r="3" fill="#34D399"/>
      <rect x="46" y="74" width="28" height="16" rx="4" fill="#F97316"/>
      <line x1="60" y1="22" x2="60" y2="34" stroke="#FDE047" stroke-width="4" stroke-linecap="round"/>
      <circle cx="60" cy="20" r="5" fill="#FDE047"/>
    </svg>`,
  '10-15': `
    <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <circle cx="60" cy="60" r="44" stroke="rgba(255,255,255,0.35)" stroke-width="3" stroke-dasharray="10 6"/>
      <path d="M60 20L88 34V62C88 80 74 94 60 100C46 94 32 80 32 62V34L60 20Z" fill="#0F172A" stroke="#F97316" stroke-width="4"/>
      <path d="M44 54L60 44L76 54L60 66Z" fill="#22C55E"/>
      <path d="M48 74H72" stroke="#F97316" stroke-width="4" stroke-linecap="round"/>
    </svg>`,
  '16-20': `
    <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <circle cx="60" cy="60" r="42" stroke="#EF4444" stroke-width="2.5"/>
      <circle cx="60" cy="60" r="24" stroke="#F97316" stroke-width="2.5"/>
      <line x1="60" y1="10" x2="60" y2="32" stroke="#F8FAFC" stroke-width="3"/>
      <line x1="60" y1="88" x2="60" y2="110" stroke="#F8FAFC" stroke-width="3"/>
      <line x1="10" y1="60" x2="32" y2="60" stroke="#F8FAFC" stroke-width="3"/>
      <line x1="88" y1="60" x2="110" y2="60" stroke="#F8FAFC" stroke-width="3"/>
      <circle cx="60" cy="60" r="6" fill="#EF4444"/>
    </svg>`,
};

function startAuth3DBackground(canvas) {
  let disposed = false;
  let frameId = 0;

  let renderer;
  try {
    const glProbe = document.createElement('canvas').getContext('webgl2');
    let isSoftwareGl = !glProbe;
    if (glProbe) {
      const ext = glProbe.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(glProbe.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : glProbe.RENDERER));
      glProbe.getExtension('WEBGL_lose_context')?.loseContext();
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    }

    renderer = new THREE.WebGLRenderer({ canvas, antialias: !isSoftwareGl, alpha: true });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x07090e, 0.045);

    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 120);
    camera.position.set(0, 1.8, 12);

    const key = new THREE.DirectionalLight(0xf97316, 2.2);
    key.position.set(6, 9, 8);
    scene.add(key);

    const fill = new THREE.HemisphereLight(0x38bdf8, 0x0b0e14, 1.1);
    scene.add(fill);

    // 3D Tactical Vault Core
    const vaultGroup = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x162032,
      metalness: 0.78,
      roughness: 0.24,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      metalness: 0.65,
      roughness: 0.25,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.55,
    });
    const greenRingMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      metalness: 0.5,
      roughness: 0.35,
      emissive: 0x14532d,
      emissiveIntensity: 0.45,
    });

    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 1), coreMat);
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.12, 16, 64), ringMat);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.09, 16, 48), greenRingMat);
    innerRing.rotation.x = Math.PI / 3;
    vaultGroup.add(core, outerRing, innerRing);
    scene.add(vaultGroup);

    // Floating security nodes (InstancedMesh)
    const nodeGeo = new THREE.OctahedronGeometry(0.16, 0);
    const nodeMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.3, metalness: 0.6 });
    const nodeCount = 48;
    const nodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    const dummy = new THREE.Object3D();
    const seeds = [];
    for (let i = 0; i < nodeCount; i++) {
      const angle = (i / nodeCount) * Math.PI * 2;
      const radius = 4.6 + (i % 4) * 1.4;
      const y = ((i % 7) - 3) * 1.1;
      seeds.push({ angle, radius, y, speed: 0.2 + (i % 5) * 0.08 });
      dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      dummy.updateMatrix();
      nodes.setMatrixAt(i, dummy.matrix);
    }
    nodes.computeBoundingSphere();
    scene.add(nodes);

    const onResize = () => {
      if (disposed) return;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    const afterDraw = (cb) => {
      const gl = renderer.getContext();
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const t = clock.getElapsedTime();
      core.rotation.y = t * 0.32;
      core.rotation.x = Math.sin(t * 0.4) * 0.2;
      outerRing.rotation.z = t * 0.45;
      outerRing.rotation.x = Math.sin(t * 0.3) * 0.4;
      innerRing.rotation.y = -t * 0.55;

      for (let i = 0; i < nodeCount; i++) {
        const s = seeds[i];
        const a = s.angle + t * s.speed * 0.4;
        dummy.position.set(Math.cos(a) * s.radius, s.y + Math.sin(t + i) * 0.35, Math.sin(a) * s.radius);
        dummy.rotation.set(t + i, t * 0.7, 0);
        dummy.updateMatrix();
        nodes.setMatrixAt(i, dummy.matrix);
      }
      nodes.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      core.geometry.dispose();
      outerRing.geometry.dispose();
      innerRing.geometry.dispose();
      nodeGeo.dispose();
      coreMat.dispose();
      ringMat.dispose();
      greenRingMat.dispose();
      nodeMat.dispose();
      renderer.dispose();
    };
  } catch {
    return () => {};
  }
}

export function runAuthAndOnboarding(state, onReady) {
  const authGate = document.getElementById('auth-gate');
  const authPanel = document.getElementById('auth-panel');
  const authForm = document.getElementById('auth-form');
  const codeInput = document.getElementById('access-code-input');
  const toggleVisBtn = document.getElementById('toggle-code-visibility');
  const authError = document.getElementById('auth-error');
  const keypad = document.getElementById('auth-keypad');
  const authBgCanvas = document.getElementById('auth-bg-canvas');

  const onboarding = document.getElementById('onboarding-screen');
  const onboardingTitle = document.getElementById('onboarding-title');
  const onboardingSub = document.getElementById('onboarding-subtitle');
  const ageStep = document.getElementById('age-selection-step');
  const nameStep = document.getElementById('name-registration-step');
  const selectedAgeSummary = document.getElementById('selected-age-summary');
  const nameInput = document.getElementById('player-name-input');
  const nameError = document.getElementById('name-error');
  const backToAgeBtn = document.getElementById('back-to-age-btn');

  // Render SVG illustrations for the 4 age groups
  Object.entries(AGE_ILLUSTRATIONS).forEach(([age, svg]) => {
    const host = document.getElementById(`age-visual-${age}`);
    if (host) host.innerHTML = svg;
  });

  // If already verified and has complete profile, enter directly
  if (state.verified && state.profile.name && state.profile.ageGroup) {
    authGate.classList.add('hidden');
    onboarding.classList.add('hidden');
    onReady();
    return;
  }

  let cleanupBg = null;

  const showOnboarding = () => {
    authGate.classList.add('hidden');
    if (cleanupBg) {
      cleanupBg();
      cleanupBg = null;
    }
    if (state.profile.name && state.profile.ageGroup) {
      onboarding.classList.add('hidden');
      onReady();
      return;
    }
    onboarding.classList.remove('hidden');
  };

  if (state.verified) {
    showOnboarding();
  } else {
    authGate.classList.remove('hidden');
    cleanupBg = startAuth3DBackground(authBgCanvas);
  }

  toggleVisBtn.addEventListener('click', () => {
    soundEngine.playClick();
    codeInput.type = codeInput.type === 'password' ? 'text' : 'password';
  });

  keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    soundEngine.playClick();
    const key = btn.dataset.key;
    const action = btn.dataset.action;

    if (key !== undefined) {
      if (codeInput.value.length < 12) {
        codeInput.value += key;
      }
      authError.textContent = '';
    } else if (action === 'clear') {
      codeInput.value = '';
      authError.textContent = '';
    } else if (action === 'back') {
      codeInput.value = codeInput.value.slice(0, -1);
      authError.textContent = '';
    }
    codeInput.focus();
  });

  authForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const entered = codeInput.value.trim();
    if (entered === VALID_ACCESS_CODE) {
      soundEngine.playSuccess();
      authError.textContent = '';
      authPanel.classList.add('unlocked');
      state.verified = true;
      saveState(state);
      window.setTimeout(() => {
        showOnboarding();
      }, 360);
    } else {
      soundEngine.playError();
      authError.textContent = "Kod noto'g'ri! Qayta urinib ko'ring.";
      authPanel.classList.remove('shake');
      void authPanel.offsetWidth;
      authPanel.classList.add('shake');
      codeInput.select();
    }
  });

  let pendingAge = state.profile.ageGroup || '';

  ageStep.addEventListener('click', (e) => {
    const card = e.target.closest('.age-card');
    if (!card) return;
    soundEngine.playClick();
    pendingAge = card.dataset.age;
    selectedAgeSummary.textContent = `Tanlangan yosh toifasi: ${pendingAge} yosh`;
    onboardingTitle.textContent = 'Ismingizni kiriting';
    onboardingSub.textContent = "O'yinchi profilingiz va natijalaringiz shu ism ostida saqlanadi";
    ageStep.classList.add('hidden');
    nameStep.classList.remove('hidden');
    nameError.textContent = '';
    nameInput.focus();
  });

  backToAgeBtn.addEventListener('click', () => {
    soundEngine.playClick();
    onboardingTitle.textContent = 'Yoshingiz nechida?';
    onboardingSub.textContent = "Yoshingizga mos xavfsiz va qiziqarli 3D o'yinlar to'plamini tanlang";
    nameStep.classList.add('hidden');
    ageStep.classList.remove('hidden');
  });

  nameStep.addEventListener('submit', (e) => {
    e.preventDefault();
    const cleanedName = nameInput.value.trim().replace(/\s+/g, ' ');
    if (cleanedName.length < 2) {
      soundEngine.playError();
      nameError.textContent = 'Iltimos, kamida 2 ta harfdan iborat ism kiriting.';
      nameInput.focus();
      return;
    }
    soundEngine.playSuccess();
    state.profile.ageGroup = pendingAge;
    state.profile.name = cleanedName;
    saveState(state);
    onboarding.classList.add('hidden');
    onReady();
  });
}

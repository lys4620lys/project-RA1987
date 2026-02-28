const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x03050b, 0.06);
const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.1, 500);

const hemi = new THREE.HemisphereLight(0x4f7bff, 0x181818, 1.2);
const dir = new THREE.DirectionalLight(0x9bb4ff, 1.3);
dir.position.set(10, 20, -6);
scene.add(hemi, dir);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(220, 220, 48, 48),
  new THREE.MeshStandardMaterial({ color: 0x11161f, metalness: 0.85, roughness: 0.35, wireframe: true })
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const mecha = new THREE.Group();
const chassis = new THREE.Mesh(
  new THREE.BoxGeometry(1.6, 1.8, 2.4),
  new THREE.MeshStandardMaterial({ color: 0x4d5466, metalness: 0.85, roughness: 0.35 })
);
const turret = new THREE.Mesh(
  new THREE.BoxGeometry(1.5, 0.7, 1.4),
  new THREE.MeshStandardMaterial({ color: 0x666e7f, metalness: 0.9, roughness: 0.25 })
);
turret.position.y = 1.05;
const barrel = new THREE.Mesh(
  new THREE.CylinderGeometry(0.08, 0.1, 2.2, 14),
  new THREE.MeshStandardMaterial({ color: 0x99a4bd, metalness: 1, roughness: 0.3 })
);
barrel.rotation.z = Math.PI / 2;
barrel.position.set(1.2, 1.02, 0);
mecha.add(chassis, turret, barrel);
mecha.position.set(0, 1.2, 0);
scene.add(mecha);

const target = new THREE.Mesh(
  new THREE.TorusKnotGeometry(0.65, 0.22, 100, 16),
  new THREE.MeshBasicMaterial({ color: 0xe2ff00, wireframe: true })
);
target.position.set(22, 3, -16);
scene.add(target);

const startupOverlay = document.getElementById("startupOverlay");
const statusEl = document.getElementById("status");
const lockStatusEl = document.getElementById("lockStatus");
const cooldownsEl = document.getElementById("cooldowns");
const speedEl = document.getElementById("speedReadout");
const torqueEl = document.getElementById("torqueReadout");
const syncEl = document.getElementById("syncReadout");
const heatEl = document.getElementById("heatReadout");
const telemetry = document.getElementById("telemetryScroll");
const postFx = document.getElementById("postFx");
const cockpitShell = document.getElementById("cockpitShell");

const startupOrder = ["engines", "hydraulics", "psyche"];
let startupIndex = 0;
let startupReady = false;
let faultCooldown = 0;

const systems = {
  engines: false,
  hydraulics: false,
  psyche: false
};

const state = {
  position: new THREE.Vector3(0, 1.2, 0),
  velocity: new THREE.Vector3(),
  forwardSpeed: 0,
  yawRate: 0,
  bodyYaw: 0,
  turretYaw: 0,
  turretPitch: 0,
  heat: 0,
  sync: 22,
  health: 100,
  sprint: false,
  lockOn: false,
  missileCooldown: 0,
  parry: 0,
  jumpCooldown: 0,
  impactShake: 0,
  isGrounded: true,
  cooling: false,
  fireKick: 0
};

const input = {
  forward: 0,
  turn: 0,
  mouseDown: false,
  prevMouse: null
};

function logTelemetry(text) {
  const line = document.createElement("div");
  line.className = "telemetry-line";
  line.textContent = `${new Date().toISOString().slice(11, 19)} // ${text}`;
  telemetry.prepend(line);
  while (telemetry.children.length > 22) {
    telemetry.removeChild(telemetry.lastChild);
  }
}

function initSystem(name) {
  if (faultCooldown > 0 || systems[name]) return;
  if (name !== startupOrder[startupIndex]) {
    faultCooldown = 1.7;
    logTelemetry(`FAULT // ${name.toUpperCase()} out-of-sequence. Syncing bus...`);
    statusEl.textContent = "STATUS: STARTUP FAULT";
    return;
  }

  systems[name] = true;
  startupIndex += 1;
  logTelemetry(`BOOT // ${name.toUpperCase()} online.`);

  const stepEl = document.querySelector(`[data-step='${name}']`);
  stepEl.classList.add("done");

  if (startupIndex < startupOrder.length) {
    const nextStep = document.querySelector(`[data-step='${startupOrder[startupIndex]}']`);
    nextStep.classList.add("pending");
  } else {
    startupReady = true;
    startupOverlay.classList.remove("active");
    statusEl.textContent = "STATUS: COMBAT READY";
    logTelemetry("SYSTEM // All subsystems synchronized. Pilot authority granted.");
  }
}

for (const button of startupOverlay.querySelectorAll("button[data-action]")) {
  button.addEventListener("click", () => initSystem(button.dataset.action));
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "w") input.forward = 1;
  if (key === "s") input.forward = -1;
  if (key === "a") input.turn = 1;
  if (key === "d") input.turn = -1;
  if (key === "shift") state.sprint = true;

  if (!startupReady) {
    if (key === "1") initSystem("engines");
    if (key === "2") initSystem("hydraulics");
    if (key === "3") initSystem("psyche");
    return;
  }

  if (key === "q" && state.missileCooldown <= 0) {
    state.missileCooldown = 6;
    state.heat = Math.min(100, state.heat + 16);
    logTelemetry("WEAPON // Missile launch tube discharged.");
  }

  if (key === "e") {
    state.forwardSpeed += 8;
    state.heat = Math.min(100, state.heat + 7);
    state.impactShake = 0.3;
    logTelemetry("MELEE // Actuator punch executed.");
  }

  if (key === "z") {
    state.cooling = true;
    logTelemetry("THERMAL // Emergency cooling cycle started.");
  }

  if (key === "f") {
    state.parry = 0.7;
    logTelemetry("DEFENSE // Parry stance active.");
  }

  if (key === " " && state.isGrounded && state.jumpCooldown <= 0) {
    state.velocity.y = 6;
    state.isGrounded = false;
    state.jumpCooldown = 1.1;
    state.heat = Math.min(100, state.heat + 4);
    logTelemetry("MOBILITY // Jump jets pulse fired.");
  }
});

window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  if ((key === "w" && input.forward === 1) || (key === "s" && input.forward === -1)) input.forward = 0;
  if ((key === "a" && input.turn === 1) || (key === "d" && input.turn === -1)) input.turn = 0;
  if (key === "shift") state.sprint = false;
  if (key === "z") state.cooling = false;
});

window.addEventListener("mousedown", (event) => {
  if (!startupReady) return;
  if (event.button === 0) {
    state.heat = Math.min(100, state.heat + 3.5);
    state.fireKick = 0.15;
    logTelemetry("WEAPON // Main cannon fired.");
  }
  if (event.button === 2) {
    state.lockOn = !state.lockOn;
    logTelemetry(state.lockOn ? "TARGET // Lock-on engaged." : "TARGET // Lock-on released.");
  }
  input.mouseDown = true;
  input.prevMouse = { x: event.clientX, y: event.clientY };
});

window.addEventListener("mouseup", () => {
  input.mouseDown = false;
  input.prevMouse = null;
});

window.addEventListener("mousemove", (event) => {
  if (!startupReady || !input.mouseDown || !input.prevMouse) return;
  const dx = event.clientX - input.prevMouse.x;
  const dy = event.clientY - input.prevMouse.y;
  state.turretYaw -= dx * 0.0034;
  state.turretPitch = THREE.MathUtils.clamp(state.turretPitch - dy * 0.0023, -0.55, 0.55);
  input.prevMouse = { x: event.clientX, y: event.clientY };
});

window.addEventListener("contextmenu", (event) => event.preventDefault());

const radarCtx = document.getElementById("radarCanvas").getContext("2d");
const psycheCtx = document.getElementById("psycheCanvas").getContext("2d");
const heatCtx = document.getElementById("heatCanvas").getContext("2d");

function drawRadar() {
  const w = radarCtx.canvas.width;
  const h = radarCtx.canvas.height;
  radarCtx.clearRect(0, 0, w, h);
  radarCtx.strokeStyle = "#1f39b7";
  radarCtx.lineWidth = 1;

  for (let i = 0; i < 10; i += 1) {
    const y = (h / 10) * i;
    radarCtx.beginPath();
    radarCtx.moveTo(0, y);
    radarCtx.lineTo(w, y);
    radarCtx.stroke();
  }
  for (let i = 0; i < 12; i += 1) {
    const x = (w / 12) * i;
    radarCtx.beginPath();
    radarCtx.moveTo(x, 0);
    radarCtx.lineTo(x, h);
    radarCtx.stroke();
  }

  const centerX = w / 2;
  const centerY = h / 2;
  radarCtx.fillStyle = "#e2ff00";
  radarCtx.beginPath();
  radarCtx.arc(centerX, centerY, 4, 0, Math.PI * 2);
  radarCtx.fill();

  const dx = target.position.x - state.position.x;
  const dz = target.position.z - state.position.z;
  const rangeScale = 4;
  const rx = centerX + dx * rangeScale;
  const ry = centerY + dz * rangeScale;
  radarCtx.strokeStyle = state.lockOn ? "#e2ff00" : "#0b39ff";
  radarCtx.beginPath();
  radarCtx.rect(rx - 6, ry - 6, 12, 12);
  radarCtx.stroke();
}

function drawPsyche(dt) {
  const w = psycheCtx.canvas.width;
  const h = psycheCtx.canvas.height;
  psycheCtx.clearRect(0, 0, w, h);
  psycheCtx.strokeStyle = "#0b39ff";
  psycheCtx.lineWidth = 1.2;

  const stress = state.heat / 100;
  const syncOsc = (Math.sin(performance.now() * 0.002) + 1) * 0.5;
  const amp = 16 + stress * 10;

  for (let y = 25; y < h - 12; y += 6) {
    psycheCtx.beginPath();
    for (let x = 8; x < w - 8; x += 6) {
      const nx = (x / w) * Math.PI * 2;
      const ny = (y / h) * Math.PI;
      const offset = Math.sin(nx * 2 + ny * 4 + performance.now() * 0.0019) * amp;
      const cx = x + Math.sin(ny * 2) * (w * 0.22) + offset * 0.08;
      const cy = y + Math.cos(nx * 1.1) * 2;
      if (x === 8) psycheCtx.moveTo(cx, cy);
      else psycheCtx.lineTo(cx, cy);
    }
    psycheCtx.stroke();
  }

  psycheCtx.strokeStyle = "#e2ff00";
  psycheCtx.beginPath();
  psycheCtx.arc(w * 0.8, h * 0.3, 16 + syncOsc * 8, 0, Math.PI * 2);
  psycheCtx.stroke();
  psycheCtx.fillStyle = "#e2ff00";
  psycheCtx.fillText(`SYNC ${Math.round(state.sync)}%`, 12, 16);
}

function drawHeatPanel() {
  const w = heatCtx.canvas.width;
  const h = heatCtx.canvas.height;
  heatCtx.clearRect(0, 0, w, h);

  const bars = [
    { label: "Core", v: state.heat },
    { label: "Hydro", v: Math.max(0, state.heat - 12) },
    { label: "Weapon", v: Math.min(100, state.heat + (state.fireKick > 0 ? 24 : 0)) },
    { label: "Coolant", v: state.cooling ? 98 : 42 }
  ];

  bars.forEach((bar, index) => {
    const y = 28 + index * 34;
    heatCtx.fillStyle = "#173056";
    heatCtx.fillRect(70, y, 160, 16);
    const color = bar.v > 80 ? "#e2ff00" : "#0b39ff";
    heatCtx.fillStyle = color;
    heatCtx.fillRect(70, y, 1.6 * bar.v, 16);
    heatCtx.fillStyle = "#cbe0ff";
    heatCtx.fillText(`${bar.label}`, 8, y + 12);
  });
}

function applyDamage(intensity, reason) {
  if (state.parry > 0) {
    logTelemetry("DEFENSE // Impact negated by parry window.");
    return;
  }
  state.health = Math.max(0, state.health - intensity * 6);
  state.sync = Math.max(0, state.sync - intensity * 2.5);
  state.impactShake = Math.min(1, state.impactShake + intensity * 0.24);
  postFx.classList.remove("damage-glitch");
  void postFx.offsetWidth;
  postFx.classList.add("damage-glitch");
  logTelemetry(`DAMAGE // ${reason}. Integrity ${state.health.toFixed(0)}%`);
}

const clock = new THREE.Clock();
logTelemetry("BOOT // Waiting for startup sequence.");

function tick() {
  const dt = Math.min(clock.getDelta(), 0.033);

  if (faultCooldown > 0) {
    faultCooldown -= dt;
    if (faultCooldown <= 0) statusEl.textContent = "STATUS: BOOTING";
  }

  if (startupReady) {
    const maxSpeed = state.sprint ? 18 : 10;
    const targetSpeed = input.forward * maxSpeed;
    const accel = 5.2;
    state.forwardSpeed = THREE.MathUtils.damp(state.forwardSpeed, targetSpeed, accel, dt);

    const targetYawRate = input.turn * 1.05;
    state.yawRate = THREE.MathUtils.damp(state.yawRate, targetYawRate, 3.1, dt);
    state.bodyYaw += state.yawRate * dt;

    const moveDir = new THREE.Vector3(Math.sin(state.bodyYaw), 0, Math.cos(state.bodyYaw));
    state.velocity.x = moveDir.x * state.forwardSpeed;
    state.velocity.z = moveDir.z * state.forwardSpeed;
    state.velocity.y -= 16 * dt;

    state.position.addScaledVector(state.velocity, dt);

    if (state.position.y <= 1.2) {
      if (!state.isGrounded && state.velocity.y < -6.8) {
        applyDamage(Math.min(2, Math.abs(state.velocity.y) * 0.15), "Heavy landing");
      }
      state.position.y = 1.2;
      state.velocity.y = 0;
      state.isGrounded = true;
    }

    if (state.lockOn) {
      const dx = target.position.x - state.position.x;
      const dz = target.position.z - state.position.z;
      const desiredYaw = Math.atan2(dx, dz);
      state.turretYaw = THREE.MathUtils.damp(state.turretYaw, desiredYaw - state.bodyYaw, 3.2, dt);
      lockStatusEl.textContent = "LOCK: TARGET 01";
    } else {
      lockStatusEl.textContent = "LOCK: NONE";
    }

    if (state.cooling) state.heat = Math.max(0, state.heat - 18 * dt);
    else state.heat = Math.max(0, state.heat - 4.5 * dt);

    if (state.heat > 96) {
      applyDamage(0.55, "Thermal overload");
      state.heat = 88;
    }

    state.sync = THREE.MathUtils.clamp(state.sync + (100 - state.heat) * 0.004 * dt, 0, 100);
    state.missileCooldown = Math.max(0, state.missileCooldown - dt);
    state.parry = Math.max(0, state.parry - dt);
    state.jumpCooldown = Math.max(0, state.jumpCooldown - dt);
    state.fireKick = Math.max(0, state.fireKick - dt * 2.4);
    state.impactShake = Math.max(0, state.impactShake - dt * 1.2);

    cooldownsEl.textContent =
      state.missileCooldown <= 0 ? "MISSILE CD: READY" : `MISSILE CD: ${state.missileCooldown.toFixed(1)}s`;

    mecha.position.copy(state.position);
    mecha.rotation.y = state.bodyYaw;
    turret.rotation.y = state.turretYaw;
    turret.rotation.x = state.turretPitch;
    barrel.position.x = 1.2 - state.fireKick * 0.25;

    const cockpitOffset = new THREE.Vector3(0, 1.42, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.bodyYaw);
    camera.position.copy(state.position).add(cockpitOffset);

    const shake = state.impactShake * 0.08;
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;

    const lookDir = new THREE.Vector3(
      Math.sin(state.bodyYaw + state.turretYaw),
      state.turretPitch * 0.5,
      Math.cos(state.bodyYaw + state.turretYaw)
    );
    camera.lookAt(camera.position.clone().add(lookDir));

    cockpitShell.style.transform = `translateX(-50%) translateY(${state.impactShake * -4}px) rotate(${(Math.random() - 0.5) * state.impactShake * 0.8}deg)`;

    speedEl.textContent = Math.round(Math.abs(state.forwardSpeed) * 14);
    torqueEl.textContent = Math.round(Math.abs(state.yawRate / 1.05) * 100);
    syncEl.textContent = Math.round(state.sync);
    heatEl.textContent = Math.round(state.heat);

    target.rotation.y += dt * 0.8;
    target.rotation.x += dt * 0.25;

    if (Math.random() < 0.002 + state.heat * 0.00004) {
      applyDamage(0.35, "Shrapnel impact");
    }
  }

  drawRadar();
  drawPsyche(dt);
  drawHeatPanel();

  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

window.addEventListener("resize", () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

tick();

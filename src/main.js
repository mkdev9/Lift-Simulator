import './style.css';
import { ElevatorController } from './logic/ElevatorController.js';
import { STATES, DOOR_STATES, DIRECTIONS, CONFIG } from './logic/constants.js';
import { audioManager } from './logic/AudioManager.js';

// --- DOM Elements ---
const elevatorCar = document.getElementById('elevator-car');
const doorL1 = document.getElementById('door-l1');
const doorL2 = document.getElementById('door-l2');
const doorR1 = document.getElementById('door-r1');
const doorR2 = document.getElementById('door-r2');
const displayFloor = document.getElementById('display-floor');
const displayState = document.getElementById('display-state');
const displayDoor = document.getElementById('display-door');
const indicatorDoor = document.getElementById('indicator-door');
const displayQueue = document.getElementById('display-queue');
const motorSpeedSlider = document.getElementById('motor-speed-slider');
const displayMotorSpeed = document.getElementById('display-motor-speed');
const btnEmergency = document.getElementById('btn-emergency');
const btnReset = document.getElementById('btn-reset');
const btnOpen = document.getElementById('btn-open');
const btnClose = document.getElementById('btn-close');
const emergencyOverlay = document.getElementById('emergency-overlay');
const dirUpIcon = document.querySelector('.dir-up');
const dirDownIcon = document.querySelector('.dir-down');
const alertBanner = document.getElementById('alert-banner');
const motorDisk = document.getElementById('motor-disk');
const displayRPM = document.getElementById('display-rpm');
const cabinIndicator = document.getElementById('cabin-indicator');

const externalButtonsContainer = document.getElementById('external-buttons-container');
const internalButtonsContainer = document.getElementById('internal-buttons-container');
const shaftFloorsContainer = document.getElementById('shaft-floors');

let lastRotationTime = Date.now();
let currentRotation = 0;

// --- Initialization ---

// Populate Shaft & Call Buttons
for (let i = CONFIG.TOTAL_FLOORS - 1; i >= 0; i--) {
  // Shaft Ticks & Labels (Aligned with car travel range)
  const SHAFT_HEIGHT = 600;
  const CAR_HEIGHT = 60;
  const TOP_GAP = 50;
  const maxBottom = SHAFT_HEIGHT - CAR_HEIGHT - TOP_GAP;
  const posPx = (i / (CONFIG.TOTAL_FLOORS - 1)) * maxBottom;

  const floorGroup = document.createElement('div');
  floorGroup.className = 'v3-floor-group';
  floorGroup.style.bottom = `${posPx}px`;

  let shaftButtonsHtml = '';
  if (i < CONFIG.TOTAL_FLOORS - 1) {
    shaftButtonsHtml += `<button class="v3-call-btn shaft-call-btn" data-floor="${i}" data-dir="up">▲</button>`;
  }
  if (i > 0) {
    shaftButtonsHtml += `<button class="v3-call-btn shaft-call-btn" data-floor="${i}" data-dir="down">▼</button>`;
  }

  floorGroup.innerHTML = `
    <span class="v3-floor-label">${i}</span>
    <div class="flex gap-1">
      ${shaftButtonsHtml}
    </div>
  `;

  shaftFloorsContainer.appendChild(floorGroup);

  // External Buttons (Integrated Call Buttons)
  const extGroup = document.createElement('div');
  extGroup.className = 'flex flex-col items-center gap-1';
  let extButtonsHtml = '';

  if (i < CONFIG.TOTAL_FLOORS - 1) {
    extButtonsHtml += `<button class="call-btn text-[8px] opacity-40 hover:opacity-100 transition-all" data-floor="${i}" data-dir="up">UP</button>`;
  }
  if (i > 0) {
    extButtonsHtml += `<button class="call-btn text-[8px] opacity-40 hover:opacity-100 transition-all" data-floor="${i}" data-dir="down">DN</button>`;
  }

  extGroup.innerHTML = extButtonsHtml;
  externalButtonsContainer.appendChild(extGroup);

  // Internal Buttons
  const intBtn = document.createElement('button');
  intBtn.className = 'v3-btn-floor';
  intBtn.dataset.floor = i;
  intBtn.innerHTML = `<span class="opacity-30 text-[8px] absolute top-1 left-1">DECK</span><span class="text-lg font-light">${i}</span>`;
  internalButtonsContainer.appendChild(intBtn);
}

const updateUI = (state) => {
  if (!state) return;

  // Guard against circular initialization
  // (ElevatorController calls notify/updateUI in constructor before 'controller' is assigned)
  const isControllerReady = typeof controller !== 'undefined' && controller !== null;

  // 1. Position Sync (Telemetry Only)
  // Physical positioning moved to animateEngine for 60fps smoothness
  latestPos = state.exactPosition;

  // 2. Telemetry Updates
  displayFloor.textContent = state.currentFloor.toString().padStart(2, '0');
  if (cabinIndicator) {
    cabinIndicator.textContent = state.currentFloor.toString().padStart(2, '0');
  }
  displayState.textContent = state.state.replace('_', ' ');
  displayDoor.textContent = state.doorState === DOOR_STATES.CLOSED ? 'Secured' : state.doorState;

  // 3. Status Colors
  if (state.state === STATES.EMERGENCY_STOP) {
    displayState.className = 'text-xs font-bold text-red-500 uppercase tracking-widest mt-2 animate-pulse';
  } else if (state.state === STATES.IDLE) {
    displayState.className = 'text-xs font-bold text-emerald-500 uppercase tracking-widest mt-2';
  } else {
    displayState.className = 'text-xs font-bold text-cyan-400 uppercase tracking-widest mt-2';
  }

  // 4. Door Indicators
  if (state.doorState === DOOR_STATES.OPEN) {
    indicatorDoor.className = 'v3-indicator bg-emerald-500 v3-indicator-active';
  } else if (state.doorState === DOOR_STATES.CLOSED) {
    indicatorDoor.className = 'v3-indicator bg-red-500';
  } else {
    indicatorDoor.className = 'v3-indicator bg-cyan-400 v3-indicator-active';
  }

  // 5. Direction Visuals
  dirUpIcon.style.opacity = state.direction === DIRECTIONS.UP ? '1' : '0.1';
  dirUpIcon.style.color = state.direction === DIRECTIONS.UP ? 'var(--cyan-primary)' : 'inherit';
  dirDownIcon.style.opacity = state.direction === DIRECTIONS.DOWN ? '1' : '0.1';
  dirDownIcon.style.color = state.direction === DIRECTIONS.DOWN ? 'var(--cyan-primary)' : 'inherit';

  // 6. Center-Opening Telescopic Transitions
  const isDoorMoving = state.doorState === DOOR_STATES.OPENING || state.doorState === DOOR_STATES.CLOSING;
  const doorPanels = [doorL1, doorL2, doorR1, doorR2];

  doorPanels.forEach(p => {
    if (!p) return;
    if (isDoorMoving) p.classList.add('moving');
    else p.classList.remove('moving');
  });

  if (state.doorState === DOOR_STATES.OPENING || state.doorState === DOOR_STATES.OPEN) {
    // Mirrored tiered stacking with 20px panels and 25px returns
    if (doorL1) doorL1.style.transform = 'translateX(-25px)';
    if (doorL2) doorL2.style.transform = 'translateX(-45px)';
    if (doorR2) doorR2.style.transform = 'translateX(45px)';
    if (doorR1) doorR1.style.transform = 'translateX(25px)';
  } else {
    doorPanels.forEach(p => p && (p.style.transform = 'translateX(0)'));
  }

  // 7. Emergency Protocol
  if (state.state === STATES.EMERGENCY_STOP) {
    emergencyOverlay.classList.remove('hidden');
    btnReset.disabled = false;
    btnReset.classList.remove('opacity-30', 'cursor-not-allowed');
    btnReset.classList.add('border-emerald-500', 'text-emerald-500', 'bg-emerald-500/10');
    audioManager.startSiren();
  } else {
    emergencyOverlay.classList.add('hidden');
    btnReset.disabled = true;
    btnReset.classList.add('opacity-30', 'cursor-not-allowed');
    btnReset.classList.remove('border-emerald-500', 'text-emerald-500', 'bg-emerald-500/10');
    audioManager.stopSiren();
  }

  // 8. Call Button Illumination (Visual Feedback)
  document.querySelectorAll('.shaft-call-btn').forEach(btn => {
    const f = parseInt(btn.dataset.floor);
    const dir = btn.dataset.dir;
    const isActive = state.externalQueue[dir].includes(f);

    if (dir === 'up') btn.classList.toggle('active-up', isActive);
    else btn.classList.toggle('active-down', isActive);
  });

  document.querySelectorAll('.v3-btn-floor').forEach(btn => {
    const f = parseInt(btn.dataset.floor);
    const isActive = state.queue.includes(f);
    btn.classList.toggle('active-up', isActive);
  });

  // 9. Queue Display
  displayQueue.innerHTML = '';
  if (state.queue.length === 0) {
    displayQueue.innerHTML = '<span class="text-[9px] text-slate-600 italic">Core Buffer Empty...</span>';
  } else {
    state.queue.sort((a, b) => a - b).forEach(f => {
      const qItem = document.createElement('span');
      qItem.className = 'px-3 py-1 border border-cyan-900/50 bg-cyan-950/20 text-[9px] font-bold text-cyan-400';
      qItem.textContent = `L-${f}`;
      displayQueue.appendChild(qItem);
    });
  }

  // 8. Queue Feedback (Internal Buttons)
  document.querySelectorAll('.v3-btn-floor').forEach(btn => {
    const floor = parseInt(btn.dataset.floor);
    const inQueue = state.internalQueue.includes(floor);
    const canAccept = controller._canAcceptRequest(floor);

    if (inQueue) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }

    if (!canAccept) {
      btn.classList.add('v3-btn-locked');
    } else {
      btn.classList.remove('v3-btn-locked');
    }
  });

  // External Buttons (Glow)
  document.querySelectorAll('.call-btn, .v3-call-btn').forEach(btn => {
    const floor = parseInt(btn.dataset.floor);
    const dir = btn.dataset.dir === 'up' ? DIRECTIONS.UP : DIRECTIONS.DOWN;
    const isActive = (dir === DIRECTIONS.UP && state.externalQueue.up.includes(floor)) ||
      (dir === DIRECTIONS.DOWN && state.externalQueue.down.includes(floor));
    const canAccept = controller._canAcceptRequest(floor);

    if (isActive) {
      btn.classList.add('v3-call-btn-active'); // Re-using logic if needed
      if (btn.classList.contains('call-btn')) {
        btn.className = 'call-btn text-[8px] text-cyan-400 opacity-100 drop-shadow-[0_0_5px_rgba(34,211,238,0.5)]';
      }
    } else {
      btn.classList.remove('v3-call-btn-active');
      if (btn.classList.contains('call-btn')) {
        btn.className = 'call-btn text-[8px] opacity-40 hover:opacity-100 transition-all';
      }
    }

    if (!canAccept) {
      btn.classList.add('v3-btn-locked');
    } else {
      btn.classList.remove('v3-btn-locked');
    }
  });

  // 9. Alert Strip
  if (state.alertMessage) {
    alertBanner.style.transform = 'translateY(0)';
  } else {
    alertBanner.style.transform = 'translateY(-100%)';
  }

  // 10. Precision Engine Data (Sync)
  latestRPM = state.currentRPM;
  displayRPM.textContent = state.currentRPM.toString().padStart(4, '0');
};

// --- Liquid-Smooth Precision Engine Loop ---
let latestRPM = 0;
let latestPos = 0;
let lastFrameTime = performance.now();

const counterweight = document.getElementById('counterweight');

const animateEngine = () => {
  const now = performance.now();
  const dt = (now - lastFrameTime) / 1000;
  lastFrameTime = now;

  // 1. Precision Motor Rotation
  if (latestRPM > 0) {
    const degPS = (latestRPM / 60) * 360;
    currentRotation += degPS * dt;
    motorDisk.style.transform = `rotate(${currentRotation % 360}deg)`;
  } else {
    motorDisk.style.transform = `rotate(${currentRotation % 360}deg)`;
  }

  // 2. Precision Car Positioning (Sync with RPM)
  const SHAFT_HEIGHT = 600;
  const CAR_HEIGHT = 60;
  const TOP_GAP = 50;
  const maxBottom = SHAFT_HEIGHT - CAR_HEIGHT - TOP_GAP;
  const bottomPx = (latestPos / (CONFIG.TOTAL_FLOORS - 1)) * maxBottom;
  elevatorCar.style.bottom = `${bottomPx}px`;

  // 3. Counterweight Sync (Rope Length Physics)
  if (counterweight) {
    // String is fixed at Pulley (600px). Car height 60px, CW height 48px.
    // Car side rope + CW side rope = constant.
    // Correct sync with 50px TOP_GAP: 
    // CW highest bottom = 600 - 48 - 50 = 502px.
    counterweight.style.bottom = `${502 - bottomPx}px`;
  }

  requestAnimationFrame(animateEngine);
};
requestAnimationFrame(animateEngine);

const controller = new ElevatorController(updateUI);

// --- Interactions ---

document.querySelectorAll('.v3-btn-floor').forEach(btn => {
  btn.addEventListener('click', () => {
    audioManager.init();
    controller.requestInternal(btn.dataset.floor);
  });
});

document.addEventListener('click', (e) => {
  const btn = e.target.closest('.call-btn, .v3-call-btn');
  if (btn) {
    audioManager.init();
    const dir = btn.dataset.dir === 'up' ? DIRECTIONS.UP : DIRECTIONS.DOWN;
    controller.requestExternal(btn.dataset.floor, dir);
  }
});

btnOpen.addEventListener('click', () => { audioManager.init(); controller.openDoors(); });
btnClose.addEventListener('click', () => { audioManager.init(); controller.closeDoors(); });
btnEmergency.addEventListener('click', () => { audioManager.init(); controller.emergencyStop(); });
btnReset.addEventListener('click', () => { audioManager.init(); controller.reset(); });

motorSpeedSlider.addEventListener('input', (e) => {
  displayMotorSpeed.textContent = `${e.target.value}x`;
  controller.setMotorSpeed(e.target.value);
});

controller.notify();

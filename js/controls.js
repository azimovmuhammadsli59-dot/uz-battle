/* Unified Desktop (Keyboard + Mouse) & Mobile (Virtual Joystick + Touch) Controls */
export class GameControls {
  constructor(canvas, state, handlers) {
    this.canvas = canvas;
    this.state = state;
    this.handlers = handlers;

    this.keys = {};
    this.yaw = 0;
    this.pitch = -0.18;
    this.firing = false;
    this.aiming = false;
    this.pointerLocked = false;
    this.draggingLook = false;
    this.lastMouse = { x: 0, y: 0 };

    // Mobile virtual joystick vector (-1..1)
    this.moveVec = { x: 0, y: 0 };
    this.touchSprint = false;
    this.touchCrouch = false;

    this.bound = [];
    this.bindAll();
  }

  listen(target, event, fn, opts) {
    target.addEventListener(event, fn, opts);
    this.bound.push([target, event, fn, opts]);
  }

  bindAll() {
    this.listen(window, 'keydown', (e) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        this.handlers.onToggleInventory?.();
        return;
      }
      if (e.code === 'Escape') {
        this.handlers.onEscape?.();
        return;
      }
      if (e.code === 'KeyE') this.handlers.onInteract?.();
      if (e.code === 'KeyR') this.handlers.onReload?.();
      if (e.code === 'KeyV') this.handlers.onToggleCamera?.();
      if (e.code === 'KeyB') this.handlers.onEmote?.();
      if (e.code === 'Digit1') this.handlers.onWeaponSlot?.(0);
      if (e.code === 'Digit2') this.handlers.onWeaponSlot?.(1);
      if (e.code === 'KeyC') {
        this.keys.KeyC = !this.keys.KeyC;
        return;
      }
      this.keys[e.code] = true;
    });

    this.listen(window, 'keyup', (e) => {
      if (e.code === 'KeyC') return;
      this.keys[e.code] = false;
    });

    this.listen(this.canvas, 'mousedown', (e) => {
      if (this.handlers.isPaused?.()) return;
      if (e.button === 0) {
        this.firing = true;
        this.draggingLook = true;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
        // Request pointer lock cleanly for smooth 3D camera
        if (!this.pointerLocked && this.canvas.requestPointerLock) {
          try {
            this.canvas.requestPointerLock();
          } catch {
            // Drag fallback handles camera when pointer lock is unavailable
          }
        }
      } else if (e.button === 2) {
        this.aiming = true;
      }
    });

    this.listen(window, 'mouseup', (e) => {
      if (e.button === 0) {
        this.firing = false;
        this.draggingLook = false;
      } else if (e.button === 2) {
        this.aiming = false;
      }
    });

    this.listen(this.canvas, 'contextmenu', (e) => e.preventDefault());

    this.listen(document, 'pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    this.listen(window, 'mousemove', (e) => {
      if (this.handlers.isPaused?.()) return;
      const sens = 0.0024 * (this.state.settings.sensitivity || 1.0);
      if (this.pointerLocked) {
        this.yaw -= e.movementX * sens;
        this.pitch = Math.max(-1.05, Math.min(0.75, this.pitch - e.movementY * sens));
      } else if (this.draggingLook) {
        const dx = e.clientX - this.lastMouse.x;
        const dy = e.clientY - this.lastMouse.y;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
        this.yaw -= dx * sens * 1.4;
        this.pitch = Math.max(-1.05, Math.min(0.75, this.pitch - dy * sens * 1.4));
      }
    });

    this.setupMobileTouch();
  }

  setupMobileTouch() {
    const mobilePad = document.getElementById('mobile-touch-controls');
    const mode = this.state.settings.touchControls || 'auto';
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (mode === 'on' || (mode === 'auto' && isTouchDevice)) {
      mobilePad.classList.remove('hidden');
    } else {
      mobilePad.classList.add('hidden');
    }

    const joyZone = document.getElementById('touch-joystick-zone');
    const joyKnob = document.getElementById('joystick-knob');
    let joyTouchId = null;

    const updateJoystick = (touch) => {
      const rect = joyZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.38;
      let dx = touch.clientX - cx;
      let dy = touch.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.moveVec.x = dx / maxR;
      this.moveVec.y = dy / maxR;
    };

    this.listen(joyZone, 'touchstart', (e) => {
      e.preventDefault();
      if (joyTouchId === null && e.changedTouches.length > 0) {
        joyTouchId = e.changedTouches[0].identifier;
        updateJoystick(e.changedTouches[0]);
      }
    }, { passive: false });

    this.listen(joyZone, 'touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === joyTouchId) updateJoystick(t);
      }
    }, { passive: false });

    const resetJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyTouchId) {
          joyTouchId = null;
          this.moveVec.x = 0;
          this.moveVec.y = 0;
          joyKnob.style.transform = 'translate(0px, 0px)';
        }
      }
    };
    this.listen(joyZone, 'touchend', resetJoy);
    this.listen(joyZone, 'touchcancel', resetJoy);

    // Touch camera look zone
    const lookZone = document.getElementById('touch-look-zone');
    let lookTouchId = null;
    let lastLook = { x: 0, y: 0 };

    this.listen(lookZone, 'touchstart', (e) => {
      if (lookTouchId === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        lookTouchId = t.identifier;
        lastLook = { x: t.clientX, y: t.clientY };
      }
    }, { passive: true });

    this.listen(lookZone, 'touchmove', (e) => {
      e.preventDefault();
      const sens = 0.0045 * (this.state.settings.sensitivity || 1.0);
      for (const t of e.changedTouches) {
        if (t.identifier === lookTouchId) {
          const dx = t.clientX - lastLook.x;
          const dy = t.clientY - lastLook.y;
          lastLook = { x: t.clientX, y: t.clientY };
          this.yaw -= dx * sens;
          this.pitch = Math.max(-1.05, Math.min(0.75, this.pitch - dy * sens));
        }
      }
    }, { passive: false });

    const endLook = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === lookTouchId) lookTouchId = null;
      }
    };
    this.listen(lookZone, 'touchend', endLook);
    this.listen(lookZone, 'touchcancel', endLook);

    // Touch buttons
    const fireBtn = document.getElementById('touch-fire-btn');
    this.listen(fireBtn, 'touchstart', (e) => { e.preventDefault(); this.firing = true; }, { passive: false });
    this.listen(fireBtn, 'touchend', () => { this.firing = false; });

    const jumpBtn = document.getElementById('touch-jump-btn');
    this.listen(jumpBtn, 'touchstart', (e) => { e.preventDefault(); this.keys.Space = true; }, { passive: false });
    this.listen(jumpBtn, 'touchend', () => { this.keys.Space = false; });

    const sprintBtn = document.getElementById('touch-sprint-btn');
    this.listen(sprintBtn, 'click', () => { this.touchSprint = !this.touchSprint; });

    const crouchBtn = document.getElementById('touch-crouch-btn');
    this.listen(crouchBtn, 'click', () => { this.touchCrouch = !this.touchCrouch; });

    const interactBtn = document.getElementById('touch-interact-btn');
    this.listen(interactBtn, 'click', () => { this.handlers.onInteract?.(); });

    const reloadBtn = document.getElementById('touch-reload-btn');
    this.listen(reloadBtn, 'click', () => { this.handlers.onReload?.(); });
  }

  getInputState() {
    const forward = (this.keys.KeyW || this.keys.ArrowUp ? 1 : 0)
      - (this.keys.KeyS || this.keys.ArrowDown ? 1 : 0)
      - this.moveVec.y;
    const strafe = (this.keys.KeyD || this.keys.ArrowRight ? 1 : 0)
      - (this.keys.KeyA || this.keys.ArrowLeft ? 1 : 0)
      + this.moveVec.x;

    return {
      forward: Math.max(-1, Math.min(1, forward)),
      strafe: Math.max(-1, Math.min(1, strafe)),
      jump: Boolean(this.keys.Space),
      sprint: Boolean(this.keys.ShiftLeft || this.keys.ShiftRight || this.touchSprint),
      crouch: Boolean(this.keys.KeyC || this.touchCrouch),
      firing: this.firing,
      aiming: this.aiming,
      yaw: this.yaw,
      pitch: this.pitch,
    };
  }

  dispose() {
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      document.exitPointerLock();
    }
    this.bound.forEach(([target, event, fn, opts]) => {
      target.removeEventListener(event, fn, opts);
    });
    this.bound = [];
  }
}

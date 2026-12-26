const LOOK_KEYS = new Set(["Tab"]);

export function isTouchPreferred() {
  return window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
}

export function createInput(canvas, touchRoot, getSettings) {
  const keys = new Set();
  const pressed = new Set();
  const mouseButtons = new Set();
  let lookX = 0;
  let lookY = 0;
  let locked = false;
  let lastTouchAt = 0;
  let stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  let lookTouch = { id: null, x: 0, y: 0 };
  const touchButtons = new Set();
  let jumpQueued = false;
  let uiTap = null;
  let uiMode = true;

  const stickEl = document.createElement("div");
  stickEl.className = "stick";
  stickEl.innerHTML = "<i></i>";
  const knob = stickEl.querySelector("i");

  const buttons = [
    ["fire", "Fire"],
    ["aim", "Aim"],
    ["reload", "Reload"],
    ["jump", "Jump"],
    ["crouch", "Crouch"],
    ["interact", "Use"],
    ["flashlight", "Light"],
    ["melee", "Melee"],
    ["pause", "Pause"],
  ];
  const buttonEls = {};
  for (const [id, label] of buttons) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `touch-btn touch-${id}`;
    el.dataset.action = id;
    el.textContent = label;
    buttonEls[id] = el;
    touchRoot.appendChild(el);
  }
  touchRoot.appendChild(stickEl);

  function settings() {
    return getSettings();
  }

  function touchEnabled() {
    const mode = settings().touch;
    if (mode === "on") return true;
    if (mode === "off") return false;
    return isTouchPreferred() || Date.now() - lastTouchAt < 8000;
  }

  function codeDown(code) {
    if (!code) return false;
    if (code === "Mouse0") return mouseButtons.has(0) || touchButtons.has("fire");
    if (code === "Mouse2") return mouseButtons.has(2) || touchButtons.has("aim");
    return keys.has(code);
  }

  function actionDown(action) {
    if (touchButtons.has(action)) return true;
    const pair = settings().binds[action] || [];
    return pair.some((code) => codeDown(code));
  }

  function consumePress(action) {
    const pair = settings().binds[action] || [];
    const hit = pair.some((code) => code && pressed.has(code));
    if (hit) {
      for (const code of pair) pressed.delete(code);
    }
    return hit;
  }

  function actionPressed(action) {
    return actionDown(action);
  }

  function onKey(e, down) {
    if (LOOK_KEYS.has(e.code)) return;
    if (down) {
      if (!keys.has(e.code)) pressed.add(e.code);
      keys.add(e.code);
    } else keys.delete(e.code);
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code) && !uiMode) {
      e.preventDefault();
    }
  }

  window.addEventListener("keydown", (e) => onKey(e, true));
  window.addEventListener("keyup", (e) => onKey(e, false));

  canvas.addEventListener("mousedown", (e) => {
    mouseButtons.add(e.button);
    if (!uiMode && !locked && e.button === 0) requestLock();
  });
  window.addEventListener("mouseup", (e) => mouseButtons.delete(e.button));
  window.addEventListener("mousemove", (e) => {
    if (!locked || uiMode) return;
    lookX += e.movementX || 0;
    lookY += e.movementY || 0;
  });
  document.addEventListener("pointerlockchange", () => {
    locked = document.pointerLockElement === canvas;
  });

  function requestLock() {
    if (uiMode || touchEnabled()) return;
    const req = canvas.requestPointerLock || canvas.webkitRequestPointerLock;
    if (req) req.call(canvas);
  }

  function exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function layoutTouch() {
    const s = settings();
    const on = touchEnabled() && !uiMode;
    touchRoot.hidden = !on;
    document.body.classList.toggle("touch-play", on);
    touchRoot.classList.toggle("left-handed", !!s.leftHanded);
    touchRoot.style.setProperty("--btn", `${Math.round(64 * s.buttonSize)}px`);
    touchRoot.style.setProperty("--fire", `${Math.round(86 * s.buttonSize)}px`);
  }

  function stickZone(x) {
    const left = !settings().leftHanded;
    return left ? x < window.innerWidth * 0.46 : x > window.innerWidth * 0.54;
  }

  function placeStick(x, y) {
    stickEl.style.left = `${x}px`;
    stickEl.style.top = `${y}px`;
    stickEl.classList.add("active");
  }

  function moveKnob() {
    const max = 46;
    knob.style.transform = `translate(${stick.x * max}px, ${stick.y * max}px)`;
  }

  function resetStick() {
    stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    stickEl.classList.remove("active");
    knob.style.transform = "translate(0, 0)";
  }

  canvas.addEventListener(
    "touchstart",
    (e) => {
      lastTouchAt = Date.now();
      if (uiMode || !touchEnabled()) return;
      for (const t of e.changedTouches) {
        if (stick.id === null && stickZone(t.clientX)) {
          stick.id = t.identifier;
          stick.ox = t.clientX;
          stick.oy = t.clientY;
          stick.x = 0;
          stick.y = 0;
          placeStick(t.clientX, t.clientY);
          e.preventDefault();
        } else if (lookTouch.id === null) {
          lookTouch.id = t.identifier;
          lookTouch.x = t.clientX;
          lookTouch.y = t.clientY;
          e.preventDefault();
        }
      }
    },
    { passive: false }
  );

  canvas.addEventListener(
    "touchmove",
    (e) => {
      if (uiMode) return;
      const lookScale = 1.35 * settings().touchLook;
      for (const t of e.changedTouches) {
        if (t.identifier === stick.id) {
          const dx = t.clientX - stick.ox;
          const dy = t.clientY - stick.oy;
          const len = Math.hypot(dx, dy) || 1;
          const mag = Math.min(1, len / 52);
          stick.x = (dx / len) * mag;
          stick.y = (dy / len) * mag;
          moveKnob();
          e.preventDefault();
        } else if (t.identifier === lookTouch.id) {
          lookX += (t.clientX - lookTouch.x) * lookScale;
          lookY += (t.clientY - lookTouch.y) * lookScale;
          lookTouch.x = t.clientX;
          lookTouch.y = t.clientY;
          e.preventDefault();
        }
      }
    },
    { passive: false }
  );

  function endCanvasTouch(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) resetStick();
      if (t.identifier === lookTouch.id) lookTouch.id = null;
    }
  }
  canvas.addEventListener("touchend", endCanvasTouch);
  canvas.addEventListener("touchcancel", endCanvasTouch);

  touchRoot.addEventListener(
    "touchstart",
    (e) => {
      lastTouchAt = Date.now();
      if (uiMode) return;
      for (const t of e.changedTouches) {
        const stack = document.elementsFromPoint(t.clientX, t.clientY);
        const uiBtn = stack.map((el) => el.closest && el.closest("#ui button")).find(Boolean);
        if (uiBtn) {
          uiTap = uiBtn;
          e.preventDefault();
          continue;
        }
        const target = stack[0];
        const btn = target && target.closest && target.closest("[data-action]");
        if (btn) {
          const action = btn.dataset.action;
          touchButtons.add(action);
          btn.classList.add("held");
          if (action === "jump") jumpQueued = true;
          e.preventDefault();
          continue;
        }
        if (stick.id === null && stickZone(t.clientX)) {
          stick.id = t.identifier;
          stick.ox = t.clientX;
          stick.oy = t.clientY;
          stick.x = 0;
          stick.y = 0;
          placeStick(t.clientX, t.clientY);
          e.preventDefault();
        } else if (lookTouch.id === null) {
          lookTouch.id = t.identifier;
          lookTouch.x = t.clientX;
          lookTouch.y = t.clientY;
          e.preventDefault();
        }
      }
    },
    { passive: false }
  );

  touchRoot.addEventListener(
    "touchmove",
    (e) => {
      if (uiMode) return;
      const lookScale = 1.35 * settings().touchLook;
      for (const t of e.changedTouches) {
        if (t.identifier === stick.id) {
          const dx = t.clientX - stick.ox;
          const dy = t.clientY - stick.oy;
          const len = Math.hypot(dx, dy) || 1;
          const mag = Math.min(1, len / 52);
          stick.x = (dx / len) * mag;
          stick.y = (dy / len) * mag;
          moveKnob();
          e.preventDefault();
        } else if (t.identifier === lookTouch.id) {
          lookX += (t.clientX - lookTouch.x) * lookScale;
          lookY += (t.clientY - lookTouch.y) * lookScale;
          lookTouch.x = t.clientX;
          lookTouch.y = t.clientY;
          e.preventDefault();
        }
      }
    },
    { passive: false }
  );

  function endTouch(e) {
    if (uiTap) {
      const button = uiTap;
      uiTap = null;
      button.click();
    }
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) resetStick();
      if (t.identifier === lookTouch.id) lookTouch.id = null;
    }
    for (const el of touchRoot.querySelectorAll(".held")) {
      const still = [...e.touches].some((t) => {
        const target = document.elementFromPoint(t.clientX, t.clientY);
        return target && target.closest && target.closest("[data-action]") === el;
      });
      if (!still) {
        el.classList.remove("held");
        touchButtons.delete(el.dataset.action);
      }
    }
  }

  touchRoot.addEventListener("touchend", endTouch);
  touchRoot.addEventListener("touchcancel", endTouch);

  // iOS can drop the held state if the finger slides off the button.
  touchRoot.addEventListener(
    "touchmove",
    (e) => {
      for (const el of touchRoot.querySelectorAll(".touch-btn")) {
        const action = el.dataset.action;
        if (!touchButtons.has(action)) continue;
        const over = [...e.touches].some((t) => {
          const target = document.elementFromPoint(t.clientX, t.clientY);
          return target && target.closest && target.closest("[data-action]") === el;
        });
        if (!over) {
          el.classList.remove("held");
          touchButtons.delete(action);
        }
      }
    },
    { passive: false }
  );

  window.addEventListener(
    "touchstart",
    () => {
      lastTouchAt = Date.now();
    },
    { passive: true }
  );

  function consumeLook() {
    const out = { x: lookX, y: lookY };
    lookX = 0;
    lookY = 0;
    return out;
  }

  function moveVector() {
    let x = 0;
    let z = 0;
    if (actionDown("left")) x -= 1;
    if (actionDown("right")) x += 1;
    if (actionDown("forward")) z -= 1;
    if (actionDown("back")) z += 1;
    if (stick.id !== null) {
      x += stick.x;
      z += stick.y;
    }
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    const sprint = actionDown("sprint") || (stick.id !== null && Math.hypot(stick.x, stick.y) > 0.92);
    return { x, z, sprint, moving: len > 0.08 };
  }

  function consumeJump() {
    const pressed = jumpQueued || actionDown("jump");
    jumpQueued = false;
    return pressed;
  }

  return {
    actionDown,
    actionPressed,
    consumePress,
    moveVector,
    consumeLook,
    consumeJump,
    requestLock,
    exitLock,
    layoutTouch,
    touchEnabled,
    setUiMode(value) {
      uiMode = value;
      if (value) {
        exitLock();
        resetStick();
        lookTouch.id = null;
        touchButtons.clear();
        mouseButtons.clear();
      }
      layoutTouch();
    },
    isLocked: () => locked,
    clearKeys() {
      keys.clear();
    },
  };
}

export function prettyCode(code) {
  if (!code) return "—";
  const map = {
    Mouse0: "LMB",
    Mouse2: "RMB",
    Space: "Space",
    ShiftLeft: "Shift",
    ShiftRight: "R Shift",
    ControlLeft: "Ctrl",
    ControlRight: "R Ctrl",
    Escape: "Esc",
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
  };
  if (map[code]) return map[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  return code;
}

(() => {
  "use strict";

  const statusDot = document.getElementById("status-dot");
  const statusText = document.getElementById("status-text");
  const btnStatusConnect = document.getElementById("btn-status-connect");
  const btnReconnect = document.getElementById("btn-reconnect");
  const touchpad = document.getElementById("touchpad");
  const gestureBadge = document.getElementById("gesture-badge");
  const btnKbToggle = document.getElementById("btn-kb-toggle");
  const hiddenKbInput = document.getElementById("hidden-kb-input");
  const kbDirectInput = document.getElementById("kb-direct-input");
  const btnSendText = document.getElementById("btn-send-text");
  const btnLeft = document.getElementById("btn-left");
  const btnMiddle = document.getElementById("btn-middle");
  const btnRight = document.getElementById("btn-right");

  // Settings elements
  const rngSensitivity = document.getElementById("rng-sensitivity");
  const lblSensitivity = document.getElementById("lbl-sensitivity");
  const rngScrollSpeed = document.getElementById("rng-scroll-speed");
  const lblScrollSpeed = document.getElementById("lbl-scroll-speed");
  const chkNaturalScroll = document.getElementById("chk-natural-scroll");
  const chkHaptics = document.getElementById("chk-haptics");
  const chkDarkTheme = document.getElementById("chk-dark-theme");
  const btnOpenPairModal = document.getElementById("btn-open-pair-modal");
  const btnHardReset = document.getElementById("btn-hard-reset");

  // Modal elements
  const pairModal = document.getElementById("pair-modal");
  const pairForm = document.getElementById("pair-form");
  const pinInput = document.getElementById("pin-input");
  const pairError = document.getElementById("pair-error");
  const qrUrlInput = document.getElementById("qr-url-input");
  const btnApplyUrl = document.getElementById("btn-apply-url");
  const btnRetryNow = document.getElementById("btn-retry-now");
  const btnCloseModal = document.getElementById("btn-close-modal");

  // --- Persistent Auth & Settings in localStorage ---
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get("token")) {
    localStorage.setItem("aircontrol_token", urlParams.get("token"));
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  let token = localStorage.getItem("aircontrol_token") || "";
  let deviceToken = localStorage.getItem("aircontrol_device_token") || "";

  const settings = {
    sensitivity: parseFloat(localStorage.getItem("aircontrol_sensitivity") || "1.65"),
    scrollSpeed: parseFloat(localStorage.getItem("aircontrol_scroll_speed") || "1.0"),
    naturalScroll: localStorage.getItem("aircontrol_natural_scroll") !== "false",
    haptics: localStorage.getItem("aircontrol_haptics") !== "false",
    darkTheme: localStorage.getItem("aircontrol_dark_theme") !== "false",
  };

  function applySettingsUI() {
    rngSensitivity.value = String(settings.sensitivity);
    lblSensitivity.textContent = `${settings.sensitivity.toFixed(2)}x`;
    rngScrollSpeed.value = String(settings.scrollSpeed);
    lblScrollSpeed.textContent = `${settings.scrollSpeed.toFixed(1)}x`;
    chkNaturalScroll.checked = settings.naturalScroll;
    chkHaptics.checked = settings.haptics;
    chkDarkTheme.checked = settings.darkTheme;
    document.body.classList.toggle("light-theme", !settings.darkTheme);
  }
  applySettingsUI();

  rngSensitivity.addEventListener("input", () => {
    settings.sensitivity = parseFloat(rngSensitivity.value);
    localStorage.setItem("aircontrol_sensitivity", String(settings.sensitivity));
    lblSensitivity.textContent = `${settings.sensitivity.toFixed(2)}x`;
  });

  rngScrollSpeed.addEventListener("input", () => {
    settings.scrollSpeed = parseFloat(rngScrollSpeed.value);
    localStorage.setItem("aircontrol_scroll_speed", String(settings.scrollSpeed));
    lblScrollSpeed.textContent = `${settings.scrollSpeed.toFixed(1)}x`;
  });

  chkNaturalScroll.addEventListener("change", () => {
    settings.naturalScroll = chkNaturalScroll.checked;
    localStorage.setItem("aircontrol_natural_scroll", String(settings.naturalScroll));
  });

  chkHaptics.addEventListener("change", () => {
    settings.haptics = chkHaptics.checked;
    localStorage.setItem("aircontrol_haptics", String(settings.haptics));
    if (settings.haptics) haptic(15);
  });

  chkDarkTheme.addEventListener("change", () => {
    settings.darkTheme = chkDarkTheme.checked;
    localStorage.setItem("aircontrol_dark_theme", String(settings.darkTheme));
    document.body.classList.toggle("light-theme", !settings.darkTheme);
  });

  function haptic(ms = 10) {
    if (settings.haptics && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (_) {}
    }
  }

  // --- Tabs ---
  const tabBtns = document.querySelectorAll(".tab-btn");
  const viewPanels = document.querySelectorAll(".view-panel");
  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-tab");
      tabBtns.forEach((b) => b.classList.toggle("active", b === btn));
      viewPanels.forEach((p) => p.classList.toggle("active", p.id === targetId));
      haptic(8);
    });
  });

  // --- Pairing / PIN / Reset Modal ---
  function openPairModal(message) {
    pairError.classList.add("hidden");
    if (message) {
      pairError.textContent = message;
      pairError.classList.remove("hidden");
    }
    pairModal.classList.remove("hidden");
    setTimeout(() => pinInput.focus(), 50);
  }

  function closePairModal() {
    pairModal.classList.add("hidden");
    pinInput.blur();
  }

  btnStatusConnect.addEventListener("click", () => openPairModal());
  btnReconnect.addEventListener("click", () => {
    haptic(10);
    if (ws && ws.readyState === WebSocket.OPEN) {
      openPairModal();
    } else {
      forceReconnect();
      openPairModal();
    }
  });
  btnOpenPairModal.addEventListener("click", () => openPairModal());
  btnCloseModal.addEventListener("click", closePairModal);

  btnRetryNow.addEventListener("click", () => {
    closePairModal();
    forceReconnect();
  });

  btnHardReset.addEventListener("click", () => {
    localStorage.removeItem("aircontrol_token");
    localStorage.removeItem("aircontrol_device_token");
    token = "";
    deviceToken = "";
    if (ws) ws.close();
    openPairModal("Saved pairing cleared. Enter the 4-digit PIN from your PC terminal.");
  });

  pairForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pin = pinInput.value.trim();
    if (pin.length !== 4) {
      pairError.textContent = "Please enter the 4-digit PIN shown in your PC terminal.";
      pairError.classList.remove("hidden");
      return;
    }
    try {
      const res = await fetch("/api/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin, token }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        pairError.textContent = data.error || "PIN rejected.";
        pairError.classList.remove("hidden");
        return;
      }
      token = data.token;
      deviceToken = data.device_token;
      localStorage.setItem("aircontrol_token", token);
      localStorage.setItem("aircontrol_device_token", deviceToken);
      pinInput.value = "";
      closePairModal();
      haptic(20);
      forceReconnect();
    } catch (_) {
      pairError.textContent = "Could not reach PC server. Check Wi-Fi.";
      pairError.classList.remove("hidden");
    }
  });

  btnApplyUrl.addEventListener("click", () => {
    const raw = qrUrlInput.value.trim();
    if (!raw) return;
    try {
      const parsed = new URL(raw, window.location.origin);
      const extracted = parsed.searchParams.get("token") || raw;
      token = extracted;
      localStorage.setItem("aircontrol_token", token);
      qrUrlInput.value = "";
      pairError.textContent = "Token updated. Enter the 4-digit PIN above if this is a new device.";
      pairError.classList.remove("hidden");
      forceReconnect();
    } catch (_) {
      token = raw;
      localStorage.setItem("aircontrol_token", token);
      qrUrlInput.value = "";
      forceReconnect();
    }
  });

  // --- WebSocket with Heartbeat & Auto-Reconnect ---
  let ws = null;
  let reconnectTimer = null;
  let heartbeatTimer = null;
  let reconnectDelay = 500;

  function setStatus(state, text) {
    statusDot.className = `status-dot ${state}`;
    statusText.textContent = text;
  }

  function stopHeartbeat() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function startHeartbeat() {
    stopHeartbeat();
    heartbeatTimer = setInterval(() => {
      send({ t: "p" });
    }, 15000);
  }

  function forceReconnect() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    reconnectDelay = 400;
    if (ws) {
      try { ws.onclose = null; ws.close(); } catch (_) {}
      ws = null;
    }
    connect();
  }

  function connect() {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    setStatus("connecting", "Connecting…");
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const params = new URLSearchParams({
      token: token || "",
      device: deviceToken || "",
    });
    const wsUrl = `${proto}//${window.location.host}/ws?${params.toString()}`;
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      reconnectDelay = 500;
      setStatus("connected", "Connected");
      startHeartbeat();
    };

    ws.onclose = (ev) => {
      stopHeartbeat();
      ws = null;
      if (ev.code === 4401 || ev.code === 4403) {
        setStatus("disconnected", "Tap to enter PIN");
        openPairModal("Enter the 4-digit PIN shown in your PC terminal to connect.");
        return;
      }
      setStatus("disconnected", "Reconnecting…");
      scheduleReconnect();
    };

    ws.onerror = () => {
      if (ws) ws.close();
    };
  }

  function scheduleReconnect() {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      reconnectDelay = Math.min(reconnectDelay * 1.5, 3500);
      connect();
    }, reconnectDelay);
  }

  function send(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      connect();
    }
  });

  // --- Low-Latency Unthrottled Touchpad Pipeline ---
  const BASE_SCROLL_SENSITIVITY = 0.065;
  const MIN_SEND_INTERVAL_MS = 4;
  const TAP_MAX_MS = 210;
  const TAP_MAX_DIST = 10;
  const HOLD_DRAG_MS = 320;
  const DOUBLE_TAP_DRAG_MS = 280;
  const PINCH_THRESHOLD_PX = 28;

  let pendingDx = 0;
  let pendingDy = 0;
  let pendingScrollX = 0;
  let pendingScrollY = 0;
  let lastSendTime = 0;
  let flushTimer = null;
  let smoothVelocity = 0;

  function flushNow() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    lastSendTime = performance.now();

    if (pendingDx !== 0 || pendingDy !== 0) {
      send({
        t: "m",
        dx: Math.round(pendingDx * 100) / 100,
        dy: Math.round(pendingDy * 100) / 100,
      });
      pendingDx = 0;
      pendingDy = 0;
    }
    if (pendingScrollX !== 0 || pendingScrollY !== 0) {
      send({
        t: "s",
        dx: Math.round(pendingScrollX * 100) / 100,
        dy: Math.round(pendingScrollY * 100) / 100,
      });
      pendingScrollX = 0;
      pendingScrollY = 0;
    }
  }

  function scheduleFlush() {
    const now = performance.now();
    const elapsed = now - lastSendTime;
    if (elapsed >= MIN_SEND_INTERVAL_MS) {
      flushNow();
    } else if (!flushTimer) {
      flushTimer = setTimeout(flushNow, MIN_SEND_INTERVAL_MS - elapsed);
    }
  }

  function queueMove(dx, dy) {
    pendingDx += dx;
    pendingDy += dy;
    scheduleFlush();
  }

  function queueScroll(dx, dy) {
    pendingScrollX += dx;
    pendingScrollY += dy;
    scheduleFlush();
  }

  // --- Multi-touch Gesture State Machine ---
  let mode = "none";
  let maxFingersInGesture = 0;
  let gestureStartTime = 0;

  let primaryId = null;
  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let lastY = 0;
  let lastMoveTime = 0;
  let maxDist1 = 0;
  let holdTimer = null;
  let lastSingleTapTime = 0;
  let isDoubleTapCandidate = false;

  let lastMidX = 0;
  let lastMidY = 0;
  let startMidX = 0;
  let startMidY = 0;
  let maxDist2 = 0;
  let lastSpread = 0;
  let pinchAccum = 0;
  let twoFingerGestureLocked = null;

  function setBadge(text) {
    if (!text) {
      gestureBadge.classList.add("hidden");
    } else {
      gestureBadge.textContent = text;
      gestureBadge.classList.remove("hidden");
    }
  }

  function clearHoldTimer() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
  }

  function startDrag() {
    if (mode === "drag") return;
    mode = "drag";
    touchpad.classList.add("dragging");
    setBadge("Click-Dragging");
    haptic(25);
    send({ t: "md", b: "left" });
  }

  function stopDrag() {
    if (mode === "drag") {
      send({ t: "mu", b: "left" });
    }
    touchpad.classList.remove("dragging");
    setBadge("");
  }

  function getTwoFingerMetrics(touches) {
    const t0 = touches[0];
    const t1 = touches[1];
    const midX = (t0.clientX + t1.clientX) / 2;
    const midY = (t0.clientY + t1.clientY) / 2;
    const spread = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
    return { midX, midY, spread };
  }

  touchpad.addEventListener("touchstart", (e) => {
    e.preventDefault();
    const now = performance.now();
    touchpad.classList.add("active");
    maxFingersInGesture = Math.max(maxFingersInGesture, e.touches.length);

    if (e.touches.length === 1) {
      const t = e.touches[0];
      primaryId = t.identifier;
      startX = lastX = t.clientX;
      startY = lastY = t.clientY;
      gestureStartTime = lastMoveTime = now;
      maxDist1 = 0;
      smoothVelocity = 0;
      mode = "one";

      isDoubleTapCandidate = (now - lastSingleTapTime) < DOUBLE_TAP_DRAG_MS;

      clearHoldTimer();
      holdTimer = setTimeout(() => {
        if (mode === "one" && maxDist1 < TAP_MAX_DIST && maxFingersInGesture === 1) {
          startDrag();
        }
      }, HOLD_DRAG_MS);
    } else if (e.touches.length === 2) {
      clearHoldTimer();
      if (mode === "drag") {
        stopDrag();
      }
      mode = "two";
      twoFingerGestureLocked = null;
      pinchAccum = 0;

      const { midX, midY, spread } = getTwoFingerMetrics(e.touches);
      startMidX = lastMidX = midX;
      startMidY = lastMidY = midY;
      lastSpread = spread;
      maxDist2 = 0;
      if (maxFingersInGesture === 2) {
        gestureStartTime = now;
      }
    }
  }, { passive: false });

  touchpad.addEventListener("touchmove", (e) => {
    e.preventDefault();
    const now = performance.now();

    if ((mode === "one" || mode === "drag") && e.touches.length === 1) {
      const t = e.touches[0];
      if (t.identifier !== primaryId) return;

      const dt = Math.max(1, Math.min(50, now - lastMoveTime));
      const rawDx = t.clientX - lastX;
      const rawDy = t.clientY - lastY;
      lastX = t.clientX;
      lastY = t.clientY;
      lastMoveTime = now;

      const distFromStart = Math.hypot(t.clientX - startX, t.clientY - startY);
      if (distFromStart > maxDist1) maxDist1 = distFromStart;

      if (mode === "one" && maxDist1 >= TAP_MAX_DIST) {
        clearHoldTimer();
        if (isDoubleTapCandidate) {
          isDoubleTapCandidate = false;
          lastSingleTapTime = 0;
          startDrag();
        }
      }

      const instVelocity = Math.hypot(rawDx, rawDy) / dt;
      smoothVelocity = smoothVelocity * 0.65 + instVelocity * 0.35;
      const accel = 1.0 + Math.min(smoothVelocity * 0.58, 1.85);
      const mult = settings.sensitivity * accel;

      queueMove(rawDx * mult, rawDy * mult);
    } else if (mode === "two" && e.touches.length >= 2) {
      const { midX, midY, spread } = getTwoFingerMetrics(e.touches);
      const dMidX = midX - lastMidX;
      const dMidY = midY - lastMidY;
      const dSpread = spread - lastSpread;

      lastMidX = midX;
      lastMidY = midY;
      lastSpread = spread;

      const midMoveDist = Math.hypot(midX - startMidX, midY - startMidY);
      const spreadDeltaFromStart = Math.abs(pinchAccum + dSpread);
      maxDist2 = Math.max(maxDist2, midMoveDist, spreadDeltaFromStart);
      pinchAccum += dSpread;

      if (!twoFingerGestureLocked) {
        if (Math.abs(pinchAccum) > PINCH_THRESHOLD_PX && Math.abs(pinchAccum) > midMoveDist * 1.3) {
          twoFingerGestureLocked = "pinch";
          setBadge("Zooming");
        } else if (midMoveDist > TAP_MAX_DIST) {
          twoFingerGestureLocked = "scroll";
          setBadge("Scrolling");
        }
      }

      if (twoFingerGestureLocked === "pinch") {
        if (Math.abs(pinchAccum) >= PINCH_THRESHOLD_PX) {
          const steps = Math.trunc(pinchAccum / PINCH_THRESHOLD_PX);
          pinchAccum -= steps * PINCH_THRESHOLD_PX;
          send({ t: "z", dy: steps });
          haptic(8);
        }
      } else if (twoFingerGestureLocked === "scroll" || midMoveDist > 3) {
        const dir = settings.naturalScroll ? 1 : -1;
        const scrollMult = BASE_SCROLL_SENSITIVITY * settings.scrollSpeed;
        let sx = dMidX * scrollMult * -dir;
        let sy = dMidY * scrollMult * dir;
        if (Math.abs(sy) > Math.abs(sx) * 1.5) {
          sx = 0;
        } else if (Math.abs(sx) > Math.abs(sy) * 1.5) {
          sy = 0;
        }
        queueScroll(sx, sy);
      }
    }
  }, { passive: false });

  function handleTouchEnd(e) {
    e.preventDefault();
    clearHoldTimer();
    flushNow();
    const now = performance.now();

    if (e.touches.length === 1 && mode === "two") {
      const rem = e.touches[0];
      primaryId = rem.identifier;
      lastX = rem.clientX;
      lastY = rem.clientY;
      lastMoveTime = now;
      setBadge("");
      return;
    }

    if (e.touches.length === 0) {
      touchpad.classList.remove("active");
      const elapsed = now - gestureStartTime;

      if (mode === "drag") {
        stopDrag();
      } else if (maxFingersInGesture === 1 && elapsed < TAP_MAX_MS && maxDist1 < TAP_MAX_DIST) {
        haptic(8);
        send({ t: "c", b: "left" });
        lastSingleTapTime = now;
      } else if (maxFingersInGesture === 2 && elapsed < TAP_MAX_MS + 40 && maxDist2 < TAP_MAX_DIST + 6) {
        haptic(15);
        send({ t: "c", b: "right" });
      }

      setBadge("");
      mode = "none";
      maxFingersInGesture = 0;
      primaryId = null;
      twoFingerGestureLocked = null;
    }
  }

  touchpad.addEventListener("touchend", handleTouchEnd, { passive: false });
  touchpad.addEventListener("touchcancel", handleTouchEnd, { passive: false });

  // --- Mouse Buttons ---
  let leftBtnHeld = false;
  btnLeft.addEventListener("touchstart", (e) => {
    e.preventDefault();
    leftBtnHeld = true;
    btnLeft.classList.add("held");
    haptic(10);
    send({ t: "md", b: "left" });
  }, { passive: false });

  function releaseLeftBtn(e) {
    if (e) e.preventDefault();
    if (!leftBtnHeld) return;
    leftBtnHeld = false;
    btnLeft.classList.remove("held");
    send({ t: "mu", b: "left" });
  }
  btnLeft.addEventListener("touchend", releaseLeftBtn, { passive: false });
  btnLeft.addEventListener("touchcancel", releaseLeftBtn, { passive: false });

  btnMiddle.addEventListener("touchstart", (e) => {
    e.preventDefault();
    haptic(10);
    send({ t: "c", b: "middle" });
  }, { passive: false });

  btnRight.addEventListener("touchstart", (e) => {
    e.preventDefault();
    haptic(12);
    send({ t: "c", b: "right" });
  }, { passive: false });

  btnMiddle.addEventListener("click", () => send({ t: "c", b: "middle" }));
  btnRight.addEventListener("click", () => send({ t: "c", b: "right" }));

  // --- Sticky Modifiers, Special Keys, Media Keys, and Mobile Native Keyboard ---
  const activeModifiers = new Set();
  const modBtns = document.querySelectorAll(".mod-btn");

  function syncModifierUI() {
    modBtns.forEach((btn) => {
      const mod = btn.getAttribute("data-mod");
      btn.classList.toggle("active", activeModifiers.has(mod));
    });
  }

  function consumeModifiers() {
    const mods = Array.from(activeModifiers);
    if (mods.length > 0) {
      activeModifiers.clear();
      syncModifierUI();
    }
    return mods;
  }

  modBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const mod = btn.getAttribute("data-mod");
      if (activeModifiers.has(mod)) {
        activeModifiers.delete(mod);
      } else {
        activeModifiers.add(mod);
      }
      syncModifierUI();
      haptic(10);
    });
  });

  document.querySelectorAll("[data-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-key");
      const mods = consumeModifiers();
      haptic(10);
      send({ t: "key", k: key, m: mods });
    });
  });

  document.querySelectorAll("[data-combo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const combo = btn.getAttribute("data-combo") || "";
      const parts = combo.split("+");
      const key = parts.pop();
      haptic(12);
      activeModifiers.clear();
      syncModifierUI();
      send({ t: "key", k: key, m: parts });
    });
  });

  const SENTINEL = " ";
  let kbOpen = false;

  function resetSentinel(inputEl) {
    inputEl.value = SENTINEL;
    try {
      inputEl.setSelectionRange(1, 1);
    } catch (_) {}
  }

  function forwardTypedString(str) {
    if (!str) return;
    const mods = consumeModifiers();
    if (mods.length > 0 && str.length === 1) {
      send({ t: "key", k: str.toLowerCase(), m: mods });
    } else {
      send({ t: "k", v: str });
    }
  }

  btnKbToggle.addEventListener("click", () => {
    haptic(10);
    if (kbOpen && document.activeElement === hiddenKbInput) {
      hiddenKbInput.blur();
    } else {
      resetSentinel(hiddenKbInput);
      hiddenKbInput.focus();
    }
  });

  hiddenKbInput.addEventListener("focus", () => {
    kbOpen = true;
    btnKbToggle.classList.add("active");
    resetSentinel(hiddenKbInput);
  });

  hiddenKbInput.addEventListener("blur", () => {
    kbOpen = false;
    btnKbToggle.classList.remove("active");
  });

  hiddenKbInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      send({ t: "key", k: "enter", m: consumeModifiers() });
      resetSentinel(hiddenKbInput);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      send({ t: "key", k: "backspace", m: consumeModifiers() });
      resetSentinel(hiddenKbInput);
    } else if (e.key === "Escape") {
      e.preventDefault();
      send({ t: "key", k: "esc", m: consumeModifiers() });
    } else if (e.key === "Tab") {
      e.preventDefault();
      send({ t: "key", k: "tab", m: consumeModifiers() });
    }
  });

  hiddenKbInput.addEventListener("input", () => {
    const val = hiddenKbInput.value;
    if (val.length === 0) {
      send({ t: "key", k: "backspace", m: consumeModifiers() });
    } else if (val.startsWith(SENTINEL)) {
      const added = val.slice(SENTINEL.length);
      if (added) forwardTypedString(added);
    } else {
      forwardTypedString(val);
    }
    resetSentinel(hiddenKbInput);
  });

  function sendDirectComposerText() {
    const text = kbDirectInput.value;
    if (text) {
      send({ t: "k", v: text });
      kbDirectInput.value = "";
      haptic(12);
    }
  }

  btnSendText.addEventListener("click", sendDirectComposerText);
  kbDirectInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (kbDirectInput.value) {
        sendDirectComposerText();
      } else {
        send({ t: "key", k: "enter", m: consumeModifiers() });
      }
    } else if (e.key === "Backspace" && kbDirectInput.value === "") {
      e.preventDefault();
      send({ t: "key", k: "backspace", m: consumeModifiers() });
    }
  });

  document.addEventListener("gesturestart", (e) => e.preventDefault(), { passive: false });
  document.addEventListener("contextmenu", (e) => e.preventDefault());

  connect();
})();

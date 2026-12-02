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
  const touchIndicator = document.getElementById("touch-indicator");
  const rngSensitivity = document.getElementById("rng-sensitivity");
  const lblSensitivity = document.getElementById("lbl-sensitivity");
  const rngScrollSpeed = document.getElementById("rng-scroll-speed");
  const lblScrollSpeed = document.getElementById("lbl-scroll-speed");
  const chkNaturalScroll = document.getElementById("chk-natural-scroll");
  const chkScrollMomentum = document.getElementById("chk-scroll-momentum");
  const chkSmoothFilter = document.getElementById("chk-smooth-filter");
  const profileButtons = document.querySelectorAll("#profile-selector .segment-btn");
  const lblProfileDesc = document.getElementById("lbl-profile-desc");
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
    profile: localStorage.getItem("aircontrol_profile") || "smooth",
    smoothFilter: localStorage.getItem("aircontrol_smooth_filter") !== "false",
    scrollSpeed: parseFloat(localStorage.getItem("aircontrol_scroll_speed") || "1.0"),
    naturalScroll: localStorage.getItem("aircontrol_natural_scroll") !== "false",
    scrollMomentum: localStorage.getItem("aircontrol_scroll_momentum") !== "false",
    haptics: localStorage.getItem("aircontrol_haptics") !== "false",
    darkTheme: localStorage.getItem("aircontrol_dark_theme") !== "false",
  };

  function updateProfileUI() {
    profileButtons.forEach((btn) => {
      const p = btn.getAttribute("data-profile");
      btn.classList.toggle("active", p === settings.profile);
    });
    if (lblProfileDesc) {
      if (settings.profile === "precise") {
        lblProfileDesc.textContent = "Linear tracking. A slow finger stays exact.";
      } else if (settings.profile === "fast") {
        lblProfileDesc.textContent = "High acceleration for a wide desktop.";
      } else {
        lblProfileDesc.textContent = "A slow finger stays precise. A quick swipe crosses the screen.";
      }
    }
  }

  function applySettingsUI() {
    rngSensitivity.value = String(settings.sensitivity);
    lblSensitivity.textContent = `${settings.sensitivity.toFixed(2)}x`;
    rngScrollSpeed.value = String(settings.scrollSpeed);
    lblScrollSpeed.textContent = `${settings.scrollSpeed.toFixed(1)}x`;
    if (chkNaturalScroll) chkNaturalScroll.checked = settings.naturalScroll;
    if (chkScrollMomentum) chkScrollMomentum.checked = settings.scrollMomentum;
    if (chkSmoothFilter) chkSmoothFilter.checked = settings.smoothFilter;
    if (chkHaptics) chkHaptics.checked = settings.haptics;
    if (chkDarkTheme) chkDarkTheme.checked = settings.darkTheme;
    updateProfileUI();
    document.body.classList.toggle("light-theme", !settings.darkTheme);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute("content", settings.darkTheme ? "#090b10" : "#d7dde8");
  }
  applySettingsUI();

  profileButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      settings.profile = btn.getAttribute("data-profile") || "smooth";
      localStorage.setItem("aircontrol_profile", settings.profile);
      updateProfileUI();
      haptic(10);
    });
  });

  if (chkSmoothFilter) {
    chkSmoothFilter.addEventListener("change", () => {
      settings.smoothFilter = chkSmoothFilter.checked;
      localStorage.setItem("aircontrol_smooth_filter", String(settings.smoothFilter));
    });
  }

  if (chkScrollMomentum) {
    chkScrollMomentum.addEventListener("change", () => {
      settings.scrollMomentum = chkScrollMomentum.checked;
      localStorage.setItem("aircontrol_scroll_momentum", String(settings.scrollMomentum));
    });
  }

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
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute("content", settings.darkTheme ? "#090b10" : "#d7dde8");
  });

  function haptic(ms = 10) {
    if (settings.haptics && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (_) {}
    }
  }

  // --- Sheets (keys and settings sit over the pad) ---
  const sheetKeys = document.getElementById("sheet-keys");
  const sheetSettings = document.getElementById("sheet-settings");
  const sheetBackdrop = document.getElementById("sheet-backdrop");
  const btnOpenKeys = document.getElementById("btn-open-keys");
  const btnOpenSettings = document.getElementById("btn-open-settings");
  const btnCloseKeys = document.getElementById("btn-close-keys");
  const btnCloseSettings = document.getElementById("btn-close-settings");
  const touchpadHint = document.getElementById("touchpad-hint");

  if (localStorage.getItem("aircontrol_hint_seen") === "1" && touchpadHint) {
    touchpadHint.classList.add("is-gone");
  }

  function dismissHint() {
    if (!touchpadHint || touchpadHint.classList.contains("is-gone")) return;
    touchpadHint.classList.add("is-gone");
    localStorage.setItem("aircontrol_hint_seen", "1");
  }

  function setSheet(name) {
    const keysOpen = name === "keys";
    const settingsOpen = name === "settings";
    sheetKeys.hidden = !keysOpen;
    sheetSettings.hidden = !settingsOpen;
    sheetBackdrop.hidden = !keysOpen && !settingsOpen;
    btnOpenKeys.setAttribute("aria-expanded", keysOpen ? "true" : "false");
    btnOpenSettings.setAttribute("aria-expanded", settingsOpen ? "true" : "false");
  }

  btnOpenKeys.addEventListener("click", () => {
    haptic(8);
    setSheet(sheetKeys.hidden ? "keys" : null);
  });
  btnOpenSettings.addEventListener("click", () => {
    haptic(8);
    setSheet(sheetSettings.hidden ? "settings" : null);
  });
  btnCloseKeys.addEventListener("click", () => setSheet(null));
  btnCloseSettings.addEventListener("click", () => setSheet(null));
  sheetBackdrop.addEventListener("click", () => setSheet(null));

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

  btnStatusConnect.addEventListener("click", () => {
    if (!(ws && ws.readyState === WebSocket.OPEN)) {
      forceReconnect();
    }
    openPairModal();
  });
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
    openPairModal("Saved pairing cleared. Enter the 4-digit PIN from the AirControl window.");
  });

  pairForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pin = pinInput.value.trim();
    if (pin.length !== 4) {
      pairError.textContent = "Please enter the 4-digit PIN shown in the AirControl window.";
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
    btnStatusConnect.dataset.state = state;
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
        openPairModal("Enter the 4-digit PIN shown in the AirControl window to connect.");
        return;
      }
      setStatus("connecting", "Reconnecting…");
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

  // --- Ultra-Low-Latency, High-Smoothness Touchpad Pipeline ---
  const BASE_SCROLL_SENSITIVITY = 0.075;
  const TAP_MAX_MS = 210;
  const TAP_MAX_DIST = 9;
  const HOLD_DRAG_MS = 550;
  const DOUBLE_TAP_DRAG_MS = 270;
  const PINCH_THRESHOLD_PX = 26;

  let pendingDx = 0;
  let pendingDy = 0;
  let pendingScrollX = 0;
  let pendingScrollY = 0;
  let rafPending = false;

  // Smoothing & Ballistics State
  let smoothVel = 0;
  let filteredDx = 0;
  let filteredDy = 0;
  let lastEventTime = 0;

  // Kinetic Scrolling State
  let kineticRaf = null;
  let kineticVx = 0;
  let kineticVy = 0;
  let recentScrollVx = 0;
  let recentScrollVy = 0;
  let lastScrollSampleTime = 0;

  function stopKinetic() {
    if (kineticRaf) {
      cancelAnimationFrame(kineticRaf);
      kineticRaf = null;
    }
    kineticVx = 0;
    kineticVy = 0;
    recentScrollVx = 0;
    recentScrollVy = 0;
  }

  function startKineticScroll(vx, vy) {
    if (!settings.scrollMomentum) return;
    stopKinetic();
    kineticVx = vx;
    kineticVy = vy;

    function step() {
      kineticVx *= 0.90;
      kineticVy *= 0.90;
      if (Math.hypot(kineticVx, kineticVy) < 0.04) {
        stopKinetic();
        return;
      }
      sendScrollDelta(kineticVx, kineticVy);
      kineticRaf = requestAnimationFrame(step);
    }
    kineticRaf = requestAnimationFrame(step);
  }

  function flushMoveNow() {
    if (pendingDx === 0 && pendingDy === 0) return;
    const sendX = Math.round(pendingDx * 100) / 100;
    const sendY = Math.round(pendingDy * 100) / 100;
    pendingDx = 0;
    pendingDy = 0;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(`m ${sendX} ${sendY}`);
    }
  }

  function flushScrollNow() {
    if (pendingScrollX === 0 && pendingScrollY === 0) return;
    const sendX = Math.round(pendingScrollX * 100) / 100;
    const sendY = Math.round(pendingScrollY * 100) / 100;
    pendingScrollX = 0;
    pendingScrollY = 0;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(`s ${sendX} ${sendY}`);
    }
  }

  function flushAllNow() {
    flushMoveNow();
    flushScrollNow();
  }

  function sendMoveDelta(dx, dy) {
    pendingDx += dx;
    pendingDy += dy;

    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    // Zero-latency instant send when socket buffer has capacity
    if (ws.bufferedAmount === 0) {
      flushMoveNow();
    } else if (!rafPending) {
      // Coalesce backpressure if Wi-Fi temporarily lags
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        flushMoveNow();
        flushScrollNow();
      });
    }
  }

  function sendScrollDelta(sx, sy) {
    pendingScrollX += sx;
    pendingScrollY += sy;

    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    if (ws.bufferedAmount === 0) {
      flushScrollNow();
    } else if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        flushMoveNow();
        flushScrollNow();
      });
    }
  }

  function computeGain(v, profile) {
    // v: smoothed velocity in px/ms
    if (profile === "precise") {
      if (v <= 0.15) return 1.0;
      return 1.0 + Math.min(0.85, (v - 0.15) * 0.7);
    }
    if (profile === "fast") {
      if (v <= 0.1) return 1.05;
      const dv = v - 0.1;
      return 1.05 + Math.min(3.45, dv * 1.4 + Math.pow(dv, 1.5) * 0.5);
    }
    // "smooth" (default: progressive power curve)
    if (v <= 0.12) return 1.0;
    const dv = v - 0.12;
    return 1.0 + Math.min(2.6, dv * 1.15 + Math.pow(dv, 1.4) * 0.42);
  }

  function updateTouchIndicator(x, y, active) {
    if (!touchIndicator) return;
    if (active) {
      const rect = touchpad.getBoundingClientRect();
      const relX = x - rect.left;
      const relY = y - rect.top;
      touchIndicator.style.transform = `translate3d(${relX}px, ${relY}px, 0)`;
      touchIndicator.classList.add("active");
    } else {
      touchIndicator.classList.remove("active");
    }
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
    stopKinetic();
    const now = performance.now();
    const eventTime = e.timeStamp || now;
    dismissHint();
    touchpad.classList.add("active");
    maxFingersInGesture = Math.max(maxFingersInGesture, e.touches.length);

    if (e.touches.length === 1) {
      const t = e.touches[0];
      primaryId = t.identifier;
      startX = lastX = t.clientX;
      startY = lastY = t.clientY;
      gestureStartTime = now;
      lastEventTime = eventTime;
      maxDist1 = 0;
      smoothVel = 0;
      filteredDx = 0;
      filteredDy = 0;
      mode = "one";

      updateTouchIndicator(t.clientX, t.clientY, true);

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
      updateTouchIndicator(0, 0, false);

      const { midX, midY, spread } = getTwoFingerMetrics(e.touches);
      startMidX = lastMidX = midX;
      startMidY = lastMidY = midY;
      lastSpread = spread;
      maxDist2 = 0;
      lastScrollSampleTime = eventTime;
      recentScrollVx = 0;
      recentScrollVy = 0;
      if (maxFingersInGesture === 2) {
        gestureStartTime = now;
      }
    }
  }, { passive: false });

  touchpad.addEventListener("touchmove", (e) => {
    e.preventDefault();
    const now = performance.now();
    const eventTime = e.timeStamp || now;

    if ((mode === "one" || mode === "drag") && e.touches.length === 1) {
      const t = e.touches[0];
      if (t.identifier !== primaryId) return;

      updateTouchIndicator(t.clientX, t.clientY, true);

      let dt = lastEventTime ? eventTime - lastEventTime : 16.6;
      if (dt <= 0 || dt > 60) dt = 16.6;
      lastEventTime = eventTime;

      const rawDx = t.clientX - lastX;
      const rawDy = t.clientY - lastY;
      lastX = t.clientX;
      lastY = t.clientY;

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

      // Micro-deadzone for subpixel capacitive noise when stationary
      const dist = Math.hypot(rawDx, rawDy);
      if (dist < 0.12 && smoothVel < 0.05) {
        return;
      }

      // Adaptive speed calculation with jitter-resistant EMA
      const instVel = dist / dt;
      const alpha = Math.min(0.65, 0.20 + instVel * 0.25);
      smoothVel = smoothVel * (1 - alpha) + instVel * alpha;

      const gain = computeGain(smoothVel, settings.profile);
      const mult = settings.sensitivity * gain;

      let targetDx = rawDx * mult;
      let targetDy = rawDy * mult;

      // 1-Euro style adaptive smoothing
      if (settings.smoothFilter) {
        // High speed -> filterWeight 1.0 (zero latency bypass)
        // Low speed -> filterWeight 0.52 (silky precision)
        const filterWeight = Math.min(1.0, 0.52 + smoothVel * 1.6);
        filteredDx = filteredDx * (1 - filterWeight) + targetDx * filterWeight;
        filteredDy = filteredDy * (1 - filterWeight) + targetDy * filterWeight;
        targetDx = filteredDx;
        targetDy = filteredDy;
      }

      sendMoveDelta(targetDx, targetDy);

    } else if (mode === "two" && e.touches.length >= 2) {
      updateTouchIndicator(0, 0, false);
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

        // Directional lock to prevent diagonal wiggling while scrolling
        if (Math.abs(sy) > Math.abs(sx) * 1.35) {
          sx = 0;
        } else if (Math.abs(sx) > Math.abs(sy) * 1.35) {
          sy = 0;
        }

        // Velocity tracking for kinetic release
        recentScrollVx = recentScrollVx * 0.4 + sx * 0.6;
        recentScrollVy = recentScrollVy * 0.4 + sy * 0.6;

        sendScrollDelta(sx, sy);
      }
    }
  }, { passive: false });

  function handleTouchEnd(e) {
    e.preventDefault();
    clearHoldTimer();
    flushAllNow();
    const now = performance.now();

    if (e.touches.length === 1 && mode === "two") {
      const rem = e.touches[0];
      primaryId = rem.identifier;
      lastX = rem.clientX;
      lastY = rem.clientY;
      lastEventTime = e.timeStamp || now;
      setBadge("");
      updateTouchIndicator(rem.clientX, rem.clientY, true);
      return;
    }

    if (e.touches.length === 0) {
      updateTouchIndicator(0, 0, false);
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
      } else if (mode === "two" && twoFingerGestureLocked === "scroll") {
        if (Math.hypot(recentScrollVx, recentScrollVy) > 0.08) {
          startKineticScroll(recentScrollVx * 1.4, recentScrollVy * 1.4);
        }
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

  // --- Sticky modifiers, special keys, and the phone keyboard ---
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

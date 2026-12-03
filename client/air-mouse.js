(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.AirControlAirMouse = api;
  }
})(globalThis, function () {
  "use strict";

  function isFiniteAngle(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function angleDelta(from, to) {
    return ((to - from + 540) % 360) - 180;
  }

  function averageOrientation(samples) {
    const validSamples = Array.isArray(samples)
      ? samples.filter((sample) =>
        sample && isFiniteAngle(sample.beta) && isFiniteAngle(sample.gamma))
      : [];
    if (validSamples.length === 0) return null;

    function averageAngle(key) {
      const reference = validSamples[0][key];
      const offsetTotal = validSamples.reduce(
        (total, sample) => total + angleDelta(reference, sample[key]),
        0,
      );
      return reference + offsetTotal / validSamples.length;
    }

    const average = { beta: averageAngle("beta"), gamma: averageAngle("gamma") };
    if (validSamples.every((sample) => isFiniteAngle(sample.alpha))) {
      average.alpha = averageAngle("alpha");
    }
    return average;
  }

  function isAirMouseControlTarget(target) {
    return Boolean(
      target &&
      typeof target.closest === "function" &&
      target.closest("button, input, label, details, select, textarea"),
    );
  }

  const DEG = Math.PI / 180;
  const NOMINAL_DT = 1 / 60;
  const MIN_DT = 0.004;
  const MAX_DT = 0.1;
  const STALL_DT = 0.25;
  const YAW_FADE_COS = Math.cos(50 * DEG);

  // Apply W3C Z-X'-Y'' device rotation to the local top and back axes.
  function pointerDirection(alpha, beta, gamma, axis) {
    const ca = Math.cos(alpha * DEG);
    const sa = Math.sin(alpha * DEG);
    const cb = Math.cos(beta * DEG);
    const sb = Math.sin(beta * DEG);
    const cg = Math.cos(gamma * DEG);
    const sg = Math.sin(gamma * DEG);
    if (axis === "back") {
      return {
        x: -(cg * sa * sb + ca * sg),
        y: -(sa * sg - ca * cg * sb),
        z: -(cb * cg),
      };
    }
    return { x: -cb * sa, y: ca * cb, z: sb };
  }

  function choosePointerAxis(alpha, beta, gamma) {
    const top = pointerDirection(alpha, beta, gamma, "top");
    const back = pointerDirection(alpha, beta, gamma, "back");
    return Math.abs(top.z) <= Math.abs(back.z) ? "top" : "back";
  }

  function lowPassAlpha(cutoffHz, dt) {
    const tau = 1 / (2 * Math.PI * cutoffHz);
    return 1 / (1 + tau / dt);
  }

  function applyDeadband(anchor, value, band) {
    if (value > anchor + band) return value - band;
    if (value < anchor - band) return value + band;
    return anchor;
  }

  // Converts changes in a calibrated pointing direction into relative motion.
  class AirMouseMotion {
    constructor({
      deadzone = 0.15,
      minCutoff = 1.0,
      speedGain = 0.3,
      speedCutoff = 8,
      stillSpeed = 0.5,
      settleTolerance = 0.1,
    } = {}) {
      this.deadzone = Number.isFinite(deadzone) ? Math.max(0, deadzone) : 0.15;
      this.minCutoff = Number.isFinite(minCutoff) && minCutoff > 0 ? minCutoff : 1.0;
      this.speedGain = Number.isFinite(speedGain) ? Math.max(0, speedGain) : 0.3;
      this.speedCutoff = Number.isFinite(speedCutoff) && speedCutoff > 0 ? speedCutoff : 8;
      this.stillSpeed = Number.isFinite(stillSpeed) ? Math.max(0, stillSpeed) : 0.5;
      this.settleTolerance = Number.isFinite(settleTolerance) ? Math.max(0, settleTolerance) : 0.1;
      this.calibrated = false;
      this.reset();
    }

    reset() {
      this.axis = "top";
      this.calibrated = false;
      this._clearTracking();
    }

    _clearTracking() {
      this.primed = false;
      this.lastYaw = 0;
      this.lastPitch = 0;
      this.lastTime = null;
      this.rawU = 0;
      this.rawV = 0;
      this.prevRawU = 0;
      this.prevRawV = 0;
      this.filtU = 0;
      this.filtV = 0;
      this.filtSpeed = 0;
      this.anchorU = 0;
      this.anchorV = 0;
      this.filterReady = false;
    }

    calibrate(beta, gamma, alpha = 0) {
      if (!isFiniteAngle(beta) || !isFiniteAngle(gamma)) return false;
      const a = isFiniteAngle(alpha) ? alpha : 0;
      this.axis = choosePointerAxis(a, beta, gamma);
      this._clearTracking();
      this.calibrated = true;
      return true;
    }

    process(sample, sensitivity, timeMs) {
      if (
        !this.calibrated ||
        !sample ||
        !isFiniteAngle(sample.beta) ||
        !isFiniteAngle(sample.gamma) ||
        !Number.isFinite(sensitivity) ||
        sensitivity < 0
      ) {
        return null;
      }

      const alpha = isFiniteAngle(sample.alpha) ? sample.alpha : 0;
      const p = pointerDirection(alpha, sample.beta, sample.gamma, this.axis);
      const yaw = Math.atan2(p.x, p.y) / DEG;
      const pitch = Math.asin(Math.min(1, Math.max(-1, p.z))) / DEG;

      let dt = NOMINAL_DT;
      let stalled = false;
      if (Number.isFinite(timeMs) && this.lastTime !== null) {
        const raw = (timeMs - this.lastTime) / 1000;
        if (raw > STALL_DT) stalled = true;
        else if (raw > 0) dt = Math.min(MAX_DT, Math.max(MIN_DT, raw));
      }
      if (Number.isFinite(timeMs)) this.lastTime = timeMs;

      if (!this.primed || stalled) {
        this.lastYaw = yaw;
        this.lastPitch = pitch;
        this.primed = true;
        this.filterReady = false;
        return { dx: 0, dy: 0 };
      }

      const dYaw = angleDelta(this.lastYaw, yaw);
      const dPitch = pitch - this.lastPitch;
      const cosPitch = Math.cos(((pitch + this.lastPitch) / 2) * DEG);
      this.lastYaw = yaw;
      this.lastPitch = pitch;
      this.rawU += dYaw * Math.min(1, cosPitch / YAW_FADE_COS);
      this.rawV += dPitch;

      if (!this.filterReady) {
        this.filtU = this.rawU;
        this.filtV = this.rawV;
        this.prevRawU = this.rawU;
        this.prevRawV = this.rawV;
        this.filtSpeed = 0;
        this.anchorU = this.rawU;
        this.anchorV = this.rawV;
        this.filterReady = true;
        return { dx: 0, dy: 0 };
      }

      const speed = Math.hypot(this.rawU - this.prevRawU, this.rawV - this.prevRawV) / dt;
      this.prevRawU = this.rawU;
      this.prevRawV = this.rawV;
      this.filtSpeed += lowPassAlpha(this.speedCutoff, dt) * (speed - this.filtSpeed);
      const cutoff = this.minCutoff + this.speedGain * this.filtSpeed;
      const alphaLp = lowPassAlpha(cutoff, dt);
      this.filtU += alphaLp * (this.rawU - this.filtU);
      this.filtV += alphaLp * (this.rawV - this.filtV);

      const caughtUp =
        Math.hypot(this.rawU - this.filtU, this.rawV - this.filtV) <= this.settleTolerance;
      if (this.filtSpeed < this.stillSpeed && caughtUp) {
        // Absorb slow sensor creep only after pending filtered movement is delivered.
        this.anchorU = this.filtU;
        this.anchorV = this.filtV;
        return { dx: 0, dy: 0 };
      }

      const nextU = applyDeadband(this.anchorU, this.filtU, this.deadzone);
      const nextV = applyDeadband(this.anchorV, this.filtV, this.deadzone);
      const dx = (nextU - this.anchorU) * sensitivity;
      const dy = -(nextV - this.anchorV) * sensitivity;
      this.anchorU = nextU;
      this.anchorV = nextV;
      return { dx, dy: dy === 0 ? 0 : dy };
    }
  }

  class MouseButtonController {
    constructor(send) {
      this.send = send;
      this.held = new Set();
    }

    down(button) {
      if (this.held.has(button)) return false;
      this.held.add(button);
      this.send({ t: "md", b: button });
      return true;
    }

    up(button) {
      if (!this.held.has(button)) return false;
      this.held.delete(button);
      this.send({ t: "mu", b: button });
      return true;
    }

    releaseAll() {
      const released = Array.from(this.held);
      released.forEach((button) => this.up(button));
      return released;
    }

    isHeld(button) {
      return this.held.has(button);
    }
  }

  return { AirMouseMotion, MouseButtonController, averageOrientation, isAirMouseControlTarget };
});

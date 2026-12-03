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

    return { beta: averageAngle("beta"), gamma: averageAngle("gamma") };
  }

  function isAirMouseControlTarget(target) {
    return Boolean(
      target &&
      typeof target.closest === "function" &&
      target.closest("button, input, label, details, select, textarea"),
    );
  }

  class AirMouseMotion {
    constructor({ deadzone = 0.15, smoothing = 0.65 } = {}) {
      this.deadzone = Number.isFinite(deadzone) ? Math.max(0, deadzone) : 0.15;
      this.smoothing = Number.isFinite(smoothing)
        ? Math.min(1, Math.max(0, smoothing))
        : 0.65;
      this.calibrated = false;
      this.reset();
    }

    reset() {
      this.baselineBeta = 0;
      this.baselineGamma = 0;
      this.filteredBeta = 0;
      this.filteredGamma = 0;
      this.calibrated = false;
    }

    calibrate(beta, gamma) {
      if (!isFiniteAngle(beta) || !isFiniteAngle(gamma)) return false;
      this.baselineBeta = beta;
      this.baselineGamma = gamma;
      this.filteredBeta = 0;
      this.filteredGamma = 0;
      this.calibrated = true;
      return true;
    }

    process(beta, gamma, sensitivity) {
      if (
        !this.calibrated ||
        !isFiniteAngle(beta) ||
        !isFiniteAngle(gamma) ||
        !Number.isFinite(sensitivity) ||
        sensitivity < 0
      ) {
        return null;
      }

      let targetBeta = angleDelta(this.baselineBeta, beta);
      let targetGamma = angleDelta(this.baselineGamma, gamma);
      targetBeta = Math.sign(targetBeta) * Math.max(0, Math.abs(targetBeta) - this.deadzone);
      targetGamma = Math.sign(targetGamma) * Math.max(0, Math.abs(targetGamma) - this.deadzone);

      const nextBeta = this.filteredBeta + (targetBeta - this.filteredBeta) * this.smoothing;
      const nextGamma = this.filteredGamma + (targetGamma - this.filteredGamma) * this.smoothing;
      const dy = (nextBeta - this.filteredBeta) * sensitivity;
      const dx = (nextGamma - this.filteredGamma) * sensitivity;
      this.filteredBeta = nextBeta;
      this.filteredGamma = nextGamma;
      return { dx, dy };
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

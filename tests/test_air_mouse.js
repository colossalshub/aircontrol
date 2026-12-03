const test = require("node:test");
const assert = require("node:assert/strict");
const {
  AirMouseMotion,
  MouseButtonController,
  averageOrientation,
  isAirMouseControlTarget,
} = require("../client/air-mouse.js");

test("nested Air Mouse button targets are excluded from panel touch gesture capture", () => {
  const calibrateButton = {
    closest: (selector) => selector === "button, input, label, details, select, textarea" ? calibrateButton : null,
  };
  const buttonContent = {
    closest: (selector) => selector === "button, input, label, details, select, textarea" ? calibrateButton : null,
  };
  const surfaceTarget = { closest: () => null };

  assert.equal(isAirMouseControlTarget(calibrateButton), true);
  assert.equal(isAirMouseControlTarget(buttonContent), true);
  assert.equal(isAirMouseControlTarget(surfaceTarget), false);
  assert.equal(isAirMouseControlTarget(null), false);
});

test("air mouse requires a calibrated finite orientation", () => {
  const motion = new AirMouseMotion();

  assert.equal(motion.process(0, 0, 4), null);
  assert.equal(motion.calibrate(Number.NaN, 0), false);
  assert.equal(motion.calibrate(0, 0), true);
  assert.deepEqual(motion.process(0, 0, 4), { dx: 0, dy: 0 });
});

test("small wrist rotations produce meaningful cursor travel on both axes", () => {
  const horizontalMotion = new AirMouseMotion();
  horizontalMotion.calibrate(0, 0);
  const verticalMotion = new AirMouseMotion();
  verticalMotion.calibrate(0, 0);

  let horizontal = 0;
  for (const gamma of [0.2, 0.4, 0.6, 0.8, 1]) {
    horizontal += horizontalMotion.process(0, gamma, 90).dx;
  }
  let vertical = 0;
  for (const beta of [0.2, 0.4, 0.6, 0.8, 1]) {
    vertical += verticalMotion.process(beta, 0, 90).dy;
  }

  assert.ok(horizontal > 60 && horizontal < 70);
  assert.ok(vertical > 60 && vertical < 70);
  for (let i = 0; i < 3; i += 1) {
    horizontal += horizontalMotion.process(0, 1, 90).dx;
    vertical += verticalMotion.process(1, 0, 90).dy;
  }
  assert.ok(horizontal > 75 && horizontal < 78);
  assert.ok(vertical > 75 && vertical < 78);
  assert.equal(horizontalMotion.filteredBeta, 0);
  assert.equal(verticalMotion.filteredGamma, 0);
});

test("angular wraparound and recentering do not create cursor jumps", () => {
  const motion = new AirMouseMotion();
  motion.calibrate(0, 179);

  const acrossWrap = motion.process(0, -179, 1);
  assert.ok(acrossWrap.dx > 0 && acrossWrap.dx < 2);

  assert.equal(motion.calibrate(20, 30), true);
  assert.deepEqual(motion.process(20, 30, 4), { dx: 0, dy: 0 });
});

test("deadzone rejects stationary jitter but preserves intentional small motion", () => {
  const motion = new AirMouseMotion({ deadzone: 0.15, smoothing: 1 });
  motion.calibrate(0, 0);

  for (let i = 0; i < 20; i += 1) {
    const delta = motion.process(i % 2 ? 0.1 : -0.1, i % 2 ? -0.1 : 0.1, 4);
    assert.deepEqual(delta, { dx: 0, dy: 0 });
  }

  const intentional = motion.process(0, 0.25, 90);
  assert.equal(intentional.dy, 0);
  assert.ok(intentional.dx > 8 && intentional.dx < 10);
});

test("calibration averages noisy samples and wraps angles across 180 degrees", () => {
  const average = averageOrientation([
    { beta: 179, gamma: 12 },
    { beta: -179, gamma: 14 },
    { beta: Number.NaN, gamma: 0 },
  ]);

  assert.ok(Math.abs(Math.abs(average.beta) - 180) < 0.001);
  assert.equal(average.gamma, 13);
  assert.equal(averageOrientation([]), null);
});

test("held mouse buttons are released once during mode or connection cleanup", () => {
  const messages = [];
  const buttons = new MouseButtonController((message) => messages.push(message));

  assert.equal(buttons.down("left"), true);
  assert.equal(buttons.down("left"), false);
  assert.equal(buttons.down("right"), true);
  assert.deepEqual(buttons.releaseAll(), ["left", "right"]);
  assert.deepEqual(buttons.releaseAll(), []);
  assert.equal(buttons.isHeld("left"), false);
  assert.deepEqual(messages, [
    { t: "md", b: "left" },
    { t: "md", b: "right" },
    { t: "mu", b: "left" },
    { t: "mu", b: "right" },
  ]);
});

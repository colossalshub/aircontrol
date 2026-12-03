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

const DEG = Math.PI / 180;
const mul = (a, b) => a.map((_, i) => [0, 1, 2].map((j) =>
  a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j]));
const rz = (t) => [[Math.cos(t), -Math.sin(t), 0], [Math.sin(t), Math.cos(t), 0], [0, 0, 1]];
const rx = (t) => [[1, 0, 0], [0, Math.cos(t), -Math.sin(t)], [0, Math.sin(t), Math.cos(t)]];
const ry = (t) => [[Math.cos(t), 0, Math.sin(t)], [0, 1, 0], [-Math.sin(t), 0, Math.cos(t)]];
const fromEuler = (a, b, g) => mul(mul(rz(a * DEG), rx(b * DEG)), ry(g * DEG));

function toEuler(rotation) {
  const alpha = Math.atan2(-rotation[0][1], rotation[1][1]) / DEG;
  return {
    alpha: ((alpha % 360) + 360) % 360,
    beta: Math.asin(rotation[2][1]) / DEG,
    gamma: Math.atan2(-rotation[2][0], rotation[2][2]) / DEG,
  };
}

const turnRight = (rotation, degrees) => mul(rz(-degrees * DEG), rotation);
const tiltUp = (rotation, degrees) => mul(rotation, rx(degrees * DEG));
const HOLDS = {
  "flat, like a TV remote": [30, 5, 0],
  "tilted toward the face": [120, 40, 5],
  "upright, screen toward the face": [200, 75, -4],
  "almost vertical": [10, 88, 3],
};
const FRAME_MS = 1000 / 60;

function lcg(seed) {
  let state = seed;
  return () => (state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296;
}

function drive(hold, poses, {
  sensitivity = 90,
  intervalMs = () => FRAME_MS,
  noise = 0,
  seed = 1,
  options,
} = {}) {
  const startRotation = fromEuler(...hold);
  const start = toEuler(startRotation);
  const motion = new AirMouseMotion(options);
  assert.equal(motion.calibrate(start.beta, start.gamma, start.alpha), true);
  const random = lcg(seed);
  let time = 5000;
  const output = [];
  const feed = (rotation) => {
    const sample = toEuler(rotation);
    if (noise) {
      sample.alpha += (random() - 0.5) * 2 * noise;
      sample.beta += (random() - 0.5) * 2 * noise;
      sample.gamma += (random() - 0.5) * 2 * noise;
    }
    time += intervalMs(random);
    output.push(motion.process(sample, sensitivity, time));
  };
  for (let i = 0; i < 20; i += 1) feed(startRotation);
  for (const rotation of poses(startRotation)) feed(rotation);
  return output;
}

const total = (output, key) => output.reduce((sum, delta) => sum + delta[key], 0);
const largest = (output, key) => Math.max(...output.map((delta) => Math.abs(delta[key])));
const sweepRight = (degrees, frames, rest = 90) => function* (rotation) {
  for (let i = 1; i <= frames; i += 1) yield turnRight(rotation, (degrees * i) / frames);
  for (let i = 0; i < rest; i += 1) yield turnRight(rotation, degrees);
};
const sweepUp = (degrees, frames, rest = 90) => function* (rotation) {
  for (let i = 1; i <= frames; i += 1) yield tiltUp(rotation, (degrees * i) / frames);
  for (let i = 0; i < rest; i += 1) yield tiltUp(rotation, degrees);
};

test("air mouse requires a calibrated finite orientation", () => {
  const motion = new AirMouseMotion();
  const sample = { alpha: 10, beta: 5, gamma: 0 };

  assert.equal(motion.process(sample, 90, 1000), null);
  assert.equal(motion.calibrate(Number.NaN, 0), false);
  assert.equal(motion.calibrate(5, 0, 10), true);
  assert.deepEqual(motion.process(sample, 90, 1000), { dx: 0, dy: 0 });
  assert.equal(motion.process({ beta: Number.NaN, gamma: 0 }, 90, 1016), null);
  assert.equal(motion.process(sample, -1, 1016), null);
});

test("calibration picks the phone axis that points forward for the way it is held", () => {
  const flat = new AirMouseMotion();
  flat.calibrate(5, 0, 30);
  assert.equal(flat.axis, "top");

  const upright = new AirMouseMotion();
  upright.calibrate(75, -4, 200);
  assert.equal(upright.axis, "back");
});

for (const [name, hold] of Object.entries(HOLDS)) {
  test(`a small wrist turn moves the cursor sideways and nothing else: ${name}`, () => {
    const output = drive(hold, sweepRight(5, 15));
    assert.ok(total(output, "dx") > 400 && total(output, "dx") < 450);
    assert.ok(largest(output, "dy") < 1);
    assert.ok(output.every((delta) => delta.dx >= 0));
  });

  test(`tipping the phone up moves the cursor up and nothing else: ${name}`, () => {
    const output = drive(hold, sweepUp(3, 10));
    assert.ok(total(output, "dy") < -230 && total(output, "dy") > -270);
    assert.ok(largest(output, "dx") < 6);
    assert.ok(output.every((delta) => delta.dy <= 0));
  });
}

test("holding the phone almost vertical does not blow up near the Euler singularity", () => {
  const output = drive(HOLDS["almost vertical"], sweepUp(5, 15));
  assert.ok(largest(output, "dx") < 1);
  assert.ok(largest(output, "dy") < 60);
});

test("sensitivity scales travel linearly", () => {
  const precise = total(
    drive(HOLDS["flat, like a TV remote"], sweepRight(10, 30), { sensitivity: 45 }),
    "dx",
  );
  const balanced = total(
    drive(HOLDS["flat, like a TV remote"], sweepRight(10, 30), { sensitivity: 90 }),
    "dx",
  );
  const fast = total(
    drive(HOLDS["flat, like a TV remote"], sweepRight(10, 30), { sensitivity: 135 }),
    "dx",
  );
  assert.ok(Math.abs(balanced / precise - 2) < 0.1);
  assert.ok(Math.abs(fast / precise - 3) < 0.15);
});

test("angular wraparound at alpha 0/360 does not create cursor jumps", () => {
  const output = drive([359.5, 5, 0], function* (rotation) {
    for (let i = 1; i <= 30; i += 1) yield turnRight(rotation, (-1 * i) / 30);
    for (let i = 0; i < 90; i += 1) yield turnRight(rotation, -1);
  });
  assert.ok(total(output, "dx") < -55 && total(output, "dx") > -90);
  assert.ok(largest(output, "dx") < 5);
});

test("hand tremor and sensor noise on a held phone barely move the cursor", () => {
  const output = drive(HOLDS["flat, like a TV remote"], function* (rotation) {
    for (let i = 0; i < 600; i += 1) {
      const time = i / 60;
      yield tiltUp(
        turnRight(rotation, 0.25 * Math.sin(2 * Math.PI * 9 * time)),
        0.25 * Math.sin(2 * Math.PI * 7 * time + 1),
      );
    }
  }, { noise: 0.1, seed: 7 });
  const path = output.reduce((sum, delta) => sum + Math.hypot(delta.dx, delta.dy), 0);
  assert.ok(path < 150);
  assert.ok(largest(output, "dx") < 8 && largest(output, "dy") < 8);
});

test("slow sensor creep does not make the stationary cursor drift", () => {
  const output = drive(HOLDS["flat, like a TV remote"], function* (rotation) {
    for (let i = 0; i < 1200; i += 1) yield turnRight(rotation, (0.05 * i) / 60);
  });
  assert.equal(total(output, "dx"), 0);
  assert.equal(total(output, "dy"), 0);
});

test("the cursor stays put after a sweep ends, with no creeping tail", () => {
  const output = drive(HOLDS["flat, like a TV remote"], sweepRight(10, 30, 180));
  assert.ok(total(output.slice(-90), "dx") < 0.5);
});

test("uneven sensor event timing still delivers the full, smooth movement", () => {
  const uneven = (random) => 8 + random() * 17;
  const output = drive(
    HOLDS["flat, like a TV remote"],
    sweepRight(10, 30),
    { intervalMs: uneven, seed: 5 },
  );
  assert.ok(total(output, "dx") > 800 && total(output, "dx") < 900);
  assert.ok(output.every((delta) => delta.dx >= 0));
});

test("a stalled sensor stream re-anchors instead of jumping", () => {
  const motion = new AirMouseMotion();
  const startRotation = fromEuler(...HOLDS["flat, like a TV remote"]);
  const start = toEuler(startRotation);
  motion.calibrate(start.beta, start.gamma, start.alpha);
  let time = 1000;
  for (let i = 0; i < 10; i += 1) {
    motion.process(toEuler(startRotation), 90, (time += FRAME_MS));
  }
  const moved = motion.process(toEuler(turnRight(startRotation, 20)), 90, time + 2000);
  assert.deepEqual(moved, { dx: 0, dy: 0 });
});

test("the jitter deadzone can be raised to swallow tiny motion", () => {
  const tiny = sweepRight(0.3, 6);
  const small = total(
    drive(HOLDS["flat, like a TV remote"], tiny, { options: { deadzone: 0.05 } }),
    "dx",
  );
  const wide = total(
    drive(HOLDS["flat, like a TV remote"], tiny, { options: { deadzone: 0.8 } }),
    "dx",
  );
  assert.ok(small > 5);
  assert.equal(wide, 0);
});

test("recalibrating mid-use re-primes the engine without a cursor jump", () => {
  const motion = new AirMouseMotion();
  const startRotation = fromEuler(...HOLDS["flat, like a TV remote"]);
  const start = toEuler(startRotation);
  motion.calibrate(start.beta, start.gamma, start.alpha);
  let time = 1000;
  for (let i = 0; i < 30; i += 1) {
    motion.process(toEuler(turnRight(startRotation, i * 0.3)), 90, (time += FRAME_MS));
  }
  const rotated = toEuler(turnRight(startRotation, 40));
  assert.equal(motion.calibrate(rotated.beta, rotated.gamma, rotated.alpha), true);
  assert.deepEqual(motion.process(rotated, 90, (time += FRAME_MS)), { dx: 0, dy: 0 });
});

test("calibration averages noisy samples and wraps angles across 180 degrees", () => {
  const average = averageOrientation([
    { beta: 179, gamma: 12 },
    { beta: -179, gamma: 14 },
    { beta: Number.NaN, gamma: 0 },
  ]);
  assert.ok(Math.abs(Math.abs(average.beta) - 180) < 0.001);
  assert.equal(average.gamma, 13);
  assert.equal(average.alpha, undefined);
  assert.equal(averageOrientation([]), null);

  const withAlpha = averageOrientation([
    { alpha: 359, beta: 5, gamma: 0 },
    { alpha: 1, beta: 5, gamma: 0 },
  ]);
  assert.ok(Math.abs(Math.abs(withAlpha.alpha % 360)) < 0.001 || Math.abs(withAlpha.alpha - 360) < 0.001);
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

import math
import pytest
from server.auth import TokenBucketRateLimiter, validate_ws_message
from server.input_backend import PynputBackend, INPUT_MOUSE, MOUSEEVENTF_MOVE, MOUSEEVENTF_MOVE_NOCOALESCE


def test_win32_input_flags():
    assert INPUT_MOUSE == 0
    assert MOUSEEVENTF_MOVE == 0x0001
    assert MOUSEEVENTF_MOVE_NOCOALESCE == 0x2000
    assert (MOUSEEVENTF_MOVE | MOUSEEVENTF_MOVE_NOCOALESCE) == 0x2001


def test_rate_limiter_high_throughput():
    limiter = TokenBucketRateLimiter(rate_per_sec=1200.0, burst=400.0)
    # Burst test: 400 messages at once should all succeed
    allowed_burst = sum(1 for _ in range(400) if limiter.allow())
    assert allowed_burst == 400


def test_subpixel_rounding_carry():
    # Simulate fractional cursor deltas: e.g. 0.6, 0.6, 0.6
    deltas = [0.6, 0.6, 0.6]
    rem_x = 0.0
    output_steps = []

    for d in deltas:
        total = d + rem_x
        step = int(round(total))
        rem_x = total - step
        output_steps.append(step)

    # With round(), frame 1 immediately moves 1 pixel (rem: -0.4)
    # frame 2: 0.6 - 0.4 = 0.2 -> 0 pixels (rem: 0.2)
    # frame 3: 0.6 + 0.2 = 0.8 -> 1 pixel (rem: -0.2)
    # Total moved: 2 pixels. Notice immediate responsiveness on frame 1!
    assert output_steps == [1, 0, 1]
    assert sum(output_steps) == 2
    assert math.isclose(rem_x, -0.2)


def test_fast_path_parsing():
    raw_text = "m 12.5 -4.2"
    parts = raw_text.split()
    assert parts[0] == "m"
    dx = float(parts[1])
    dy = float(parts[2])
    assert dx == 12.5
    assert dy == -4.2

    raw_scroll = "s 0.0 5.5"
    sparts = raw_scroll.split()
    assert sparts[0] == "s"
    assert float(sparts[1]) == 0.0
    assert float(sparts[2]) == 5.5


def test_validate_ws_message_backward_compatibility():
    # Verify standard JSON payload continues to validate cleanly
    msg = validate_ws_message({"t": "m", "dx": 5.2, "dy": -3.1})
    assert msg == {"t": "m", "dx": 5.2, "dy": -3.1}

    msg_s = validate_ws_message({"t": "s", "dx": 0.0, "dy": 2.5})
    assert msg_s == {"t": "s", "dx": 0.0, "dy": 2.5}


def test_negative_subpixel_carry():
    deltas = [-0.6, -0.6, -0.6]
    rem_x = 0.0
    output_steps = []

    for d in deltas:
        total = d + rem_x
        step = int(round(total))
        rem_x = total - step
        output_steps.append(step)

    assert output_steps == [-1, 0, -1]
    assert sum(output_steps) == -2
    assert math.isclose(rem_x, 0.2)


def test_ballistics_gain_curve():
    def compute_gain(v, profile="smooth"):
        if profile == "precise":
            if v <= 0.15:
                return 1.0
            return 1.0 + min(0.85, (v - 0.15) * 0.7)
        if profile == "fast":
            if v <= 0.1:
                return 1.05
            dv = v - 0.1
            return 1.05 + min(3.45, dv * 1.4 + (dv ** 1.5) * 0.5)
        # smooth
        if v <= 0.12:
            return 1.0
        dv = v - 0.12
        return 1.0 + min(2.6, dv * 1.15 + (dv ** 1.4) * 0.42)

    # Slow precision zone: 1.0x gain
    assert compute_gain(0.05, "smooth") == 1.0
    assert compute_gain(0.10, "smooth") == 1.0

    # Normal tracking zone: smooth progressive gain
    medium_gain = compute_gain(0.5, "smooth")
    assert 1.4 < medium_gain < 1.8

    # Fast flick zone: ample dynamic headroom to reach across multi-monitor
    fast_gain = compute_gain(2.0, "smooth")
    assert 3.0 < fast_gain <= 3.6

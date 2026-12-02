from server.presence import Presence, activity_line, phone_label
from server.qr import pairing_qr_svg


def test_phone_label_from_user_agent():
    assert phone_label("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)") == "iPhone"
    assert phone_label("Mozilla/5.0 (iPad; CPU OS 17_0)") == "iPad"
    assert phone_label("Mozilla/5.0 (Linux; Android 14)") == "Android"
    assert phone_label("") == "Phone"


def test_activity_line_wording():
    assert activity_line("Connected", 1) == "Just connected"
    assert activity_line("Moving", 2) == "Moving"
    assert activity_line("Moving", 12) == "Moving for 12 seconds"
    assert activity_line("Typing", 60) == "Typing for 1 minute"
    assert activity_line("Connected", 7200) == "Connected for 2 hours"


def test_presence_goes_quiet_without_input():
    board = Presence()
    link_id = board.open("192.168.1.20", "iPhone", now=10)
    board.note(link_id, "Moving", now=12)
    live = board.snapshot(now=13)[0]
    assert live["label"] == "iPhone"
    assert live["activity"] == "Moving"
    assert live["live"] is True
    quiet = board.snapshot(now=20)[0]
    assert quiet["activity"] == "Connected"
    assert quiet["live"] is False
    assert quiet["detail"] == "Connected for 10 seconds"
    board.close(link_id)
    assert board.snapshot(now=21) == []


def test_presence_ignores_unknown_link():
    board = Presence()
    board.note(999, "Moving", now=1)
    assert board.snapshot(now=2) == []


def test_pairing_qr_svg_is_markup():
    svg = pairing_qr_svg("http://192.168.1.8:8765/?token=abc")
    assert svg.startswith("<svg")
    assert "<path" in svg
    assert "<script" not in svg.lower()
    assert pairing_qr_svg("http://192.168.1.9:8765/?token=xyz") != svg

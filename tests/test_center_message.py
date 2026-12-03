from server.auth import validate_ws_message
from server.input_backend import InputBackend


def test_center_message_is_accepted_and_stripped_of_extra_fields():
    assert validate_ws_message({"t": "center"}) == {"t": "center"}
    assert validate_ws_message({"t": "center", "x": 5, "dx": 100}) == {"t": "center"}


def test_unknown_message_types_are_still_rejected():
    assert validate_ws_message({"t": "centre"}) is None
    assert validate_ws_message({"t": 5}) is None


def test_backends_without_centering_do_nothing_instead_of_failing():
    assert getattr(InputBackend.center_cursor, "__isabstractmethod__", False) is False

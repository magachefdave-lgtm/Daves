"""두 번 실행 막기 (launcher/single.py). 실제 뮤텍스는 Windows 에서만 시험한다 (빌드 서버의 Windows 에서 돈다)."""
import sys

import pytest

from launcher import single


@pytest.mark.skipif(sys.platform != "win32", reason="Windows 뮤텍스")
def test_second_acquire_in_same_session_is_refused(monkeypatch):
    monkeypatch.setattr(single, "MUTEX_NAME", "Local\\Daves.EquipmentRemote.Test")
    monkeypatch.setattr(single, "_handle", None)
    assert single.acquire() is True          # 처음 = 켜도 된다
    assert single.acquire() is False         # 이미 있다 = 켜지 않는다
    assert single.acquire(wait=0.5) is False  # 기다려도 먼저 것이 안 꺼지면 False


def test_never_blocks_outside_windows(monkeypatch):
    monkeypatch.setattr(single.sys, "platform", "linux")
    assert single.acquire() is True
    assert single.show_existing("설비 원격 접속 v") is False

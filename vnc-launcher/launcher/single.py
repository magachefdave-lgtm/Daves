"""프로그램을 두 번 켜지 않게: 이미 켜져 있으면 그 창을 앞으로 가져오고 새로 켜지 않는다.

Windows 의 이름 붙은 뮤텍스를 쓴다 (프로세스가 끝나면 Windows 가 저절로 놓는다 - 비정상 종료에도 남지 않는다).
"Local\\" 이름이라 로그인한 사용자 세션마다 따로다 (원격 데스크톱으로 여러 사람이 같은 PC 를 써도 서로 막지 않는다).
Windows 가 아니면 아무것도 막지 않는다.
"""
from __future__ import annotations

import sys
import time

MUTEX_NAME = "Local\\Daves.EquipmentRemote.Window"
_ERROR_ALREADY_EXISTS = 183
_handle = None   # 프로세스가 끝날 때까지 쥐고 있는다


def acquire(wait: float = 0.0) -> bool:
    """이 세션에서 처음 켜진 것이면 True. 이미 켜져 있으면 False.

    wait 초 동안은 먼저 켜진 것이 꺼지기를 기다려 본다 (업데이트 뒤 다시 켤 때: 예전 것이 막 꺼지는 중).
    뮤텍스를 만들 수 없는 이상한 경우에는 막지 않는다 (True)."""
    global _handle
    if sys.platform != "win32":
        return True
    import ctypes
    from ctypes import wintypes
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.CreateMutexW.argtypes = [ctypes.c_void_p, wintypes.BOOL, wintypes.LPCWSTR]
    k32.CreateMutexW.restype = wintypes.HANDLE
    k32.CloseHandle.argtypes = [wintypes.HANDLE]
    end = time.monotonic() + wait
    while True:
        handle = k32.CreateMutexW(None, False, MUTEX_NAME)
        if not handle:
            return True
        if ctypes.get_last_error() != _ERROR_ALREADY_EXISTS:
            _handle = handle
            return True
        k32.CloseHandle(handle)
        if time.monotonic() >= end:
            return False
        time.sleep(0.25)


def show_existing(title_prefix: str) -> bool:
    """제목이 title_prefix 로 시작하는 이 프로그램(tkinter) 창을 찾아 앞으로 가져온다. 찾으면 True."""
    if sys.platform != "win32":
        return False
    import ctypes
    from ctypes import wintypes
    user32 = ctypes.WinDLL("user32", use_last_error=True)
    enum_proc = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    user32.EnumWindows.argtypes = [enum_proc, wintypes.LPARAM]
    user32.GetWindowTextLengthW.argtypes = [wintypes.HWND]
    user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user32.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user32.IsIconic.argtypes = [wintypes.HWND]
    user32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
    user32.SetForegroundWindow.argtypes = [wintypes.HWND]
    user32.BringWindowToTop.argtypes = [wintypes.HWND]
    found = []

    def visit(hwnd, _lparam):
        cls = ctypes.create_unicode_buffer(64)
        user32.GetClassNameW(hwnd, cls, 64)
        if cls.value != "TkTopLevel":
            return True
        length = user32.GetWindowTextLengthW(hwnd)
        if length:
            buf = ctypes.create_unicode_buffer(length + 1)
            user32.GetWindowTextW(hwnd, buf, length + 1)
            if buf.value.startswith(title_prefix):
                found.append(hwnd)
                return False
        return True

    user32.EnumWindows(enum_proc(visit), 0)
    if not found:
        return False
    hwnd = found[0]
    if user32.IsIconic(hwnd):
        user32.ShowWindow(hwnd, 9)   # SW_RESTORE
    else:
        user32.ShowWindow(hwnd, 5)   # SW_SHOW (트레이로 숨겨 둔 경우는 없지만, 가려진 창도 보이게)
    user32.BringWindowToTop(hwnd)
    user32.SetForegroundWindow(hwnd)
    return True

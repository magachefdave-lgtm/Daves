"""VNC 비밀번호 보관 - Windows DPAPI로 암호화해 이 PC, 이 사용자 계정에서만 풀린다.

설비 목록 파일(공유될 수 있음)에는 비밀번호를 넣지 않고, 설정 폴더(core.app_dir)의
passwords.json 에 따로 둔다. 저장할 때마다 직전 파일을 passwords.json.bak 으로 남기고,
파일이 깨져 있으면 .bak 을 읽는다. 읽을 수 없을 때(백신이 잡고 있는 등)는 저장하지 않는다 -
빈 목록으로 여기고 덮어쓰면 그 PC 의 비밀번호가 모두 사라진다.
"""
from __future__ import annotations

import base64
import datetime
import json
import os
import shutil
import sys
import time
import uuid

AVAILABLE = sys.platform == "win32"


def _replace_retry(src: str, dst: str, sleep, tries: int = 5) -> None:
    """os.replace. Windows 에서 백신 등이 마침 파일을 잡고 있으면 거절하므로 잠깐씩 다시 해 본다
    (core._replace_retry 와 같은 방식 - core 를 불러오지 않으려고 따로 둔다)."""
    for i in range(tries):
        try:
            os.replace(src, dst)
            return
        except PermissionError:
            if i == tries - 1:
                raise
            sleep(0.2 * (i + 1))


def _dpapi(data: bytes, protect: bool) -> bytes:
    import ctypes
    from ctypes import wintypes

    class BLOB(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    buf = ctypes.create_string_buffer(data, len(data))
    src = BLOB(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
    dst = BLOB()
    crypt32 = ctypes.windll.crypt32
    fn = crypt32.CryptProtectData if protect else crypt32.CryptUnprotectData
    if not fn(ctypes.byref(src), None, None, None, None, 0, ctypes.byref(dst)):
        raise OSError("DPAPI 처리 실패")
    try:
        return ctypes.string_at(dst.pbData, dst.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(dst.pbData)


def _read(path: str) -> dict:
    """FileNotFoundError / OSError(읽을 수 없음) / ValueError(깨짐)를 그대로 낸다."""
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, dict):
        raise ValueError("passwords.json 형식이 다릅니다")
    return data


class PasswordStore:
    def __init__(self, path: str, encrypt=None, decrypt=None):
        self.path = path
        self._enc = encrypt or (lambda b: _dpapi(b, True))
        self._dec = decrypt or (lambda b: _dpapi(b, False))
        self.sleep = time.sleep
        # 비밀번호 파일이 깨졌고 .bak 으로도 살리지 못했으면 그 경로 (덮어쓴 뒤에는 남겨 둔 .broken-* 보관본 경로).
        # "" = 문제없음. 화면이 "비밀번호 파일이 손상되었다"고 알리는 데 쓴다. 이번 실행 동안은 지우지 않는다.
        self.damaged = ""

    def _load(self, strict: bool = False) -> dict:
        """strict = 저장하기 전에 읽을 때: 파일을 읽을 수 없으면 OSError (덮어쓰지 않게)."""
        try:
            return _read(self.path)
        except FileNotFoundError:
            return {}
        except ValueError:
            try:
                return _read(self.path + ".bak")
            except (OSError, ValueError):
                if not self.damaged:
                    self.damaged = self.path
                return {}
        except OSError:
            if strict:
                raise
            return {}

    def _save(self, data: dict) -> None:
        try:
            _read(self.path)
        except FileNotFoundError:
            pass
        except ValueError:       # 깨진 파일은 덮기 전에 따로 남긴다 (같은 초에 또 깨져도 겹치지 않게 꼬리를 붙인다)
            broken = f"{self.path}.broken-{datetime.datetime.now():%Y%m%d-%H%M%S}-{uuid.uuid4().hex[:6]}"
            shutil.copyfile(self.path, broken)
            if self.damaged == self.path:
                self.damaged = broken
        else:
            shutil.copyfile(self.path, self.path + ".bak")
        tmp = f"{self.path}.{os.getpid()}.tmp"
        try:
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(data, f)
                f.flush()
                os.fsync(f.fileno())
            _replace_retry(tmp, self.path, self.sleep)
        except OSError:
            try:
                os.remove(tmp)
            except OSError:
                pass
            raise

    def get(self, eq_id: str) -> str:
        blob = self._load().get(eq_id)
        if not blob:
            return ""
        try:
            return self._dec(base64.b64decode(blob)).decode("utf-8")
        except (OSError, ValueError):
            return ""  # 다른 PC/계정에서 저장한 값 - 풀 수 없으면 없는 것으로 본다

    def has(self, eq_id: str) -> bool:
        return bool(self._load().get(eq_id))

    def ids(self) -> set[str]:
        """비밀번호가 저장된 설비 id (화면 표시용 - 파일을 한 번만 읽는다)."""
        return {k for k, v in self._load().items() if v}

    def take(self, ids) -> dict:
        """지우기 전에 암호화된 그대로 꺼내 둔다 (삭제 되돌리기용). 다시 넣을 때는 put."""
        data = self._load()
        return {k: data[k] for k in ids if data.get(k)}

    def put(self, raw: dict) -> None:
        if not raw:
            return
        data = self._load(strict=True)
        data.update(raw)
        self._save(data)

    def set(self, eq_id: str, password: str) -> None:
        data = self._load(strict=True)
        if password:
            data[eq_id] = base64.b64encode(self._enc(password.encode("utf-8"))).decode("ascii")
        elif eq_id in data:
            del data[eq_id]
        else:
            return
        self._save(data)

    def set_many(self, passwords: dict) -> None:
        data = self._load(strict=True)
        for eq_id, password in passwords.items():
            data[eq_id] = base64.b64encode(self._enc(password.encode("utf-8"))).decode("ascii")
        self._save(data)

    def delete(self, ids) -> None:
        data = self._load(strict=True)
        ids = set(ids)
        kept = {k: v for k, v in data.items() if k not in ids}
        if len(kept) != len(data):
            self._save(kept)

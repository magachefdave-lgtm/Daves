"""설비 목록 저장, 설정, VNC 명령 구성 - 화면(tkinter)과 무관한 부분."""
from __future__ import annotations

import configparser
import csv
import datetime
import errno
import functools
import hashlib
import hmac
import io
import json
import os
import re
import shutil
import socket
import struct
import subprocess
import sys
import time
import uuid
from dataclasses import asdict, dataclass, field, fields

from .paths import clean_path, os_error_text

OS_WINDOWS = "Windows"
OS_CHOICES = (OS_WINDOWS, "Linux", "기타")
DEFAULT_PORT = 5900

CSV_COLUMNS = ("설비명", "그룹", "IP", "포트", "OS", "공유폴더", "메모", "공유폴더사용", "주의", "RDP사용", "상태확인")

# 상태 확인 방식. 리눅스의 TigerVNC·RealVNC 서버는 로그인 없이 끊긴 연결도 "보안 실패"로 세어
# 5번이면 그 PC 를 막는다 ("Too many security failures", 막는 시간은 10초부터 두 배씩).
# 1분마다 VNC 포트를 두드리면 리눅스 설비가 늘 막혀 있게 되므로, 리눅스는 ping 으로 확인한다.
CHECK_METHODS = {"auto": "자동 (Windows=VNC 포트, Linux=ping)", "port": "VNC 포트",
                 "ping": "ping", "off": "하지 않음"}
_CHECK_WORDS = {"자동": "auto", "auto": "auto", "포트": "port", "vnc포트": "port", "port": "port",
                "ping": "ping", "핑": "ping", "안함": "off", "하지않음": "off", "끔": "off", "off": "off"}
CAUTION_PRESETS = ("PM 중", "점검 중", "고장", "접속 금지")
CAUTION_MAX = 30
BACKUP_KEEP = 14        # 날짜별 백업을 며칠치 남길지

_HOST_RE = re.compile(r"^[A-Za-z0-9]([A-Za-z0-9._-]{0,251}[A-Za-z0-9])?$")
_IPV4_RE = re.compile(r"^\d{1,3}(\.\d{1,3}){3}$")
_NUMERIC_RE = re.compile(r"^(0[xX][0-9A-Fa-f]+|[\d.]+)$")   # 숫자로만 된 주소 (IP 로 읽힌다)


def next_name(name: str, existing) -> str:
    """복제할 때 쓸 새 이름: ETCH-03 → 같은 앞부분의 가장 큰 번호 다음 (ETCH-14), 자릿수는 그대로.
    끝에 번호가 없으면 이름-2, 이름-3 … 중 비어 있는 것."""
    taken = {n.casefold() for n in existing}
    m = _TAIL_NUM.match(name)
    if m:
        prefix, digits = m.group(1), m.group(2)
        nums = [int(mm.group(2)) for n in existing
                if (mm := _TAIL_NUM.match(n)) and mm.group(1).casefold() == prefix.casefold()]
        n = max(nums + [int(digits)]) + 1
        while f"{prefix}{n:0{len(digits)}d}".casefold() in taken:
            n += 1
        return f"{prefix}{n:0{len(digits)}d}"
    n = 2
    while f"{name}-{n}".casefold() in taken:
        n += 1
    return f"{name}-{n}"


_TAIL_NUM = re.compile(r"^(.*?)(\d+)$")


def normalize_host(host: str) -> str:
    """192.168.010.011 -> 192.168.10.11. 엑셀 등에서 자리를 맞춘 0 을 뗀다.
    그대로 두면 Windows 가 앞에 0 이 붙은 자리를 8진수로 읽어 192.168.8.9 로 접속한다."""
    host = host.strip()
    if _IPV4_RE.match(host):
        return ".".join(str(int(p)) for p in host.split("."))
    return host
_SHARE_BAD = re.compile(r'[<>"|?*\x00-\x1f]')


def natural_key(text: str):
    """EQ-2 가 EQ-10 앞에 오도록 숫자를 숫자로 비교한다."""
    return [(0, int(p)) if p.isdigit() else (1, p.casefold()) for p in re.split(r"(\d+)", text)]


class StoreError(Exception):
    """사용자에게 그대로 보여 줄 수 있는 문장을 담는다."""


# ----------------------------------------------------------------- 설비 ---

@dataclass
class Equipment:
    name: str
    host: str
    group: str = ""
    port: int = DEFAULT_PORT
    os: str = OS_WINDOWS
    share: str = ""
    memo: str = ""
    share_enabled: bool = True   # False = 이 설비에는 공유폴더 버튼을 보이지 않는다
    caution: str = ""            # 주의 표시 (예: PM 중). 있으면 접속할 때 한 번 더 묻는다
    rdp_enabled: bool = True     # False = 이 설비에는 원격 데스크톱 버튼을 보이지 않는다
    check: str = "auto"          # 상태 확인 방식: auto / port / ping / off (CHECK_METHODS)
    id: str = field(default_factory=lambda: uuid.uuid4().hex)

    @classmethod
    def from_dict(cls, d: dict) -> "Equipment":
        return cls(
            name=str(d.get("name", "")).strip(),
            host=normalize_host(str(d.get("host", ""))),
            group=str(d.get("group", "")).strip(),
            port=_to_port(d.get("port", DEFAULT_PORT)),
            os=normalize_os(d.get("os", OS_WINDOWS)),
            share=str(d.get("share", "")).strip(),
            memo=str(d.get("memo", "")).strip(),
            share_enabled=_to_bool(d.get("share_enabled", True)),
            caution=" ".join(str(d.get("caution", "")).split())[:CAUTION_MAX],
            rdp_enabled=_to_bool(d.get("rdp_enabled", True)),
            check=_CHECK_WORDS.get(str(d.get("check", "auto")).strip().replace(" ", "").lower(), "auto"),
            id=str(d.get("id") or uuid.uuid4().hex),
        )


def _to_port(value) -> int:
    text = str(value).strip()
    if not text:
        return DEFAULT_PORT
    try:
        return int(float(text))  # 엑셀이 5900.0 으로 내보내는 경우
    except ValueError:
        return -1


def _to_bool(value) -> bool:
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() not in (
        "n", "no", "0", "false", "off", "x", "아니오", "아니요", "미사용", "사용안함", "숨김")


def has_share(eq: "Equipment") -> bool:
    """공유폴더 버튼을 쓸 수 있는 설비인지."""
    return eq.os == OS_WINDOWS and eq.share_enabled


def has_rdp(eq: "Equipment") -> bool:
    """원격 데스크톱 버튼을 쓸 수 있는 설비인지."""
    return eq.os == OS_WINDOWS and eq.rdp_enabled


def check_method(eq: "Equipment") -> str:
    """이 설비의 상태를 실제로 어떻게 확인할지: port / ping / off."""
    if eq.check != "auto":
        return eq.check
    return "ping" if eq.os == "Linux" else "port"


def rdp_command(eq: "Equipment") -> list[str]:
    """Windows 원격 데스크톱 연결(mstsc). 계정과 비밀번호는 Windows가 직접 묻는다."""
    return ["mstsc.exe", f"/v:{eq.host}"]


# ------------------------------------------------------------ 편집 잠금 ---
# 실수로 설비나 그룹을 지우는 일을 막는 장치다(보안 장치가 아니다). PIN 은 설비 목록
# 파일에 소금 친 해시로만 남겨, 목록을 함께 쓰는 모든 PC가 같은 잠금을 따른다.

PIN_MIN = 4


def _pin_hash(pin: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt, 100_000)


def make_lock(pin: str) -> dict:
    salt = os.urandom(16)
    return {"salt": salt.hex(), "hash": _pin_hash(pin, salt).hex()}


def check_pin(lock: dict | None, pin: str) -> bool:
    if not lock:
        return True
    try:
        salt, want = bytes.fromhex(lock["salt"]), bytes.fromhex(lock["hash"])
    except (KeyError, TypeError, ValueError):
        return False
    return hmac.compare_digest(_pin_hash(pin, salt), want)


def _valid_lock(value) -> dict | None:
    """손상된 잠금 정보는 없는 것으로 본다 - 그대로 두면 아무도 편집할 수 없게 된다."""
    try:
        bytes.fromhex(value["salt"]), bytes.fromhex(value["hash"])
        return {"salt": value["salt"], "hash": value["hash"]}
    except (KeyError, TypeError, ValueError):
        return None


def new_title(name: str, current: str) -> str | None:
    """VNC 창 제목 앞에 설비명을 붙인 새 제목. 이미 붙어 있으면 None."""
    prefix = f"[{name}] "
    return None if current.startswith(prefix) else prefix + current


def normalize_os(value) -> str:
    text = str(value or "").strip().lower()
    if not text or text.startswith("win") or text in ("윈도우", "윈도우즈", "윈도"):
        return OS_WINDOWS
    if text in ("linux", "리눅스") or "linux" in text:
        return "Linux"
    return "기타"


def validate(eq: Equipment) -> list[str]:
    """문제 목록을 돌려준다. 비어 있으면 정상."""
    errors = []
    if not eq.name:
        errors.append("설비명을 입력하세요.")
    if not eq.host:
        errors.append("IP(또는 호스트명)를 입력하세요.")
    elif not _HOST_RE.match(eq.host):
        errors.append("IP(또는 호스트명)에는 영문, 숫자, 점(.), 하이픈(-)만 쓸 수 있습니다.")
    elif _NUMERIC_RE.match(eq.host) and not (
            _IPV4_RE.match(eq.host) and all(int(p) <= 255 and str(int(p)) == p for p in eq.host.split("."))):
        # 192.168.10 이나 0x0a000001 같은 줄임 표기는 Windows 가 다른 주소(192.168.0.10 등)로 읽는다
        errors.append("IP는 점 3개로 나뉜 네 자리 숫자(0~255)로 적어 주세요. 예: 192.168.10.11")
    elif any(not part or len(part) > 63 for part in eq.host.split(".")):
        errors.append("IP(또는 호스트명)에 점(.)이 연달아 있거나 너무 긴 부분이 있습니다. 예: 192.168.10.11")
    if not 1 <= eq.port <= 65535:
        errors.append("포트는 1~65535 사이의 숫자여야 합니다. (VNC 기본값 5900)")
    if eq.os not in OS_CHOICES:
        errors.append("OS는 Windows / Linux / 기타 중 하나여야 합니다.")
    if _SHARE_BAD.search(eq.share):
        errors.append('공유폴더 이름에 쓸 수 없는 글자가 있습니다. ( < > " | ? * )')
    return errors


def share_path(eq: Equipment) -> str:
    r"""탐색기로 열 UNC 경로. 비어 있으면 \\IP (공유 목록 전체)."""
    if eq.os != OS_WINDOWS:
        raise ValueError("공유폴더 접속은 Windows 설비에서만 쓸 수 있습니다.")
    share = eq.share.strip().replace("/", "\\")
    if share.startswith("\\\\"):
        return share.rstrip("\\")
    share = share.strip("\\")
    return "\\\\" + eq.host + ("\\" + share if share else "")


# ------------------------------------------------------------ 목록 저장 ---

FORMAT_VERSION = 1   # 설비 목록 파일 형식. 이보다 큰 파일은 읽기만 한다.
LOCK_WAIT = 10.0     # 다른 PC 가 저장 중일 때 기다리는 최대 시간(초)
LOCK_STALE = 30.0    # 이보다 오래된 저장 잠금 파일은 저장 도중 꺼진 PC 가 남긴 것으로 보고 치운다
_SHARING_VIOLATION = (32, 33)   # Windows: 다른 프로그램이 마침 파일을 열고 있음 (권한 문제가 아니다)
_UNSET = object()


def _denied(e: OSError) -> bool:
    """권한이 없어 난 오류인지. 공유 위반·네트워크 끊김·시간 초과 등은 아니다 (= 모름)."""
    win = getattr(e, "winerror", None)
    if win in _SHARING_VIOLATION:
        return False
    return isinstance(e, PermissionError) or win in (5, 19) or e.errno in (errno.EACCES, errno.EPERM, errno.EROFS)


def _file_sig(path: str):
    """파일이 바뀌었는지 견줄 값 (수정 시각 ns, 크기). 파일이 없으면 None."""
    try:
        st = os.stat(path)
    except FileNotFoundError:
        return None
    return st.st_mtime_ns, st.st_size


def _safe_name(text: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]", "_", text)[:40] or "pc"


def _read_token(path: str) -> str | None:
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            return f.readline().strip()
    except OSError:
        return None


def _rename_new(src: str, dst: str) -> None:
    """dst 가 이미 있으면 실패하는 이름 바꾸기 (Windows 의 os.rename 은 원래 그렇다)."""
    if os.name == "nt":
        os.rename(src, dst)
        return
    try:
        os.link(src, dst)
    except FileExistsError:
        raise
    except OSError:
        if os.path.exists(dst):
            raise FileExistsError(dst)
        os.rename(src, dst)
        return
    os.remove(src)


def _saving(method):
    """설비 목록을 바꾸는 동작: 읽기부터 쓰기까지 저장 잠금을 잡고 한다 (여러 PC 가 동시에 저장해도 서로 덮지 않게)."""
    @functools.wraps(method)
    def wrapper(self, *args, **kwargs):
        token = self._acquire()
        self._token, self._base = token, _UNSET
        try:
            return method(self, *args, **kwargs)
        finally:
            self._token, self._base = None, _UNSET
            self._release(token)
    return wrapper


def _replace_retry(src: str, dst: str, tries: int = 5) -> None:
    """os.replace. 다른 PC 가 마침 그 파일을 읽는 중이면 Windows 는 바꾸기를 거절하므로 잠깐씩 다시 해 본다."""
    for i in range(tries):
        try:
            os.replace(src, dst)
            return
        except PermissionError:
            if i == tries - 1:
                raise
            time.sleep(0.2 * (i + 1))


def _count_items(path: str) -> int | None:
    """설비 목록 파일의 설비 수. 읽을 수 없거나 형식이 다르면 None."""
    try:
        with open(path, "r", encoding="utf-8-sig") as f:
            data = json.load(f)
        items = data["equipment"]
        return len(items) if isinstance(items, list) else None
    except (OSError, ValueError, KeyError, TypeError):
        return None


class EquipmentStore:
    """JSON 파일 하나에 설비 목록을 둔다.

    파일을 공유 폴더에 두고 여러 PC가 같이 쓸 수 있도록, 바꾸는 동작은 매번
    파일을 새로 읽은 뒤 그 위에 적용한다(다른 PC가 방금 추가한 설비를 덮어쓰지 않게).
    """

    _KEEP = object()   # _write 에서 "잠금 정보는 그대로" 를 뜻한다

    def __init__(self, path: str):
        self.path = path
        self.groups: list[str] = []  # 화면에 보일 그룹 순서 (설비가 없는 빈 그룹 포함)
        self.lock: dict | None = None  # 편집 잠금 (PIN 해시). None = 잠금 없음
        self.seen_file = False         # 한 번이라도 파일을 읽었거나 썼는지 (그 뒤에 파일이 안 보이면 = 연결 문제)
        self.extra: dict[str, dict] = {}   # 이 버전이 모르는 항목 (새 버전이 넣은 것) - 저장할 때 그대로 둔다
        self.extra_top: dict = {}
        self.newer_format = False      # 이 버전보다 새 형식의 파일 (저장하지 않는다)
        self.read_only = False         # 이 계정에는 목록을 바꿀 권한이 없음 (관리자만 쓰도록 폴더 권한을 정한 경우)
        self.today = lambda: datetime.date.today().isoformat()   # 테스트에서 바꿔 끼운다
        self.sleep = time.sleep
        self._skew: float | None = None
        self._token: str | None = None   # 지금 잡고 있는 저장 잠금
        self._base = _UNSET              # 저장 잠금 안에서 load() 가 읽은 파일의 _file_sig (None = 파일 없었음)

    def folder(self) -> str:
        return os.path.dirname(os.path.abspath(self.path))

    def lock_path(self) -> str:
        return self.path + ".lock"

    # ------------------------------------------------------------ 저장 잠금 ---

    def _cannot_save(self, e: OSError) -> StoreError:
        if self.seen_file and not os.path.exists(self.path):
            return StoreError(f"설비 목록 파일이 보이지 않아 저장하지 않았습니다.\n{self.path}\n\n"
                              "공유 폴더라면 네트워크 연결을 확인한 뒤 다시 시도하세요.")
        return StoreError(
            f"설비 목록 파일에 저장할 수 없습니다.\n{self.path}\n\n"
            f"폴더 쓰기 권한이 있는지, 공유 폴더라면 연결되어 있는지 확인하세요.\n({os_error_text(e)})")

    def _acquire(self) -> str:
        """저장 잠금 파일을 만든다. 다른 PC 가 잡고 있으면 LOCK_WAIT 초까지 기다린다."""
        lock = self.lock_path()
        token = "\t".join((socket.gethostname(), str(os.getpid()), uuid.uuid4().hex,
                           datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")))
        deadline = time.monotonic() + LOCK_WAIT
        self._skew = None    # 이 PC 시계와 파일 서버 시계의 차이 (기다려야 할 때 한 번 잰다)
        made_folder = False
        denied = 0
        while True:
            try:
                fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            except FileExistsError:
                pass
            except FileNotFoundError as e:
                if made_folder:
                    raise self._cannot_save(e) from e
                made_folder = True
                try:
                    os.makedirs(self.folder(), exist_ok=True)
                except OSError as e2:
                    raise self._cannot_save(e2) from e2
                continue
            except PermissionError as e:
                # Windows 는 막 지워지는 중인 파일을 새로 만들 때도 권한 오류를 낸다 - 잠깐 다시 해 본다
                denied += 1
                if denied > 10 or (denied > 3 and not os.path.exists(lock)):
                    raise self._cannot_save(e) from e
                self.sleep(0.05)
                continue
            except OSError as e:
                raise self._cannot_save(e) from e
            else:
                try:
                    os.write(fd, (token + "\n").encode("utf-8"))
                except OSError as e:
                    os.close(fd)
                    try:
                        os.remove(lock)
                    except OSError:
                        pass
                    raise self._cannot_save(e) from e
                os.close(fd)
                return token
            if self._break_stale(lock):
                continue
            if time.monotonic() >= deadline:
                holder = _read_token(lock) or ""
                parts = holder.split("\t")
                who = f"\n(저장 중인 PC: {parts[0]}, {parts[3]})" if len(parts) >= 4 else ""
                raise StoreError("다른 PC가 설비 목록을 저장하고 있습니다. 잠시 뒤 다시 시도하세요.\n"
                                 f"{self.path}{who}")
            self.sleep(0.1)

    def _server_skew(self) -> float:
        """파일 서버 시계 - 이 PC 시계 (초). 잠금 파일의 시각은 서버 시계로 찍히므로, PC 시계가
        틀려 있어도 오래된 잠금을 바르게 가리도록 같은 폴더에 작은 파일을 만들어 서버 시각을 잰다."""
        if self._skew is None:
            probe = f"{self.lock_path()}.{_safe_name(socket.gethostname())}-{os.getpid()}.now"
            self._skew = 0.0
            try:
                fd = os.open(probe, os.O_CREAT | os.O_WRONLY | os.O_TRUNC)
                try:
                    os.write(fd, b"now")
                finally:
                    os.close(fd)
                self._skew = os.stat(probe).st_mtime - time.time()
            except OSError:
                pass
            finally:
                try:
                    os.remove(probe)
                except OSError:
                    pass
        return self._skew

    def _lock_age(self, path: str) -> float:
        """잠금 파일이 만들어진 뒤 지난 시간(초, 파일 서버 시계로). 파일이 없으면 FileNotFoundError."""
        return time.time() + self._server_skew() - os.stat(path).st_mtime

    def _break_stale(self, lock: str) -> bool:
        """저장 도중 꺼진 PC 가 남긴 잠금이면 치운다. True = 바로 다시 잡아 본다.
        False = 기다린다 (아직 살아 있는 잠금이거나, 치울 수 없는 잠금 - 기다리는 시간 제한에 맡긴다)."""
        try:
            if self._lock_age(lock) < LOCK_STALE:
                return False
        except FileNotFoundError:
            return True        # 그사이 풀렸다
        except OSError:
            return False
        aside = f"{lock}.{_safe_name(socket.gethostname())}-{os.getpid()}-{uuid.uuid4().hex[:8]}.stale"
        try:
            os.rename(lock, aside)
        except FileNotFoundError:
            return True        # 다른 PC 가 먼저 치웠다
        except OSError:
            return False       # 지울 권한이 없거나 누가 열고 있다 - 계속 두드리지 않고 기다린다
        try:
            fresh = self._lock_age(aside) < LOCK_STALE   # 이름을 바꿔도 시각은 그대로다
        except OSError:
            fresh = False
        if fresh:
            # 오래된 것을 보고 옮기는 사이 다른 PC 가 새로 잡은 잠금을 옮겼다 - 자리가 비어 있으면 되돌린다.
            # 그 자리도 이미 다른 PC 가 잡았으면 옮긴 것은 그대로 둔다 (지우지 않는다 - 주인이 저장 직전에 알아챈다).
            try:
                _rename_new(aside, lock)
            except OSError:
                pass
            return True
        try:
            os.remove(aside)
        except OSError:
            pass
        return True

    def _holds(self, token: str) -> bool:
        """이 잠금을 아직 갖고 있는지 (드물게 다른 PC 가 오래된 것으로 잘못 보고 치웠을 수 있다)."""
        for i in range(3):
            got = _read_token(self.lock_path())
            if got is not None:
                return got == token
            if not os.path.exists(self.lock_path()):
                return False
            self.sleep(0.05 * (i + 1))   # 다른 PC 가 마침 열고 있다
        return False                      # 끝내 읽지 못함 = 모름 - 남의 변경을 덮지 않게 저장을 멈춘다

    def _release(self, token: str) -> None:
        lock = self.lock_path()
        for i in range(6):   # Windows: 다른 PC·백신이 마침 열고 있으면 지우기를 거절한다 - 잠깐씩 다시
            got = _read_token(lock)
            if got is None and not os.path.exists(lock):
                return
            if got is not None and got != token:
                return       # 남의 잠금 (내 것은 이미 치워졌다)
            if got == token:
                try:
                    os.remove(lock)
                    return
                except FileNotFoundError:
                    return
                except OSError:
                    pass
            self.sleep(0.05 * (i + 1))

    # ------------------------------------------------------------ 쓰기 권한 ---

    def _probe_writable(self) -> bool:
        """이 계정이 목록을 바꿀 수 있는지. 파일 내용은 건드리지 않는다."""
        try:
            with open(self.path, "r+b"):
                pass
            return True
        except FileNotFoundError:
            pass
        except OSError as e:
            # 권한 오류일 때만 읽기 전용. 공유 위반·네트워크 오류는 "쓸 수 있음(모름)" - 실제 저장 때 구체 오류가 보인다
            return not _denied(e)
        folder = self.folder()
        if not os.path.isdir(folder):
            return True        # 폴더도 아직 없다 - 처음 저장할 때 만든다 (안 되면 그때 알린다)
        probe = os.path.join(folder, f".write_test_{_safe_name(socket.gethostname())}-{os.getpid()}")
        try:
            with open(probe, "w"):
                pass
        except OSError as e:
            return not _denied(e)
        try:
            os.remove(probe)
        except OSError:
            pass
        return True

    def check_writable(self) -> bool:
        try:
            self.read_only = not self._probe_writable()
        except Exception:
            self.read_only = False
        return not self.read_only

    def backup_dir(self) -> str:
        return os.path.join(self.folder(), "backup")

    @staticmethod
    def _merge_groups(stored, items: list[Equipment]) -> list[str]:
        """저장된 순서를 지키고, 목록에 없는데 설비가 쓰는 그룹은 뒤에 붙인다."""
        out: list[str] = []
        for g in stored:
            g = str(g).strip()
            if g and g not in out:
                out.append(g)
        extra = {e.group for e in items if e.group} - set(out)
        return out + sorted(extra, key=natural_key)

    def mtime(self) -> float:
        try:
            return os.stat(self.path).st_mtime
        except OSError:
            return 0.0

    def load(self) -> list[Equipment]:
        if not os.path.exists(self.path):
            if self.seen_file:
                # 읽던 파일이 안 보이면 대개 네트워크가 잠깐 끊긴 것이다. 빈 목록으로 여기면
                # 그다음 저장이 공유 목록 전체를 지워 버리므로, 오류로 다룬다.
                raise StoreError(
                    f"설비 목록 파일이 보이지 않습니다.\n{self.path}\n\n"
                    "공유 폴더라면 네트워크 연결을 확인하세요. 목록이 지워지지 않도록 지금은 저장하지 않습니다.")
            self.groups, self.lock = [], None
            self._base = None
            self.check_writable()
            return []
        try:
            with open(self.path, "r", encoding="utf-8-sig") as f:
                st = os.fstat(f.fileno())
                data = json.load(f)
            self._base = (st.st_mtime_ns, st.st_size)   # 저장 직전에 견준다 (그사이 다른 PC 가 바꿨는지)
            items = [Equipment.from_dict(d) for d in data["equipment"]]
            known = {f.name for f in fields(Equipment)}
            self.extra = {str(d.get("id")): {k: v for k, v in d.items() if k not in known}
                          for d in data["equipment"] if isinstance(d, dict) and d.get("id")}
            self.extra_top = {k: v for k, v in data.items() if k not in ("version", "groups", "equipment", "lock")}
            try:
                self.newer_format = int(data.get("version", 1)) > FORMAT_VERSION
            except (TypeError, ValueError):
                self.newer_format = False
            self.groups = self._merge_groups(data.get("groups") or [], items)
            self.lock = _valid_lock(data.get("lock"))
            self.seen_file = True
            self.check_writable()
            return items
        except OSError as e:
            raise StoreError(
                f"설비 목록 파일을 읽을 수 없습니다.\n{self.path}\n\n"
                f"공유 폴더에 둔 경우 네트워크 연결과 폴더 권한을 확인하세요.\n({os_error_text(e)})"
            ) from e
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            raise StoreError(
                f"설비 목록 파일이 손상되었습니다.\n{self.path}\n\n"
                f"같은 폴더의 '{os.path.basename(self.path)}.bak' 파일을 원래 이름으로 "
                f"바꾸면 직전 상태로 되돌릴 수 있습니다.\n({os_error_text(e)})"
            ) from e

    def _daily_backup(self) -> None:
        """그날 처음 바꾸기 직전의 목록을 backup/목록이름_날짜.json 으로 남기고, 오래된 것은 지운다.

        백업에 실패해도 저장은 계속한다 - 백업 때문에 일을 못 하면 안 된다.
        """
        if not os.path.exists(self.path):
            return
        stem = os.path.splitext(os.path.basename(self.path))[0]
        folder = self.backup_dir()
        target = os.path.join(folder, f"{stem}_{self.today()}.json")
        try:
            if os.path.exists(target):
                return
            os.makedirs(folder, exist_ok=True)
            shutil.copy2(self.path, target)
            pattern = re.compile(re.escape(stem) + r"_\d{4}-\d{2}-\d{2}\.json")
            dated = sorted(n for n in os.listdir(folder) if pattern.fullmatch(n))
            for name in dated[:-BACKUP_KEEP]:
                os.remove(os.path.join(folder, name))
        except OSError:
            pass

    def _write(self, items: list[Equipment], groups=None, lock=_KEEP) -> None:
        groups = self._merge_groups(self.groups if groups is None else groups, items)
        lock = self.lock if lock is self._KEEP else lock
        if self.newer_format:
            raise StoreError("이 설비 목록은 더 새 버전의 프로그램이 만든 것이라, 이 버전에서는 바꾸지 않습니다.\n"
                             "[더보기 > 업데이트 확인]으로 프로그램을 업데이트하세요.")
        if self.seen_file and not os.path.exists(self.path):
            raise StoreError(f"설비 목록 파일이 보이지 않아 저장하지 않았습니다.\n{self.path}\n\n"
                             "공유 폴더라면 네트워크 연결을 확인한 뒤 다시 시도하세요.")
        # 여러 PC 가 같은 공유 폴더에 동시에 저장해도 서로의 임시 파일을 덮지 않게 PC·프로세스마다 다른 이름
        tmp = f"{self.path}.{_safe_name(socket.gethostname())}-{os.getpid()}.tmp"
        try:
            os.makedirs(self.folder(), exist_ok=True)
            self._daily_backup()
            if os.path.exists(self.path):
                shutil.copy2(self.path, self.path + ".bak")
            data = {**self.extra_top, "version": FORMAT_VERSION, "groups": groups,
                    "equipment": [{**self.extra.get(e.id, {}), **asdict(e)} for e in items]}
            if lock:
                data["lock"] = lock
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
                f.flush()
                os.fsync(f.fileno())
            # 잠금을 아직 갖고 있고, 읽은 뒤로 파일이 그대로인지 (잠금을 오래 쥔 채 멈춘 사이 다른 PC 가
            # 오래된 잠금으로 보고 치운 뒤 저장했을 수 있다). load 없이 쓰는 경로는 견줄 기준이 없어 잠금만 본다.
            if self._token and (not self._holds(self._token)
                                or (self._base is not _UNSET and _file_sig(self.path) != self._base)):
                try:
                    os.remove(tmp)
                except OSError:
                    pass
                raise StoreError("다른 PC와 저장이 겹쳐 이번 변경은 저장하지 않았습니다. 다시 시도하세요.\n"
                                 f"{self.path}")
            _replace_retry(tmp, self.path)
            self._base = _UNSET   # 읽은 내용은 이제 낡았다 - 같은 잠금 안에서 또 쓰면 잠금만 본다
            self.groups, self.lock = groups, lock
            self.seen_file = True
        except OSError as e:
            try:
                os.remove(tmp)
            except OSError:
                pass
            raise StoreError(
                f"설비 목록 파일에 저장할 수 없습니다.\n{self.path}\n\n"
                f"폴더 쓰기 권한이 있는지, 공유 폴더라면 연결되어 있는지 확인하세요.\n({os_error_text(e)})"
            ) from e

    @staticmethod
    def _check(eq: Equipment, items: list[Equipment]) -> None:
        errors = validate(eq)
        key = eq.name.casefold()
        if any(o.id != eq.id and o.name.casefold() == key for o in items):
            errors.append(f"같은 설비명이 이미 있습니다: {eq.name}")
        if errors:
            raise StoreError("\n".join(errors))

    @_saving
    def add(self, eq: Equipment) -> None:
        items = self.load()
        self._check(eq, items)
        items.append(eq)
        self._write(items)

    @_saving
    def update(self, eq: Equipment, base: Equipment | None = None) -> None:
        """설비를 고친다. base(고치기 시작할 때의 내용)를 주면 실제로 바꾼 항목만 반영한다.

        수정 화면을 열어 둔 사이 다른 PC가 붙인 주의 표시나 옮긴 그룹을 덮어쓰지 않으려는 것이다.
        """
        items = self.load()
        cur = next((e for e in items if e.id == eq.id), None)
        if cur is None:
            raise StoreError("다른 PC에서 이미 삭제된 설비입니다. 목록을 새로 고쳤습니다.")
        if base is None:
            new = eq
        else:
            new = Equipment.from_dict(asdict(cur))
            for f in fields(Equipment):
                if getattr(eq, f.name) != getattr(base, f.name):
                    setattr(new, f.name, getattr(eq, f.name))
        self._check(new, items)
        items[items.index(cur)] = new
        self._write(items)

    @_saving
    def move(self, ids, group: str) -> int:
        """설비를 다른 그룹으로 옮긴다. 없는 그룹이면 새로 만든다. ("" = 그룹 없음)"""
        ids, group = set(ids), group.strip()
        items = self.load()
        moved = 0
        for e in items:
            if e.id in ids and e.group != group:
                e.group = group
                moved += 1
        if moved or (group and group not in self.groups):
            self._write(items, self.groups + [group])
        return moved

    @_saving
    def apply_groups(self, groups: list[str], assign: dict[str, str]) -> None:
        """그룹 관리 화면의 결과를 저장한다.

        groups: 그룹 이름과 순서, assign: {설비 id: 그룹}. assign 에 없는 설비
        (그 사이 다른 PC가 추가한 것)는 건드리지 않는다.
        """
        groups = self._merge_groups(groups, [])
        items = self.load()
        for e in items:
            if e.id in assign:
                g = assign[e.id].strip()
                e.group = g if g in groups else ""
        self._write(items, groups)

    @_saving
    def set_fields(self, ids, **fields) -> int:
        """여러 설비의 같은 항목을 한꺼번에 바꾼다 (주의 표시, 버튼 표시). 바뀐 설비 수를 돌려준다.

        update() 와 달리 다른 항목은 건드리지 않으므로, 그 사이 다른 PC가 고친 내용을 덮지 않는다.
        """
        ids = set(ids)
        items = self.load()
        changed = 0
        for e in items:
            if e.id not in ids:
                continue
            new = Equipment.from_dict({**asdict(e), **fields})
            if new != e:
                for k in fields:
                    setattr(e, k, getattr(new, k))
                changed += 1
        if changed:
            self._write(items)
        return changed

    @_saving
    def merge(self, items: list[dict], groups: list[str]) -> tuple[int, int]:
        """배포본의 설비 목록을 합친다: 같은 id 는 배포본 내용으로, 없는 것은 추가. (추가 수, 수정 수)

        같은 이름이 다른 id 로 이미 있으면(각자 따로 등록한 경우) 그 설비를 배포본 것으로 바꾼다.
        """
        mine = self.load()
        by_id = {e.id: i for i, e in enumerate(mine)}
        by_name = {e.name.casefold(): i for i, e in enumerate(mine)}
        added = updated = 0
        for d in items:
            eq = Equipment.from_dict(d)
            if validate(eq):
                continue
            i = by_id.get(eq.id, by_name.get(eq.name.casefold()))
            if i is None:
                mine.append(eq)
                added += 1
            elif mine[i] != eq:
                mine[i] = eq
                updated += 1
        if added or updated or [g for g in groups if g not in self.groups]:
            self._write(mine, self.groups + [g for g in groups if g not in self.groups])
        return added, updated

    @_saving
    def set_lock(self, pin: str | None) -> None:
        """편집 잠금 PIN 을 정한다. None 이면 잠금을 없앤다."""
        items = self.load()
        self._write(items, lock=make_lock(pin) if pin else None)

    @_saving
    def delete(self, ids) -> int:
        ids = set(ids)
        items = self.load()
        kept = [e for e in items if e.id not in ids]
        if len(kept) != len(items):
            self._write(kept)
        return len(items) - len(kept)

    @_saving
    def restore_items(self, eqs: list[Equipment]) -> tuple[int, list[str]]:
        """삭제한 설비를 같은 id 로 되살린다 (삭제 되돌리기). (되살린 수, 되살리지 못한 설비명)

        그사이 다른 PC 가 같은 이름을 새로 만들었거나 같은 id 가 이미 있으면 그 설비는 건너뛴다."""
        items = self.load()
        ids = {e.id for e in items}
        names = {e.name.casefold() for e in items}
        back, skipped = 0, []
        for e in eqs:
            if e.id in ids or e.name.casefold() in names:
                skipped.append(e.name)
                continue
            items.append(Equipment.from_dict(asdict(e)))
            ids.add(e.id)
            names.add(e.name.casefold())
            back += 1
        if back:
            self._write(items)
        return back, skipped

    def backups(self) -> list[tuple[str, str, int]]:
        """복원할 수 있는 백업: (경로, 보일 이름, 설비 수). 최근 것부터.

        backup/목록이름_날짜.json (그날 처음 바꾸기 직전) 과 목록이름.bak (바로 직전 저장 전)."""
        out = []
        stem = os.path.splitext(os.path.basename(self.path))[0]
        pattern = re.compile(re.escape(stem) + r"_(\d{4}-\d{2}-\d{2})\.json")
        folder = self.backup_dir()
        try:
            names = sorted((n for n in os.listdir(folder) if pattern.fullmatch(n)), reverse=True)
        except OSError:
            names = []
        candidates = [(self.path + ".bak", "바로 전 저장 직전")]
        candidates += [(os.path.join(folder, n), f"{pattern.fullmatch(n).group(1)} 처음 바꾸기 직전")
                       for n in names]
        for path, label in candidates:
            count = _count_items(path)
            if count is not None:
                try:
                    when = datetime.datetime.fromtimestamp(os.path.getmtime(path)).strftime("%m-%d %H:%M")
                except OSError:
                    when = ""
                out.append((path, f"{label}  ({when} 저장)" if when else label, count))
        return out

    @_saving
    def restore_backup(self, backup_path: str) -> int:
        """백업 파일의 설비 목록·그룹으로 되돌린다. 편집 잠금(PIN)은 지금 것을 그대로 둔다
        (예전 백업으로 잠금이 풀리거나 바뀌지 않게). 지금 목록은 .bak 과 날짜별 백업에 남는다. 설비 수를 돌려준다."""
        src = EquipmentStore(backup_path)
        try:
            items = src.load()
        except StoreError as e:
            raise StoreError(f"백업 파일을 읽을 수 없습니다.\n{backup_path}\n\n{e}") from e
        if not items and not os.path.exists(backup_path):
            raise StoreError(f"백업 파일이 없습니다.\n{backup_path}")
        self.load()                                  # 지금 파일 상태(잠금, 모르는 항목)를 읽어 둔다
        self.extra = {**self.extra, **src.extra}
        self._write(items, src.groups)
        return len(items)

    @_saving
    def import_csv(self, csv_path: str) -> tuple[int, int, list[str], dict[str, str]]:
        """설비명이 같으면 고치고 없으면 추가한다.

        (추가 수, 수정 수, 건너뛴 줄 설명, {설비 id: 비밀번호})
        비밀번호는 목록 파일에 넣지 않고 돌려주기만 한다 - 보관은 PasswordStore 몫.
        IP 열 없이 '설비명,비밀번호'만 있는 파일은 이미 등록된 설비에 비밀번호만 붙인다.
        이미 있는 설비는 CSV에 있는 열만 고치고, CSV에 없는 열은 그대로 둔다.
        주의 표시 열은 새로 추가하는 설비에만 쓴다 (이미 있는 설비의 표시는 프로그램에서 바꾼다).
        """
        rows, has_host = read_csv(csv_path)
        items = self.load()
        by_name = {e.name.casefold(): e for e in items}
        added = updated = 0
        problems = []
        passwords: dict[str, str] = {}
        for line_no, row in rows:
            password = row.pop("password", "").strip()
            if not has_host:
                name = row.get("name", "").strip()
                old = by_name.get(name.casefold())
                if not old:
                    problems.append(f"{line_no}번째 줄 ({name or '이름 없음'}): 등록되지 않은 설비명입니다.")
                elif password:
                    passwords[old.id] = password
                continue
            old = by_name.get(str(row.get("name", "")).strip().casefold())
            if old:
                # 이미 있는 설비: CSV에 없는 열(또는 칸이 모자란 줄)은 기존 값을 지킨다.
                # 주의 표시는 현장에서 그때그때 붙이는 것이라, 예전에 내보낸 CSV로 덮지 않는다.
                row.pop("caution", None)
                eq = Equipment.from_dict({**asdict(old), **row, "id": old.id})
            else:
                eq = Equipment.from_dict(row)
            errors = validate(eq)
            if errors:
                problems.append(f"{line_no}번째 줄 ({eq.name or '이름 없음'}): {errors[0]}")
                continue
            if old:
                items[items.index(old)] = eq
                updated += 1
            else:
                items.append(eq)
                added += 1
            by_name[eq.name.casefold()] = eq
            if password:
                passwords[eq.id] = password
        if added or updated:
            self._write(items)
        return added, updated, problems, passwords


_CSV_KEYS = {
    "설비명": "name", "이름": "name", "name": "name",
    "그룹": "group", "라인": "group", "group": "group",
    "ip": "host", "host": "host", "주소": "host", "ip주소": "host",
    "포트": "port", "port": "port",
    "os": "os", "운영체제": "os",
    "공유폴더": "share", "share": "share",
    "메모": "memo", "비고": "memo", "memo": "memo",
    "공유폴더사용": "share_enabled", "공유폴더버튼": "share_enabled",
    "주의": "caution", "주의표시": "caution", "caution": "caution",
    "rdp사용": "rdp_enabled", "원격데스크톱사용": "rdp_enabled", "rdp": "rdp_enabled",
    "상태확인": "check", "확인방식": "check", "check": "check",
    "비밀번호": "password", "vnc비밀번호": "password", "암호": "password",
    "password": "password", "pw": "password",
}


def read_csv(csv_path: str) -> tuple[list[tuple[int, dict]], bool]:
    """엑셀이 저장한 CSV(CP949)와 UTF-8 둘 다 읽는다. ([(줄 번호, 행)], IP 열이 있는지)"""
    try:
        with open(csv_path, "rb") as f:
            raw = f.read()
    except OSError as e:
        raise StoreError(f"CSV 파일을 열 수 없습니다.\n{csv_path}\n({os_error_text(e)})") from e
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp949", errors="replace")
    reader = csv.reader(io.StringIO(text, newline=""))
    header = next(reader, None)
    if header is None:
        raise StoreError("CSV 파일이 비어 있습니다.")
    keys = [_CSV_KEYS.get(h.strip().replace(" ", "").lower()) for h in header]
    if "name" not in keys or ("host" not in keys and "password" not in keys):
        raise StoreError(
            "CSV 첫 줄에 '설비명'과 'IP' 열이 있어야 합니다.\n"
            "첫 줄 예: " + ",".join(CSV_COLUMNS) + ",비밀번호\n\n"
            "비밀번호만 넣으려면 첫 줄을 '설비명,비밀번호'로 합니다."
        )
    rows = []
    for line_no, cells in enumerate(reader, start=2):
        if not any(c.strip() for c in cells):
            continue
        rows.append((line_no, {k: c for k, c in zip(keys, cells) if k}))
    return rows, "host" in keys


def export_csv(items: list[Equipment], csv_path: str, passwords: dict[str, str] | None = None) -> None:
    """엑셀에서 바로 열리도록 BOM 붙은 UTF-8로 쓴다.

    passwords({설비 id: 비밀번호})를 주면 맨 끝에 '비밀번호' 열을 붙인다 - [CSV 가져오기]가 그대로 읽는 모양.
    """
    try:
        with open(csv_path, "w", encoding="utf-8-sig", newline="") as f:
            w = csv.writer(f)
            w.writerow(CSV_COLUMNS + (("비밀번호",) if passwords is not None else ()))
            for e in items:
                row = [e.name, e.group, e.host, e.port, e.os, e.share, e.memo,
                       "Y" if e.share_enabled else "N", e.caution,
                       "Y" if e.rdp_enabled else "N",
                       {"auto": "자동", "port": "포트", "ping": "ping", "off": "안함"}[e.check]]
                if passwords is not None:
                    row.append(passwords.get(e.id, ""))
                w.writerow(row)
    except OSError as e:
        raise StoreError(
            f"CSV 파일을 저장할 수 없습니다.\n{csv_path}\n\n"
            f"같은 파일이 엑셀에 열려 있으면 닫고 다시 시도하세요.\n({os_error_text(e)})"
        ) from e


# --------------------------------------------------------------- VNC ---

_PF = (r"C:\Program Files", r"C:\Program Files (x86)")

# args: 접속 인자, pw: 비밀번호를 저장해 둔 설비에만 덧붙이는 인자("" = 명령줄 전달 불가)
# quiet: 접속 도중 뜨는 "연결 중" 상태창을 끄는 인자 (그런 창과 옵션이 있는 뷰어만)
VIEWERS = {
    "tightvnc": {
        "label": "TightVNC",
        "args": "-host={host} -port={port}",
        "pw": "-password={password}",
        "paths": [p + r"\TightVNC\tvnviewer.exe" for p in _PF],
    },
    "ultravnc": {
        "label": "UltraVNC",
        "args": "-connect {host}::{port}",
        "pw": "-password {password}",
        "quiet": "-nostatus",
        # 1.8 이후 설치 프로그램은 uvnc\UltraVNC, 그 전은 uvnc bvba\UltraVNC 에 깐다
        "paths": [p + sub for sub in (r"\uvnc\UltraVNC\vncviewer.exe", r"\uvnc bvba\UltraVNC\vncviewer.exe",
                                     r"\UltraVNC\vncviewer.exe") for p in _PF],
    },
    "realvnc": {
        "label": "RealVNC Viewer",
        "args": "{host}::{port}",
        "pw": "",
        "paths": [p + r"\RealVNC\VNC Viewer\vncviewer.exe" for p in _PF],
    },
    "tigervnc": {
        "label": "TigerVNC",
        # TigerVNC 뷰어는 기본이 "단독 접속"이라 같은 설비에 붙어 있던 다른 사람을 끊는다 -> 공유 접속으로
        "args": "-Shared {host}::{port}",
        "pw": "",
        "paths": [p + r"\TigerVNC\vncviewer.exe" for p in _PF],
    },
    "custom": {"label": "직접 입력", "args": "", "pw": "", "paths": []},
}


# 여러 뷰어가 깔린 PC 에서 고르는 순서 (부서 PC 는 주로 UltraVNC). 화면의 뷰어 목록 순서는 VIEWERS 를 따른다.
DETECT_ORDER = ("ultravnc", "tightvnc", "tigervnc", "realvnc")


def detect_viewer(prefer: str | None = None) -> tuple[str, str] | None:
    """설치된 뷰어를 찾아 (종류, 경로)를 돌려준다. prefer 종류가 깔려 있으면 그것을 먼저 고른다."""
    order = ([prefer] if prefer in VIEWERS else []) + [k for k in DETECT_ORDER if k != prefer]
    for key in order:
        for p in VIEWERS[key]["paths"]:
            if os.path.isfile(p):
                return key, p
    return None


def _fill(template: str, values: dict) -> list[str]:
    # 빈칸으로 먼저 자른 뒤 채운다 - 비밀번호에 빈칸이 있어도 인자 하나로 남는다.
    out = []
    for token in template.split():
        for k, v in values.items():
            token = token.replace("{" + k + "}", v)
        out.append(token)
    return out


@dataclass
class Config:
    viewer_type: str = "tightvnc"
    viewer_path: str = ""
    extra_args: str = ""
    custom_args: str = "{host}::{port}"
    custom_pw_args: str = ""
    equipment_file: str = ""
    check_on_start: bool = True
    check_timeout: float = 1.5
    show_share: bool = True        # 공유폴더 버튼을 화면에 보일지 (전체)
    title_with_name: bool = True   # VNC 창 제목에 설비명을 붙일지
    quiet_connect: bool = True     # 접속 도중 뜨는 상태창을 숨길지
    show_rdp: bool = False         # 원격 데스크톱(RDP) 버튼을 화면에 보일지 (전체)
    auto_check_minutes: int = 1    # 몇 분마다 상태를 다시 확인할지 (0 = 하지 않음)
    connection_log: bool = True    # 접속 이력을 남길지
    update_folder: str = ""        # 새 버전을 받아 올 서버(공유) 폴더. 비우면 업데이트를 확인하지 않는다

    def quiet_args(self) -> list[str]:
        if not self.quiet_connect or self.viewer_type == "custom":
            return []
        return VIEWERS.get(self.viewer_type, {}).get("quiet", "").split()

    def templates(self) -> tuple[str, str]:
        if self.viewer_type == "custom":
            return self.custom_args, self.custom_pw_args
        v = VIEWERS.get(self.viewer_type, VIEWERS["tightvnc"])
        return v["args"], v["pw"]

    def supports_password(self) -> bool:
        return bool(self.templates()[1].strip())


def build_command(cfg: Config, eq: Equipment, password: str = "") -> list[str]:
    """뷰어 실행 인자 목록. 셸을 거치지 않으므로 따옴표 처리가 필요 없다."""
    if not cfg.viewer_path:
        raise StoreError(
            "VNC 뷰어 프로그램 경로가 설정되지 않았습니다.\n"
            "[더보기 > 설정]에서 뷰어 실행 파일(예: tvnviewer.exe)을 지정하세요."
        )
    errors = validate(eq)
    if errors:
        raise StoreError("\n".join(errors))
    args, pw = cfg.templates()
    values = {"host": eq.host, "port": str(eq.port), "name": eq.name}
    cmd = [cfg.viewer_path] + _fill(args, values)
    if password and pw.strip():
        cmd += _fill(pw, {**values, "password": password})
    return cmd + cfg.quiet_args() + cfg.extra_args.split()


def is_reachable(host: str, port: int, timeout: float = 1.5) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except (OSError, ValueError, OverflowError):   # 잘못 적힌 주소·포트도 "응답 없음"
        return False


def probe(method: str, host: str, port: int, timeout: float = 1.5) -> bool:
    """상태 확인 한 번 (check_method 가 고른 방식으로). 프로그램과 서버 점검 도구가 같은 것을 쓴다."""
    if method == "off":
        return False
    return ping(host, timeout) if method == "ping" else is_reachable(host, port, timeout)


def ping(host: str, timeout: float = 1.5) -> bool:
    """ICMP 응답(ping)이 오는지. VNC 서버를 건드리지 않으므로 서버가 이 PC 를 막을 일이 없다."""
    try:
        ip = socket.gethostbyname(host)
    except (OSError, UnicodeError, ValueError):
        return False
    try:
        if sys.platform == "win32":
            return _ping_windows(ip, timeout)
        return _ping_other(ip, timeout)
    except Exception:   # 어떤 이유로든 확인하지 못하면 "응답 없음"
        return False


def _ping_windows(ip: str, timeout: float) -> bool:
    """Windows 의 IcmpSendEcho 를 직접 부른다 - 관리자 권한도, ping.exe 창도 필요 없다."""
    import ctypes
    from ctypes import wintypes
    api = ctypes.WinDLL("iphlpapi")
    api.IcmpCreateFile.restype = wintypes.HANDLE
    api.IcmpCloseHandle.argtypes = [wintypes.HANDLE]
    api.IcmpSendEcho.argtypes = [wintypes.HANDLE, ctypes.c_ulong, ctypes.c_void_p, wintypes.WORD,
                                 ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, wintypes.DWORD]
    api.IcmpSendEcho.restype = wintypes.DWORD
    handle = api.IcmpCreateFile()
    if not handle or handle == ctypes.c_void_p(-1).value:
        return False
    try:
        data = b"EquipmentRemote"
        reply = ctypes.create_string_buffer(256)
        addr = struct.unpack("<I", socket.inet_aton(ip))[0]   # 메모리에 네트워크 순서 그대로
        n = api.IcmpSendEcho(handle, addr, data, len(data), None, reply, len(reply), int(timeout * 1000))
        # ICMP_ECHO_REPLY: Address(4) Status(4) ... Status 0 = 응답 받음 (중간 라우터의 "도달 불가"는 아님)
        return n > 0 and struct.unpack_from("<I", reply.raw, 4)[0] == 0
    finally:
        api.IcmpCloseHandle(handle)


def _ping_other(ip: str, timeout: float) -> bool:
    """Windows 가 아닐 때 (개발·시험용): ping 명령, 없으면 ICMP 소켓."""
    try:
        r = subprocess.run(["ping", "-c", "1", "-W", str(max(1, round(timeout))), ip],
                           stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                           timeout=timeout + 2)
        return r.returncode == 0
    except FileNotFoundError:
        pass
    for kind in (socket.SOCK_DGRAM, socket.SOCK_RAW):   # 권한 없는 ICMP, 안 되면 raw (관리자)
        try:
            s = socket.socket(socket.AF_INET, kind, socket.IPPROTO_ICMP)
        except OSError:
            continue
        with s:
            ident = os.getpid() & 0xFFFF
            body = b"EquipmentRemote"
            head = struct.pack("!BBHHH", 8, 0, 0, ident, 1)
            csum = _checksum(head + body)
            s.settimeout(timeout)
            s.sendto(struct.pack("!BBHHH", 8, 0, csum, ident, 1) + body, (ip, 0))
            end = time.monotonic() + timeout
            while time.monotonic() < end:
                try:
                    pkt, (src, _p) = s.recvfrom(1024)
                except OSError:
                    return False
                icmp = pkt[20:] if kind == socket.SOCK_RAW else pkt
                if src == ip and icmp[:1] == b"\x00":   # echo reply
                    return True
            return False
    return False


def _checksum(data: bytes) -> int:
    if len(data) % 2:
        data += b"\0"
    total = sum(struct.unpack(f"!{len(data) // 2}H", data))
    total = (total >> 16) + (total & 0xFFFF)
    total += total >> 16
    return ~total & 0xFFFF


# --------------------------------------------------------------- 설정 ---

DATA_FOLDER = "설비원격접속"


def exe_dir() -> str:
    """exe(또는 실행 스크립트)가 놓인 폴더."""
    if getattr(sys, "frozen", False):
        return os.path.dirname(os.path.abspath(sys.executable))
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def app_dir() -> str:
    """설정·비밀번호·즐겨찾기를 두는 폴더.

    exe 옆에 config.ini 가 이미 있으면(예전부터 그 폴더에서 쓰던 경우) 그 폴더를 그대로 쓰고,
    없으면 사람마다 따로인 %LOCALAPPDATA%\설비원격접속 을 쓴다. 그래서 exe 하나를 공유 폴더에
    두고 여러 사람이 실행해도 설정이 섞이지 않고, 쓰기 권한이 없는 폴더에서도 돈다.
    """
    here = exe_dir()
    if os.path.exists(os.path.join(here, "config.ini")):
        return here
    base = os.environ.get("LOCALAPPDATA") or os.path.join(os.path.expanduser("~"), ".local", "share")
    path = os.path.join(base, DATA_FOLDER)
    try:
        os.makedirs(path, exist_ok=True)
    except OSError:
        return here
    return path


def resource_path(name: str) -> str:
    """exe 안에 넣어 둔 파일(사용법, CSV 양식)의 경로."""
    return os.path.join(getattr(sys, "_MEIPASS", exe_dir()), name)


def _read_text(path: str) -> str:
    with open(path, "rb") as f:
        raw = f.read()
    try:
        return raw.decode("utf-8-sig")  # 메모장이 붙인 BOM 포함
    except UnicodeDecodeError:
        return raw.decode("cp949", errors="replace")


def load_config(path: str) -> Config:
    cfg = Config()
    if not os.path.exists(path):
        return cfg
    cp = configparser.ConfigParser(interpolation=None)
    try:
        cp.read_string(_read_text(path))
    except (OSError, configparser.Error) as e:
        raise StoreError(
            f"설정 파일을 읽을 수 없습니다.\n{path}\n\n"
            f"파일을 지우고 다시 실행하면 기본 설정으로 새로 만들어집니다.\n({os_error_text(e)})"
        ) from e
    g = lambda s, k, d: cp.get(s, k, fallback=d).strip()
    cfg.viewer_type = g("viewer", "type", cfg.viewer_type).lower()
    if cfg.viewer_type not in VIEWERS:
        cfg.viewer_type = "custom"
    cfg.viewer_path = clean_path(g("viewer", "path", ""))
    cfg.extra_args = g("viewer", "extra_args", "")
    cfg.custom_args = g("viewer", "custom_args", cfg.custom_args)
    cfg.custom_pw_args = g("viewer", "custom_password_args", "")
    cfg.equipment_file = clean_path(g("data", "equipment_file", ""))
    cfg.check_on_start = _to_bool(g("status", "check_on_start", "yes"))
    cfg.show_share = _to_bool(g("ui", "show_share_button", "yes"))
    cfg.title_with_name = _to_bool(g("viewer", "title_with_name", "yes"))
    cfg.quiet_connect = _to_bool(g("viewer", "quiet_connect", "yes"))
    cfg.show_rdp = _to_bool(g("ui", "show_rdp_button", "no"))
    cfg.connection_log = _to_bool(g("data", "connection_log", "yes"))
    cfg.update_folder = clean_path(g("data", "update_folder", ""))
    try:
        cfg.check_timeout = min(10.0, max(0.3, float(g("status", "timeout_seconds", "1.5"))))
    except ValueError:
        pass
    try:
        cfg.auto_check_minutes = min(60, max(0, int(float(g("status", "auto_check_minutes", "1")))))
    except ValueError:
        pass
    return cfg


def save_config(cfg: Config, path: str) -> None:
    text = f"""; 설비 원격 접속 설정 파일 (프로그램의 [더보기 > 설정] 화면에서 바꾸는 것을 권장합니다)

[viewer]
; VNC 뷰어 종류: tightvnc / ultravnc / realvnc / tigervnc / custom
type = {cfg.viewer_type}
; 뷰어 실행 파일의 전체 경로
path = {cfg.viewer_path}
; 모든 접속에 덧붙일 추가 옵션 (없으면 비워 둠)
extra_args = {cfg.extra_args}
; type = custom 일 때만 쓰는 인자 형식. {{host}} {{port}} {{password}} 자리에 값이 들어갑니다.
custom_args = {cfg.custom_args}
custom_password_args = {cfg.custom_pw_args}
; VNC 창의 제목 표시줄 앞에 [설비명] 을 붙일지 (yes / no)
title_with_name = {"yes" if cfg.title_with_name else "no"}
; 접속 도중 뜨는 "연결 중" 상태창을 숨길지 (yes / no). UltraVNC 에 적용됩니다.
quiet_connect = {"yes" if cfg.quiet_connect else "no"}

[data]
; 설비 목록 파일 위치. 비워 두면 이 설정 파일과 같은 폴더의 equipment.json 을 씁니다.
; 여러 PC가 같은 목록을 쓰려면 공유 폴더 경로를 적습니다. 예: \\\\서버\\공유\\equipment.json
equipment_file = {cfg.equipment_file}
; 접속 이력을 설비 목록 파일과 같은 폴더에 달마다 CSV로 남길지 (yes / no)
connection_log = {"yes" if cfg.connection_log else "no"}
; 새 버전을 받아 올 서버(공유) 폴더. 예: \\\\서버\\공유\\원격접속\\update  (비우면 업데이트 확인 안 함)
update_folder = {cfg.update_folder}

[ui]
; 설비 버튼에 공유폴더 아이콘을 보일지 (yes / no). no 로 하면 모든 설비에서 사라집니다.
show_share_button = {"yes" if cfg.show_share else "no"}
; Windows 설비 버튼에 원격 데스크톱(RDP) 아이콘을 보일지 (yes / no)
show_rdp_button = {"yes" if cfg.show_rdp else "no"}

[status]
; 프로그램을 켤 때 각 설비의 VNC 포트 응답을 확인할지 (yes / no)
check_on_start = {"yes" if cfg.check_on_start else "no"}
; 설비 한 대의 응답을 기다리는 시간(초)
timeout_seconds = {cfg.check_timeout:g}
; 몇 분마다 상태를 다시 확인할지 (0 = 하지 않음)
auto_check_minutes = {cfg.auto_check_minutes}
"""
    try:
        with open(path, "w", encoding="utf-8", newline="\r\n") as f:
            f.write(text)
    except OSError as e:
        raise StoreError(
            f"설정 파일을 저장할 수 없습니다.\n{path}\n\n"
            f"프로그램을 쓰기 가능한 폴더(예: 바탕 화면, D:\\Tools)로 옮긴 뒤 다시 실행하세요.\n({os_error_text(e)})"
        ) from e


def equipment_file(cfg: Config) -> str:
    return cfg.equipment_file or os.path.join(app_dir(), "equipment.json")

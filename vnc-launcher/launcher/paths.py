r"""경로 정리와 오류 문구.

1) 파이썬은 파일 오류를 보여 줄 때 경로를 repr 로 찍어 역슬래시를 두 배로 보인다
   (\\서버\공유 → '\\\\서버\\공유'). 그 문구를 보고 경로를 그대로 옮겨 적으면 정말로 역슬래시가
   네 개인 경로가 저장되어 폴더를 찾지 못한다. → os_error_text 는 경로를 한 번, 있는 그대로 보인다.
2) 이미 그렇게 저장된 경로는 clean_path 가 바로잡는다: 맨 앞의 \\\\(3개 이상)는 \\ 로,
   중간의 \\ (2개 이상)는 \ 하나로. 앞뒤 빈칸과 따옴표도 뗀다.
"""
from __future__ import annotations

import re

_LEAD = re.compile(r"^[\\/]{3,}")          # \\\\서버 → \\서버 (UNC 는 정확히 두 개)
_INNER = re.compile(r"(?<!^)\\{2,}")       # 중간의 \\ → \


def clean_path(path: str) -> str:
    r"""C:\\Tools\\a.exe → C:\Tools\a.exe,  \\\\서버\\공유 → \\서버\공유,  "\\서버\공유" → \\서버\공유."""
    p = (path or "").strip().strip('"').strip()
    if not p:
        return ""
    unc = p.startswith(("\\\\", "//"))
    if unc:
        p = _LEAD.sub("", p)
        p = p.lstrip("\\/")
        p = _INNER.sub(r"\\", p)
        return "\\\\" + p
    return _INNER.sub(r"\\", p)


# 자주 만나는 Windows 오류 번호 → 사람이 할 일
_HINTS = {
    2: "파일이 없습니다",
    3: "폴더를 찾을 수 없습니다. 경로를 확인하세요",
    5: "접근 권한이 없습니다. 폴더 권한을 확인하세요",
    32: "다른 프로그램(또는 다른 PC)이 그 파일을 쓰는 중입니다. 잠시 뒤 다시 시도하세요",
    53: "네트워크 경로를 찾을 수 없습니다. 서버 이름과 네트워크 연결을 확인하세요",
    64: "네트워크 연결이 끊겼습니다. 잠시 뒤 다시 시도하세요",
    67: "네트워크 이름(공유 이름)을 찾을 수 없습니다. 공유 폴더 이름을 확인하세요",
    86: "네트워크 암호가 맞지 않습니다. 탐색기로 그 폴더를 한 번 열어 로그인하세요",
    1326: "사용자 이름 또는 암호가 맞지 않습니다. 탐색기로 그 폴더를 한 번 열어 로그인하세요",
    1219: "같은 서버에 다른 계정으로 이미 연결돼 있습니다. 탐색기의 연결을 끊고 다시 시도하세요",
}


def os_error_text(e: BaseException) -> str:
    """오류를 사람이 읽을 한 줄로. 파일 오류는 경로를 빼고(경로는 문구 위에 따로 적는다) 이유와 번호만."""
    if isinstance(e, OSError):
        code = getattr(e, "winerror", None) or e.errno
        reason = _HINTS.get(getattr(e, "winerror", None) or -1) or (e.strerror or "").strip() or e.__class__.__name__
        if getattr(e, "winerror", None):
            return f"{reason} (Windows 오류 {e.winerror})"
        return f"{reason} (오류 {code})" if code else reason
    return str(e)

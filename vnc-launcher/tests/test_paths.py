r"""경로 정리와 오류 문구 (launcher/paths.py).

파이썬 오류 문구는 경로의 역슬래시를 두 배로 보인다 (\\서버 → '\\\\서버'). 그것을 보고 옮겨 적은
'역슬래시 4개' 경로 때문에 업데이트 폴더를 찾지 못한 일이 있었다."""
import pytest

from launcher import core
from launcher.paths import clean_path, os_error_text


@pytest.mark.parametrize("raw, want", [
    (r"\\\\fileserver\\설비팀\\update", r"\\fileserver\설비팀\update"),   # 오류 문구에서 옮겨 적은 모양
    (r"\\fileserver\설비팀\update", r"\\fileserver\설비팀\update"),       # 바른 것은 그대로
    (r'  "\\fileserver\설비팀"  ', r"\\fileserver\설비팀"),               # 따옴표·빈칸
    (r"\\\fileserver\share", r"\\fileserver\share"),                      # 셋도 둘로
    (r"C:\\Tools\\EquipmentRemote.exe", r"C:\Tools\EquipmentRemote.exe"),
    (r"C:\Program Files\uvnc\UltraVNC\vncviewer.exe", r"C:\Program Files\uvnc\UltraVNC\vncviewer.exe"),
    (r"Z:\update", r"Z:\update"),
    ("", ""),
])
def test_clean_path(raw, want):
    assert clean_path(raw) == want
    assert clean_path(clean_path(raw)) == want          # 여러 번 해도 같다


class WinErr(OSError):
    def __init__(self, winerror, filename):
        super().__init__(2, "원문", filename)
        self.winerror = winerror


def test_error_text_never_shows_doubled_backslashes():
    e = WinErr(53, r"\\fileserver\설비팀\update\EquipmentRemote.exe")
    text = os_error_text(e)
    assert "fileserver" not in text and "\\" not in text   # 경로는 빼고 (문구 위에 그대로 적는다)
    assert "네트워크 경로를 찾을 수 없습니다" in text and "Windows 오류 53" in text


@pytest.mark.parametrize("code, word", [(5, "권한"), (32, "쓰는 중"), (67, "공유 이름"), (1326, "암호")])
def test_error_text_explains_common_network_errors(code, word):
    assert word in os_error_text(WinErr(code, r"\\s\x"))


def test_error_text_other_errors():
    assert os_error_text(ValueError("깨진 파일")) == "깨진 파일"
    assert "No such file" in os_error_text(FileNotFoundError(2, "No such file or directory", "/x"))


def test_config_with_doubled_backslashes_is_fixed_on_load(tmp_path):
    ini = tmp_path / "config.ini"
    ini.write_text("[viewer]\ntype = ultravnc\npath = C:\\\\uvnc\\\\vncviewer.exe\n"
                   "[data]\nequipment_file = \\\\\\\\fileserver\\\\list\\\\equipment.json\n"
                   "update_folder = \\\\\\\\fileserver\\\\update\n", encoding="utf-8")
    cfg = core.load_config(str(ini))
    assert cfg.update_folder == r"\\fileserver\update"
    assert cfg.equipment_file == r"\\fileserver\list\equipment.json"
    assert cfg.viewer_path == r"C:\uvnc\vncviewer.exe"
    core.save_config(cfg, str(ini))                     # 저장하면 바로잡힌 값이 남는다
    assert "update_folder = \\\\fileserver\\update" in ini.read_text(encoding="utf-8")

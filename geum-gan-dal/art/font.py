# index.html에 쓰인 글자만 남긴 픽셀 글꼴을 만든다. 문구를 바꾼 뒤 실행: python3 art/font.py <galmuri/dist 폴더>  (npm pack galmuri, pip install fonttools brotli)
import re, subprocess, sys
from pathlib import Path
here = Path(__file__).parent
text = re.sub(r'<style id="skin">.*?</style>|<script id="art">.*?</script>', '', (here / '../index.html').read_text('utf8'), flags=re.S)
keep = ''.join(sorted(set(text) | {chr(c) for c in range(32, 127)}))
(here / 'glyphs.txt').write_text(keep, 'utf8')
for k in ['14', '11', '11-Bold']:
    subprocess.run([sys.executable, '-m', 'fontTools.subset', f'{sys.argv[1]}/Galmuri{k}.ttf', f'--text={keep}', '--flavor=woff2', f'--output-file={here}/g{k}.woff2', '--layout-features=', '--no-hinting'], check=True)
    print(k, (here / f'g{k}.woff2').stat().st_size)

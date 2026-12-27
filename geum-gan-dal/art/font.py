# index.html과 src의 놀이에 쓰인 글자만 남긴 픽셀 글꼴을 만든다. 문구를 바꾼 뒤 실행: python3 art/font.py <galmuri/dist 폴더>  (npm pack galmuri, pip install fonttools brotli)
import re, subprocess, sys
from pathlib import Path
here = Path(__file__).parent
text = re.sub(r'<style id="skin">.*?</style>|<script id="art">.*?</script>', '', (here / '../index.html').read_text('utf8'), flags=re.S) + ''.join(p.read_text('utf8') for p in sorted((here / '../src').glob('*.[jc]s*')) if p.suffix != '.json')
keep = ''.join(sorted(set(text) | {chr(c) for c in range(32, 127)}))
(here / 'glyphs.txt').write_text(keep, 'utf8')
for k in ['14', '11', '11-Bold']:
    subprocess.run([sys.executable, '-m', 'fontTools.subset', f'{sys.argv[1]}/Galmuri{k}.ttf', f'--text={keep}', '--flavor=woff', f'--output-file={here}/g{k}.woff', '--layout-features=', '--no-hinting'], check=True)
    print(k, (here / f'g{k}.woff').stat().st_size)

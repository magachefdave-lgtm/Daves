# 그림 만드는 법

게임에 들어가는 그림은 모두 이 폴더에서 직접 만든 것이다. 남의 그림을 가져온 것은 없다(글꼴만 Galmuri, SIL OFL 1.1).
입체로 빚어 빛을 셈한 뒤 낮은 해상도로 뽑고, 정한 색으로 모으고, 윤곽을 그어 픽셀 그림으로 바꾼다.

| 폴더 | 만드는 것 | 결과 |
|---|---|---|
| `scene/` | 마을 비탈과 집 여섯 채(네 단계), 가마, 하늘 여덟 가지, 달, 단추 틀 | `pics/town·homes·kiln0·kiln1·bits·sky.png`, `spots.json`, `frames.json` |
| `people/` | 손님 얼굴 네 사람(표정 셋), 마을을 걷는 주민, 작은 아이콘 | `pics/people.png`, `people.json`, `icons.json` |
| `works/` | 작품 270가지와 생그릇 하나(큰 그림 144칸, 작은 그림 32칸) | `works/data.js` |

모습 열여섯 가지, 등급, 금으로 이은 자리, 불꽃은 그림이 아니라 게임이 그때그때 그린다(`index.html`의 `Works`와 `Draw`).

## 평소에 하는 일

- 문구를 바꿨을 때: `python3 art/font.py <galmuri의 dist 폴더>` 다음 `node art/build.mjs`. 글꼴에는 쓰는 글자만 들어 있다.
- `pics/`나 `works/data.js`를 바꿨을 때: `node art/build.mjs`.
- 작품을 새로 그렸을 때: 이름은 `index.html`의 규칙 블록 `FORMS`에, 말풍선 자리(`works/talk.json`)와 눈의 자리(`works/face.json`, +13부터)는 `Works`의 `TALK`와 `FACE`에 손으로 옮겨 적는다.

## 그림을 처음부터 다시 만들 때

Python 3.11 이상과 `pip install bpy numpy pillow scipy`가 필요하다(블렌더를 따로 깔지 않는다). 마을은 코어 네 개에서 30분쯤 걸린다.

```
cd art/scene && python frames.py && python vex.py base && python vex.py 012345 && python kiln.py k0 k1 kd
cd ../people && python faces.py && python folk.py && python build.py
cd ../works  && node extract.mjs && python build.py
cd ../scene  && python pack.py . ../pics && python icons2.py ../pics/icons.json
```

렌더 결과(`*.exr`, `*.npy`, `vr/`, `tmp/`, `cache/`)는 크기가 커서 저장소에 넣지 않는다. 위 순서는 만들 때 쓴 명령을 적은 것이고, 빈 자리에서 한 번에 돌려 보지는 않았다. 사이에 빠진 것이 있으면 각 파일 첫 줄의 설명을 따른다.

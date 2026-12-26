# run.sh 파일 이름1 이름2 [표정]: 두 갈래로 나눠 굽는다
. "$(dirname "$0")/env.sh"; cd "$(dirname "$0")"
python3 $1.py $2 $4 >$S/art/a.log 2>&1 & [ -n "$3" ] && python3 $1.py $3 $4 >$S/art/b.log 2>&1 & wait; grep -h Error -B4 $S/art/a.log $S/art/b.log

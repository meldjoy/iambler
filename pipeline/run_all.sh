export OMP_WAIT_POLICY=PASSIVE KMP_BLOCKTIME=0
V="python3 -I pipeline/13_verse_model.py out"
$V prose_then_verse 4 8 > out/v1.log 2>&1
$V gentle_frozen 4 1.5 > out/v4.log 2>&1
$V gentle_all 4 1.5 > out/v5.log 2>&1
$V verse_only 0 8 > out/v2.log 2>&1
$V no_german 4 6 > out/v3.log 2>&1
cp out/word_model.log out/word_model_1.log; cp out/word_model_report.json out/word_model_report_1.json
python3 -I pipeline/10_word_model.py out/lex out 10 out/word_model.pt > out/word_model.log 2>&1
echo finished > out/ALLDONE

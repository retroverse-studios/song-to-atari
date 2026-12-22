"""Asks Two Voices' own compiler about songs, for make test. Only reads ../two-voices.

  songc_check.py parse FILE...    each song's notes, tuning and events as songc.py has them
  songc_check.py compile FILE...  the same, after a whole dry-run compile of each file"""
import json, os, sys, tempfile
sys.dont_write_bytecode = True
sys.path.insert(0, os.environ.get("TWO_VOICES", "../two-voices") + "/tools")
import songc

seen, search = {}, songc.optimise           # the compile and the report share one search
def optimise(mel, bass, *rest):
    key = (tuple(mel), tuple(bass), rest)
    if key not in seen:
        seen[key] = search(mel, bass, *rest)
    return seen[key]
songc.optimise = optimise

out = []
for path in sys.argv[2:]:
    vol = songc.parse_file(path)
    if sys.argv[1] == "compile":
        with tempfile.TemporaryDirectory() as d:
            songc.compile_volume(vol, d)
    for s in vol["songs"]:
        if s.get("round"):
            continue
        notes, lens = songc.parse_melody(s)
        mel, bass = [(n["midi"], n["units"]) for n in notes], songc.parse_chords(s, lens)
        leans = tuple(n["lean"] for n in notes)
        r = songc.optimise(mel, bass, songc.BASS_MODES, songc.BASS_RANGE, songc.parse_transpose(s), leans)
        fpu = int(s["tempo"]) / 4
        out.append({"title": s["title"], "time": s["time"], "tempo": int(s["tempo"]), "mel": mel, "leans": leans, "transpose": songc.parse_transpose(s), "bass": bass,
                    "key": r["transpose"], "octave": r["bass_octave"], "shift": r["detune"], "worst": r["mel_max"],
                    "events": [songc.to_events(r[k], fpu, s["title"]) for k in ("mel", "bass")]})
print(json.dumps(out))

"""Voiceover for the challenge cuts -> public/vo/<cut>/NN.mp3 + vo.json (durations), with edge-tts.
   python scripts/vo2.py sentry|presage
Lines that already exist are kept, so regenerating one line means deleting its file."""
import asyncio, json, subprocess, sys, pathlib
import edge_tts

CUTS = {
  "sentry": ("en-US-AndrewMultilingualNeural", "+6%", [
    "Our AI coach reads how a singer breathes, and pencils breath marks onto their lyrics.",
    "But one song took fifty-four seconds. Then it gave up.",
    "No crash. No error. Every request: two hundred, OK.",
    "So we traced every step with Sentry.",
    "Every model call. Every tool call. Every token. Adaption isn't auto-instrumented, so we wrote those spans ourselves.",
    "The trace showed why. From round three, every reply hit twelve hundred tokens, and stopped. Finish reason: length. The model was thinking itself out of room.",
    "We raised the budget, and told it to act. Twelve rounds became five. Fifty-four seconds, twenty-six. And it finished, every time.",
    "Conversations flagged one take with five errors. The coach kept asking for lyric lines that didn't exist. Now it knows up front.",
    "On Claude, the spans showed what prompt caching saves. Thirty-seven percent a run, back under budget.",
    "And when a singer taps thumbs down, it lands on the exact trace that wrote the plan.",
    "Breath Map. Every breath, traced with Sentry.",
  ]),
  "presage": ("en-US-EmmaMultilingualNeural", "+4%", [
    "I always run out of air on that line.",
    "Every singer knows where it hurts. Not why. Breath is the part of singing nobody can see.",
    "A voice teacher watches your chest and belly. Most singers practise alone.",
    "Breath Map gives them that teacher's eyes. With just a webcam.",
    "Presage SmartSpectra reads chest and belly breathing from ordinary video, in real time. No straps. No sensors.",
    "And while you sing, it coaches you live.",
    "It caught her running out of air, the moment it happened.",
    "We checked it against isolated vocal tracks from {N} singers. {P} percent of the breaths it finds land in a real silent gap.",
    "Your camera video is never saved. The Presage SDK runs on your own computer, and its telemetry stays off.",
    "No song? The same signal becomes a game. Breathe low, breathe slow, earn your stars.",
    "Then breath marks land on your lyrics, with drills for exactly what went wrong.",
    "Breath Map. See every breath you sing.",
  ]),
}

cut = sys.argv[1]
voice, rate, lines = CUTS[cut]
subs = dict(a.split("=", 1) for a in sys.argv[2:])
out = pathlib.Path(__file__).parent.parent / "public" / "vo" / cut
out.mkdir(parents=True, exist_ok=True)

async def main():
    meta = []
    for i, text in enumerate(lines):
        text = text.format(**subs) if "{" in text else text
        f = out / f"{i:02d}.mp3"
        for attempt in range(5):
            if f.exists() and f.stat().st_size > 2000:
                break
            try:
                await edge_tts.Communicate(text, voice, rate=rate).save(str(f))
            except Exception as e:  # the service drops a request now and then
                f.unlink(missing_ok=True)
                print("retry", i, e.__class__.__name__)
                await asyncio.sleep(2 + attempt * 2)
        d = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)]).decode().strip())
        meta.append({"i": i, "text": text, "sec": round(d, 3)})
        print(i, round(d, 2), text)
    (out / "vo.json").write_text(json.dumps(meta, indent=1))

asyncio.run(main())

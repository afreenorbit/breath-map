"""Voiceover lines -> public/vo/NN.mp3 + public/vo/vo.json (durations). Uses edge-tts."""
import asyncio, json, subprocess, sys, pathlib
import edge_tts
VOICE = sys.argv[1] if len(sys.argv) > 1 else "en-US-AvaNeural"
LINES = [
  "I always run out on that line.",
  "Every singer knows where it hurts. Not why.",
  "Pitch apps show you every wrong note. But breath is the part of singing nobody can see.",
  "Voice teachers fix it with a pencil mark on the score. But lessons cost money, and most people who sing never get one.",
  "Fifty-four million Americans sing in choirs. Most of them practise alone.",
  "Breath Map is that pencil, from a webcam.",
  "We tested it on a real singer from the URSing dataset, singing live into the app.",
  "Presage reads her chest and belly from the video, and every breath lands on the timeline as she sings.",
  "Then we checked it against her isolated vocal track. Seven of the ten breaths it found started in a silent gap, exactly where a singer breathes. Short catch breaths are still hard to see, and we say so.",
  "When she stops, she gets a report: seventy-two percent from the belly, and the one phrase where she ran out of air.",
  "Breath marks land right on your lyrics: where you ran out, and where to breathe instead.",
  "And a coach agent picks drills for the exact problem it found.",
  "For choir singers, students, karaoke nights, and teachers who want homework they can check.",
  "Breath Map. Find your next breath.",
  "Sing it again, and watch the times you run out of air drop, take after take.",
]
out = pathlib.Path(__file__).parent.parent / "public" / "vo"
async def main():
    meta = []
    for i, text in enumerate(LINES):
        f = out / f"{i:02d}.mp3"
        if not f.exists():  # keep lines already generated identical
            await edge_tts.Communicate(text, VOICE, rate="+15%").save(str(f))
        d = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)]).decode().strip())
        meta.append({"i": i, "text": text, "sec": round(d, 3)})
        print(i, round(d, 2), text)
    (out / "vo.json").write_text(json.dumps(meta, indent=1))
asyncio.run(main())

---
title: "Breath Map: your webcam can see when a singer runs out of air"
published: false
tags: devchallenge, presagechallenge, webdev, ai
cover_image: https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/media/presage-cut-poster.jpg
---

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

A voice teacher watches your chest and belly and tells you where to breathe. Most singers practise alone, with nobody watching.

**Breath Map** is a breath coach that needs only a laptop camera. Presage SmartSpectra reads your chest and belly breathing from the video, and Breath Map uses it in three ways:

- **Live coaching:** it warns you while you sing, when your air is running low.
- **A breath map of your song:** it shows where you ran out, and an AI coach marks better places to breathe on your lyrics.
- **Low and slow:** a breathing game you play with your body, no singing needed.

*It's a singing practice tool, not a medical device. Breathing readings are estimates from video.*

## Demo

{% embed https://youtu.be/NoLtNF38rlo %}

**In the video:** the live chest and belly signals (0:20), my own breathing on my webcam (0:38), and the live coach catching a singer as she runs out of air (0:52).

**A live take:** Presage's chest (orange) and belly (green) signals, moving as the singer breathes.

![Live take with the camera view, chest and belly breathing signals and breaths per minute](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/presage/live-traces.jpg)

**The report:** 10 breaths, 72% from the belly, and the 2 phrases where the air ran out in red.

![Report with breath count, belly share and the air left through the song](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/report.jpg)

*The singer in these screenshots is from the public [URSing dataset](https://doi.org/10.5281/zenodo.6404999) (CC BY 4.0), played through the app as the webcam.*

**And this is me,** playing *Low and slow* on my own webcam. No singing, just breathing: the lantern follows my breath, and each breath earns its stars.

![Screen recording: the lantern rises and sinks with my breathing while breaths and stars are counted](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/presage/low-and-slow-live.gif)

*A real screen recording, cropped to the game. I blurred my face for privacy.*

## Code

{% github afreenorbit/breath-map no-readme %}

**Setup** (Node 20+; Windows x64, Linux, or an Apple Silicon Mac):

```bash
npm install
cp .env.example .env    # add your PRESAGE_API_KEY
npm run dev             # http://localhost:5173
```

No login needed. The important code is explained in the next section.

## How It Responds to Human Signals

**Live signals used:** chest breathing, belly breathing and breathing rate, plus Presage's camera hints ("too dark", "step back").

The browser sends 24 camera frames a second to a local server, which passes them to the SmartSpectra Node SDK. The breathing signals come straight back to the screen:

```ts
const sdk = new SmartSpectraSDK({ apiKey, requestedMetrics, enableTelemetry });
sdk.on('metrics', (buf) => {
  const d = readBreathing(messages, buf);   // chest, belly and breathing rate
  chest.push(...d.chest);
  belly.push(...d.belly);
});
sdk.useCustomInput(FrameTransform.kNone);
sdk.start();
// for every webcam frame:
sdk.sendFrame(rgba, width, height, stride, format, timestamp);
```

Four times a second, Breath Map finds your last breath, checks how much of it came from the belly, estimates the air you have left, and shows one short cue:

| What it sees | What you see |
| --- | --- |
| Under 20% of your air left, mid-phrase | "Air is running low. Breathe at the next comma or line end." |
| A shallow chest breath | "That breath was high in the chest. Let the belly drop out on the next one." |
| A deep belly breath | "Good low breath. The belly led it." |
| 9 seconds of singing without a breath | "Long phrase. Keep the ribs wide and let the air out slowly." |

### Does it work?

I tested it on **eight real singers** (488 seconds of singing). You can only breathe in while you're not singing, so I compared the breaths it found with the silent gaps in each singer's voice:

| | Camera only | Camera + microphone |
| --- | --- | --- |
| Silent gaps where it found a breath | 51% | **79%** |
| Breaths that landed in a silent gap | 58% | **76%** |

The camera sees the body move and the microphone knows when the voice stops, so together they do better. It isn't perfect: three of the singers were clearly harder to read. This test runs on every push to the repo.

**How the two work together:** each time the camera sees the body rise, that breath is placed in the silent gap it passes through. The microphone never adds a breath by itself. If the camera saw no movement, the gap stays empty.

**After the song,** an AI coach gets the breathing numbers and your lyrics, never the video. It marks where to keep a breath, where to breathe instead, and which exercises to practise.

## Prize Categories

**Best Game or Interactive Experience.** In *Low and slow*, your breathing is the controller. A lantern rises as you breathe in and sinks as you breathe out, glowing green when the belly leads and orange when the chest does. Each breath can earn two stars: one for breathing low, one for breathing out slowly. Six breaths make a round, and you play to beat your best score.

![Low and slow: the lantern, the stars for each breath and the camera view](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/presage/low-and-slow.jpg)

**Best Accessibility or Wellbeing Use.** This is for singers who can't get to a teacher, or can't afford one. There are no straps or sensors to buy. Cues are short and in plain words, camera problems come with a simple fix ("Too dark. Face a window"), and nothing is measured until you agree.

## Consent and Data Handling

**Consent:** the camera turns on only after you tick a box that says what will be measured. The game asks separately. You always see your own preview, and the camera stops when you press Stop. Breath Map is not for watching anyone else.

| Data | Where it goes | How long it's kept |
| --- | --- | --- |
| Camera video | The Breath Map server on your own computer, and the Presage SDK running inside it | Live video is never saved |
| What the Presage SDK sends | Presage's servers, over HTTPS. I measured about 2 KB per frame, against 690 KB for a raw frame, so whole frames aren't uploaded. Presage's docs don't say exactly what it contains | Under Presage's terms |
| SDK telemetry | **Turned off** (the SDK's default is on) | Nothing sent |
| Heart rate | Off by default | If turned on, until you delete the session |
| Audio | Your computer. If word timing is on, also Groq's Whisper service (can be turned off) | Until you delete the session |
| Breathing numbers and lyrics | One AI coach, optional: Groq, Claude, Adaption, or a model on your own computer. **Never video or audio** | Until you delete the session; the AI service follows its own terms |
| Logs | Sentry, only if you add a key: the AI coach's prompts (breathing numbers and lyrics), replies and tool calls, your 👍 / 👎 and note, and counts from live takes and the game (camera frames, camera problems, breaths, cues shown). Never video or audio | Under your Sentry settings |
| Game | The server saves nothing. Your scores stay in your browser | Until you clear them |

**Deletion:** every report has a Delete button that removes the session and its audio. It doesn't remove what the services above already received. There are no accounts or ads, and nothing is shared beyond those services.

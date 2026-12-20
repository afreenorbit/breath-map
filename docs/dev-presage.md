---
title: "Breath Map: a webcam breath coach for singers, built on Presage SmartSpectra"
published: false
tags: presagechallenge, devchallenge, webdev, ai
cover_image: https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/live.jpg
---

*This is a submission for the [Presage SmartSpectra Challenge](https://dev.to/challenges/presage-2026-12-09).*

## What I Built

Breath is the part of singing nobody can see. A voice teacher watches your chest and belly and hears where you ran out
of air. Most singers practise alone.

**Breath Map** gives them that teacher's eyes with nothing but a laptop camera:

- **Sing** to your camera. Presage SmartSpectra reads your **chest and belly breathing** from the video. Breath Map tells
  you where you ran out of air, which breaths were shallow chest breaths, and pencils **breath marks onto your lyrics**.
- **Live coaching** while you sing: "Breathe at the next comma" when your air is running low mid-phrase, "Let the belly
  lead" after a chest breath.
- **Low and slow**, a breathing game played with the camera alone: a lantern rises with your breath, and you earn stars
  for breathing low and breathing out slowly.

It's a practice tool, not a medical device. Breathing readings are estimates from video.

## Demo

{% embed https://youtu.be/oX5RFsy_nxg %}

The Presage cut (1:30): [watch it on GitHub](https://github.com/afreenorbit/breath-map/blob/main/docs/media/presage-cut.mp4).

<!-- TODO: upload docs/media/presage-cut.mp4 to YouTube and swap the embed above for it -->

## Code

{% github afreenorbit/breath-map %}

Setup is in the README: `npm install`, put `PRESAGE_API_KEY` in `.env`, then `npm run dev`. The Presage bridge is in
[`server/index.ts`](https://github.com/afreenorbit/breath-map/blob/main/server/index.ts), the live coach in
[`web/src/lib/liveCoach.ts`](https://github.com/afreenorbit/breath-map/blob/main/web/src/lib/liveCoach.ts) and the game in
[`web/src/lib/breathGame.ts`](https://github.com/afreenorbit/breath-map/blob/main/web/src/lib/breathGame.ts).

## How It Responds to Human Signals

The browser sends camera frames at 24 fps over a WebSocket to the local server, which feeds them to the
SmartSpectra Node SDK (`sendFrame`). Presage sends back two breathing traces, the **upper (chest)** and **lower
(belly)**, plus a breathing rate and readiness hints (no face, chest out of frame, too dark).

**During a take, four times a second**, Breath Map:

1. combines the two traces and finds each inhale (hysteresis on a 30 s window, so a quiet singer and a big breather
   both work);
2. measures each breath's **belly share**, how much of the rise came from the belly;
3. estimates the **air left** in the current breath while the microphone says you're singing;
4. shows one cue at a time, held long enough to read:

| Cue | When |
| --- | --- |
| **Breathe at the next comma** | you're mid-phrase, more than 2 s in, with under 20% of the breath left |
| **Let the belly lead** | your last breath was mostly chest (under 40% belly) |
| **Nice low breath** | the belly led (55% or more) |
| **Long phrase** | you've been singing 9 s without a breath |

Your breaths line up as beads coloured by belly share, next to an air gauge and a streak of good breaths.

**After the take**, the microphone sharpens the camera's timing: a singer can only breathe in while silent, so each camera
rise is placed in the silent gap it passes through. Checked against eight singers' isolated vocal tracks (URSing
dataset, 488 s of singing, 108 silent gaps), camera plus microphone puts a breath in **79% of the gaps**, and **76% of
its breaths land in a gap** (camera alone: 51% and 58%; a control with shifted windows: 57%). CI scores this on every
push. Then an AI coach agent reads the numbers and writes the breath marks.

**Low and slow** uses the same signal with no microphone. The lantern rises and falls with your combined breathing, glows
green when the belly leads and orange from the chest. Each breath earns a ⭐ for breathing low (belly share ≥ 55%) and
a ⭐ for breathing out slowly (at least 3 s and 1.5× as long as the breath in). Six breaths make a round. Presage's
readiness hints, and the game's own tips ("Sit back so your chest and belly are in view"), say what to fix.

## Prize Categories

- **Best Overall**
- **Best Game**: *Low and slow*, a breathing game driven entirely by Presage's chest and belly traces.
- **Best Accessibility / Wellbeing**: breath coaching that used to need a teacher in the room, with only a webcam. No
  straps, no sensors, no account.

## Consent and Data Handling

Breath Map runs on your own computer. Before the camera turns on, you tick a consent box that says what will be measured.
The game asks again, because it's a separate mode. This is the same table the app shows on its **Consent and data** page:

| What | Where it goes | How long it's kept |
| --- | --- | --- |
| Camera video | The Breath Map server on your computer, which passes frames to the Presage SDK running inside it | **Not saved.** Only breathing numbers are kept. |
| What the Presage SDK sends | Presage's servers over HTTPS, signed with your API key. We measured a 40 s video: one HTTPS connection, about **2 KB sent per frame** against 690 KB for a raw frame, so whole frames are not uploaded. Presage's docs don't list what that data contains. | Per Presage's terms and privacy policy |
| Presage SDK telemetry | **Off** in Breath Map (`PRESAGE_TELEMETRY=false`; the SDK's own default is on). If turned on: session summaries and device readiness reports, no frames or breathing values. | Presage says these reports have no automatic expiry |
| Heart rate | Only if `PRESAGE_PULSE=true` (off by default). Shown for practice, never as a medical reading. | In the session file until you delete it |
| Live coach cues | Worked out in your browser; only a count of each cue goes to the server | Until you delete the session |
| Low and slow game | Camera only, no microphone. The server saves nothing. | Best score in your browser until you clear it |
| Microphone loudness / audio | The local server. If word timing is on, audio also goes to Groq Whisper (off with `TRANSCRIBE_AUDIO=false`). | Until you delete the session |
| Lyrics and breath numbers (AI coach) | One AI service, chosen by whoever runs it: **Groq**, **Anthropic Claude**, **Adaption**, or a coach model on your own computer (nothing leaves the machine). **Never video or audio.** | Until you delete the session; each service keeps requests under its own terms |
| Traces | **Sentry**, only if a DSN is set: prompts, replies, tool calls, token counts, camera pipeline counts. Never video or audio. | Per the Sentry project's settings |

- **Delete:** every report has a Delete button that removes the session file and its audio. Sessions are plain files in
  `data/`.
- **No accounts, no analytics, no ads.** Nothing is shared with anyone else.
- **Only you, only on purpose:** the camera runs only while you're singing or playing, with a visible preview. Breath Map
  isn't built to watch anyone without them knowing.

![Presage developer portal: the API key Breath Map signs its SDK sessions with](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/presage/portal-dashboard.jpg)

<!-- Optional Agent Session embed: before publishing, check the transcript for keys and personal details. -->

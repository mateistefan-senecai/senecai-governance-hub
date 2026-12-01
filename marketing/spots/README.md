# Actum · 30-second spots

Three spots built from real screens of the app (demo data: NovaBank for SenecAI, LogiFlow for
the law firm Ionescu & Asociații), rendered frame by frame from an animated page:

| Script | Name | Audience | Where |
|---|---|---|---|
| `A` | The Clock | everyone; urgency (high-risk rules from 2 Dec 2027) | ads, LinkedIn |
| `B` | Seven Steps | everyone; the workflow, one beat per step | the Actum page hero (`actum.senecai.eu`) |
| `L` | For law firms | lawyers: their clients, their reviewers, their name on the reports | outreach to firms |

- `scripts.js`: the scripts as data (times, captions, screens, zooms). `*phrase*` is gold,
  `~phrase~` is struck through.
- `video.html`: the renderer; `window.render(t)` draws the frame at time `t`.
- `record.cjs`: `node record.cjs B video out.mp4` records 1920×1080 at 30 fps (H.264), or
  `node record.cjs B stills 4,10.5` saves single frames to check a scene. Needs Playwright
  (Chromium) and ffmpeg.
- `screens/`: the app screenshots (1440×900 at 2×) and PDF covers used by the scripts. Retake
  them from the app's demo data when the UI changes.

No music: add a licensed track in the editor (about 120 BPM; the scene cuts fall on whole and
half seconds). The 2 December 2027 date in script A comes from the legal content and needs the
product owner's legal sign-off before the spot is published.

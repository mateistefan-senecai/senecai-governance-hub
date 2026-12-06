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

## Actum in motion (no screenshots)

`motion.html` is a second renderer: a 28-second spot in which the Actum interface is redrawn
in HTML and animated (AI systems fly into the inventory, the rules fire with their articles,
the risk class stamps in, obligations cascade, evidence lands and the readiness ring fills,
the roadmap draws itself, a reviewer signs the report). Nothing in it is a screenshot, so it
does not go stale when the UI changes, but its demo data (NovaBank, Credit Scoring Engine)
should follow the app's.

- `node record-motion.cjs en video out/actum-in-motion-en.mp4` (or `ro`): 1920×1080, 30 fps.
  `node record-motion.cjs ro stills 4,10.2` saves single frames.
- `?lang=en|ro` changes the captions only; the interface stays in English, as in the app.
- The Romanian captions use the website's formal voice ("dumneavoastră", "IA").
- `out/` is not committed: render it again from the scripts.
- The 2 December 2027 date needs the product owner's legal sign-off before publishing.
- Sound: `soundtrack.py` synthesises an original 28-second track in code (music at 120 BPM in
  A minor plus effects timed to the animation: click, stamps, file landings, signature), so it
  needs no licence. Its docstring has the commands that normalise it to -16 LUFS and mux it
  into `out/actum-in-motion-<lang>-sound.mp4`. If you change timings in `motion.html`, change the
  matching times in `soundtrack.py`. The website uses the silent versions (they autoplay muted).
- `fonts/JetBrainsMono-*.ttf` (Apache 2.0, see `fonts/jetbrains-mono-LICENSE.txt`) for the
  article references.

"""Original soundtrack for motion.html ("Actum in motion"), 28 s, written from scratch in code.

Nothing here is sampled or licensed: every sound is synthesised below, so the track can be used
freely with the spot. Music at 120 BPM in A minor (Am F C G, two bars each), with sound effects
timed to the animation in motion.html. If the animation's timings change, change EVENTS below.

    python3 soundtrack.py out/soundtrack.wav
    ffmpeg -i out/soundtrack.wav -af loudnorm=I=-16:TP=-1.5:LRA=7 -ar 48000 out/soundtrack-norm.wav
    ffmpeg -i out/actum-in-motion-en.mp4 -i out/soundtrack-norm.wav -c:v copy -c:a aac -b:a 192k \
        -shortest -movflags +faststart out/actum-in-motion-en-sound.mp4
"""
import sys
import wave
import numpy as np

SR = 48000
DUR = 28.0
N = int(SR * DUR)
BEAT = 0.5  # 120 BPM
rng = np.random.default_rng(7)
t_all = np.arange(N) / SR


def note(name):
    names = {"C": -9, "D": -7, "E": -5, "F": -4, "G": -2, "A": 0, "B": 2}
    n, octv = name[:-1], int(name[-1])
    semis = names[n[0]] + (1 if "#" in n else 0) + (octv - 4) * 12
    return 440.0 * 2 ** (semis / 12)


def env_adsr(n, a, d, s, r, sr=SR):
    e = np.ones(n) * s
    na, nd, nr = int(a * sr), int(d * sr), int(r * sr)
    na = min(na, n); e[:na] = np.linspace(0, 1, na, endpoint=False)
    nd = min(nd, n - na); e[na:na + nd] = np.linspace(1, s, nd, endpoint=False)
    if nr > 0 and nr < n: e[n - nr:] *= np.linspace(1, 0, nr)
    return e


def lp_fast(x, cutoff):
    # Vectorised one-pole low-pass via scipy-free IIR using cumulative trick (approximate by FFT).
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    H = 1 / np.sqrt(1 + (f / cutoff) ** 4)
    return np.fft.irfft(X * H, len(x))


def hp_fast(x, cutoff):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    H = (f / cutoff) ** 2 / np.sqrt(1 + (f / cutoff) ** 4)
    return np.fft.irfft(X * H, len(x))


L = np.zeros(N); R = np.zeros(N)


def add(sig, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N: return
    sig = sig[: N - i]
    gl, gr = gain * np.sqrt((1 - pan) / 2), gain * np.sqrt((1 + pan) / 2)
    L[i:i + len(sig)] += sig * gl
    R[i:i + len(sig)] += sig * gr


def saw(freq, dur, detune=0.0):
    t = np.arange(int(dur * SR)) / SR
    ph = (t * freq * (1 + detune)) % 1.0
    return 2 * ph - 1


def sine(freq, dur, phase=0.0):
    t = np.arange(int(dur * SR)) / SR
    return np.sin(2 * np.pi * freq * t + phase)


# ── Music ────────────────────────────────────────────────────────────────────
CHORDS = [["A3", "C4", "E4"], ["F3", "A3", "C4"], ["C4", "E4", "G4"], ["G3", "B3", "D4"]]
ROOTS = ["A1", "F1", "C2", "G1"]

# Pad: detuned saws, filtered, slow attack. Whole spot, chord every 4 s (2 bars).
pad = np.zeros(N)
for k in range(7):
    start, dur = k * 4.0, 4.6
    ch = CHORDS[k % 4] if k < 6 else ["A3", "C4", "E4", "A4"]
    if k == 6: start, dur = 24.6, 3.4  # end-card resolve
    s = np.zeros(int(dur * SR))
    for nm in ch:
        f = note(nm)
        for dt in (-0.004, 0.0, 0.005):
            s += saw(f, dur, dt) / 3
    s *= env_adsr(len(s), 0.6, 0.5, 0.8, 0.9)
    s = lp_fast(s, 1400 if k else 900)
    i = int(start * SR); pad[i:i + len(s)] += s[: N - i]
add(pad, 0, 0.055)
add(np.roll(pad, int(0.013 * SR)), 0, 0.03, pan=0.7)

# Bass: eighth-note pulse from the inventory to the end card.
for b in range(int(3.2 / 0.25), int(24.6 / 0.25)):
    at = b * 0.25
    root = ROOTS[int(at // 4) % 4]
    f = note(root) * (2 if b % 4 == 2 else 1)
    s = sine(f, 0.24) * 0.8 + saw(f, 0.24) * 0.25
    s = lp_fast(s * env_adsr(len(s), 0.004, 0.08, 0.45, 0.05), 500)
    add(s, at, 0.16)

# Drums: soft kick on beats, closed hat on off-beats (from the classification on).
def kick():
    n = int(0.35 * SR); t = np.arange(n) / SR
    f = 50 + 90 * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)


def hat(d=0.05):
    n = int(d * SR)
    return hp_fast(rng.standard_normal(n), 7000) * np.exp(-np.arange(n) / SR * 70)


K = kick()
for b in range(int(3.2 / BEAT), int(24.6 / BEAT)):
    add(K, b * BEAT, 0.42)
for b in range(int(6.6 / BEAT), int(24.4 / BEAT)):
    add(hat(), b * BEAT + 0.25, 0.05, pan=0.3)
for b in range(int(14.3 / 0.25), int(24.4 / 0.25)):
    if b % 2: add(hat(0.03), b * 0.25 + 0.125, 0.025, pan=-0.3)

# Arp: a quiet plucked line over obligations, evidence and roadmap.
ARP = {0: ["A4", "C5", "E5", "C5"], 1: ["F4", "A4", "C5", "A4"], 2: ["C5", "E5", "G5", "E5"], 3: ["G4", "B4", "D5", "B4"]}
for b in range(int(10.7 / 0.25), int(24.4 / 0.25)):
    at = b * 0.25
    nm = ARP[int(at // 4) % 4][b % 4]
    s = (sine(note(nm), 0.3) + 0.3 * sine(note(nm) * 2, 0.3)) * np.exp(-np.arange(int(0.3 * SR)) / SR * 14)
    add(s, at, 0.05, pan=0.4 if b % 2 else -0.4)

# ── Sound effects, timed to motion.html ─────────────────────────────────────
def whoosh(dur=0.7, up=True):
    n = int(dur * SR); t = np.arange(n) / SR
    s = rng.standard_normal(n)
    s = lp_fast(s, 2500)
    shape = np.sin(np.pi * t / dur) ** 2
    return s * shape


def riser(dur):
    n = int(dur * SR); t = np.arange(n) / SR
    s = hp_fast(rng.standard_normal(n), 800) * (t / dur) ** 2
    tone = np.sin(2 * np.pi * np.cumsum(200 + 600 * (t / dur) ** 2) / SR) * (t / dur) ** 3 * 0.4
    return s * 0.6 + tone


def click():
    n = int(0.04 * SR)
    return hp_fast(rng.standard_normal(n), 2000) * np.exp(-np.arange(n) / SR * 160) + sine(2200, 0.04) * np.exp(-np.arange(n) / SR * 120) * 0.5


def blip(f, dur=0.18, decay=22):
    s = sine(f, dur) + 0.25 * sine(f * 2.01, dur)
    return s * np.exp(-np.arange(len(s)) / SR * decay) * env_adsr(len(s), 0.003, 0, 1, 0)


def stamp():
    n = int(0.6 * SR); t = np.arange(n) / SR
    body = np.sin(2 * np.pi * np.cumsum(140 * np.exp(-t * 8) + 45) / SR) * np.exp(-t * 7)
    crack = lp_fast(rng.standard_normal(n), 3000) * np.exp(-t * 40)
    return body * 0.9 + crack * 0.5


def shimmer(base):
    out = np.zeros(int(1.4 * SR))
    for k, m in enumerate([1, 1.5, 2, 3]):
        s = blip(note(base) * m, 1.4, 3 + k)
        out += s / (k + 1)
    return out


def scribble(dur):
    n = int(dur * SR); t = np.arange(n) / SR
    s = hp_fast(rng.standard_normal(n), 3000)
    am = 0.5 + 0.5 * np.sin(2 * np.pi * 11 * t) * np.sin(2 * np.pi * 3.3 * t)
    return s * am * np.sin(np.pi * t / dur)


add(riser(1.0), 2.2, 0.16)                       # hook → inventory: chips fly to the table
for i in range(5): add(whoosh(0.5), 0.35 + i * 0.14, 0.05, pan=-0.6 if i % 2 else 0.6)  # chips drift in
add(whoosh(0.8), 2.75, 0.12)
add(click(), 5.85, 0.5)                          # cursor click on the Credit Scoring Engine row
add(whoosh(0.9), 6.0, 0.1)                       # zoom into the row
for i in range(4):                               # each rule ticks, then its article chips pop
    a = 7.15 + i * 0.6
    add(blip(note("E5"), 0.15), a + 0.3, 0.09, pan=-0.2)
    add(blip(note("A5"), 0.12), a + 0.45, 0.06, pan=0.2)
add(blip(note("C6"), 0.2), 8.3, 0.05)             # role appears
add(riser(0.6), 9.0, 0.08)
add(stamp(), 9.6, 0.55)                          # HIGH-RISK stamps in
add(shimmer("A4"), 9.65, 0.06, pan=0.2)
add(whoosh(0.7), 10.5, 0.08)                     # → obligations
for i in range(18):                              # rows cascade in
    add(blip(note(["A5", "C6", "E6"][i % 3]), 0.08, 40), 10.95 + i * 0.085, 0.025, pan=(i % 5 - 2) / 3)
add(whoosh(0.7), 14.1, 0.08)                     # → evidence
for at in (15.0, 15.45, 15.9):                   # files land, pills flip
    add(whoosh(0.4), at - 0.42, 0.06, pan=0.6)
    add(blip(note("E5"), 0.2), at, 0.1)
    add(blip(note("B5"), 0.15), at + 0.12, 0.05)
for at in (16.5, 16.8):                          # gaps found
    add(blip(note("A3"), 0.35, 8), at, 0.14)
add(whoosh(0.7), 17.7, 0.08)                     # → roadmap


def eio(x):
    x = min(max(x, 0), 1)
    return 4 * x ** 3 if x < .5 else 1 - (-2 * x + 2) ** 3 / 2


X0, MW = 220, 190
for m in (1.5, 3.9, 5.9, 7.9, 9.5, 11.0):        # the drawing line reaches each action (and the flag)
    x = X0 + m * MW
    ts = np.linspace(18.1, 20.4, 2000)
    head = np.array([X0 - 60 + eio((tt - 18.1) / 2.3) * (MW * 11 + 220) for tt in ts])
    at = ts[np.argmax(head >= x)]
    add(blip(note("D6" if m < 11 else "A5"), 0.25, 12), at, 0.06 if m < 11 else 0.09)
add(whoosh(0.7), 21.0, 0.08)                     # → review
for at in (21.6, 22.3, 23.15, 23.9):             # pipeline nodes light up
    add(blip(note("A5"), 0.3, 10), at, 0.06, pan=-0.4)
add(scribble(0.65), 22.6, 0.05)                  # signature
add(stamp(), 23.2, 0.45)                         # APPROVED
add(whoosh(1.0), 23.95, 0.1)                     # reports fan out
add(whoosh(0.9), 24.6, 0.08)                     # → end card
add(shimmer("A4"), 25.0, 0.09)
add(kick(), 25.0, 0.5)

# ── Mix: simple stereo reverb, fades, normalise ─────────────────────────────
def reverb(x, mix=0.18):
    y = np.zeros_like(x)
    for d, g in ((0.0297, .7), (0.0371, .68), (0.0411, .66), (0.0437, .64)):
        k = int(d * SR); buf = np.zeros_like(x)
        # feedback comb (vectorised in blocks of k samples)
        buf[:] = x
        for s in range(k, len(x), k):
            e = min(s + k, len(x))
            buf[s:e] += g * buf[s - k:e - k]
        y += buf
    return x + mix * lp_fast(y / 4, 4000)


L, R = reverb(L), reverb(R)
fade_in = np.clip(t_all / 0.3, 0, 1)
fade_out = np.clip((DUR - t_all) / 1.6, 0, 1)
L *= fade_in * fade_out; R *= fade_in * fade_out
peak = max(np.abs(L).max(), np.abs(R).max())
L, R = L / peak * 0.89, R / peak * 0.89

out = sys.argv[1] if len(sys.argv) > 1 else "out/soundtrack.wav"
pcm = (np.stack([L, R], 1) * 32767).astype("<i2")
with wave.open(out, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("wrote", out)

// Shared helpers: real voice spectrum (window.VP_SPEC, 30 fps, 40 bands) and camera focus.
window.VP = {
  level(t, b) {
    const S = window.VP_SPEC
    if (!S) return 0
    const f = Math.max(0, Math.min(S.frames - 1, Math.round(t * S.fps)))
    const c = S.d.charCodeAt(f * S.bands + b)
    return (c <= 57 ? c - 48 : c - 87) / 35
  },
  // Draw mirrored bars (low bands in the centre) for global film time t.
  bars(canvas, t, o) {
    const S = window.VP_SPEC
    const ctx = canvas.getContext('2d')
    const W = canvas.width
    const H = canvas.height
    ctx.clearRect(0, 0, W, H)
    if (!S) return
    const n = o.count || 64
    const bw = W / n
    const gap = o.gap == null ? 0.38 : o.gap
    const w = bw * (1 - gap)
    ctx.fillStyle = o.color
    for (let i = 0; i < n; i++) {
      const d = Math.abs(i + 0.5 - n / 2) / (n / 2)
      const b = Math.min(S.bands - 1, Math.floor(d * S.bands * 0.85))
      let v = VP.level(t, b) * 0.65 + VP.level(t - 1 / 30, b) * 0.35
      v = Math.pow(v, o.pow || 1.6) * (o.gain || 1) * (1 - d * 0.35)
      const h = Math.max(o.minH || 6, Math.min(1, v) * H)
      const x = i * bw + (bw - w) / 2
      const y = o.bottom ? H - h : (H - h) / 2
      const r = Math.min(w / 2, h / 2)
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      ctx.fill()
    }
  },
  // Start times (film seconds) of n on-screen words of narration line `id`.
  // Uses Whisper word stamps (window.VP_WORDS) when the counts match, else spreads by length.
  words(id, texts) {
    const span = (window.VP_SPANS || {})[id] || [0, 1]
    const w = (window.VP_WORDS || {})[id]
    if (w && w.length === texts.length) return w.map((x) => span[0] + x.s)
    const len = texts.map((s) => s.length + 2)
    const tot = len.reduce((a, b) => a + b, 0)
    const dur = (span[1] - span[0]) * 0.9
    let acc = 0
    return len.map((l) => { const s = span[0] + 0.05 + (acc / tot) * dur; acc += l; return s })
  },
  // Camera: returns {x, y, scale} so that point (cx, cy) of a 1920x1080 plate sits at the frame centre.
  cam(cx, cy, s, ox = 960, oy = 540) {
    return { x: ox - cx * s, y: oy - cy * s, scale: s }
  },
}

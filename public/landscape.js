// Fixed seed pen strokes. Scenery contains no encoded journal data.
export function landscape(canvas) {
  const { width: w, height: h } = canvas.getBoundingClientRect()
  const dpi = Math.min(2, window.devicePixelRatio || 1.5)
  canvas.width = w * dpi
  canvas.height = h * dpi
  const c = canvas.getContext('2d')
  c.scale(dpi, dpi)
  let seed = 9341
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const s = Math.min(h / 310, w / 580 + 0.38),
    cx = w / 2,
    y = h * 0.61
  const sky = c.createRadialGradient(cx, y, 3, cx, y, 260 * s)
  sky.addColorStop(0, '#ffb06088')
  sky.addColorStop(0.58, '#fac38636')
  sky.addColorStop(1, '#ffdfb000')
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)
  const sun = c.createLinearGradient(0, y - 125 * s, 0, y)
  sun.addColorStop(0, '#da552d')
  sun.addColorStop(0.7, '#f4944e')
  sun.addColorStop(1, '#fbd898')
  c.fillStyle = sun
  c.beginPath()
  c.arc(cx, y - 49 * s, 64 * s, 0, Math.PI * 2)
  c.fill()
  function line(x, a, X, b, color, thickness = 0.7) {
    c.strokeStyle = color
    c.lineWidth = thickness
    c.beginPath()
    c.moveTo(x, a)
    c.lineTo(X, b)
    c.stroke()
  }
  for (let i = 0; i < 320; i++) {
    const x = cx + (rnd() - 0.5) * 760 * s,
      a = y - rnd() * 116 * s
    line(x, a, x + rnd() * 72 * s, a, '#fff5de42', rnd() * 1.1)
  }
  const colors = [
    '#ddad7c',
    '#c49269',
    '#9b8468',
    '#74806c',
    '#496b61',
    '#284f4a',
    '#123c39',
  ]
  for (let layer = 0; layer < 7; layer++) {
    const sign = layer % 2 ? 1 : -1
    const stop = w * (0.34 + layer * 0.073)
    const base = y + layer * 2 * s
    const offsets = Array.from({ length: 8 }, () => rnd() * 8)
    const edge = (x) => {
      let z = 0
      for (let j = 0; j < 8; j++)
        z += (Math.sin(offsets[j] + (x * 2 ** j) / 74 / s) * 13) / 1.83 ** j
      return (
        base -
        s *
          Math.max(
            0,
            (x - stop) * (0.16 + layer * 0.015) * Math.min(1, 920 / w) +
              z * Math.min(1, Math.max(0, (x - stop) / 60)),
          )
      )
    }
    c.fillStyle = colors[layer]
    c.beginPath()
    for (let i = 0; i <= w; i++) c.lineTo(sign === 1 ? i : w - i, edge(i))
    c.lineTo(sign === 1 ? w : 0, base)
    c.lineTo(sign === 1 ? 0 : w, base)
    c.closePath()
    c.fill()
    for (let i = 0; i < w; i++) {
      const x = sign === 1 ? i : w - i,
        a = edge(i)
      if (a < base - 4) {
        const t = (base - a) / 65
        if (layer > 2)
          line(x, a + 1, x, a - rnd() * s * 6 * t, colors[layer], 1.2)
        for (let j = 0; j < 6; j++) {
          let b = a + rnd() * (base - a)
          line(x, b, x + 1, b + 1, rnd() < 0.5 ? '#fff5dd35' : '#1c24332a', 0.9)
        }
      }
    }
    for (let i = 0; i < w * 1.6; i++) {
      const x = rnd() * w,
        a = base + rnd() * (base - edge(x)) * 0.88
      if (a > base + 1) {
        const X = sign === 1 ? x : w - x
        line(X, a, X + 12 * rnd() + 1, a, colors[layer] + '65', 1)
      }
    }
  }
  for (let i = 0; i < 1850; i++) {
    const b = rnd() ** 2 * (h - y),
      x = rnd() * w
    const bright = Math.abs(x - cx) < (rnd() * 0.8 + 0.3) * s * (62 + b * 0.26)
    line(
      x,
      y + b,
      x + rnd() * (bright ? 19 : 45),
      y + b,
      bright ? '#f3994b8c' : '#65837945',
      rnd() * 1.3,
    )
  }
  for (const [x, a, k] of [
    [-126, -108, 0.8],
    [-147, -125, 0.52],
    [-161, -103, 0.47],
  ]) {
    c.save()
    c.translate(cx + x * s, y + a * s)
    c.scale(k * s, k * s)
    c.strokeStyle = '#313f39'
    c.lineWidth = 1.6
    c.beginPath()
    c.moveTo(-10, -3)
    c.quadraticCurveTo(-3, -3, 0, 2)
    c.quadraticCurveTo(3, -4, 10, -6)
    c.stroke()
    c.restore()
  }
  for (let i = 0; i < w * h * 0.16; i++) {
    c.fillStyle = rnd() > 0.5 ? '#53452e16' : '#ffffef37'
    c.fillRect(rnd() * w, rnd() * h, 1, 1)
  }
}

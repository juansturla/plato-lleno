type Point = [x: number, y: number]
type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: string; drag: number; fall: number }
type Rocket = { x: number; y: number; vx: number; vy: number; fuse: number; power: number; shape: Point[]; color: string; accent: string }

const ellipse = (cx: number, cy: number, rx: number, ry: number, n: number): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]
  })

// Shapes a firework opens into, in a box of about -1 to 1.
const PAW: Point[] = [
  ...ellipse(0, 0.42, 0.56, 0.46, 34), ...ellipse(0, 0.42, 0.28, 0.23, 14),
  ...ellipse(-0.76, -0.1, 0.18, 0.26, 13), ...ellipse(-0.29, -0.58, 0.2, 0.29, 14),
  ...ellipse(0.29, -0.58, 0.2, 0.29, 14), ...ellipse(0.76, -0.1, 0.18, 0.26, 13),
]
const HEART: Point[] = Array.from({ length: 70 }, (_, i) => {
  const t = (i / 70) * Math.PI * 2
  return [Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]
})
const ball = (): Point[] => Array.from({ length: 90 }, () => {
  const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random())
  return [Math.cos(a) * r, Math.sin(a) * r]
})

const SALVOS = [[0.6, 2], [1.3, 1], [1.75, 1], [2.2, 2], [2.8, 1], [3.2, 1], [3.6, 2], [4.2, 1], [4.6, 1], [5.2, 5]] // [second it opens, how many]
const FLIGHT = 0.55
const MAX_PIXELS = 2560 * 1440 // a 4K projector doesn't need every pixel

const between = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]

/** Runs the show on `canvas`. Returns a function that stops it. */
export function startFireworks(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return () => {}
  const css = getComputedStyle(document.documentElement)
  const token = (name: string) => css.getPropertyValue(`--color-${name}`).trim()
  const feed = token('feed'), paper = token('paper')
  // The greens and reds of the site, lit up to be seen at night.
  const mint = `color-mix(in oklab, ${token('leaf')} 45%, #9dffd9)`
  const coral = `color-mix(in oklab, ${token('alert')} 55%, #ffc2b0)`
  const colors = [feed, feed, mint, coral, paper]

  let w = 0, h = 0, unit = 1
  const fit = () => {
    w = canvas.clientWidth
    h = canvas.clientHeight
    unit = Math.min(w, h)
    const scale = Math.min(devicePixelRatio, Math.sqrt(MAX_PIXELS / Math.max(1, w * h)))
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
  }
  const resize = new ResizeObserver(fit)
  resize.observe(canvas)
  fit()

  const rockets: Rocket[] = []
  let sparks: Spark[] = []
  let side = Math.random() < 0.5 ? 0 : 1
  let salvo = 0, time = 0, last = performance.now(), frame = 0

  const launch = (shape: Point[], color: string, power: number) => {
    side = 1 - side // to the left and right of the house in turn
    const x = w * (side ? between(0.7, 0.92) : between(0.08, 0.3))
    const y = h * (w > h ? between(0.14, 0.5) : between(0.08, 0.32))
    const from = x + between(-0.06, 0.06) * w
    rockets.push({ x: from, y: h, vx: (x - from) / FLIGHT, vy: (y - h) / FLIGHT, fuse: FLIGHT, power, shape, color, accent: pick(colors) })
  }

  const open = ({ x, y, shape, color, accent, power }: Rocket) => {
    const reach = unit * power, drag = 3.2, tilt = between(-0.3, 0.3)
    const cos = Math.cos(tilt) * reach * drag, sin = Math.sin(tilt) * reach * drag
    const at = (px: number, py: number, wild: number, c: string, life: number, size: number) => sparks.push({
      x, y, vx: px * cos - py * sin + between(-wild, wild) * reach, vy: px * sin + py * cos + between(-wild, wild) * reach,
      age: 0, life, size, color: c, drag, fall: unit * 0.1,
    })
    for (const [px, py] of shape) at(px, py, 0.05, color, between(1.3, 1.9), unit * 0.0042)
    // Loose embers around the shape
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, r = between(0.9, 1.5)
      at(Math.cos(a) * r, Math.sin(a) * r, 0.2, accent, between(0.7, 1.3), unit * 0.0025)
    }
  }

  const step = (now: number) => {
    const dt = Math.min(0.04, (now - last) / 1000)
    last = now
    time += dt

    while (salvo < SALVOS.length && time >= SALVOS[salvo][0] - FLIGHT) {
      const count = SALVOS[salvo][1]
      // Two paws to start, so the idea lands; then a bit of everything.
      for (let i = 0; i < count; i++) {
        const shape = salvo === 0 ? PAW : pick([PAW, PAW, HEART, ball()])
        launch(shape, shape === HEART ? coral : salvo === 0 ? feed : pick(colors), between(0.2, 0.28))
      }
      salvo++
    }

    // Fade the last frame instead of clearing it: that leaves the trails.
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = `rgba(0,0,0,${1 - Math.exp(-dt * 9)})`
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'lighter'

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]
      r.x += r.vx * dt
      r.y += r.vy * dt
      r.fuse -= dt
      sparks.push({ x: r.x, y: r.y, vx: between(-0.03, 0.03) * unit, vy: 0.1 * unit, age: 0, life: 0.45, size: unit * 0.0028, color: feed, drag: 1, fall: unit * 0.2 })
      if (r.fuse <= 0) {
        rockets.splice(i, 1)
        open(r)
      }
    }

    for (const s of sparks) {
      s.age += dt
      const slow = Math.exp(-s.drag * dt)
      s.vx *= slow
      s.vy = s.vy * slow + s.fall * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      const left = 1 - s.age / s.life
      if (left <= 0) continue
      ctx.globalAlpha = Math.min(1, left * 2) * (left < 0.4 ? between(0.4, 1) : 1) // twinkles as it dies
      ctx.fillStyle = s.color
      ctx.beginPath()
      ctx.arc(s.x, s.y, Math.max(1, s.size), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    sparks = sparks.filter((s) => s.age < s.life)
    frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)

  return () => {
    cancelAnimationFrame(frame)
    resize.disconnect()
  }
}

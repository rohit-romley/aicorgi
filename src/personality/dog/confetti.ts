export function startConfettiCelebration(options: { durationMs?: number } = {}): void {
  try {
    const duration = typeof options.durationMs === 'number' ? Math.max(200, Math.min(1500, options.durationMs)) : 800
    const prefersReduced = matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) return

    const canvas = document.createElement('canvas')
    canvas.style.position = 'fixed'
    canvas.style.inset = '0'
    canvas.style.width = '100vw'
    canvas.style.height = '100vh'
    canvas.style.pointerEvents = 'none'
    canvas.style.zIndex = '2147483646' // just below top-most layers
    canvas.setAttribute('aria-hidden', 'true')
    document.body.appendChild(canvas)

    const ctx = canvas.getContext('2d')
    if (!ctx) { try { canvas.remove() } catch {} ; return }

    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight }
    resize()
    let rafId = 0
    const colors = [
      '#3b82f6', // blue
      '#10b981', // green
      '#f59e0b', // amber
      '#6b5bd1', // coffee accent purple
      '#ef4444'  // red
    ]

    type Piece = { x: number; y: number; vx: number; vy: number; size: number; color: string; life: number }
    const pieces: Piece[] = []
    const count = Math.min(150, Math.max(60, Math.floor((window.innerWidth + window.innerHeight) / 20)))
    for (let i = 0; i < count; i++) {
      pieces.push({
        x: canvas.width * Math.random(),
        y: -10 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 3,
        vy: 2 + Math.random() * 4,
        size: 4 + Math.random() * 4,
        color: colors[(Math.random() * colors.length) | 0],
        life: 1
      })
    }

    let start = performance.now()
    const tick = (now: number) => {
      const elapsed = now - start
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      for (const p of pieces) {
        p.x += p.vx
        p.y += p.vy
        p.vy += 0.02
        if (elapsed > duration * 0.6) p.life = Math.max(0, 1 - (elapsed - duration * 0.6) / (duration * 0.6))
        ctx.globalAlpha = Math.max(0, p.life)
        ctx.fillStyle = p.color
        ctx.fillRect(p.x, p.y, p.size, p.size)
      }
      ctx.globalAlpha = 1
      if (elapsed < duration) {
        rafId = requestAnimationFrame(tick)
      } else {
        cleanup()
      }
    }

    const onResize = () => resize()
    window.addEventListener('resize', onResize)
    rafId = requestAnimationFrame(tick)

    const cleanup = () => {
      try { cancelAnimationFrame(rafId) } catch {}
      try { window.removeEventListener('resize', onResize) } catch {}
      try { canvas.remove() } catch {}
    }

    setTimeout(cleanup, duration + 200)
  } catch {}
}



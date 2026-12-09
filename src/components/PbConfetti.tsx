import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  opacity: number;
  shape: 'rect' | 'circle';
}

const COLORS = ['#99b898', '#fecea8', '#a799e0', '#e84a5f', '#f0d98c', '#88c0d0'];

/**
 * Lightweight 120fps Monkeytype-style dual-cannon PB confetti burst.
 */
export function PbConfetti() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const w = window.innerWidth;
    const h = window.innerHeight;
    const particles: Particle[] = [];

    const spawnCannon = (originX: number, dir: 1 | -1, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle =
          dir === 1
            ? -Math.PI * (0.22 + Math.random() * 0.28)
            : -Math.PI * (0.5 + Math.random() * 0.28);
        const speed = 420 + Math.random() * 520;
        particles.push({
          x: originX,
          y: h * 0.86,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 5 + Math.random() * 5,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 11,
          opacity: 1,
          shape: Math.random() > 0.25 ? 'rect' : 'circle',
        });
      }
    };

    // Dual-side Monkeytype-style cannon burst
    spawnCannon(w * 0.08, 1, 55);
    spawnCannon(w * 0.92, -1, 55);

    let rafId = 0;
    let last = performance.now();
    const start = last;
    const gravity = 980;
    const drag = 0.985;

    const frame = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const elapsed = now - start;

      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      let alive = false;
      for (const p of particles) {
        p.vx *= Math.pow(drag, dt * 60);
        p.vy = p.vy * Math.pow(drag, dt * 60) + gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;

        if (elapsed > 1700) {
          p.opacity = Math.max(0, p.opacity - dt * 0.95);
        }

        if (p.opacity > 0.01 && p.y < window.innerHeight + 40) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.opacity;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          if (p.shape === 'rect') {
            ctx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      if (alive && elapsed < 3600) {
        rafId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 100,
      }}
    />
  );
}

// Scroll choreography, the way Apple's product pages do it: nothing is triggered, everything is scrubbed.
// The scroll position (smoothed a little, so it feels like inertia) is written to CSS variables and the
// styles decide what each element does with it, each on its own window of the timeline.
//
//   [data-scrub]  --e  0 -> 1 while the element rises into the viewport (its top goes from the bottom edge
//                      to 35% of the viewport height)
//                 --p  0 -> 1 while the element passes through the viewport, bottom edge to top edge
//   [data-scene]  --s  0 -> 1 across the pinned travel of a tall section (a sticky child stays on screen)
//                 and also --e and --p
//   html          --page  0 -> 1 across the whole page
//
// Windows on the timeline are plain CSS, for example:  --a: clamp(0, calc((var(--s) - 0.2) / 0.3), 1);
// Without JS or with reduced motion every variable rests at its end state and the scenes are not pinned.

const root = document.documentElement;
const reduce = root.classList.contains('rm');
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));

// The nav gets its background once the page has scrolled, with or without motion.
const nav = document.querySelector<HTMLElement>('[data-nav]');
if (nav) {
  const navState = () => nav.toggleAttribute('data-scrolled', scrollY > 24);
  addEventListener('scroll', navState, { passive: true });
  navState();
}

interface Item {
  el: HTMLElement;
  scene: boolean;
  vis: boolean;
  cur: { e: number; p: number; s: number };
  out: { e: string; p: string; s: string };
}

const items: Item[] = Array.from(document.querySelectorAll<HTMLElement>('[data-scrub], [data-scene]')).map((el) => ({
  el,
  scene: el.hasAttribute('data-scene'),
  vis: false,
  cur: { e: 0, p: 0, s: 0 },
  out: { e: '', p: '', s: '' },
}));

function targets(it: Item) {
  const vh = innerHeight;
  const r = it.el.getBoundingClientRect();
  const e = clamp((vh - r.top) / (vh * 0.65));
  const p = clamp((vh - r.top) / (vh + r.height));
  const travel = r.height - vh;
  const s = it.scene ? (travel > 1 ? clamp(-r.top / travel) : e) : 0;
  return { e, p, s };
}

function write(it: Item) {
  for (const k of ['e', 'p', 's'] as const) {
    if (k === 's' && !it.scene) continue;
    const v = it.cur[k].toFixed(4);
    if (v !== it.out[k]) {
      it.out[k] = v;
      it.el.style.setProperty(`--${k}`, v);
    }
  }
}

function settle() {
  // The end state: everything in place, nothing pinned (see the rules in global.css).
  root.classList.add('rm');
  for (const it of items) {
    it.el.style.setProperty('--e', '1');
    it.el.style.setProperty('--p', '0.5');
    it.el.style.setProperty('--s', '1');
  }
}

if (reduce) {
  settle();
} else {
  let raf = 0;
  let last = 0;

  const frame = (now: number) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const k = 1 - Math.exp(-dt * 11);
    let moving = false;

    for (const it of items) {
      if (!it.vis) continue;
      const t = targets(it);
      for (const key of ['e', 'p', 's'] as const) {
        const d = t[key] - it.cur[key];
        if (Math.abs(d) > 0.0004) {
          it.cur[key] += d * k;
          moving = true;
        } else {
          it.cur[key] = t[key];
        }
      }
      write(it);
    }

    const max = root.scrollHeight - innerHeight;
    root.style.setProperty('--page', (max > 0 ? clamp(scrollY / max) : 0).toFixed(4));
    if (moving) raf = requestAnimationFrame(frame);
  };
  const kick = () => {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const it = items.find((i) => i.el === e.target);
        if (it) it.vis = e.isIntersecting;
      }
      kick();
    },
    { rootMargin: '25% 0px 25% 0px' },
  );
  items.forEach((it) => io.observe(it.el));

  // First paint: jump straight to the current position, no tween from zero.
  for (const it of items) {
    const t = targets(it);
    it.cur = { ...t };
    write(it);
  }
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', kick, { passive: true });
  kick();
}

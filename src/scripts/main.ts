import './scroll';
import './metrics';
import './architecture';
import { pickRelease } from '../lib/release';

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(sel));

const reduceMotion = document.documentElement.classList.contains('rm');
const saveData = (navigator as any).connection?.saveData === true;

/* ------------------------------------------------------------------ reveal */
const revealer = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('in');
      revealer.unobserve(e.target);
    }
  },
  { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
);
$$('[data-reveal]').forEach((el) => revealer.observe(el));

const heroVideo = $<HTMLVideoElement>('[data-hero-video]');

/* -------------------------------------------------------------- hero video */
if (heroVideo && !reduceMotion && !saveData) {
  const src = heroVideo.dataset.src;
  if (src) {
    heroVideo.src = src;
    heroVideo.play().catch(() => {});
  }
  new IntersectionObserver(([e]) => {
    if (!heroVideo.src) return;
    if (e.isIntersecting) heroVideo.play().catch(() => {});
    else heroVideo.pause();
  }).observe(heroVideo);
}

/* ------------------------------------------------------------------- story */
const story = $('[data-story]');
if (story) {
  const steps = $$('[data-step]', story);
  const shots = $$<HTMLImageElement>('.stage .shot', story);
  const stage = $('[data-stage]', story);
  const tabs = $('[data-tabs]', story);
  const meta: { g1: string; g2: string; screens: string[] }[] = JSON.parse($('#story-meta')?.textContent ?? '[]');
  let chapter = -1;
  let screen = 0;
  let timer = 0;
  const DWELL = 4200;

  // One timer drives the tour. Every change of screen, whether by the visitor or by itself, restarts it, so the tour
  // carries on from wherever it is and a click is never followed by an immediate switch.
  const rearm = () => {
    window.clearTimeout(timer);
    if (!reduceMotion) timer = window.setTimeout(tick, DWELL);
  };
  const tick = () => {
    const n = meta[chapter]?.screens.length ?? 1;
    if (chapter >= 0 && n > 1 && !document.hidden) show(chapter, (screen + 1) % n);
    else rearm();
  };

  const show = (c: number, s: number) => {
    chapter = c;
    screen = s;
    shots.forEach((img) => img.classList.toggle('on', Number(img.dataset.ch) === c && Number(img.dataset.sc) === s));
    steps.forEach((el, i) => el.classList.toggle('on', i === c));
    $$('button', tabs ?? story).forEach((b, i) => {
      b.classList.toggle('on', i === s);
      b.setAttribute('aria-pressed', String(i === s));
    });
    rearm();
  };

  const activate = (c: number) => {
    if (c === chapter) return;
    const m = meta[c];
    if (stage && m) {
      stage.style.setProperty('--g1', m.g1);
      stage.style.setProperty('--g2', m.g2);
    }
    if (tabs) {
      tabs.textContent = '';
      if (m && m.screens.length > 1) {
        m.screens.forEach((label, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = label;
          b.addEventListener('click', () => show(chapter, i));
          tabs.append(b);
        });
      }
    }
    show(c, 0);
  };

  const stepIO = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) activate(Number((e.target as HTMLElement).dataset.step));
      }
    },
    { rootMargin: '-42% 0px -42% 0px' },
  );
  steps.forEach((s) => stepIO.observe(s));

  // Fetch the stage images shortly before the story scrolls into view.
  new IntersectionObserver(
    ([e], io) => {
      if (!e.isIntersecting) return;
      shots.forEach((img) => (img.loading = 'eager'));
      io.disconnect();
    },
    { rootMargin: '1200px 0px' },
  ).observe(story);
}

/* ------------------------------------------------------------- tile light */
$$('.tile, [data-light]').forEach((tile) => {
  tile.addEventListener('pointermove', (e) => {
    const r = tile.getBoundingClientRect();
    tile.style.setProperty('--mx', `${e.clientX - r.left}px`);
    tile.style.setProperty('--my', `${e.clientY - r.top}px`);
  });
});

/* ------------------------------------------------------------------- films */
const dialog = $<HTMLDialogElement>('#film-dialog');
const filmVideo = $<HTMLVideoElement>('[data-film-video]');
if (dialog && filmVideo) {
  const sources = new Map<string, string>();
  $$('.film[data-src]').forEach((c) => sources.set(c.dataset.film!, c.dataset.src!));
  const ids = [...sources.keys()];
  // When a film ends, the player offers the next one: the other film, and after that the first again, and so on.
  const upNext = $<HTMLElement>('[data-up-next]');
  const cards = $$<HTMLButtonElement>('[data-next]');
  let current = '';

  const offer = (on: boolean) => {
    upNext?.classList.toggle('show', on);
    filmVideo.inert = on;
  };

  const open = (id: string) => {
    const src = sources.get(id);
    if (!src) return;
    current = id;
    offer(false);
    // The pictures in the offer are small. Fetching them now means they are there when the film ends.
    cards.forEach((c) => c.querySelector('img')?.setAttribute('loading', 'eager'));
    filmVideo.src = src;
    if (!dialog.open) dialog.showModal();
    filmVideo.play().catch(() => {});
  };
  const close = () => {
    offer(false);
    filmVideo.pause();
    filmVideo.removeAttribute('src');
    filmVideo.load();
    if (dialog.open) dialog.close();
  };

  $$('[data-film]').forEach((el) => el.addEventListener('click', () => open(el.dataset.film!)));
  $('[data-film-close]')?.addEventListener('click', close);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });
  dialog.addEventListener('cancel', () => {
    filmVideo.pause();
  });
  dialog.addEventListener('close', () => {
    offer(false);
    filmVideo.pause();
    filmVideo.removeAttribute('src');
  });

  filmVideo.addEventListener('ended', () => {
    if (!upNext || ids.length < 2) return;
    // The offer sits in the player, so a film that ended in full screen steps back out to show it.
    const v = filmVideo as HTMLVideoElement & { webkitDisplayingFullscreen?: boolean; webkitExitFullscreen?: () => void };
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (v.webkitDisplayingFullscreen) v.webkitExitFullscreen?.();
    const next = ids[(ids.indexOf(current) + 1) % ids.length];
    cards.forEach((c) => (c.hidden = c.dataset.next !== next));
    offer(true);
    cards.find((c) => !c.hidden)?.focus({ preventScroll: true });
  });
  // Playing again by any other means (the keyboard, a replay) puts the offer away.
  filmVideo.addEventListener('play', () => offer(false));
  cards.forEach((c) =>
    c.addEventListener('click', () => {
      open(c.dataset.next!);
      filmVideo.focus({ preventScroll: true });
    }),
  );
  $('[data-replay]')?.addEventListener('click', () => {
    offer(false);
    filmVideo.currentTime = 0;
    filmVideo.play().catch(() => {});
    filmVideo.focus({ preventScroll: true });
  });
}

/* -------------------------------------------------------------------- demo */
// The demo is the app itself, so it gets a window of its own: centred, sized to the screen, and brought forward by the next click.
// Modified clicks and browsers that refuse pop-ups use the link as it is (a new tab).
const demoLinks = $$<HTMLAnchorElement>('[data-demo-open]');
if (demoLinks.length) {
  let demoWin: Window | null = null;
  demoLinks.forEach((a) =>
    a.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (demoWin && !demoWin.closed) {
        e.preventDefault();
        demoWin.focus();
        return;
      }
      const s = window.screen as Screen & { availLeft?: number; availTop?: number };
      // The size is that of the page area; the browser adds its own title bar on top.
      const w = Math.min(1440, s.availWidth - 48);
      const h = Math.min(960, s.availHeight - 120);
      const left = Math.round((s.availLeft ?? 0) + (s.availWidth - w) / 2);
      const top = Math.round((s.availTop ?? 0) + (s.availHeight - h - 80) / 2);
      demoWin = window.open(a.href, 'container-desktop-demo', `popup=yes,width=${w},height=${h},left=${left},top=${top}`);
      if (demoWin) e.preventDefault();
    }),
  );
}

/* ------------------------------------------------------------ copy buttons */
$$('[data-copy]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copy!);
      btn.classList.add('done');
      setTimeout(() => btn.classList.remove('done'), 1600);
    } catch {
      /* clipboard blocked: the command stays selectable */
    }
  });
});

/* ------------------------------------------------ downloads and live data */
const GH = 'https://api.github.com/repos/qxsch/ContainerDesktop';
const assetKey = (name: string) => {
  const win = /^ContainerDesktop-[\d.]+-(x64|arm64)-(full|ui)\.msi$/i.exec(name);
  if (win) return `win-${win[1]}-${win[2]}`;
  const mac = /^ContainerDesktop-[\d.]+-macos-(x64|arm64)-(full|ui)\.dmg$/i.exec(name);
  if (mac) return `mac-${mac[1]}-${mac[2]}`;
  return undefined;
};

async function cached<T>(key: string, url: string, maxAgeMs: number): Promise<T | undefined> {
  try {
    const hit = sessionStorage.getItem(key);
    if (hit) {
      const { t, v } = JSON.parse(hit);
      if (Date.now() - t < maxAgeMs) return v as T;
    }
    const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return undefined;
    const v = (await res.json()) as T;
    sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), v }));
    return v;
  } catch {
    return undefined;
  }
}

async function pickPrimary() {
  const ua = navigator.userAgent;
  const isWin = /Windows/i.test(ua);
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !/iPhone|iPad|iPod/i.test(ua);
  if (!isWin && !isMac) return;

  let arch = isMac ? 'arm' : 'x86';
  try {
    const h = await (navigator as any).userAgentData?.getHighEntropyValues?.(['architecture']);
    if (h?.architecture) arch = h.architecture;
  } catch {
    /* keep the default */
  }
  const key = isWin ? `win-${arch === 'arm' ? 'arm64' : 'x64'}-full` : `mac-${arch === 'x86' ? 'x64' : 'arm64'}-full`;
  const target = $<HTMLAnchorElement>(`[data-dl="${key}"]`);
  if (!target) return;
  $$(`[data-dl-link="${key}"]`).forEach((el) => el.setAttribute('data-rec', ''));
  $$<HTMLAnchorElement>('[data-dl-primary]').forEach((a) => {
    a.href = target.href;
    const label = $('[data-dl-label]', a);
    if (label) label.textContent = isWin ? 'Download for Windows' : 'Download for macOS';
  });
}

/* ----------------------------------------------------------- download menu */
const dlMenus = $$('[data-dlmenu]');
if (dlMenus.length) {
  const parts = (m: HTMLElement) => ({
    toggle: $<HTMLButtonElement>('[data-dl-toggle]', m)!,
    items: $$<HTMLAnchorElement>('[role="menuitem"]', m),
  });
  const place = (m: HTMLElement) => {
    // Open towards the preferred side, or the side that actually has room (the sticky nav covers the top 72px).
    const panel = $<HTMLElement>('[data-dl-panel]', m)!;
    const pref = m.dataset.dirPref === 'up' ? 'up' : 'down';
    const other = pref === 'up' ? 'down' : 'up';
    const r = m.getBoundingClientRect();
    const room = { up: r.top - 72, down: innerHeight - r.bottom };
    const need = panel.offsetHeight + 24;
    m.dataset.dir = room[pref] >= need ? pref : room[other] >= need ? other : room.up > room.down ? 'up' : 'down';
  };
  const setOpen = (m: HTMLElement, open: boolean, focusFirst = false) => {
    const { toggle, items } = parts(m);
    if (open) place(m);
    m.toggleAttribute('data-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    items.forEach((i) => (i.tabIndex = open ? 0 : -1));
    if (open && focusFirst) (items.find((i) => i.hasAttribute('data-rec')) ?? items[0])?.focus();
  };
  const closeAll = (except?: HTMLElement) => dlMenus.forEach((m) => m !== except && m.hasAttribute('data-open') && setOpen(m, false));

  dlMenus.forEach((m) => {
    m.dataset.dirPref = m.dataset.dir ?? 'down';
    const { toggle, items } = parts(m);
    toggle.addEventListener('click', (e) => {
      const open = !m.hasAttribute('data-open');
      closeAll(m);
      setOpen(m, open, open && e.detail === 0);
    });
    toggle.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        closeAll(m);
        setOpen(m, true, true);
      }
    });
    m.addEventListener('keydown', (e) => {
      if (!m.hasAttribute('data-open')) return;
      const at = items.indexOf(document.activeElement as HTMLAnchorElement);
      if (e.key === 'Escape') {
        setOpen(m, false);
        toggle.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(at + 1) % items.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(at - 1 + items.length) % items.length]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1]?.focus();
      }
    });
    items.forEach((i) => i.addEventListener('click', () => setOpen(m, false)));
    m.addEventListener('focusout', (e) => {
      if (!m.contains(e.relatedTarget as Node | null) && e.relatedTarget) setOpen(m, false);
    });
  });
  document.addEventListener('pointerdown', (e) => {
    if (!(e.target as HTMLElement).closest('[data-dlmenu]')) closeAll();
  });
  addEventListener('resize', () => closeAll(), { passive: true });
}

/* ------------------------------------------------------------ motion switch */
// The page follows the system's reduced-motion setting (decided before first paint, layouts/Base.astro). This switch
// lets a visitor override it either way; the choice is remembered and the page reloads so every effect starts clean.
const motionBtn = $<HTMLButtonElement>('[data-motion-toggle]');
if (motionBtn) {
  const on = !document.documentElement.classList.contains('rm');
  motionBtn.hidden = false;
  motionBtn.setAttribute('aria-pressed', String(on));
  const label = $('[data-motion-label]', motionBtn);
  const os = document.documentElement.dataset.motionOs === 'reduce';
  if (label) label.textContent = on ? 'Animations on' : os && document.documentElement.dataset.motionPref === 'system' ? 'Animations off (system setting)' : 'Animations off';
  motionBtn.title = on ? 'Turn animations off' : 'Turn animations on';
  motionBtn.addEventListener('click', () => {
    try {
      localStorage.setItem('cd-motion', on ? 'reduced' : 'full');
    } catch {}
    location.reload();
  });
}

(async () => {
  // The age check runs on every page view, so a release that was too young for the cached list is picked up once it is old enough.
  const release = pickRelease(await cached<any[]>('cd-releases', `${GH}/releases?per_page=20`, 30 * 60_000));
  if (release?.tag_name) {
    const version = String(release.tag_name).replace(/^v/, '');
    $$('[data-release-version]').forEach((el) => (el.textContent = version));
    // Every link baked in at build time may belong to an older release; a platform without an asset in this one
    // gets its release page, as downloadUrl() does on the server.
    if (release.html_url) {
      $$<HTMLAnchorElement>('[data-release-link], [data-dl], [data-dl-link]').forEach((link) => (link.href = release.html_url));
    }
    for (const a of release.assets ?? []) {
      const key = assetKey(a.name);
      if (!key) continue;
      $$<HTMLAnchorElement>(`[data-dl="${key}"], [data-dl-link="${key}"]`).forEach((link) => (link.href = a.browser_download_url));
    }
  }
  await pickPrimary();

  const repo = await cached<any>('cd-repo', GH, 30 * 60_000);
  const n = repo?.stargazers_count;
  if (typeof n === 'number') {
    $$('[data-stars]').forEach((el) => {
      el.textContent = n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n);
      el.hidden = false;
    });
  }
})();

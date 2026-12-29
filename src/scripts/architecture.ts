// Boots the architecture film. Three.js and the scene are a separate chunk, fetched shortly before the section scrolls in.
const root = document.querySelector<HTMLElement>('[data-arch]');
const html = document.documentElement;

if (root && !html.classList.contains('rm') && !html.classList.contains('no3d')) {
  const urls = JSON.parse(root.querySelector('#arch-assets')!.textContent!);
  let film: Awaited<ReturnType<typeof import('./arch/film').startFilm>> | null = null;
  let loading = false;
  let visible = false;

  const boot = async () => {
    if (loading) return;
    loading = true;
    try {
      const { startFilm } = await import('./arch/film');
      film = await startFilm(root, urls);
      if (visible) film.start();
    } catch (err) {
      console.warn('The architecture film could not start; showing the still version.', err);
      html.classList.add('no3d');
    }
  };

  // The chapter marks on the rail are buttons. Each carries where it lands as a share of the scroll travel (data-go), the
  // reverse of progress() in arch/film.ts. The page's own smooth scrolling does the flight, and the film follows the scroll.
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  root.querySelectorAll<HTMLElement>('[data-go]').forEach((el) =>
    el.addEventListener('click', () => {
      const r = root.getBoundingClientRect();
      scrollTo({ top: Math.round(scrollY + r.top + (r.height - stage.clientHeight) * Number(el.dataset.go)) });
    }),
  );

  new IntersectionObserver(
    ([e], io) => {
      if (e.isIntersecting) {
        boot();
        io.disconnect();
      }
    },
    { rootMargin: '1800px 0px' },
  ).observe(root);

  new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible) film?.start();
      else film?.stop();
    },
    { rootMargin: '120px 0px' },
  ).observe(root);
}

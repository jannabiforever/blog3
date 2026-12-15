<script lang="ts">
  // Where you are: this post's universe in miniature, this post lit. It leads back out.
  import { resolve } from "$app/paths";
  import { t } from "$lib/i18n.svelte";
  import { H2, autoFrame, mapF, place } from "$lib/penrose/space";

  let {
    siblings,
    slug,
    universe,
  }: { siblings: { slug: string; date: string }[]; slug: string; universe: number } = $props();

  let canvas: HTMLCanvasElement;
  const SIZE = 76;

  $effect(() => {
    const g = canvas.getContext("2d");
    if (!g) return;
    const d = Math.min(2, devicePixelRatio || 1);
    canvas.width = SIZE * d;
    canvas.height = SIZE * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    const c = SIZE / 2;
    const k = (SIZE / 2 - 6) / H2;
    g.strokeStyle = "rgba(150,170,255,.45)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(c, c - k * H2);
    g.lineTo(c + k * H2, c);
    g.lineTo(c, c + k * H2);
    g.lineTo(c - k * H2, c);
    g.closePath();
    g.stroke();

    const events = place(
      siblings.map((p) => p.date),
      universe,
    );
    const i = siblings.findIndex((p) => p.slug === slug);
    if (i < 0) return;
    const F = { t: events[i].t, x: events[i].x, ...autoFrame(events, i) };
    events.forEach((ev, n) => {
      const [X, T] = mapF(ev.t, ev.x, F);
      const on = n === i;
      g.fillStyle = on ? "#ffb47a" : "rgba(235,229,220,.55)";
      g.beginPath();
      g.arc(c + X * k, c - T * k, on ? 2.6 : 1.3, 0, 7);
      g.fill();
      if (on) {
        g.strokeStyle = "rgba(255,180,122,.5)";
        g.beginPath();
        g.arc(c + X * k, c - T * k, 5, 0, 7);
        g.stroke();
      }
    });
  });
</script>

<a
  href="{resolve('/')}?p={encodeURIComponent(slug)}"
  aria-label={t("back")}
  title={t("back")}
  class="fixed top-3.5 right-4 z-10 block opacity-85 transition-opacity hover:opacity-100 focus-visible:rounded-md focus-visible:outline focus-visible:outline-accent-soft"
>
  <canvas bind:this={canvas} style="width:{SIZE}px;height:{SIZE}px" class="block"></canvas>
</a>

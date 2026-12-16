<script lang="ts">
  // Page-wide night sky behind everything: twinkling stars and a drifting film grain.
  import { sky } from "$lib/view.svelte";

  let canvas: HTMLCanvasElement;

  $effect(() => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const grain = document.createElement("canvas");
    grain.width = grain.height = 160;
    const g = grain.getContext("2d")!;
    const im = g.createImageData(160, 160);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = Math.random() * 255;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = Math.random() < 0.5 ? 14 : 0;
    }
    g.putImageData(im, 0, 0);
    const pattern = ctx.createPattern(grain, "repeat")!;

    let w = 0;
    let h = 0;
    let stars: { x: number; y: number; a: number; r: number }[] = [];
    let clock = 0;
    let last = 0;
    let raf = 0;

    function resize() {
      const d = Math.min(2, devicePixelRatio || 1);
      w = innerWidth;
      h = innerHeight;
      canvas.width = w * d;
      canvas.height = h * d;
      ctx!.setTransform(d, 0, 0, d, 0, 0);
      stars = Array.from({ length: Math.round((w * h) / 7000) }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        a: Math.random(),
        r: Math.random() < 0.08 ? 1.6 : 1.1,
      }));
      draw();
    }

    function draw() {
      ctx!.clearRect(0, 0, w, h);
      for (const s of stars) {
        const tw = 0.45 + 0.35 * Math.sin(clock * 0.8 + s.a * 20);
        ctx!.fillStyle = `rgba(235,229,220,${(tw * 0.7).toFixed(3)})`;
        ctx!.fillRect(s.x, s.y, s.r, s.r);
      }
      const ox = (clock * 37) % 160;
      const oy = (clock * 23) % 160;
      ctx!.save();
      ctx!.translate(-ox, -oy);
      ctx!.fillStyle = pattern;
      ctx!.fillRect(ox, oy, w, h);
      ctx!.restore();
    }

    // ~30 fps is plenty for a twinkle
    function step(now: number) {
      raf = requestAnimationFrame(step);
      if (now - last < 33 || sky.covered) return;
      clock += Math.min(0.1, (now - (last || now)) / 1000);
      last = now;
      draw();
    }

    resize();
    addEventListener("resize", resize);
    if (!reduce) raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", resize);
    };
  });
</script>

<canvas
  bind:this={canvas}
  aria-hidden="true"
  class="pointer-events-none fixed inset-0 -z-10 h-screen w-screen"
></canvas>

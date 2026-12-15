<script lang="ts">
  // Behind a post: the inside of the event. A faint lattice drifts as you scroll,
  // like time running along the post's worldline.
  let canvas: HTMLCanvasElement;

  $effect(() => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let queued = 0;

    function draw() {
      queued = 0;
      const d = Math.min(2, devicePixelRatio || 1);
      const w = innerWidth;
      const h = innerHeight;
      if (canvas.width !== w * d || canvas.height !== h * d) {
        canvas.width = w * d;
        canvas.height = h * d;
      }
      const g = ctx!;
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, w, h);
      const G = 72;
      const ox = w / 2;
      const oy = h / 2;
      // a slight barrel bulge, as if seen from inside
      const f = (X: number, Y: number): [number, number] => {
        const u = (X - ox) / (w * 0.75);
        const v = (Y - oy) / (h * 0.9);
        const r = 1 + 0.18 * (u * u + v * v);
        return [ox + (X - ox) * r, oy + (Y - oy) * r];
      };
      g.lineWidth = 0.8;
      for (let yy = -((scrollY * 0.25) % G) - G; yy < h + G; yy += G) {
        g.strokeStyle = "rgba(150,170,255,.05)";
        g.beginPath();
        for (let X = -40; X <= w + 40; X += 20) {
          const [a, b] = f(X, yy);
          if (X < -30) g.moveTo(a, b);
          else g.lineTo(a, b);
        }
        g.stroke();
      }
      for (let X = (ox % G) - G; X < w + G; X += G) {
        g.strokeStyle = "rgba(150,170,255,.04)";
        g.beginPath();
        for (let Y = -40; Y <= h + 40; Y += 20) {
          const [a, b] = f(X, Y);
          if (Y < -30) g.moveTo(a, b);
          else g.lineTo(a, b);
        }
        g.stroke();
      }
      const vg = g.createRadialGradient(
        ox,
        oy,
        Math.min(w, h) * 0.25,
        ox,
        oy,
        Math.max(w, h) * 0.75,
      );
      vg.addColorStop(0, "rgba(5,4,7,0)");
      vg.addColorStop(1, "rgba(5,4,7,.9)");
      g.fillStyle = vg;
      g.fillRect(0, 0, w, h);
    }
    const schedule = () => {
      if (!queued) queued = requestAnimationFrame(draw);
    };

    draw();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(queued);
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
    };
  });
</script>

<canvas
  bind:this={canvas}
  aria-hidden="true"
  class="pointer-events-none fixed inset-0 -z-[5] h-screen w-screen"
></canvas>

/* Local perf probe for the 2.5D layer. Paste into the page console (or Runtime.evaluate);
   results land in window.__benchOut. Not shipped: lives in scripts/. */
(() => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const frames = (ms) =>
    new Promise((res) => {
      const f = [];
      let last = performance.now();
      const st = last;
      const step = (n) => {
        f.push(n - last);
        last = n;
        if (n - st < ms) requestAnimationFrame(step);
        else {
          f.sort((a, b) => a - b);
          res({
            avg: +(f.reduce((a, b) => a + b, 0) / f.length).toFixed(1),
            p95: +f[Math.floor(f.length * 0.95)].toFixed(1),
            max: +f[f.length - 1].toFixed(1),
            over33: f.filter((x) => x > 33.4).length,
            n: f.length,
          });
        }
      };
      requestAnimationFrame(step);
    });
  const gpu = async (ms) => {
    const E = window.__mythosEngine;
    if (!E) return null;
    const gl = E.renderer.getContext();
    let s = 0;
    let n = 0;
    let worst = 0;
    const o = E.draw;
    E.draw = function (v) {
      const t = performance.now();
      o.call(E, v);
      gl.finish();
      const d = performance.now() - t;
      s += d;
      n++;
      worst = Math.max(worst, d);
    };
    await wait(ms);
    delete E.draw;
    return n ? { drawMs: +(s / n).toFixed(2), worstDraw: +worst.toFixed(1), draws: n } : { drawMs: 0, draws: 0 };
  };
  window.__benchOut = null;
  window.__benchRun = async (opts = {}) => {
    const ids = opts.ids || ["hero", "about", "skills", "projects", "timeline", "contact"];
    const out = { vw: innerWidth, vh: innerHeight, dprDevice: devicePixelRatio };
    for (const id of ids) {
      document.getElementById(id).scrollIntoView({ block: "start", behavior: "instant" });
      await wait(opts.settle ?? 5000);
      const fr = await frames(2500);
      const g = await gpu(2000);
      const s = window.__mythosEngine ? window.__mythosEngine.stats() : {};
      out[id] = { ...fr, ...g, tier: s.tier, dpr: s.dpr, live: s.liveScenes, calls: s.calls, tris: s.triangles };
    }
    if (opts.scroll === false) return (window.__benchOut = out);
    window.scrollTo({ top: 0, behavior: "instant" });
    await wait(2500);
    const H = document.documentElement.scrollHeight - innerHeight;
    const f = [];
    let last = performance.now();
    let y = 0;
    await new Promise((res) => {
      const step = (n) => {
        f.push(n - last);
        last = n;
        y += 30;
        window.scrollTo({ top: y, behavior: "instant" });
        if (y < H) requestAnimationFrame(step);
        else res();
      };
      requestAnimationFrame(step);
    });
    f.sort((a, b) => a - b);
    out.scroll = {
      avg: +(f.reduce((a, b) => a + b, 0) / f.length).toFixed(1),
      p95: +f[Math.floor(f.length * 0.95)].toFixed(1),
      max: +f[f.length - 1].toFixed(1),
      over33: f.filter((x) => x > 33.4).length,
      n: f.length,
    };
    if (performance.memory) out.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576);
    if (window.__mythosEngine) {
      const s = window.__mythosEngine.stats();
      out.gpuRes = { geo: s.geometries, tex: s.textures, prog: s.programs };
    }
    window.__benchOut = out;
    return out;
  };
  return "bench ready";
})();

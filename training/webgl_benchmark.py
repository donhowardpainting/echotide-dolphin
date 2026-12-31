"""Frame rates of the live game in a real Chromium, on this machine's GPU if Chromium can be talked into using it.

Runs as its own process because Playwright's sync API cannot run inside a notebook's event loop. Browser flag sets are
tried in turn until WebGL reports a hardware renderer. If none does, it still measures, but says `hardware: false`
everywhere it can: SwiftShader numbers say nothing about a GPU.
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

COMMON = ["--no-sandbox", "--ignore-gpu-blocklist", "--enable-gpu", "--enable-gpu-rasterization", "--disable-gpu-vsync", "--disable-frame-rate-limit",
          "--disable-dev-shm-usage", "--autoplay-policy=user-gesture-required"]
FLAGS = {
    "angle-vulkan": ["--use-gl=angle", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-vulkan-surface"],
    "angle-egl": ["--use-gl=angle", "--use-angle=gl-egl"],
    "angle-gl": ["--use-gl=angle", "--use-angle=gl"],
    "software": ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
}
SOFT = re.compile(r"swiftshader|llvmpipe|software|basic render", re.I)   # the game's own test, Game.ts:99
RENDERER = """() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return null;
  const e = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); }"""
# Each scene starts from a freshly loaded sea. Methods are those of src/game/debug.ts.
SCENES = {
    "Open Ocean": ("dolphin", "() => true", None),
    "Orca Pod": ("orca", "() => window.__echotide.startOrcaPodHunt(48)", "() => window.__echotide.podStats().active"),
    "Micro-Lens": ("dolphin", "() => window.__echotide.openMicroZoom('coral', 0)", "() => window.__echotide.getMicroState().phase === 'on'"),
    "Survival Mode": ("dolphin", "() => window.__echotide.setGameMode('survival')", "() => window.__echotide.getSurvivalState().active"),
}
MEASURE = """(ms) => new Promise((done) => { const d = []; let start = 0, last = 0;
  const f = (t) => { if (!start) start = t; else d.push(t - last); last = t; if (t - start < ms || d.length < 3) requestAnimationFrame(f); else done(d); };
  requestAnimationFrame(f); })"""


def setup_nvidia() -> None:
    """Colab has the NVIDIA libraries but not always the two small files that tell EGL and Vulkan where they are."""
    files = {"/usr/share/glvnd/egl_vendor.d/10_nvidia.json": {"file_format_version": "1.0.0", "ICD": {"library_path": "libEGL_nvidia.so.0"}},
             "/usr/share/vulkan/icd.d/nvidia_icd.json": {"file_format_version": "1.0.0", "ICD": {"library_path": "libGLX_nvidia.so.0", "api_version": "1.3.0"}}}
    for path, body in files.items():
        p = Path(path)
        if not p.exists():
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(json.dumps(body))
            print("wrote", p)


def percentile(v: list[float], q: float) -> float:
    s = sorted(v)
    i = (len(s) - 1) * q
    lo = int(i)
    return s[lo] + (s[min(lo + 1, len(s) - 1)] - s[lo]) * (i - lo)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", default="https://echotide-dolphin.vercel.app")
    ap.add_argument("--out", required=True)
    ap.add_argument("--seconds", type=float, default=15)
    ap.add_argument("--quality", default="high", help="the game's own graphics tier")
    ap.add_argument("--size", default="1920x1080")
    ap.add_argument("--executable", default=os.environ.get("CHROMIUM_PATH"))
    ap.add_argument("--scenes", nargs="*", choices=list(SCENES), default=list(SCENES))
    ap.add_argument("--flags", nargs="*", choices=list(FLAGS), default=list(FLAGS))
    ap.add_argument("--setup-nvidia", action="store_true", help="write missing EGL/Vulkan vendor files (needs root)")
    a = ap.parse_args()
    if a.setup_nvidia:
        setup_nvidia()
    from playwright.sync_api import sync_playwright

    w, h = map(int, a.size.split("x"))
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = renderer = used = None
        for name in a.flags:
            try:        # channel="chromium" is the full browser in new headless mode; the default headless shell has no GPU path
                b = pw.chromium.launch(headless=True, args=COMMON + FLAGS[name], **({"executable_path": a.executable} if a.executable else {"channel": "chromium"}))
                p = b.new_page()
                r = p.evaluate(RENDERER)
                p.close()
            except Exception as e:
                print(f"{name}: {str(e).splitlines()[0]}", flush=True)
                continue
            print(f"{name}: {r}", flush=True)
            if r and (not SOFT.search(r) or name == a.flags[-1]):
                browser, renderer, used = b, r, name
                break
            b.close()
        if browser is None:
            raise SystemExit("Chromium could not open WebGL 2 with any set of flags")
        hardware = not SOFT.search(renderer)
        if not hardware:
            print("WARNING: software rendering. These numbers do not describe the GPU.", flush=True)

        scenes = []
        for scene in a.scenes:
            start, act, ready = SCENES[scene]
            page = browser.new_page(viewport={"width": w, "height": h})
            errors: list[str] = []
            page.on("pageerror", lambda e: errors.append(str(e)[:300]))
            row: dict = {"scene": scene}
            try:
                t = time.time()
                page.goto(f"{a.url}/?review=1&seed=5612&quality={a.quality}&checkpoint={start}", timeout=120_000)
                page.wait_for_function("() => window.__GAME_READY__ === true", timeout=300_000)
                row["load_s"] = round(time.time() - t, 1)
                page.evaluate("() => window.__echotide.resume()")
                if page.evaluate(act) is False:
                    raise RuntimeError("the game would not set this scene up")
                if ready:
                    page.wait_for_function(ready, timeout=180_000)
                page.wait_for_timeout(3000)                 # shaders compile and things settle
                d = page.evaluate(MEASURE, a.seconds * 1000)
                row |= {"frames": len(d), "fps": round(1000 * len(d) / sum(d), 2), **{f"{k}_ms": round(percentile(d, q), 2) for k, q in (("p50", 0.5), ("p95", 0.95), ("p99", 0.99))}}
                page.screenshot(path=str(out / f"scene_{scene.lower().replace(' ', '_').replace('-', '_')}.png"), timeout=180_000)
            except Exception as e:
                row["error"] = str(e).splitlines()[0][:300]
            row["page_errors"] = errors
            scenes.append(row)
            print(json.dumps(row), flush=True)
            page.close()
        browser.close()

    report = {"url": a.url, "measuredAt": datetime.now(timezone.utc).isoformat(timespec="seconds"), "hardware": hardware, "renderer": renderer, "flags": used,
              "viewport": [w, h], "quality": a.quality, "vsync": False, "seconds": a.seconds, "scenes": scenes}
    (out / "webgl_benchmark.json").write_text(json.dumps(report, indent=2))
    keys = ["scene", "fps", "p50_ms", "p95_ms", "p99_ms", "frames", "load_s", "error"]
    with open(out / "webgl_benchmark.csv", "w", newline="") as f:
        c = csv.DictWriter(f, [*keys, "hardware", "renderer"], extrasaction="ignore")
        c.writeheader()
        c.writerows({**r, "hardware": hardware, "renderer": renderer} for r in scenes)
    if any("fps" in r for r in scenes):
        from plots import plot_benchmark
        plot_benchmark(report, out / "webgl_benchmark.png")
    return 0 if all("fps" in r for r in scenes) else 1


if __name__ == "__main__":
    raise SystemExit(main())

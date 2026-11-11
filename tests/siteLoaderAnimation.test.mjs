import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import ts from "typescript";
import { gsap } from "gsap";

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      const base = new URL(`../src/${specifier.slice(2)}`, import.meta.url).href;
      const extension = [".ts", ".tsx"].find((suffix) => existsSync(new URL(base + suffix)));
      return next(extension ? base + extension : base, context);
    }
    if (specifier === "./sounds" && context.parentURL?.endsWith("/soundManager.ts")) {
      return next(new URL("./sounds.ts", context.parentURL).href, context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.endsWith(".css")) return { format: "module", shortCircuit: true, source: "export default {};" };
    if (!url.endsWith(".tsx")) return next(url, context);
    return {
      format: "module", shortCircuit: true,
      source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
      }).outputText,
    };
  },
});
const { createSiteLoaderTimeline } = await import("../src/components/organisms/SiteLoader/SiteLoader.tsx");
const { soundManager, SoundManager } = await import("../src/lib/audio/soundManager.ts");
hooks.deregister();

beforeEach(() => { gsap.globalTimeline.clear(); gsap.globalTimeline.totalTime(0); });
afterEach(() => { gsap.globalTimeline.clear(); gsap.ticker.sleep(); });

test("the intro plays as the opaque loader starts its 0.8-second slide after five seconds", (context) => {
  const events = [];
  context.mock.method(soundManager, "play", (name) => { events.push(`play:${name}`); return true; });
  context.mock.method(soundManager, "cancelPending", (name) => events.push(`expire:${name}`));
  const overlay = { opacity: 1, yPercent: 0 };
  let completed = 0;
  createSiteLoaderTimeline(overlay, false, () => { completed += 1; });
  gsap.globalTimeline.totalTime(2.99);
  assert.deepEqual(events, []);
  assert.equal(overlay.opacity, 1);
  gsap.globalTimeline.totalTime(3);
  assert.deepEqual(events, []);
  gsap.globalTimeline.totalTime(4);
  assert.equal(overlay.opacity, 1);
  assert.equal(overlay.yPercent, 0);
  assert.equal(completed, 0);
  gsap.globalTimeline.totalTime(4.99);
  assert.deepEqual(events, []);
  gsap.globalTimeline.totalTime(5);
  assert.equal(overlay.opacity, 1);
  assert.equal(overlay.yPercent, 0);
  assert.equal(completed, 0);
  assert.deepEqual(events, ["play:openSite"]);
  gsap.globalTimeline.totalTime(5.4);
  assert.ok(overlay.yPercent < 0 && overlay.yPercent > -100);
  assert.equal(overlay.opacity, 1);
  assert.equal(completed, 0);
  gsap.globalTimeline.totalTime(5.8);
  assert.equal(overlay.yPercent, -100);
  assert.equal(completed, 1);
  gsap.globalTimeline.totalTime(6);
  assert.equal(completed, 1);
  assert.deepEqual(events, ["play:openSite"]);
});

test("reduced motion retains the five-second wait and sound cue, then reveals immediately", (context) => {
  const events = [];
  context.mock.method(soundManager, "play", (name) => { events.push(name); return true; });
  context.mock.method(soundManager, "cancelPending", () => {});
  const overlay = { opacity: 1, yPercent: 0 };
  let completed = false;
  createSiteLoaderTimeline(overlay, true, () => { completed = true; });
  gsap.globalTimeline.totalTime(3);
  assert.deepEqual(events, []);
  gsap.globalTimeline.totalTime(4.99);
  assert.deepEqual(events, []);
  assert.equal(overlay.opacity, 1);
  assert.equal(completed, false);
  gsap.globalTimeline.totalTime(5);
  assert.deepEqual(events, ["openSite"]);
  assert.equal(overlay.opacity, 1);
  assert.equal(overlay.yPercent, -100);
  assert.equal(completed, true);
});

test("a canceled entrance timeline cannot play an intro or reveal the site later", (context) => {
  context.mock.method(soundManager, "play", () => { assert.fail("Canceled intro played"); });
  context.mock.method(soundManager, "cancelPending", () => {});
  const timeline = createSiteLoaderTimeline({ opacity: 1, yPercent: 0 }, false, () => { assert.fail("Canceled loader completed"); });
  timeline.kill();
  gsap.globalTimeline.totalTime(6);
});

for (const eventName of ["pointerdown", "pointerup", "touchend", "keydown"]) {
  test(`a blocked intro never replays on ${eventName}, including after reload`, async (context) => {
    const previousDocument = globalThis.document;
    const previousWindow = globalThis.window;
    const document = new EventTarget();
    const window = new EventTarget();
    globalThis.document = document;
    globalThis.window = window;
    let blocked = true;
    let plays = 0;
    const audio = {
      paused: true,
      currentTime: 0,
      play() {
        plays += 1;
        if (blocked) return Promise.reject(new DOMException("User gesture required", "NotAllowedError"));
        this.paused = false;
        return Promise.resolve();
      },
      pause() { this.paused = true; },
    };
    const manager = new SoundManager({ createAudio: () => audio });
    context.mock.method(soundManager, "play", (...args) => manager.play(...args));
    context.mock.method(soundManager, "cancelPending", (...args) => manager.cancelPending(...args));
    let disconnect = () => {};
    try {
      for (let load = 0; load < 2; load += 1) {
        gsap.globalTimeline.clear();
        gsap.globalTimeline.totalTime(0);
        blocked = true;
        disconnect = manager.connect();
        let completed = false;
        createSiteLoaderTimeline({ yPercent: 0 }, eventName === "keydown", () => { completed = true; });
        gsap.globalTimeline.totalTime(4.99);
        document.dispatchEvent(new Event(eventName));
        assert.equal(plays, load);
        gsap.globalTimeline.totalTime(5);
        await Promise.resolve();
        assert.equal(plays, load + 1);
        gsap.globalTimeline.totalTime(6);
        assert.equal(completed, true);
        assert.equal(audio.paused, true);

        blocked = false;
        document.dispatchEvent(new Event(eventName));
        assert.equal(audio.paused, true);
        assert.equal(plays, load + 1);
        await Promise.resolve();
        document.dispatchEvent(new Event(eventName));
        assert.equal(plays, load + 1, "later gestures must not restart the intro");

        window.dispatchEvent(new Event("pagehide"));
        disconnect();
        assert.equal(audio.paused, true);
        document.dispatchEvent(new Event(eventName));
        assert.equal(plays, load + 1);
      }
    } finally {
      disconnect();
      manager.stopAll();
      if (previousDocument === undefined) delete globalThis.document;
      else globalThis.document = previousDocument;
      if (previousWindow === undefined) delete globalThis.window;
      else globalThis.window = previousWindow;
    }
  });
}

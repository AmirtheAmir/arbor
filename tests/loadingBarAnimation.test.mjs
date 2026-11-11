import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import ts from "typescript";
import { gsap } from "gsap";

// Node strips TypeScript for the existing tests; transpile JSX for this controller's module.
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
    if (!url.endsWith(".tsx")) return next(url, context);
    return {
      format: "module", shortCircuit: true,
      source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
      }).outputText,
    };
  },
});
const { createLoadingBarAnimation } = await import("../src/components/molecules/LoadingBar/LoadingBar.tsx");
const { soundManager, SoundManager } = await import("../src/lib/audio/soundManager.ts");
hooks.deregister();

let disposers = [];
let clock = 0;
beforeEach(() => {
  gsap.globalTimeline.clear();
  gsap.globalTimeline.totalTime(0);
  clock = 0;
});
afterEach(() => {
  disposers.forEach((dispose) => dispose());
  disposers = [];
  gsap.globalTimeline.clear();
  gsap.ticker.sleep();
});

function advance(seconds, inspect = () => {}) {
  const end = clock + seconds;
  while (clock < end - 0.000001) {
    clock = Math.min(end, clock + 0.02);
    gsap.globalTimeline.totalTime(clock, false);
    inspect();
  }
}

function bar(reduced = false) {
  const attributes = new Map();
  const percentages = [];
  const dots = Array.from({ length: 23 }, () => ({ opacity: 0 }));
  const counter = { textContent: "" };
  const listeners = new Set();
  const motionPreference = {
    matches: reduced,
    addEventListener: (_, callback) => listeners.add(callback),
    removeEventListener: (_, callback) => listeners.delete(callback),
  };
  const completions = [];
  const controls = createLoadingBarAnimation({
    element: { setAttribute: (name, value) => {
      attributes.set(name, value);
      if (name === "aria-valuenow") percentages.push(Number(value));
    } },
    counter, dots, motionPreference,
    onComplete: () => completions.push({ value: counter.textContent, opacities: dots.map((dot) => dot.opacity) }),
  });
  disposers.push(controls.dispose);
  return { ...controls, dots, counter, completions, attributes, percentages, listeners, motionPreference };
}

function loadingSound(context) {
  const audio = {
    paused: true, currentTime: 0, plays: 0,
    play() { this.paused = false; this.plays += 1; return Promise.resolve(); },
    pause() { this.paused = true; },
  };
  const manager = new SoundManager({ createAudio: () => audio });
  context.mock.method(soundManager, "play", (...args) => manager.play(...args));
  context.mock.method(soundManager, "stop", (...args) => manager.stop(...args));
  return audio;
}

test("loading audio restarts for each advancing milestone and stops when that milestone finishes", (context) => {
  const audio = loadingSound(context);
  const view = bar();
  assert.equal(audio.plays, 0);
  for (const [index, milestone] of [5, 15, 20, 65, 85, 95, 100].entries()) {
    audio.currentTime = 0.7;
    view.update(milestone);
    assert.equal(audio.plays, index + 1);
    assert.equal(audio.currentTime, 0);
    assert.equal(audio.loop, true);
    advance(0.1);
    assert.equal(audio.paused, false);
    advance(4);
    assert.equal(audio.paused, true);
    assert.equal(audio.currentTime, 0);
    view.update(milestone);
    assert.equal(audio.plays, index + 1, "duplicate milestones must not restart audio");
  }
  assert.equal(view.counter.textContent, "100%");
  assert.equal(view.completions.length, 1);
  advance(2);
  assert.equal(audio.paused, true);
  assert.equal(audio.plays, 7);
});

test("rapid stage changes restart audio without an old stage stopping it, and disposal stops it", (context) => {
  const audio = loadingSound(context);
  const view = bar();
  view.update(5);
  advance(0.08);
  audio.currentTime = 0.08;
  view.update(65);
  assert.equal(audio.currentTime, 0);
  assert.equal(audio.plays, 2);
  advance(0.4);
  assert.equal(audio.paused, false);
  advance(4);
  assert.equal(audio.paused, true);
  view.update(100);
  assert.equal(audio.paused, false);
  view.dispose();
  assert.equal(audio.paused, true);
  view.update(100);
  advance(4);
  assert.equal(audio.plays, 3);
  assert.equal(view.completions.length, 0);
});

test("reduced motion stops loading audio as soon as each milestone is revealed", (context) => {
  const audio = loadingSound(context);
  const view = bar();
  view.update(65);
  advance(0.1);
  assert.equal(audio.paused, false);
  view.motionPreference.matches = true;
  view.listeners.forEach((callback) => callback());
  assert.equal(audio.paused, true);
  view.update(95);
  assert.equal(audio.paused, true);
  view.update(100);
  assert.equal(audio.paused, true);
  assert.equal(view.completions.length, 1);
});

test("the percentage advances by two through odd milestones and finishes at 100", () => {
  const view = bar();
  for (const milestone of [5, 15, 20, 65, 85, 95, 100]) {
    view.update(milestone);
    advance(4);
    assert.ok(Number.parseInt(view.counter.textContent) <= milestone);
  }
  assert.deepEqual(view.percentages, Array.from({ length: 51 }, (_, index) => index * 2));
  assert.equal(view.counter.textContent, "100%");
  assert.equal(view.completions.length, 1);
});

test("rapid milestones remain monotonic and never animate past the latest allowed segments", () => {
  const view = bar();
  let previousPercentage = 0;
  const previousOpacities = Array(23).fill(0);
  const check = (target) => () => {
    const percentage = Number.parseInt(view.counter.textContent);
    assert.ok(percentage >= previousPercentage && percentage <= target);
    assert.equal(percentage % 2, 0);
    assert.equal(view.attributes.get("aria-valuenow"), String(percentage));
    for (let index = 0; index < 23; index += 1) {
      assert.ok(view.dots[index].opacity >= previousOpacities[index]);
      if (index >= Math.floor(target / 100 * 23)) assert.equal(view.dots[index].opacity, 0);
      previousOpacities[index] = view.dots[index].opacity;
    }
    previousPercentage = percentage;
  };
  for (const target of [5, 15, 20, 65, 85, 95]) {
    const before = view.counter.textContent;
    view.update(target);
    assert.equal(view.counter.textContent, before, "a milestone must not jump the displayed percentage");
    advance(0.08, check(target));
  }
  advance(5, check(95));
  assert.equal(view.counter.textContent, "94%");
  assert.equal(view.dots.filter((dot) => dot.opacity === 1).length, 21);
  assert.equal(view.completions.length, 0, "analysis alone cannot complete the bar");
});

test("segments fade left to right with overlap and completed segments never restart", () => {
  const view = bar();
  view.update(15);
  advance(0.08);
  assert.ok(view.dots[0].opacity > 0 && view.dots[0].opacity < 1);
  assert.equal(view.dots[1].opacity, 0);
  advance(0.1);
  assert.ok(view.dots[0].opacity < 1 && view.dots[1].opacity > 0);
  advance(0.5);
  assert.deepEqual(view.dots.slice(0, 3).map((dot) => dot.opacity), [1, 1, 1]);
  view.update(65);
  advance(3, () => assert.ok(view.dots.slice(0, 3).every((dot) => dot.opacity === 1)));
});

test("100% waits for all remaining segments and completes exactly once", () => {
  const view = bar();
  view.update(95);
  advance(4);
  assert.equal(view.completions.length, 0);
  view.update(100);
  assert.equal(view.counter.textContent, "94%");
  advance(0.08);
  assert.ok(view.dots[21].opacity > 0 && view.dots[21].opacity < 1);
  assert.equal(view.dots[22].opacity, 0);
  assert.equal(view.completions.length, 0);
  advance(1);
  assert.deepEqual(view.completions, [{ value: "100%", opacities: Array(23).fill(1) }]);
  view.update(100);
  view.update(85);
  advance(1);
  assert.equal(view.completions.length, 1);
  assert.equal(view.counter.textContent, "100%");
});

test("disposal cancels interpolation, segments, completion callbacks, and motion listeners", () => {
  const view = bar();
  view.update(100);
  advance(0.3);
  view.dispose();
  const counter = view.counter.textContent;
  const opacities = view.dots.map((dot) => dot.opacity);
  view.update(100);
  advance(5);
  assert.equal(view.counter.textContent, counter);
  assert.deepEqual(view.dots.map((dot) => dot.opacity), opacities);
  assert.equal(view.completions.length, 0);
  assert.equal(view.listeners.size, 0);
});

test("reduced motion preserves milestone gating and completion without fades", () => {
  const view = bar(true);
  view.update(95);
  assert.equal(view.counter.textContent, "94%");
  assert.equal(view.dots.filter((dot) => dot.opacity === 1).length, 21);
  assert.equal(view.completions.length, 0);
  view.update(100);
  assert.deepEqual(view.completions, [{ value: "100%", opacities: Array(23).fill(1) }]);
});

test("enabling reduced motion finishes only the currently reported milestone", () => {
  const view = bar();
  view.update(65);
  advance(0.1);
  view.motionPreference.matches = true;
  view.listeners.forEach((callback) => callback());
  assert.equal(view.counter.textContent, "64%");
  assert.equal(view.dots.filter((dot) => dot.opacity === 1).length, 14);
  assert.equal(view.completions.length, 0);
});

test("a disposed Strict Mode setup cannot finish a new loading sequence", () => {
  const first = bar();
  first.update(100);
  first.dispose();
  const second = bar();
  second.update(5);
  advance(5);
  assert.equal(first.completions.length, 0);
  assert.equal(second.counter.textContent, "4%");
  assert.equal(second.completions.length, 0);
});

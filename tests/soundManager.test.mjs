import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { SOUNDS } from "../src/lib/audio/sounds.ts";

const hooks = registerHooks({ resolve(specifier, context, next) {
  return next(specifier === "./sounds" && context.parentURL?.endsWith("/soundManager.ts")
    ? new URL("./sounds.ts", context.parentURL).href : specifier, context);
} });
const { SoundManager } = await import("../src/lib/audio/soundManager.ts");
hooks.deregister();

class FakeAudio {
  constructor(src) {
    this.src = src;
    this.volume = 1;
    this.muted = false;
    this.loop = false;
    this.paused = true;
    this.currentTime = 0;
    this.plays = 0;
    this.blocked = false;
    this.nextPlay = null;
  }
  play() {
    this.plays += 1;
    if (this.nextPlay) return this.nextPlay();
    if (this.blocked) return Promise.reject(new DOMException("User gesture required", "NotAllowedError"));
    this.paused = false;
    return Promise.resolve();
  }
  pause() { this.paused = true; }
}

function setup() {
  const audio = new Map();
  let now = 0;
  const manager = new SoundManager({
    createAudio: (src) => { const element = new FakeAudio(src); audio.set(src, element); return element; },
    now: () => now,
  });
  manager.preload();
  return { manager, sound: (name) => audio.get(SOUNDS[name].src), audio, advance: (ms) => { now += ms; } };
}

test("all sound mappings point to the supplied public assets and imports are server-safe", () => {
  for (const sound of Object.values(SOUNDS)) assert.ok(existsSync(new URL(`../public${sound.src}`, import.meta.url)));
  assert.equal(new SoundManager().play("button"), false);
});

test("hover cooldown throttles rapid requests and reuses one voice; clicks can bypass it", () => {
  const { manager, sound, audio, advance } = setup();
  assert.equal(manager.play("button"), true);
  sound("button").currentTime = 0.5;
  advance(50);
  assert.equal(manager.play("button"), false);
  assert.equal(sound("button").plays, 1);
  assert.equal(sound("button").currentTime, 0.5);
  advance(100);
  assert.equal(manager.play("button"), true);
  assert.equal(sound("button").currentTime, 0);
  manager.play("button", { cooldownMs: 0 });
  assert.equal(sound("button").plays, 3);
  assert.equal(audio.size, Object.keys(SOUNDS).length);
});

test("loading loops are idempotent and stop resets playback", () => {
  const { manager, sound } = setup();
  manager.play("loading");
  sound("loading").currentTime = 0.7;
  manager.play("loading");
  assert.equal(sound("loading").loop, true);
  assert.equal(sound("loading").plays, 1);
  assert.equal(sound("loading").currentTime, 0.7);
  manager.stop("loading");
  assert.equal(sound("loading").paused, true);
  assert.equal(sound("loading").loop, false);
  assert.equal(sound("loading").currentTime, 0);
});

test("master volume, per-sound volume, and mute update cached and future players", () => {
  const { manager, sound } = setup();
  assert.equal(manager.getVolume(), 0.5);
  assert.equal(sound("button").volume, 0.25);
  manager.setVolume(0.8);
  manager.setSoundVolume("button", 0.25);
  assert.equal(sound("button").volume, 0.2);
  manager.setMuted(true);
  assert.equal(manager.isMuted(), true);
  assert.equal(sound("loading").muted, true);
  manager.setVolume(2);
  manager.setSoundVolume("button", 2);
  assert.equal(sound("button").volume, 1);
  manager.setMuted(false);
  assert.equal(sound("loading").muted, false);
  manager.setVolume(-1);
  assert.equal(sound("button").volume, 0);
  let future;
  const anotherManager = new SoundManager({ createAudio: (src) => { future = new FakeAudio(src); return future; } });
  anotherManager.setVolume(0.8);
  anotherManager.setSoundVolume("confirmation", 0.25);
  anotherManager.setMuted(true);
  anotherManager.play("confirmation");
  assert.equal(future.volume, 0.2);
  assert.equal(future.muted, true);
});

test("blocked loops retry on interaction only while still requested", async () => {
  const { manager, sound } = setup();
  sound("loading").blocked = true;
  manager.play("loading");
  await Promise.resolve();
  sound("loading").blocked = false;
  manager.unlock();
  assert.equal(sound("loading").plays, 2);
  assert.equal(sound("loading").paused, false);
  manager.stop("loading");
  manager.unlock();
  assert.equal(sound("loading").plays, 2);
});

test("expired intro cues and blocked hover sounds never play on a later gesture", async () => {
  const { manager, sound } = setup();
  sound("openSite").blocked = true;
  manager.play("openSite");
  manager.stop("openSite");
  sound("button").blocked = true;
  manager.play("button");
  await Promise.resolve();
  sound("openSite").blocked = false;
  sound("button").blocked = false;
  manager.unlock();
  assert.equal(sound("openSite").plays, 1);
  assert.equal(sound("button").plays, 1);
});

test("expiring an intro cancels blocked retries but lets an audible cue finish naturally", async () => {
  const { manager, sound } = setup();
  manager.play("openSite");
  await Promise.resolve();
  sound("openSite").currentTime = 1.8;
  manager.cancelPending("openSite");
  assert.equal(sound("openSite").paused, false);
  assert.equal(sound("openSite").currentTime, 1.8);
  manager.stop("openSite");
  sound("openSite").blocked = true;
  manager.play("openSite");
  manager.cancelPending("openSite");
  await Promise.resolve();
  sound("openSite").blocked = false;
  manager.unlock();
  assert.equal(sound("openSite").plays, 2);
});

test("an intro still waiting for playback at the deadline is canceled", async () => {
  const { manager, sound } = setup();
  let resolveStart;
  sound("openSite").nextPlay = () => new Promise((resolve) => { resolveStart = resolve; });
  manager.play("openSite");
  manager.cancelPending("openSite");
  assert.equal(sound("openSite").paused, true);
  resolveStart();
  await Promise.resolve();
  manager.unlock();
  assert.equal(sound("openSite").plays, 1);
});

test("an old rejected play promise cannot cancel a newer playback request", async () => {
  const { manager, sound } = setup();
  let rejectOld;
  sound("loading").nextPlay = () => new Promise((_, reject) => { rejectOld = reject; });
  manager.play("loading");
  manager.stop("loading");
  sound("loading").nextPlay = null;
  sound("loading").blocked = true;
  manager.play("loading");
  await Promise.resolve();
  rejectOld(new DOMException("Old request aborted", "AbortError"));
  await Promise.resolve();
  sound("loading").blocked = false;
  manager.unlock();
  assert.equal(sound("loading").plays, 3);
});

test("disconnect and page exit stop sounds without leaving interaction listeners", async () => {
  const previousDocument = globalThis.document;
  const previousWindow = globalThis.window;
  const document = new EventTarget();
  const window = new EventTarget();
  globalThis.document = document;
  globalThis.window = window;
  const { manager, sound } = setup();
  const first = manager.connect();
  const second = manager.connect();
  try {
    sound("loading").blocked = true;
    manager.play("loading");
    await Promise.resolve();
    sound("loading").blocked = false;
    document.dispatchEvent(new Event("pointerdown"));
    assert.equal(sound("loading").plays, 2);
    first();
    assert.equal(sound("loading").paused, false);
    window.dispatchEvent(new Event("pagehide"));
    assert.equal(sound("loading").paused, true);
    manager.play("loading");
    second();
    assert.equal(sound("loading").paused, true);
    sound("loading").blocked = true;
    manager.play("loading");
    await Promise.resolve();
    sound("loading").blocked = false;
    const plays = sound("loading").plays;
    document.dispatchEvent(new Event("keydown"));
    assert.equal(sound("loading").plays, plays);
  } finally {
    first(); second(); manager.stopAll();
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

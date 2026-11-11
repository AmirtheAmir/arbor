"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { LoadingBarSegment } from "@/components/atoms/LoadingBarSegment";
import { LoadingPercentage } from "@/components/atoms/LoadingPercentage";
import { soundManager } from "@/lib/audio/soundManager";

gsap.registerPlugin(useGSAP);

const SEGMENT_COUNT = 23;
const SEGMENT_DURATION = 0.2;
const SEGMENT_STAGGER = 0.16;
const PERCENTAGE_STEP = 2;

interface LoadingBarProps {
  progress: number;
  onComplete?: () => void;
}

interface LoadingBarAnimationOptions {
  element: HTMLDivElement;
  counter: HTMLSpanElement;
  dots: HTMLSpanElement[];
  motionPreference: MediaQueryList;
  onComplete: () => void;
}

// Keep the timing controller independent of React renders and milestone updates.
export function createLoadingBarAnimation({
  element, counter, dots, motionPreference, onComplete,
}: LoadingBarAnimationOptions) {
  const displayed = { value: 0 };
  let target = 0;
  let queuedSegments = 0;
  let renderedPercentage = -1;
  let completed = false;
  let disposed = false;
  let progressTween: gsap.core.Tween | undefined;
  const segmentTimeline = gsap.timeline({ paused: true });

  const renderPercentage = () => {
    const value = Math.max(renderedPercentage,
      Math.floor(Math.min(target, displayed.value) / PERCENTAGE_STEP) * PERCENTAGE_STEP);
    if (value === renderedPercentage) return;
    renderedPercentage = value;
    counter.textContent = `${value}%`;
    element.setAttribute("aria-valuenow", String(value));
  };

  const complete = () => {
    if (disposed || completed || displayed.value < target ||
      queuedSegments !== Math.floor(target / 100 * SEGMENT_COUNT) ||
      (segmentTimeline.progress() < 1 && segmentTimeline.duration() > 0)) return;
    soundManager.stop("loading");
    if (target !== 100) return;
    completed = true;
    onComplete();
  };

  gsap.set(dots, { opacity: 0 });
  renderPercentage();
  segmentTimeline.eventCallback("onComplete", complete);

  const update = (reportedProgress: number) => {
    if (disposed) return;
    const nextTarget = Number.isFinite(reportedProgress) ? Math.min(100, Math.max(0, reportedProgress)) : 0;
    if (nextTarget <= target) return;
    target = nextTarget;
    progressTween?.kill();
    soundManager.stop("loading");
    soundManager.play("loading");

    const nextCount = Math.floor(target / 100 * SEGMENT_COUNT);
    const remaining = dots.slice(queuedSegments, nextCount);

    if (motionPreference.matches) {
      segmentTimeline.progress(1);
      gsap.set(remaining, { opacity: 1 });
    } else if (remaining.length) {
      // Append only new segments; preserve every running or completed tween.
      const nextStart = queuedSegments
        ? Math.max(segmentTimeline.time(), segmentTimeline.duration() - SEGMENT_DURATION + SEGMENT_STAGGER)
        : segmentTimeline.time();
      segmentTimeline.to(remaining, {
        opacity: 1,
        duration: SEGMENT_DURATION,
        ease: "power2.out",
        stagger: SEGMENT_STAGGER,
      }, nextStart).play();
    }
    queuedSegments = nextCount;

    if (motionPreference.matches) {
      displayed.value = target;
      renderPercentage();
      complete();
    } else {
      // The counter arrives with the last queued segment, without overshooting the milestone.
      progressTween = gsap.to(displayed, {
        value: target,
        duration: Math.max(0.3, segmentTimeline.duration() - segmentTimeline.time()),
        ease: "none",
        onUpdate: renderPercentage,
        onComplete: complete,
      });
    }
  };

  const handleMotionChange = () => {
    if (!motionPreference.matches) return;
    progressTween?.progress(1);
    segmentTimeline.progress(1);
    complete();
  };
  motionPreference.addEventListener("change", handleMotionChange);

  const dispose = () => {
    disposed = true;
    motionPreference.removeEventListener("change", handleMotionChange);
    progressTween?.kill();
    segmentTimeline.kill();
    soundManager.stop("loading");
  };

  return { update, dispose };
}

export function LoadingBar({ progress, onComplete }: LoadingBarProps) {
  const container = useRef<HTMLDivElement>(null);
  const percentage = useRef<HTMLSpanElement>(null);
  const segments = useRef<(HTMLSpanElement | null)[]>([]);
  const completionCallback = useRef(onComplete);
  const animation = useRef<{ update: (progress: number) => void } | null>(null);

  useGSAP((_, contextSafe) => {
    const element = container.current;
    const counter = percentage.current;
    if (!element || !counter || !contextSafe) return;

    const dots = segments.current.filter((segment): segment is HTMLSpanElement => segment !== null);
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const controls = createLoadingBarAnimation({
      element, counter, dots, motionPreference,
      onComplete: () => completionCallback.current?.(),
    });
    animation.current = { update: contextSafe(controls.update) };

    return () => {
      controls.dispose();
      animation.current = null;
    };
  }, { scope: container });

  useGSAP(() => {
    completionCallback.current = onComplete;
    animation.current?.update(progress);
  }, { dependencies: [progress, onComplete], scope: container });

  return (
    <div
      ref={container}
      role="progressbar"
      aria-label="Loading repository"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
      className="flex items-center gap-px"
    >
      <LoadingPercentage ref={percentage} />
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: SEGMENT_COUNT }, (_, index) => (
          <LoadingBarSegment key={index} ref={(element) => { segments.current[index] = element; }} />
        ))}
      </div>
    </div>
  );
}

import type { MotionSpec } from "@/types/document";
import type { TargetAndTransition, Transition } from "motion/react";

export interface ResolvedMotionProps {
  initial?: TargetAndTransition;
  animate?: TargetAndTransition;
  whileHover?: TargetAndTransition;
  whileTap?: TargetAndTransition;
  transition?: Transition;
}

/**
 * Translates our declarative MotionSpec into clean `motion/react` animation props.
 */
export function resolveMotionProps(spec?: MotionSpec | null): ResolvedMotionProps | null {
  if (!spec) return null;
  const hasPreset = spec.preset && spec.preset !== "none";
  const hasHover = spec.hoverEffect && spec.hoverEffect !== "none";
  const hasTap = spec.tapEffect && spec.tapEffect !== "none";
  if (!hasPreset && !hasHover && !hasTap) return null;

  const springConfig: Transition =
    spec.spring === "bouncy"
      ? { type: "spring", stiffness: 420, damping: 16 }
      : spec.spring === "smooth"
        ? { type: "spring", stiffness: 220, damping: 26 }
        : { type: "spring", stiffness: 360, damping: 24 };

  const out: ResolvedMotionProps = {
    transition: springConfig,
  };

  const dur = spec.duration ?? 0.55;

  if (spec.preset === "fade-up") {
    out.initial = { opacity: 0, y: 14 };
    out.animate = { opacity: 1, y: 0, transition: { duration: dur, ease: "easeOut" } };
  } else if (spec.preset === "scale-in") {
    out.initial = { opacity: 0, scale: 0.94 };
    out.animate = { opacity: 1, scale: 1, transition: springConfig };
  } else if (spec.preset === "float") {
    out.animate = {
      y: [0, -6, 0],
      transition: { duration: spec.duration ?? 3.4, repeat: Infinity, ease: "easeInOut" },
    };
  } else if (spec.preset === "pulse") {
    out.animate = {
      scale: [1, 1.025, 1],
      opacity: [1, 0.92, 1],
      transition: { duration: spec.duration ?? 2.4, repeat: Infinity, ease: "easeInOut" },
    };
  } else if (spec.preset === "shimmer") {
    out.animate = {
      opacity: [0.88, 1, 0.88],
      transition: { duration: spec.duration ?? 2.0, repeat: Infinity, ease: "easeInOut" },
    };
  }

  if (spec.hoverEffect === "lift") {
    out.whileHover = { y: -3, transition: springConfig };
  } else if (spec.hoverEffect === "scale") {
    out.whileHover = { scale: 1.03, transition: springConfig };
  } else if (spec.hoverEffect === "glow") {
    out.whileHover = {
      scale: 1.015,
      boxShadow: "0 14px 32px rgba(79, 70, 229, 0.28)",
      transition: springConfig,
    };
  } else if (spec.hoverEffect === "tilt") {
    out.whileHover = { rotate: -1.2, scale: 1.02, transition: springConfig };
  }

  if (spec.tapEffect === "press") {
    out.whileTap = { scale: 0.96, transition: { duration: 0.1 } };
  } else if (spec.tapEffect === "bounce") {
    out.whileTap = { scale: 0.92, y: 1, transition: { type: "spring", stiffness: 500, damping: 14 } };
  }

  return out;
}

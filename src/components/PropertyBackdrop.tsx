"use client";

/** Soft architectural-photo backdrop for hero sections.
 *
 *  Two modes:
 *   - Single image: `src="/path.webp"` — same as before, no JS state.
 *   - Slideshow: `src={["/a.webp", "/b.webp", ...]}` — auto-rotates
 *     every `intervalMs` (default 7 s) with a smooth 1.4 s crossfade.
 *
 *  The photo always sits at the very back of the stack (-z-30),
 *  behind any mesh-bg / blobs / grid-bg the caller stacks on top.
 *  Three layered treatments stay constant across rotations:
 *
 *   1. Brand-blue diagonal wash       — anchors the canvas in
 *      primary, so the photo never reads as "stock photo".
 *   2. Top-to-bottom white gradient   — keeps content readable.
 *   3. Optional CSS blur on the photo — premium bokeh feel.
 *
 *  `photos` instead of `src` shows every photo WHOLE (the homepage hero):
 *  the picture is fitted under the site header without cutting any side, and
 *  the room left beside it is filled with a soft blur of the same picture.
 *
 *  Respects `prefers-reduced-motion`: if the visitor opted out of
 *  animations, the slideshow stays on its first frame. */

import Image from "next/image";
import { useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "framer-motion";

/** A photo with its real pixel size — the size is what lets it be fitted whole. */
export type BackdropPhoto = { src: string; w: number; h: number };

export type PropertyBackdropProps = {
  /** Path under /public — always a .webp from the optimiser.
   *  Pass an array to enable the slideshow. The photo fills the section, so
   *  its edges are cut; use `photos` where the whole picture must show. */
  src?: string | string[];
  /** Same slideshow, each photo shown whole. Takes the place of `src`. */
  photos?: BackdropPhoto[];
  /** Slideshow tick in milliseconds.  Default 7000 (matches the
   *  hero's rotating division cadence). */
  intervalMs?: number;
  /** Alt text (visual-only by default — empty, role=presentation). */
  alt?: string;
  /** Photo opacity 0-100.  Default 34 — high enough to read the
   *  architecture, low enough that text on top still sits clean. */
  intensity?: number;
  /** object-position string ("top", "center", "right top", etc.). */
  position?: string;
  /** Whether to blur the photo for the "premium bokeh" look. */
  blur?: boolean;
  /** Blue overlay strength.  Higher = more brand-anchored, lower
   *  = more photographic. */
  bluewash?: "soft" | "medium" | "strong";
  /** Next/Image quality (1-100).  The backdrop sits at low opacity under a
   *  brand wash + white fade, so a low quality is visually invisible but
   *  roughly halves the bytes of this (usually LCP) image. */
  quality?: number;
};

const BLUE_WASH = {
  soft:
    "bg-[linear-gradient(135deg,rgba(24,71,161,0.15)_0%,rgba(255,255,255,0.05)_50%,rgba(225,25,36,0.08)_100%)]",
  medium:
    "bg-[linear-gradient(135deg,rgba(24,71,161,0.35)_0%,rgba(255,255,255,0.1)_50%,rgba(225,25,36,0.12)_100%)]",
  strong:
    "bg-[linear-gradient(135deg,rgba(24,71,161,0.55)_0%,rgba(24,71,161,0.25)_50%,rgba(225,25,36,0.15)_100%)]",
} as const;

/** Feathered edges, so a whole photo melts into the blur around it. The top
 *  stays sharp: that is where the roofs are, right under the header. */
const FADE_SIDES = "linear-gradient(to right, transparent, #000 5%, #000 95%, transparent)";
const FADE_BOTTOM = "linear-gradient(to bottom, #000 88%, transparent)";

export default function PropertyBackdrop({
  src = [],
  photos,
  intervalMs = 7000,
  alt = "",
  intensity = 34,
  position = "center",
  blur = false,
  bluewash = "soft",
  quality = 55,
}: PropertyBackdropProps) {
  const sources = photos ? photos.map((p) => p.src) : Array.isArray(src) ? src : [src];
  const reduce = useReducedMotion();
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    // Single image, or reduced-motion preference → no rotation.
    if (sources.length < 2 || reduce) return;
    const t = setInterval(
      () => setIdx((i) => (i + 1) % sources.length),
      intervalMs,
    );
    return () => clearInterval(t);
  }, [sources.length, intervalMs, reduce]);

  const currentSrc = sources[idx];
  const whole = photos?.[idx];
  const targetOpacity = Math.max(0, Math.min(100, intensity)) / 100;

  return (
    <div
      aria-hidden
      className="absolute inset-0 -z-30 overflow-hidden pointer-events-none"
    >
      {/* Crossfading photo stack.  AnimatePresence with mode=
          "popLayout" lets the outgoing photo fade as the incoming
          one fades in (both visible mid-transition) — smoother than
          mode="wait" which causes a brief blank flash. */}
      <AnimatePresence mode="popLayout">
        <motion.div
          key={currentSrc}
          // First frame paints instantly at target opacity (no 1.4 s
          // fade-in) so the hero backdrop is visible with first paint —
          // later rotations still crossfade.
          initial={{ opacity: idx === 0 ? targetOpacity : 0 }}
          animate={{ opacity: targetOpacity }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0"
        >
          {whole ? (
            <>
              {/* the blur is a thumbnail-sized copy: a few KB */}
              <Image
                src={whole.src}
                alt=""
                fill
                loading="eager"
                quality={quality}
                sizes="64px"
                className="object-cover scale-125 blur-2xl"
              />
              <div className="absolute inset-x-0 bottom-0 top-[60px] sm:top-[68px] [container-type:size]">
                <div
                  // a tall photo steps left of the hero's showcase card, which
                  // would otherwise stand in front of half the building
                  className={`relative mx-auto ${whole.w < whole.h ? "lg:-translate-x-[30%]" : ""}`}
                  style={{
                    aspectRatio: `${whole.w} / ${whole.h}`,
                    width: `min(100cqw, calc(100cqh * ${whole.w / whole.h}))`,
                    maskImage: FADE_SIDES,
                    WebkitMaskImage: FADE_SIDES,
                  }}
                >
                  <Image
                    src={whole.src}
                    alt={alt}
                    fill
                    priority={idx === 0}
                    quality={quality}
                    sizes="100vw"
                    className="object-contain"
                    style={{ maskImage: FADE_BOTTOM, WebkitMaskImage: FADE_BOTTOM }}
                  />
                </div>
              </div>
            </>
          ) : (
            <Image
              src={currentSrc}
              alt={alt}
              fill
              // Only the first frame is LCP — later ones load while
              // the hero is already painted.
              priority={idx === 0}
              quality={quality}
              sizes="100vw"
              className={`object-cover scale-105 ${blur ? "blur-[2px]" : ""}`}
              style={{ objectPosition: position }}
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Brand-coloured diagonal wash — stays put across rotations
          so the colour identity remains constant while the photo
          changes underneath. */}
      <div className={`absolute inset-0 ${BLUE_WASH[bluewash]}`} />

      {/* Bottom-half white fade — guarantees readable text
          regardless of how busy the photo is at that area. */}
      <div className={`absolute inset-0 bg-gradient-to-b from-transparent ${photos ? "via-white/15 via-60% to-white" : "via-white/30 to-white"}`} />
    </div>
  );
}

"use client";

import React, { Children, useCallback, useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { EmblaCarouselSpec } from "@/types/document";

export interface EmblaCarouselWidgetProps {
  spec: EmblaCarouselSpec;
  children: React.ReactNode;
}

/**
 * Approved Embla Carousel (`embla-carousel-react`) interactive slider runtime.
 * Turns direct Auto Layout children into smooth, physics-draggable slides with
 * configurable slides-per-view, gap, loop, autoplay, arrows, and pagination dots.
 */
export const EmblaCarouselWidget: React.FC<EmblaCarouselWidgetProps> = ({
  spec,
  children,
}) => {
  const slidesPerView = Math.max(1, Math.min(4, spec.slidesPerView ?? 1));
  const gap = spec.gap ?? 16;
  const loop = spec.loop !== false;
  const dragFree = Boolean(spec.dragFree);

  const [emblaRef, emblaApi] = useEmblaCarousel({
    loop,
    align: "start",
    dragFree,
    slidesToScroll: 1,
  });

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [snapCount, setSnapCount] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const syncState = useCallback(() => {
    if (!emblaApi) return;
    setSelectedIndex(emblaApi.selectedScrollSnap());
    setSnapCount(emblaApi.scrollSnapList().length);
    setCanPrev(emblaApi.canScrollPrev());
    setCanNext(emblaApi.canScrollNext());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    syncState();
    emblaApi.on("select", syncState);
    emblaApi.on("reInit", syncState);
    return () => {
      emblaApi.off("select", syncState);
      emblaApi.off("reInit", syncState);
    };
  }, [emblaApi, syncState]);

  useEffect(() => {
    if (!emblaApi || !spec.autoplay) return;
    const delay = Math.max(1200, spec.autoplayDelayMs ?? 3600);
    const id = setInterval(() => {
      if (emblaApi.canScrollNext()) emblaApi.scrollNext();
      else emblaApi.scrollTo(0);
    }, delay);
    return () => clearInterval(id);
  }, [emblaApi, spec.autoplay, spec.autoplayDelayMs]);

  const slideArray = Children.toArray(children);
  const slideBasis =
    slidesPerView === 1
      ? "100%"
      : `calc((100% - ${gap * (slidesPerView - 1)}px) / ${slidesPerView})`;

  return (
    <div
      data-studio-widget="carousel"
      className="relative z-[1] flex w-full flex-col gap-3"
    >
      <div className="relative w-full">
        <div ref={emblaRef} className="w-full overflow-hidden rounded-xl">
          <div
            className="flex cursor-grab active:cursor-grabbing"
            style={{ gap: `${gap}px` }}
          >
            {slideArray.map((child, idx) => (
              <div
                key={idx}
                style={{
                  flex: `0 0 ${slideBasis}`,
                  minWidth: 0,
                }}
              >
                {child}
              </div>
            ))}
          </div>
        </div>

        {spec.showArrows !== false && slideArray.length > slidesPerView && (
          <>
            <button
              type="button"
              disabled={!canPrev && !loop}
              onClick={(e) => {
                e.stopPropagation();
                emblaApi?.scrollPrev();
              }}
              aria-label="Previous slide"
              className="absolute top-1/2 left-2.5 z-10 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-slate-900/12 bg-white/92 text-slate-800 shadow-md backdrop-blur-sm transition-all hover:bg-white hover:scale-105 disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!canNext && !loop}
              onClick={(e) => {
                e.stopPropagation();
                emblaApi?.scrollNext();
              }}
              aria-label="Next slide"
              className="absolute top-1/2 right-2.5 z-10 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-slate-900/12 bg-white/92 text-slate-800 shadow-md backdrop-blur-sm transition-all hover:bg-white hover:scale-105 disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      {spec.showDots !== false && snapCount > 1 && (
        <div className="flex items-center justify-center gap-1.5 pt-0.5">
          {Array.from({ length: snapCount }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                emblaApi?.scrollTo(idx);
              }}
              aria-label={`Go to slide ${idx + 1}`}
              className={`h-1.5 cursor-pointer rounded-full transition-all ${
                idx === selectedIndex
                  ? "w-5 bg-[var(--color-accent,#4F46E5)]"
                  : "w-1.5 bg-slate-900/20 hover:bg-slate-900/40"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

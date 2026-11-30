import React, { useEffect, useState, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { GalleryItem } from '../types.ts';

interface GalleryShowcaseProps {
  items: GalleryItem[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
}

const GALLERY_CATEGORIES = [
  'All',
  'Campus',
  'Student Activities',
  'Seminar',
  'Certificate Distribution',
  'Events',
  'Video',
];

function SafeGalleryImage({
  src,
  alt,
  className = '',
  style,
  onClick,
}: {
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        onClick={onClick}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-blue-900 p-6 text-center text-white ${className}`}
      >
        <GraduationCap className="h-10 w-10 text-blue-300" />
        <span className="mt-2 text-xs font-medium text-slate-200">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      onClick={onClick}
      style={style}
      className={className}
    />
  );
}

export function GalleryShowcase({
  items,
  selectedCategory,
  onSelectCategory,
}: GalleryShowcaseProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isAutoPlay, setIsAutoPlay] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  // Lightbox state
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(1);

  const filteredItems = items.filter(
    (g) => selectedCategory === 'All' || g.category === selectedCategory
  );

  // Keep index valid when category changes
  useEffect(() => {
    setActiveIndex(0);
  }, [selectedCategory, filteredItems.length]);

  const total = filteredItems.length;

  const goNext = useCallback(() => {
    if (total === 0) return;
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    if (total === 0) return;
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  // Auto-play timer (pauses while hovered or while lightbox is open)
  useEffect(() => {
    if (!isAutoPlay || isHovered || lightboxOpen || total <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isAutoPlay, isHovered, lightboxOpen, total]);

  const openLightbox = useCallback((index: number) => {
    setLightboxIndex(index);
    setZoomLevel(1);
    setLightboxOpen(true);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
    setZoomLevel(1);
  }, []);

  const lightboxNext = useCallback(() => {
    if (total === 0) return;
    setLightboxIndex((prev) => (prev + 1) % total);
    setZoomLevel(1);
  }, [total]);

  const lightboxPrev = useCallback(() => {
    if (total === 0) return;
    setLightboxIndex((prev) => (prev - 1 + total) % total);
    setZoomLevel(1);
  }, [total]);

  // Keyboard navigation for lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowRight') lightboxNext();
      else if (e.key === 'ArrowLeft') lightboxPrev();
      else if (e.key === '+' || e.key === '=') setZoomLevel((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))));
      else if (e.key === '-') setZoomLevel((z) => Math.max(1, Number((z - 0.25).toFixed(2))));
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxOpen, closeLightbox, lightboxNext, lightboxPrev]);

  const activeSlide = filteredItems[activeIndex] ?? null;
  const lightboxItem = filteredItems[lightboxIndex] ?? null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700">Dhubri Campus & Student Events</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-950">
            Photo & Activity Gallery
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Explore highlights from our Dhubri Head Office campus, computer labs, NEP seminars, and convocation ceremonies. Click any photo to open lightbox zoom.
          </p>
        </div>

        {/* Auto-play & Count Status Controls */}
        {total > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAutoPlay((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              {isAutoPlay ? (
                <>
                  <Pause className="h-3.5 w-3.5 text-blue-700" />
                  Pause Slideshow
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-blue-700" />
                  Auto-Play Slideshow
                </>
              )}
            </button>
            <span className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-xs font-semibold text-slate-700">
              {activeIndex + 1} / {total}
            </span>
          </div>
        )}
      </div>

      {/* Category Filter Tabs */}
      <div className="mt-6 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-2">
        {GALLERY_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onSelectCategory(cat)}
            className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              selectedCategory === cat
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {total === 0 ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-12 text-center">
          <p className="font-display text-base font-bold text-slate-900">
            No items found in “{selectedCategory}”
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Select another category above to view Dhubri campus and student event photographs.
          </p>
          <button
            type="button"
            onClick={() => onSelectCategory('All')}
            className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Show All Photos
          </button>
        </div>
      ) : (
        <>
          {/* Responsive Auto-Playing Carousel */}
          {activeSlide && (
            <div
              className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-[#0B1E3D] shadow-sm"
              onMouseEnter={() => setIsHovered(true)}
              onMouseLeave={() => setIsHovered(false)}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900 sm:aspect-[16/9] lg:aspect-[21/9]">
                <SafeGalleryImage
                  src={activeSlide.mediaUrl}
                  alt={activeSlide.title}
                  onClick={() => openLightbox(activeIndex)}
                  className="h-full w-full cursor-zoom-in object-cover transition-transform duration-500 hover:scale-[1.02]"
                />

                {/* Bottom Gradient Caption Overlay */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B1E3D]/95 via-[#0B1E3D]/60 to-transparent px-5 pt-16 pb-5 text-white sm:px-8 sm:pb-7">
                  <p className="text-xs font-semibold text-blue-300">
                    {activeSlide.category} · {activeSlide.eventDate}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold tracking-tight sm:text-2xl">
                    {activeSlide.title}
                  </h2>
                  <p className="mt-1 max-w-2xl text-xs text-slate-200 sm:text-sm">
                    {activeSlide.caption}
                  </p>
                </div>

                {/* Top-Right Zoom Trigger */}
                <button
                  type="button"
                  onClick={() => openLightbox(activeIndex)}
                  aria-label="Open photo in lightbox zoom"
                  className="absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-slate-950/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-blue-700"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Zoom</span>
                </button>

                {/* Prev / Next Arrows */}
                {total > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={goPrev}
                      aria-label="Previous slide"
                      className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full border border-white/20 bg-slate-950/60 p-2 text-white backdrop-blur-xs transition-colors hover:bg-blue-700 sm:left-4 sm:p-2.5"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={goNext}
                      aria-label="Next slide"
                      className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full border border-white/20 bg-slate-950/60 p-2 text-white backdrop-blur-xs transition-colors hover:bg-blue-700 sm:right-4 sm:p-2.5"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>

              {/* Thumbnail Strip & Slide Indicators */}
              {total > 1 && (
                <div className="flex items-center gap-3 overflow-x-auto border-t border-slate-800 bg-[#0B1E3D] px-4 py-3">
                  {filteredItems.map((slide, idx) => {
                    const isCurrent = idx === activeIndex;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        aria-label={`View slide ${idx + 1}: ${slide.title}`}
                        className={`group relative h-14 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                          isCurrent
                            ? 'border-blue-400 ring-2 ring-blue-500/40'
                            : 'border-transparent opacity-65 hover:opacity-100'
                        }`}
                      >
                        <SafeGalleryImage
                          src={slide.mediaUrl}
                          alt={slide.title}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Responsive Photo Grid (All Cards Open Lightbox Zoom) */}
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((g, idx) => (
              <button
                key={g.id}
                type="button"
                onClick={() => openLightbox(idx)}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-all hover:border-blue-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-blue-700"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                  <SafeGalleryImage
                    src={g.mediaUrl}
                    alt={g.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-md bg-slate-950/70 px-2.5 py-1 text-[11px] font-semibold text-white opacity-90 transition-opacity group-hover:bg-blue-700 group-hover:opacity-100">
                    <ZoomIn className="h-3 w-3" />
                    Inspect
                  </span>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-blue-700">
                    {g.category} · {g.eventDate}
                  </p>
                  <h3 className="mt-1 font-display text-base font-bold text-slate-950 group-hover:text-blue-700">
                    {g.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600">{g.caption}</p>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Lightbox Zoom Modal */}
      {lightboxOpen && lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Lightbox view: ${lightboxItem.title}`}
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 text-white backdrop-blur-xs"
        >
          {/* Top Lightbox Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-blue-300">
                {lightboxItem.category} · {lightboxItem.eventDate} ({lightboxIndex + 1} / {total})
              </p>
              <h2 className="truncate font-display text-sm font-bold sm:text-base">
                {lightboxItem.title}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setZoomLevel((z) => Math.max(1, Number((z - 0.25).toFixed(2))))
                }
                disabled={zoomLevel <= 1}
                aria-label="Zoom out"
                className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800 disabled:opacity-40"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="min-w-[3.5rem] text-center font-mono text-xs font-semibold text-slate-200">
                {Math.round(zoomLevel * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setZoomLevel((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))
                }
                disabled={zoomLevel >= 2.5}
                aria-label="Zoom in"
                className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800 disabled:opacity-40"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              {zoomLevel > 1 && (
                <button
                  type="button"
                  onClick={() => setZoomLevel(1)}
                  aria-label="Reset zoom"
                  className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={closeLightbox}
                aria-label="Close lightbox"
                className="ml-2 rounded-lg border border-slate-700 bg-slate-900 p-2 text-white hover:bg-red-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Center Zoomable Stage */}
          <div
            className="relative flex flex-1 items-center justify-center overflow-auto p-4 sm:p-8"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeLightbox();
            }}
          >
            <SafeGalleryImage
              src={lightboxItem.mediaUrl}
              alt={lightboxItem.title}
              onClick={() => setZoomLevel((z) => (z > 1 ? 1 : 1.75))}
              style={{
                transform: `scale(${zoomLevel})`,
                transformOrigin: 'center center',
              }}
              className={`max-h-[75vh] max-w-full rounded-lg object-contain shadow-2xl transition-transform duration-200 ${
                zoomLevel > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in'
              }`}
            />

            {total > 1 && (
              <>
                <button
                  type="button"
                  onClick={lightboxPrev}
                  aria-label="Previous photo"
                  className="fixed top-1/2 left-3 z-50 -translate-y-1/2 rounded-full border border-white/20 bg-slate-900/80 p-2.5 text-white hover:bg-blue-700 sm:left-6"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={lightboxNext}
                  aria-label="Next photo"
                  className="fixed top-1/2 right-3 z-50 -translate-y-1/2 rounded-full border border-white/20 bg-slate-900/80 p-2.5 text-white hover:bg-blue-700 sm:right-6"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>

          {/* Bottom Caption Bar */}
          <div className="border-t border-slate-800 bg-slate-950/90 px-4 py-3 text-center text-xs text-slate-300 sm:px-6 sm:text-sm">
            {lightboxItem.caption} · Click image to toggle zoom or use arrow keys to browse.
          </div>
        </div>
      )}
    </section>
  );
}

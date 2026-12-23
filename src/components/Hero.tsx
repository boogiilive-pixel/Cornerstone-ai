import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Calendar, Volume2, VolumeX } from "lucide-react";
import { useLanguage } from "../translations";

const HERO_VIDEO_ID = "cCrSSfauAis";

interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (volume: number) => void;
  isMuted: () => boolean;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayer }) => void;
        onStateChange?: (event: { data: number; target: YTPlayer }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayer;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export default function Hero() {
  const { t, language } = useLanguage();
  const playerMountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const playerReadyRef = useRef(false);
  const loaderDoneRef = useRef(false);

  const [progress, setProgress] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [useFallbackEmbed, setUseFallbackEmbed] = useState(false);
  const [posterSrc, setPosterSrc] = useState(
    `https://i.ytimg.com/vi/${HERO_VIDEO_ID}/maxresdefault.jpg`
  );

  // Lock page scroll while intro loader is active
  useEffect(() => {
    if (!isLoading) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isLoading]);

  // Helper to start muted autoplay reliably
  const startPlayback = () => {
    const player = playerRef.current;
    if (!player) return;
    try {
      player.mute();
      player.playVideo();
    } catch {
      // Fallback iframe handles playback if YT API rejects
    }
  };

  // Load and initialize YouTube IFrame Player API in the background
  useEffect(() => {
    let isMounted = true;
    let fallbackTimer: number | undefined;

    const initPlayer = () => {
      if (!isMounted || !playerMountRef.current || !window.YT?.Player) return;
      if (playerRef.current) return;

      playerRef.current = new window.YT.Player(playerMountRef.current, {
        videoId: HERO_VIDEO_ID,
        width: "100%",
        height: "100%",
        playerVars: {
          autoplay: 0,
          mute: 1,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          iv_load_policy: 3,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            if (!isMounted) return;
            playerReadyRef.current = true;
            event.target.mute();
            if (loaderDoneRef.current) {
              event.target.playVideo();
            }
          },
          onStateChange: (event) => {
            if (!isMounted) return;
            if (event.data === 1) {
              setIsPlaying(true);
              try {
                setIsMuted(event.target.isMuted());
              } catch {
                // ignore
              }
            } else if (event.data === 2 || event.data === 0) {
              setIsPlaying(false);
            }
          },
          onError: () => {
            if (!isMounted) return;
            setUseFallbackEmbed(true);
          },
        },
      });
    };

    if (window.YT?.Player) {
      initPlayer();
    } else {
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prevCallback) prevCallback();
        initPlayer();
      };

      const existingScript = document.querySelector(
        'script[src="https://www.youtube.com/iframe_api"]'
      );
      if (!existingScript) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        document.head.appendChild(script);
      }
    }

    // Safety fallback if YouTube IFrame API does not initialize within 3.5s
    fallbackTimer = window.setTimeout(() => {
      if (isMounted && !playerReadyRef.current) {
        setUseFallbackEmbed(true);
      }
    }, 3500);

    return () => {
      isMounted = false;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, []);

  // Intro loading animation (smoothly ramps 0% -> 100%, then reveals & starts video)
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const minDuration = prefersReducedMotion ? 500 : 1850;
    const maxDuration = prefersReducedMotion ? 900 : 2800;
    const startTime = performance.now();
    let rafId = 0;
    let finishTimer: number | undefined;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const baseRatio = Math.min(1, elapsed / minDuration);
      const eased = 1 - Math.pow(1 - baseRatio, 3);

      // Pause briefly around 94% if video is still preparing, up to maxDuration
      const targetProgress =
        baseRatio < 1
          ? Math.round(eased * 94)
          : playerReadyRef.current || elapsed >= maxDuration
            ? 100
            : 94 + Math.min(5, Math.floor(((elapsed - minDuration) / (maxDuration - minDuration)) * 5));

      setProgress(targetProgress);

      if (targetProgress >= 100) {
        finishTimer = window.setTimeout(() => {
          loaderDoneRef.current = true;
          setIsLoading(false);
          startPlayback();
        }, 220);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      if (finishTimer) window.clearTimeout(finishTimer);
    };
  }, []);

  const handleToggleSound = () => {
    const player = playerRef.current;
    if (!player) return;
    try {
      if (isMuted) {
        player.unMute();
        player.setVolume(100);
        if (!isPlaying) player.playVideo();
        setIsMuted(false);
      } else {
        player.mute();
        setIsMuted(true);
      }
    } catch {
      // ignore
    }
  };

  return (
    <>
      {/* Full-Screen Intro Loading Animation */}
      <AnimatePresence>
        {isLoading && (
          <motion.div
            key="hero-preloader"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.65, ease: [0.16, 1, 0.3, 1] } }}
            className="fixed inset-0 z-[200] bg-[#060B1A] flex flex-col items-center justify-center px-6 select-none"
            aria-label={language === "mn" ? "Хуудас ачаалж байна" : "Loading page"}
            role="status"
          >
            {/* Subtle Ambient Gold Aura */}
            <div className="absolute w-[420px] h-[420px] rounded-full bg-gold-500/10 blur-[120px] pointer-events-none" />

            <div className="relative z-10 flex flex-col items-center max-w-sm w-full">
              {/* Animated 2x2 Cornerstone Emblem */}
              <div className="w-16 h-16 grid grid-cols-2 gap-2 mb-7">
                {[
                  { opacity: 1, delay: 0 },
                  { opacity: 0.65, delay: 0.12 },
                  { opacity: 0.45, delay: 0.24 },
                  { opacity: 0.25, delay: 0.36 },
                ].map((block, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{
                      scale: [0.88, 1.04, 0.88],
                      opacity: [block.opacity * 0.55, block.opacity, block.opacity * 0.55],
                    }}
                    transition={{
                      duration: 1.5,
                      delay: block.delay,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="bg-gold-500 rounded-[4px]"
                  />
                ))}
              </div>

              {/* Wordmark */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="text-2xl sm:text-3xl font-serif font-bold tracking-tight text-white mb-6"
              >
                Cornerstone<span className="text-gold-500">AI</span>
              </motion.div>

              {/* Progress Bar */}
              <div className="w-full h-[2px] bg-white/10 rounded-full overflow-hidden mb-4">
                <motion.div
                  className="h-full bg-gradient-to-r from-gold-500 via-gold-300 to-gold-500 origin-left"
                  style={{ scaleX: progress / 100 }}
                  transition={{ ease: "linear", duration: 0.1 }}
                />
              </div>

              {/* Clean Percentage & Status */}
              <div className="w-full flex items-center justify-between text-xs text-white/50">
                <span>
                  {language === "mn"
                    ? "Видео бэлтгэж байна..."
                    : "Preparing featured video..."}
                </span>
                <span className="font-mono tabular-nums text-gold-400 font-medium">
                  {progress}%
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hero Section with Large Cinema Video */}
      <section className="relative min-h-screen flex flex-col justify-center overflow-hidden pt-24 pb-16 md:pt-28 md:pb-20 bg-navy-900">
        {/* Ambient Background Glow */}
        <div className="absolute inset-0 z-0 pointer-events-none">
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[720px] h-[420px] bg-gold-500/8 rounded-full blur-[140px]" />
          <div className="absolute bottom-0 right-1/4 w-[480px] h-[360px] bg-navy-700/40 rounded-full blur-[130px]" />
        </div>

        <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Compact Editorial Headline */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: isLoading ? 0 : 1, y: isLoading ? 16 : 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="text-center max-w-4xl mx-auto mb-7 md:mb-9"
          >
            <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-serif font-bold tracking-tight leading-[1.12] text-white mb-4 [text-wrap:balance]">
              {t("hero_title_1")}{" "}
              <span className="text-gradient-gold">{t("hero_title_2")}</span>
            </h1>
            <p className="text-sm sm:text-base text-white/65 max-w-2xl mx-auto leading-relaxed">
              {t("hero_desc")}
            </p>
          </motion.div>

          {/* Giant 16:9 Cinema Video Frame */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{
              opacity: isLoading ? 0 : 1,
              y: isLoading ? 24 : 0,
              scale: isLoading ? 0.985 : 1,
            }}
            transition={{ duration: 0.8, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full"
          >
            <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-gold-500/25 bg-[#050814] shadow-[0_32px_100px_-24px_rgba(0,0,0,0.9)]">
              {/* Poster backdrop beneath iframe so there is never a blank flash */}
              <img
                src={posterSrc}
                alt={
                  language === "mn"
                    ? "Чингис хааны мэндчилгээ — CornerstoneAI танилцуулга видео"
                    : "Featured Presentation — CornerstoneAI"
                }
                referrerPolicy="no-referrer"
                onError={() =>
                  setPosterSrc(
                    `https://i.ytimg.com/vi/${HERO_VIDEO_ID}/hqdefault.jpg`
                  )
                }
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 pointer-events-none ${
                  isPlaying ? "opacity-0" : "opacity-60"
                }`}
              />

              {/* YouTube Player Mount (or Fallback Direct Embed) */}
              {!useFallbackEmbed ? (
                <div
                  ref={playerMountRef}
                  className="absolute inset-0 w-full h-full [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:border-0"
                />
              ) : (
                !isLoading && (
                  <iframe
                    src={`https://www.youtube.com/embed/${HERO_VIDEO_ID}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1`}
                    title={
                      language === "mn"
                        ? "Чингис хааны мэндчилгээ"
                        : "CornerstoneAI Featured Video"
                    }
                    className="absolute inset-0 w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                )
              )}

              {/* Sound Toggle (placed top-right so bottom YouTube controls remain completely clear) */}
              {!useFallbackEmbed && !isLoading && (
                <button
                  type="button"
                  onClick={handleToggleSound}
                  className={`absolute top-4 right-4 z-20 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 ${
                    isMuted
                      ? "bg-gold-500 text-navy-900 hover:bg-gold-400 shadow-[0_10px_30px_rgba(212,175,55,0.35)]"
                      : "bg-[#060B1A]/75 text-white/90 hover:bg-[#060B1A]/90 border border-white/15 backdrop-blur-md"
                  }`}
                >
                  {isMuted ? (
                    <>
                      <VolumeX className="w-4 h-4 shrink-0" />
                      <span>{language === "mn" ? "Дуу нээх" : "Unmute"}</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 shrink-0 text-gold-400" />
                      <span>{language === "mn" ? "Дуу хаах" : "Mute"}</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Clean Metadata & CTA Footer Bar under Video */}
            <div className="mt-6 flex flex-col md:flex-row items-center justify-between gap-5">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 text-xs sm:text-sm text-white/55">
                <span className="text-white/85 font-medium">
                  {language === "mn"
                    ? "Чингис хааны мэндчилгээ"
                    : "Chinggis Khaan Greeting"}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">16:00</span>
                <span aria-hidden="true">·</span>
                <span>Full HD</span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById("contact")
                      ?.scrollIntoView({ behavior: "smooth" })
                  }
                  className="px-6 py-3 bg-gold-500 text-navy-900 rounded-lg font-bold text-sm flex items-center gap-2 glow-gold hover:bg-gold-400 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t("nav_cta")}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById("contact")
                      ?.scrollIntoView({ behavior: "smooth" })
                  }
                  className="px-6 py-3 bg-white/5 border border-white/15 text-white rounded-lg font-semibold text-sm flex items-center gap-2 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Calendar className="w-4 h-4 text-gold-500" />
                  {t("hero_cta")}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    </>
  );
}

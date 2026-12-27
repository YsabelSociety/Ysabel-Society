"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { FiArrowLeft, FiMaximize, FiMinimize, FiPause, FiPlay, FiRefreshCw, FiVolume2, FiVolumeX } from "react-icons/fi";
import styles from "./film.module.css";
import PlayCount from "./PlayCount";

const source = "/films/ysabel-v1/master.m3u8";
const runtime = 928.76;
const formatTime = (seconds: number) =>
  Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
const lengthLabel = formatTime(Math.round(runtime));

type InlineVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

export default function Film() {
  const video = useRef<InlineVideo>(null);
  const stage = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const hls = useRef<Hls | null>(null);
  const timer = useRef<number>(0);
  const [active, setActive] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [full, setFull] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [buffer, setBuffer] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [quality, setQuality] = useState(-1);
  const wantsPlay = useRef(false);

  const play = useCallback(() => {
    const el = video.current!;
    wantsPlay.current = true;
    setWaiting(true);
    // A quick tap may precede the dynamic import. Attach first in that case.
    if (!el.src && !el.srcObject) return;
    hls.current?.resumeBuffering();
    el.play().catch((error) => {
      if (error.name === "AbortError") return;
      setWaiting(false);
      if (error.name !== "NotAllowedError") setFailed(true);
    });
  }, []);

  useEffect(() => {
    const el = video.current!;
    let disposed = false;
    const supportsNative = el.canPlayType("application/vnd.apple.mpegurl");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const saveData = connection?.saveData;
    const native = () => {
      el.preload = saveData ? "none" : "metadata";
      el.src = source;
      if (wantsPlay.current) play();
    };
    const attach = async () => {
      if (supportsNative && (/Apple/.test(navigator.vendor) || !window.MediaSource)) {
        native();
        return;
      }
      const { default: Hls } = await import("hls.js/light");
      if (disposed) return;
      if (!Hls.isSupported()) {
        if (supportsNative) native();
        else setFailed(true);
        return;
      }
      const stream = new Hls({
        startLevel: saveData ? 0 : 1,
        backBufferLength: 30,
        maxBufferLength: 20,
        maxMaxBufferLength: 40,
        capLevelToPlayerSize: true,
      });
      hls.current = stream;
      stream.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) setFailed(true);
      });
      stream.on(Hls.Events.MANIFEST_PARSED, () => {
        setLevels(stream.levels.map((level) => level.height));
        if (saveData && !wantsPlay.current) stream.pauseBuffering();
      });
      // Warm only the opening fragment while the poster is on screen.
      stream.once(Hls.Events.FRAG_BUFFERED, () => {
        if (!wantsPlay.current) stream.pauseBuffering();
      });
      stream.on(Hls.Events.MEDIA_ATTACHED, () => {
        if (wantsPlay.current) play();
      });
      stream.loadSource(source);
      stream.attachMedia(el);
    };
    attach().catch(() => { if (!disposed) setFailed(true); });
    return () => {
      disposed = true;
      hls.current?.destroy();
      hls.current = null;
      el.removeAttribute("src");
      el.load();
    };
  }, [play, retry]);

  const reveal = useCallback(() => {
    setHidden(false);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (video.current && !video.current.paused) setHidden(true);
    }, 2450);
  }, []);

  const close = useCallback(() => {
    wantsPlay.current = false;
    video.current?.pause();
    hls.current?.pauseBuffering();
    if (document.fullscreenElement === stage.current) void document.exitFullscreen();
    setActive(false);
    setWaiting(false);
    setPreview(null);
    window.clearTimeout(timer.current);
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    if (!active) return;
    const el = stage.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el.focus({ preventScroll: true });
    const sync = () => setFull(document.fullscreenElement === el);
    document.addEventListener("fullscreenchange", sync);
    return () => {
      window.clearTimeout(timer.current);
      document.body.style.overflow = previous;
      document.removeEventListener("fullscreenchange", sync);
    };
  }, [active]);

  function start() {
    setActive(true);
    reveal();
    if (failed) {
      wantsPlay.current = true;
      setFailed(false);
      setWaiting(true);
      setTime(0);
      setQuality(-1);
      setRetry((value) => value + 1);
    } else play();
  }

  function toggle() {
    if (video.current!.paused) play();
    else video.current!.pause();
    reveal();
  }

  function seek(seconds: number) {
    const el = video.current!;
    if (!Number.isFinite(el.duration)) return;
    el.currentTime = Math.max(0, Math.min(seconds, el.duration));
    setTime(el.currentTime);
    reveal();
  }

  async function fullscreen() {
    const el = stage.current!;
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.fullscreenEnabled && el.requestFullscreen) {
      await el.requestFullscreen().catch(() => video.current?.webkitEnterFullscreen?.());
    } else video.current?.webkitEnterFullscreen?.();
    reveal();
  }

  const frame = Math.min(115, Math.floor((preview ?? 0) / 8));
  const resume = time > 1 && time < runtime - 1 && !failed;
  const show = !hidden || !playing || waiting || failed || preview !== null;
  return (
    <section className={styles.theater} aria-labelledby="film-title">
      <Image className={styles.poster} src="/films/ysabel-poster-v1.webp" alt="" fill priority unoptimized />
      <div className={styles.titles}>
        <p className={styles.kicker}>A documentary</p>
        <h1 id="film-title">The Making <span><i>of</i> Ysabel</span></h1>
        <button type="button" className={styles.watch} ref={opener} onClick={start}>
          <span>{resume ? "Resume" : "Play film"}</span>
          <span className={styles.disc}><FiPlay aria-hidden="true" /></span>
          <span>{resume ? formatTime(time) : lengthLabel}</span>
        </button>
      </div>
      {!active && <PlayCount />}
      <div
        className={styles.stage}
        data-active={active}
        data-show={show}
        ref={stage}
        aria-hidden={!active}
        role="dialog"
        aria-modal="true"
        aria-label="The Making of Ysabel"
        tabIndex={-1}
        onPointerMove={(e) => { if (e.pointerType === "mouse") reveal(); }}
        onFocus={reveal}
        onKeyDown={(e) => {
          if (e.key === "Escape") { if (!document.fullscreenElement) close(); return; }
          if (e.key === "Tab") {
            reveal();
            const elements = e.currentTarget.querySelectorAll<HTMLElement>("button, input, select");
            const first = elements[0];
            const last = elements[elements.length - 1];
            if (e.shiftKey && (e.target === first || e.target === stage.current)) { e.preventDefault(); last?.focus(); }
            else if (!e.shiftKey && e.target === last) { e.preventDefault(); first?.focus(); }
            return;
          }
          if (failed || e.ctrlKey || e.altKey || e.metaKey || (e.target as HTMLElement).matches("input, select")) return;
          switch (e.key.toLowerCase()) {
            case " ": if (e.target !== stage.current) return; toggle(); break;
            case "k": toggle(); break;
            case "arrowleft": seek(time - 10); break;
            case "arrowright": seek(time + 10); break;
            case "m": video.current!.muted = !video.current!.muted; reveal(); break;
            case "f": void fullscreen(); break;
            default: return;
          }
          e.preventDefault();
        }}
      >
        <video
          playsInline
          ref={video}
          aria-label="The Making of Ysabel, with English subtitles"
          onPlaying={() => { setPlaying(true); setWaiting(false); reveal(); }}
          onPause={() => { setPlaying(false); setWaiting(false); }}
          onWaiting={() => setWaiting(true)}
          onCanPlay={() => setWaiting(false)}
          onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          onProgress={(e) => {
            const ranges = e.currentTarget.buffered;
            if (ranges.length) setBuffer(ranges.end(ranges.length - 1));
          }}
          onEnded={() => { close(); setTime(0); }}
          onError={() => { if (video.current?.error) setFailed(true); }}
          onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
          onClick={() => {
            if (matchMedia("(pointer: coarse)").matches && playing) {
              if (show) setHidden(true); else reveal();
            } else toggle();
          }}
        />
        <div className={styles.topbar}>
          <button onClick={close} aria-label="Back to film poster"><FiArrowLeft />The Making of Ysabel</button>
        </div>
        {failed ? (
          <div className={styles.problem} role="alert">
            <p>The film couldn’t load.</p>
            <button onClick={start}><FiRefreshCw /> Try again</button>
          </div>
        ) : (
          <>
            {waiting && <span className={styles.spinner} role="status" aria-label="Loading film" />}
            <div className={styles.controls}>
              <div className={styles.scrub} onPointerLeave={() => setPreview(null)}
                onPointerMove={(e) => {
                  const box = e.currentTarget.getBoundingClientRect();
                  setPreview(Math.max(0, Math.min(runtime, runtime * (e.clientX - box.left) / box.width)));
                }}
                onPointerUp={(e) => { if (e.pointerType !== "mouse") setPreview(null); }}>
                <div className={styles.rail}>
                  <div style={{ width: Math.min(100, buffer / runtime * 100) + "%" }} />
                  <div style={{ width: Math.min(100, time / runtime * 100) + "%" }} />
                </div>
                {preview !== null && (
                  <div aria-hidden="true" className={styles.preview} style={{
                    left: "clamp(var(--half), " + (preview / runtime * 100) + "%, 100% - var(--half))",
                    backgroundPosition: (frame % 10 / 9 * 100) + "% " + (Math.floor(frame / 10) / 11 * 100) + "%",
                  }}><span>{formatTime(preview)}</span></div>
                )}
                <input type="range" aria-label="Seek" aria-valuetext={formatTime(time)} min={0} max={runtime}
                  value={time} step={0.1} onChange={(e) => seek(Number(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                      e.preventDefault(); seek(time + (e.key === "ArrowLeft" ? -5 : 5));
                    }
                  }} />
              </div>
              <div className={styles.buttons}>
                <button onClick={toggle} aria-label={playing ? "Pause" : "Play"}>{playing ? <FiPause /> : <FiPlay />}</button>
                <button onClick={() => { video.current!.muted = !muted; }} aria-label={muted ? "Unmute" : "Mute"}>
                  {muted ? <FiVolumeX /> : <FiVolume2 />}
                </button>
                <span className={styles.time}>{formatTime(time)} <span>/</span> {lengthLabel}</span>
                {levels.length > 1 && (
                  <select aria-label="Video quality" value={quality} onChange={(e) => {
                    const value = Number(e.target.value);
                    setQuality(value);
                    if (hls.current) hls.current.nextLevel = value;
                    reveal();
                  }}>
                    <option value={-1}>Auto</option>
                    {levels.map((height, i) => <option key={height} value={i}>{height}p</option>)}
                  </select>
                )}
                <button onClick={fullscreen} aria-label={full ? "Exit fullscreen" : "Fullscreen"}>
                  {full ? <FiMinimize /> : <FiMaximize />}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

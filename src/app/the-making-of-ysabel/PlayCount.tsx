"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./film.module.css";

export default function PlayCount() {
  const label = useRef<HTMLDivElement>(null);
  const [plays, setPlays] = useState<number>();

  useEffect(() => {
    const controller = new AbortController();
    let inView = false;
    let running = false;
    let lastRead = 0;
    const update = async () => {
      if (!inView || document.hidden || running || Date.now() - lastRead < 10000) return;
      running = true;
      try {
        const response = await fetch("/api/documentary-plays", {
          cache: "no-store", credentials: "omit", signal: controller.signal, priority: "low",
        });
        if (!response.ok) return;
        const { count } = await response.json();
        if (Number.isSafeInteger(count) && count > 0) {
          setPlays(count);
          lastRead = Date.now();
        }
      } catch {
        // Leave an unavailable figure blank or retain the last verified count.
      } finally {
        running = false;
      }
    };
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      void update();
    });
    visibility.observe(label.current!);
    const refresh = window.setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      visibility.disconnect();
      window.clearInterval(refresh);
      document.removeEventListener("visibilitychange", update);
      controller.abort();
    };
  }, []);

  return (
    <div className={styles.plays} ref={label}>
      {plays !== undefined && (
        <span title="Estimated from requests for an early section of the film. Repeat plays may be included.">
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="none">
            <path d="M4 2.5 13 8l-9 5.5Z" stroke="currentColor" strokeLinejoin="round" />
          </svg>
          <span>{plays.toLocaleString("en-US")} <span className={styles.fullEstimate}>estimated</span><abbr className={styles.shortEstimate} title="Estimated">est.</abbr> {plays === 1 ? "play" : "plays"}</span>
        </span>
      )}
    </div>
  );
}

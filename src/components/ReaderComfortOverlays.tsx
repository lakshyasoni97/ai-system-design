"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useReaderPreferences } from "./ReaderPreferencesContext";

const RULER_BAND_PX = 108;

export default function ReaderComfortOverlays() {
  const pathname = usePathname();
  const { warmth, dimmer, readingRuler } = useReaderPreferences();
  const isArticlePage = /^\/(roadmap|fundamentals)\/[^/]+/.test(pathname);
  const rulerActive = readingRuler && isArticlePage;

  const [rulerY, setRulerY] = useState<number>(320);

  useEffect(() => {
    if (!rulerActive) return;

    const initialY = Math.round(window.innerHeight * 0.42);
    setRulerY(initialY);

    const onPointerMove = (e: PointerEvent) => {
      setRulerY(e.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        setRulerY(e.touches[0].clientY);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setRulerY((y) => Math.min(window.innerHeight - 60, y + 32));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setRulerY((y) => Math.max(60, y - 32));
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [rulerActive]);

  const topHeight = Math.max(0, rulerY - RULER_BAND_PX / 2);
  const bottomTop = Math.max(0, rulerY + RULER_BAND_PX / 2);

  return (
    <>
      {rulerActive && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-[45]"
        >
          <div
            className="absolute inset-x-0 top-0 bg-background/55 border-b border-primary/25 transition-[height] duration-75 ease-out"
            style={{ height: `${topHeight}px` }}
          />
          <div
            className="absolute inset-x-0 bottom-0 bg-background/55 border-t border-primary/25 transition-[top] duration-75 ease-out"
            style={{ top: `${bottomTop}px` }}
          />
        </div>
      )}

      {warmth > 0 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-[90]"
          style={{
            backgroundColor: `rgba(255, 166, 62, ${warmth / 100})`,
            mixBlendMode: "multiply",
          }}
        />
      )}

      {dimmer > 0 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-[91]"
          style={{
            backgroundColor: `rgba(0, 0, 0, ${dimmer / 100})`,
          }}
        />
      )}
    </>
  );
}

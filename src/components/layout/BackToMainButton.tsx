"use client";

import { useEffect, useState } from "react";

interface BackToMainButtonProps {
  onBackToMain: () => void;
}

/** Small fixed control — bottom-left of the ordering menu. */
export function BackToMainButton({ onBackToMain }: BackToMainButtonProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 240);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={onBackToMain}
      className="fixed bottom-[max(5rem,calc(env(safe-area-inset-bottom,0px)+1.25rem))] left-[max(1rem,env(safe-area-inset-left,0px))] z-50 flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-800 shadow-md hover:bg-stone-50 sm:bottom-6"
      aria-label="Back to main page"
      title="Back to main"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V21h14V9.5" />
      </svg>
    </button>
  );
}

"use client";

import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface InfoHintProps {
  text: string;
  /** Where the tooltip sits relative to the icon. Use "start" near a left edge. */
  align?: "start" | "center" | "end";
  className?: string;
}

const ALIGN = {
  start: "left-0",
  center: "left-1/2 -translate-x-1/2",
  end: "right-0",
};

/** Small (i) icon that shows `text` on hover or keyboard focus. */
export function InfoHint({ text, align = "center", className }: InfoHintProps) {
  return (
    <span className={cn("relative inline-flex group/hint", className)}>
      <span
        tabIndex={0}
        role="img"
        aria-label={text}
        onClick={(e) => e.stopPropagation()}
        className="inline-flex text-light-text-3 dark:text-dark-text-3 hover:text-brand-purple focus:text-brand-purple focus:outline-none cursor-help"
      >
        <Info size={13} />
      </span>
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute top-full z-30 mt-2 w-64",
          ALIGN[align],
          "rounded-lg px-3 py-2 text-[12px] font-normal leading-snug shadow-lg",
          "bg-light-text text-white dark:bg-dark-surface-2 dark:text-dark-text dark:border dark:border-dark-border",
          "opacity-0 invisible transition-opacity duration-150",
          "group-hover/hint:opacity-100 group-hover/hint:visible",
          "group-focus-within/hint:opacity-100 group-focus-within/hint:visible"
        )}
      >
        {text}
      </span>
    </span>
  );
}

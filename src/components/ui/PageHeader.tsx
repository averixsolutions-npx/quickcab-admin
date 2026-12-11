"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, actions, className }: PageHeaderProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn("flex flex-wrap items-start justify-between gap-3 mb-6", className)}
    >
      <div>
        <h1 className="text-xl font-bold text-light-text dark:text-dark-text tracking-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-light-text-2 dark:text-dark-text-2 mt-0.5">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </motion.div>
  );
}

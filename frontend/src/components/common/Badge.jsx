import React from "react";

export const Badge = ({ variant = "default", children, className = "" }) => {
  const variantStyles = {
    downy: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/30 dark:border-teal-500/25",
    melrose: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30 dark:border-indigo-500/25",
    jonquil: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 dark:border-amber-500/25",
    alice: "bg-slate-100 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/10",
    success: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 dark:border-emerald-500/25",
    warning: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 dark:border-amber-500/25",
    danger: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30 dark:border-rose-500/25",
    neutral: "bg-slate-100 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/[0.07]",
    gradeO: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-semibold",
    gradeA: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30 font-semibold",
    gradeB: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 font-semibold",
    gradeF: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30 font-bold",
  };

  const selected = variantStyles[variant] || variantStyles.alice;

  const hasLiveDot = ["success", "downy", "gradeO"].includes(variant);
  const isDanger = ["danger", "gradeF"].includes(variant);
  const isWarning = ["warning", "jonquil", "gradeB"].includes(variant);

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-mono tracking-wide border backdrop-blur-sm transition-all ${selected} ${className}`}
    >
      {hasLiveDot && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_6px_#10b981]" />}
      {isDanger && <span className="w-1.5 h-1.5 rounded-full bg-rose-500 dark:bg-rose-400 shadow-[0_0_6px_#f43f5e]" />}
      {isWarning && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 shadow-[0_0_6px_#f59e0b]" />}
      {children}
    </span>
  );
};

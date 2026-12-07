import React from "react";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

export const StatCard = ({
  title,
  value,
  subvalue,
  icon: Icon,
  accent = "downy",
  trend,
  trendType = "neutral",
}) => {
  const topAccent = {
    downy: "from-teal-500 via-emerald-500 to-transparent",
    melrose: "from-indigo-500 via-purple-500 to-transparent",
    jonquil: "from-amber-500 via-yellow-500 to-transparent",
    rose: "from-rose-500 via-red-500 to-transparent",
  }[accent] || "from-teal-500 via-emerald-500 to-transparent";

  const iconColor = {
    downy: "text-teal-700 dark:text-teal-400 bg-teal-500/10 border-teal-500/25 dark:border-teal-500/20",
    melrose: "text-indigo-700 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/25 dark:border-indigo-500/20",
    jonquil: "text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/25 dark:border-amber-500/20",
    rose: "text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/25 dark:border-rose-500/20",
  }[accent] || "text-teal-700 dark:text-teal-400 bg-teal-500/10 border-teal-500/25 dark:border-teal-500/20";

  const cardTint = {
    downy: "bg-[#E4F2F0] dark:bg-[#0D121D]/80 border-teal-600/25 dark:border-white/[0.07] hover:border-teal-600/45",
    melrose: "bg-[#EAEBFB] dark:bg-[#0D121D]/80 border-indigo-600/25 dark:border-white/[0.07] hover:border-indigo-600/45",
    jonquil: "bg-[#F7EFE0] dark:bg-[#0D121D]/80 border-amber-600/25 dark:border-white/[0.07] hover:border-amber-600/45",
    rose: "bg-[#F8EAEF] dark:bg-[#0D121D]/80 border-rose-600/25 dark:border-white/[0.07] hover:border-rose-600/45",
  }[accent] || "bg-[#E4F2F0] dark:bg-[#0D121D]/80 border-teal-600/25 dark:border-white/[0.07] hover:border-teal-600/45";

  return (
    <div className={`group relative overflow-hidden rounded-xl backdrop-blur-md border p-5 shadow-sm dark:shadow-[0_4px_20px_-2px_rgba(0,0,0,0.4)] transition-all duration-300 dark:hover:border-white/[0.14] hover:-translate-y-0.5 ${cardTint}`}>
      <div
        className={`absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r ${topAccent} opacity-80 group-hover:opacity-100 transition-opacity`}
      />

      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <div className="flex items-baseline gap-2.5">
            <h3 className="text-2xl font-bold font-mono tracking-tight text-slate-900 dark:text-white">
              {value}
            </h3>
            {subvalue && (
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                {subvalue}
              </span>
            )}
          </div>
        </div>

        {Icon && (
          <div className={`p-2.5 rounded-lg border shrink-0 transition-transform group-hover:scale-105 ${iconColor}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      {trend && (
        <div className="mt-3.5 pt-3 border-t border-slate-300/60 dark:border-white/[0.05] flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-mono text-[11px]">
            {trendType === "up" && (
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <TrendingUp className="w-3.5 h-3.5" />
                {trend}
              </span>
            )}
            {trendType === "down" && (
              <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
                <TrendingDown className="w-3.5 h-3.5" />
                {trend}
              </span>
            )}
            {trendType === "neutral" && (
              <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                <Minus className="w-3.5 h-3.5" />
                {trend}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

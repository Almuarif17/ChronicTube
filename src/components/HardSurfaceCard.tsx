import React from "react";

interface HardSurfaceCardProps {
  children: React.ReactNode;
  className?: string;
  glowColor?: "cyan" | "emerald" | "amber" | "crimson" | "none";
  tilt?: boolean;
  onClick?: () => void;
}

export function HardSurfaceCard({
  children,
  className = "",
  onClick,
}: HardSurfaceCardProps) {
  return (
    <div
      onClick={onClick}
      className={`relative rounded-[var(--card-radius)] overflow-hidden chassis-surface ${
        onClick ? "cursor-pointer transition-colors hover:bg-[var(--surface-panel)] hover:border-[#343e52]" : ""
      } ${className}`}
    >
      <div className="relative z-10">{children}</div>
    </div>
  );
}

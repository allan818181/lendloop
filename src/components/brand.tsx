import type { LucideIcon } from "lucide-react";
import { Construction, CookingPot, Drill, Hammer, Package, Sprout, SprayCan, Tent } from "lucide-react";

/** LendLoop mark: two linked rings (lend, return), indigo disc. */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <circle cx="32" cy="32" r="32" fill="#3423A6" />
      <circle cx="25" cy="32" r="11" fill="none" stroke="#B3C2FF" strokeWidth="5" />
      <circle cx="39" cy="32" r="11" fill="none" stroke="#FFFFFF" strokeWidth="5" />
      <path d="M30.6 22.6 A11 11 0 0 1 30.6 41.4" fill="none" stroke="#B3C2FF" strokeWidth="5" />
    </svg>
  );
}

export function Logo({ light = false, size = 30 }: { light?: boolean; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className={`display text-[22px] leading-none ${light ? "text-paper" : "text-navy"}`}>lendloop</span>
    </span>
  );
}

/** Flowing line field for dark heroes (drawn here, not an image). */
export function Waves({ className = "" }: { className?: string }) {
  const lines = Array.from({ length: 16 }, (_, i) => {
    const y = 120 + i * 16;
    const a = 34 + (i % 5) * 9;
    const p = (i * 47) % 360;
    let d = `M 0 ${y}`;
    for (let x = 0; x <= 2400; x += 40) {
      const yy = y + Math.sin(((x + p) / 2400) * Math.PI * 6) * a + Math.sin(((x * 1.7 + p * 2) / 2400) * Math.PI * 4) * (a / 3);
      d += ` L ${x} ${yy.toFixed(1)}`;
    }
    return <path key={i} d={d} fill="none" stroke={i % 4 === 0 ? "#3423A6" : "#B3C2FF"} strokeOpacity={i % 4 === 0 ? 0.9 : 0.22} strokeWidth={i % 4 === 0 ? 2 : 1.2} />;
  });
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      <svg className="drift absolute bottom-0 left-0 h-full w-[200%]" viewBox="0 0 2400 480" preserveAspectRatio="none">
        {lines}
      </svg>
    </div>
  );
}

export const CATEGORY_ICON: Record<string, LucideIcon> = {
  "power tools": Drill,
  "hand tools": Hammer,
  garden: Sprout,
  kitchen: CookingPot,
  camping: Tent,
  cleaning: SprayCan,
  ladders: Construction,
  other: Package,
};

export function CategoryTile({ category, size = "md" }: { category: string; size?: "sm" | "md" | "lg" }) {
  const Icon = CATEGORY_ICON[category] ?? Package;
  const box = size === "lg" ? "h-14 w-14" : size === "sm" ? "h-8 w-8" : "h-11 w-11";
  const icon = size === "lg" ? 26 : size === "sm" ? 16 : 20;
  return (
    <span className={`${box} inline-flex shrink-0 items-center justify-center bg-mist text-indigo`}>
      <Icon size={icon} strokeWidth={1.75} />
    </span>
  );
}

export function GithubMark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a10.9 10.9 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

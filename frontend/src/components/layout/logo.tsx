import { cn } from "@/lib/utils";

/** Three folded sheets, one inside the next. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" strokeWidth="2.6" strokeLinecap="round" aria-hidden className={cn("size-8", className)}>
      <path stroke="var(--logo-1)" d="M5 27V9a4 4 0 0 1 4-4h18" />
      <path stroke="var(--logo-2)" d="M11 27V15a4 4 0 0 1 4-4h12" />
      <path stroke="var(--logo-3)" d="M17 27v-6a4 4 0 0 1 4-4h6" />
      <circle cx="25" cy="25" r="2.6" fill="var(--logo-dot)" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="text-lg font-bold tracking-tight">Quire</span>
    </span>
  );
}

/** The logo's nested sheets, drawn large as decoration on dark panels. */
export function SheetLines({ className }: { className?: string }) {
  const sheets = [
    { color: "#5b6fe0", start: 0 },
    { color: "#d9b063", start: 5 },
    { color: "#d06aac", start: 10 },
  ];
  return (
    <svg viewBox="0 0 400 400" fill="none" strokeWidth="7" aria-hidden className={cn("pointer-events-none", className)}>
      {sheets.flatMap(({ color, start }) =>
        [0, 1, 2, 3].map((i) => {
          const at = 10 + (start + i) * 25;
          return <path key={at} stroke={color} strokeOpacity={0.95 - i * 0.16} d={`M${at} 400V${at + 60}a60 60 0 0 1 60-60H400`} />;
        }),
      )}
    </svg>
  );
}

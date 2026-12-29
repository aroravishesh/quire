import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

type Person = { name: string; color: string };

export function Avatar({ person, className }: { person: Person; className?: string }) {
  return (
    <span
      title={person.name}
      aria-hidden
      style={{ backgroundColor: person.color }}
      className={cn("grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white select-none", className)}
    >
      {initials(person.name)}
    </span>
  );
}

export function AvatarStack({ people, max = 3, label = "Shared with" }: { people: Person[]; max?: number; label?: string }) {
  if (!people.length) return null;
  const hidden = people.length - max;
  return (
    <span className="flex -space-x-1" aria-label={`${label} ${people.map((p) => p.name).join(", ")}`} role="img">
      {people.slice(0, max).map((p) => <Avatar key={p.name} person={p} className="size-7 text-[10px] ring-2 ring-surface" />)}
      {hidden > 0 && <span className="grid size-7 place-items-center rounded-full bg-muted text-[10px] font-bold text-muted-foreground ring-2 ring-surface">+{hidden}</span>}
    </span>
  );
}

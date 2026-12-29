"use client";

import { Moon, Sun } from "lucide-react";
import { toggleTheme } from "@/lib/theme";

/** Shows the mode a press switches to. The page's theme picks the icon, so it is right from the first paint. */
export function ThemeToggle() {
  return (
    <button type="button" onClick={toggleTheme} aria-label="Switch between light and dark" title="Light / dark" className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
      <Moon className="size-[18px] dark:hidden" />
      <Sun className="hidden size-[18px] dark:block" />
    </button>
  );
}

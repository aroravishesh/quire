"use client";

import { ChevronsUpDown, LogOut, Moon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { Menu } from "@/components/ui/menu";
import { api, messageOf } from "@/lib/api";
import { useSession } from "@/lib/session";
import { toastError } from "@/lib/toast";
import { cn } from "@/lib/utils";

function toggleTheme() {
  const root = document.documentElement;
  const dark = root.dataset.theme !== "dark";
  if (dark) root.dataset.theme = "dark";
  else delete root.dataset.theme;
  localStorage.setItem("theme", dark ? "dark" : "light");
}

export function UserMenu({ compact = false }: { compact?: boolean }) {
  const { user, setUser } = useSession();
  const router = useRouter();
  if (!user) return null;

  async function signOut() {
    try {
      await api.logout();
      router.replace("/login");
      setUser(null);
    } catch (e) {
      toastError(messageOf(e));
    }
  }

  return (
    <Menu
      label="Your account"
      className={compact ? undefined : "bottom-full left-0 mb-2 w-full"}
      triggerClassName={cn("rounded-2xl text-left", !compact && "flex w-full items-center gap-3 p-2 hover:bg-muted")}
      trigger={compact ? <Avatar person={user} /> : (
        <>
          <Avatar person={user} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{user.name}</span>
            <span className="block truncate text-xs text-subtle">{user.title}</span>
          </span>
          <ChevronsUpDown className="size-4 text-subtle" />
        </>
      )}
      header={<p className="truncate border-b px-3 pt-1.5 pb-2.5 text-xs text-subtle">Signed in as {user.email}</p>}
      items={[
        { label: "Switch light / dark", icon: Moon, onSelect: toggleTheme },
        { label: "Sign out or switch user", icon: LogOut, onSelect: signOut },
      ]}
    />
  );
}

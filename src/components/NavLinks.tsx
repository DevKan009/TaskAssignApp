"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Inbox, ListChecks, ScrollText, Settings } from "lucide-react";

const items = [
  { href: "/", label: "Calendar", Icon: CalendarDays },
  { href: "/tasks", label: "Tasks", Icon: ListChecks },
  { href: "/inbox", label: "Inbox", Icon: Inbox },
  { href: "/log", label: "Log", Icon: ScrollText },
  { href: "/settings", label: "Settings", Icon: Settings },
];

export function NavLinks({ variant }: { variant: "top" | "bottom" }) {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  if (variant === "top") {
    return (
      <nav aria-label="Main" className="hidden sm:flex h-full items-stretch gap-5">
        {items.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={active(href) ? "page" : undefined}
            className={`flex items-center text-sm border-b-2 pt-0.5 transition-colors duration-150 ease-out ${
              active(href) ? "border-dot text-shell-ink font-medium" : "border-transparent text-shell-ink/70 hover:text-shell-ink"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav
      aria-label="Main"
      className="sm:hidden fixed bottom-0 inset-x-0 h-[calc(3.5rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] w-full bg-surface border-t border-line grid grid-cols-5 z-20"
    >
      {items.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={active(href) ? "page" : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 text-xs transition-colors duration-150 ease-out ${
            active(href) ? "text-ink font-medium" : "text-ink-2"
          }`}
        >
          <Icon size={16} strokeWidth={1.75} className={active(href) ? "text-dot" : ""} />
          {label}
        </Link>
      ))}
    </nav>
  );
}

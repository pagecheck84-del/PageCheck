"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { UserRole } from "@prisma/client";
import { getAccountMenuLinks } from "@/lib/ui/account-menu";

export function AccountMenu({
  name,
  role,
  isRestricted,
}: {
  name: string;
  role: UserRole;
  isRestricted: boolean;
}) {
  const pathname = usePathname();

  return (
    <AccountMenuState
      key={pathname}
      name={name}
      role={role}
      isRestricted={isRestricted}
    />
  );
}

function AccountMenuState({
  name,
  role,
  isRestricted,
}: {
  name: string;
  role: UserRole;
  isRestricted: boolean;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const links = getAccountMenuLinks(role, isRestricted);
  const menuId = "account-navigation";

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={open ? "بستن منوی کاربری" : "بازکردن منوی کاربری"}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className="grid size-11 place-items-center rounded-xl border border-line bg-white text-ink shadow-sm transition hover:border-primary/40 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          className="size-5"
        >
          {open ? (
            <path
              d="m6 6 12 12M18 6 6 18"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M4 6h16M4 12h16M4 18h16"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          )}
        </svg>
      </button>

      <div
        id={menuId}
        hidden={!open}
        className="absolute end-0 top-[calc(100%+0.65rem)] z-30 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-line bg-white p-2 shadow-[0_20px_60px_-28px_rgba(23,46,42,0.42)]"
      >
        {!isRestricted && (
          <p className="truncate border-b border-line px-3 py-3 text-sm font-extrabold text-ink">
            {name}
          </p>
        )}
        <nav aria-label="منوی کاربری" className="py-1">
          <ul className="space-y-1">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-ink transition hover:bg-primary-soft hover:text-primary-strong focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <form
          method="post"
          action="/api/auth/logout"
          onSubmit={() => setOpen(false)}
          className="border-t border-line pt-2"
        >
          <button
            type="submit"
            className="flex min-h-11 w-full items-center rounded-xl px-3 text-sm font-bold text-danger transition hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-danger"
          >
            خروج
          </button>
        </form>
      </div>
    </div>
  );
}

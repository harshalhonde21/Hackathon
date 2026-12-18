"use client";

import clsx from "clsx";
import { Bell, Building2, LayoutDashboard, PackageSearch, Siren, Warehouse } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/Logo";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";

const NAV = [
  { href: "/search", label: "Find a part", icon: PackageSearch },
  { href: "/requests", label: "My requests", icon: Siren },
  { href: "/supplier", label: "Sell parts", icon: Warehouse },
  { href: "/dashboard", label: "Savings", icon: LayoutDashboard },
];

export function Header() {
  const pathname = usePathname();
  const { businesses, current, setCurrentId } = useSession();
  const [newCount, setNewCount] = useState(0);

  // Badge on "Sell parts" when urgent requests are waiting for this business.
  useEffect(() => {
    if (!current) return;
    let alive = true;
    const load = () =>
      api
        .inbox(current.id)
        .then((items) => alive && setNewCount(items.filter((i) => (i.request.status === "OPEN" && !i.myResponse) || (i.myResponse?.status === "ACCEPTED" && !i.request.dispatchedAt)).length))
        .catch(() => {});
    load();
    const t = setInterval(load, 10_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [current, pathname]);

  return (
    <>
    <header className="sticky top-0 z-[1000] border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <LogoMark className="size-8" />
          <span className="text-lg font-extrabold tracking-tight">
            Spare<span className="text-brand-600">Near</span>
          </span>
        </Link>

        <nav className="hidden gap-1 md:flex" aria-label="Main">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                className={clsx(
                  "relative flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium",
                  active ? "bg-brand-50 text-brand-800" : "text-stone-600 hover:bg-stone-100",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {label}
                {href === "/supplier" && newCount > 0 && (
                  <span className="ml-0.5 inline-flex min-w-5 items-center justify-center gap-0.5 rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">
                    <Bell className="size-3" aria-hidden />
                    {newCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <label className="flex min-w-0 items-center gap-2 text-sm">
            <Building2 className="size-4 text-stone-500" aria-hidden />
            <span className="whitespace-nowrap font-medium text-stone-600">You are:</span>
            <select
              className="min-w-0 max-w-44 rounded-lg sm:max-w-56 border border-stone-300 bg-white px-2 py-1.5 text-sm font-medium"
              value={current?.id ?? ""}
              onChange={(e) => setCurrentId(e.target.value)}
            >
              {(["FACTORY", "DEALER", "REPAIR_SHOP"] as const).map((t) => (
                <optgroup key={t} label={t === "FACTORY" ? "Factories" : t === "DEALER" ? "Parts shops" : "Repair shops"}>
                  {businesses
                    .filter((b) => b.type === t)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} · {b.area}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
      </div>

    </header>
      {/* On phones the menu sits at the bottom, like an app, within thumb reach.
          Kept outside <header>: its backdrop blur would pin "fixed" children to the header. */}
      <nav
        className="fixed inset-x-0 bottom-0 z-[1000] grid grid-cols-4 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Main"
      >
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={clsx("relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold", active ? "text-brand-700" : "text-stone-500")}
            >
              <Icon className="size-6" aria-hidden />
              {label}
              {href === "/supplier" && newCount > 0 && (
                <span className="absolute top-1 left-1/2 ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">
                  {newCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

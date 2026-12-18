"use client";

import { ChevronRight, Siren } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Card, Empty, ErrorBox, Spinner } from "@/components/ui";
import { api, type RequestListItem } from "@/lib/api";
import { progressBadge, timeAgo } from "@/lib/format";
import { useSession } from "@/lib/session";

export default function RequestsPage() {
  const { current } = useSession();
  const [list, setList] = useState<RequestListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!current) return;
    let alive = true;
    const load = () =>
      api
        .requests(current.id)
        .then((l) => alive && setList(l))
        .catch((e: Error) => alive && setError(e.message));
    load();
    const t = setInterval(load, 8000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [current]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold">My requests</h1>
      <p className="mt-1 text-sm text-stone-600">Parts you asked nearby shops for. Tap one to see the replies.</p>
      <div className="mt-6 space-y-3">
        {error && <ErrorBox message={error} />}
        {!list && !error && <Spinner />}
        {list?.length === 0 && (
          <Empty icon={<Siren className="size-10" />} title="You have not asked for any part yet">
            Search for a part. If you need it fast, press <strong>Ask now</strong> and all nearby shops will get your request.{" "}
            <Link href="/search" className="font-semibold text-brand-700 underline">
              Find a part
            </Link>
          </Empty>
        )}
        {list?.map((r) => (
          <Link key={r.id} href={`/requests/${r.id}`} className="block">
            <Card className="flex items-center gap-4 p-4 hover:border-brand-300">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={progressBadge(r).tone}>{progressBadge(r).label}</Badge>
                  {r.urgency === "CRITICAL" && r.status === "OPEN" && <Badge tone="red">Machine stopped</Badge>}
                  <span className="text-xs text-stone-500">{timeAgo(r.createdAt)}</span>
                </div>
                <p className="mt-1 font-semibold text-stone-900">{r.partLabel}</p>
                <p className="text-sm text-stone-600">
                  Need {r.qtyNeeded} · asked {r._count.targets} shops · <strong>{r._count.responses} repl{r._count.responses === 1 ? "y" : "ies"}</strong>
                </p>
              </div>
              <ChevronRight className="size-5 text-stone-400" aria-hidden />
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

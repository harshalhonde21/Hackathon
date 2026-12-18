"use client";

import clsx from "clsx";
import { BadgeCheck, Check, CheckCircle2, Clock, Eye, Handshake, IndianRupee, MessageCircle, PackageCheck, Phone, Radio, Truck, XCircle } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Card, ErrorBox, Spinner } from "@/components/ui";
import { api, ApiError, type Offer, type UrgentRequest } from "@/lib/api";
import { CONDITION_LABEL, duration, inr, minutes, progressBadge, SPEC_LABEL, telLink, timeAgo, TYPE_LABEL, waLink } from "@/lib/format";
import { useSession } from "@/lib/session";

export default function RequestPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <RequestBoard />
    </Suspense>
  );
}

function RequestBoard() {
  const { id } = useParams<{ id: string }>();
  const { current } = useSession();
  const [req, setReq] = useState<UrgentRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);

  // "OPEN", "WAITING_PART" (shop chosen, not received yet) or "DONE".
  const status = useRef<string | null>(null);
  const phase = (r: UrgentRequest) => (r.status === "OPEN" ? "OPEN" : r.status === "FULFILLED" && !r.receivedAt ? "WAITING_PART" : "DONE");

  const load = useCallback(
    () =>
      api
        .getRequest(id)
        .then((r) => {
          status.current = phase(r);
          setReq(r);
        })
        .catch((e: Error) => setError(e.message)),
    [id],
  );

  // Poll for new offers while the request is open.
  useEffect(() => {
    load();
    const t = setInterval(() => {
      // Keep checking for replies, and for "part sent" once a shop is chosen.
      if (status.current !== "DONE") load();
    }, 3000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (error) return <div className="mx-auto max-w-3xl px-4 py-8"><ErrorBox message={error} /></div>;
  if (!req) return <Spinner />;

  const isMine = current?.id === req.requesterId;
  // The machine is stopped until the part is in hand, so the clock runs until "received".
  const waitingForPart = req.status === "FULFILLED" && !req.receivedAt;
  const end = req.receivedAt ? new Date(req.receivedAt).getTime() : req.status === "CANCELLED" ? new Date(req.createdAt).getTime() : now;
  const elapsed = end - new Date(req.createdAt).getTime();
  const lost = (elapsed / 3_600_000) * req.downtimeCostPerHour;
  const accepted = req.responses.find((r) => r.status === "ACCEPTED");
  const offers = [...req.responses].sort((a, b) => a.etaMinutes - b.etaMinutes);
  const seen = req.targets.filter((t) => t.seenAt).length;

  const act = async (fn: () => Promise<UrgentRequest>, key: string) => {
    setBusy(key);
    try {
      const r = await fn();
      status.current = phase(r);
      setReq(r);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <Link href="/requests" className="text-sm text-stone-500 hover:text-stone-800">
        ← My requests
      </Link>

      <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={progressBadge(req).tone}>{progressBadge(req).label}</Badge>
            {req.urgency === "CRITICAL" && req.status === "OPEN" && <Badge tone="red">Machine stopped</Badge>}
            <span className="text-xs text-stone-500">Asked {timeAgo(req.createdAt, now)} by {req.requester.name}</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold">{req.partLabel}</h1>
          <p className="text-stone-600">
            You searched “{req.rawQuery}” · need <strong>{req.qtyNeeded}</strong> · shops up to {req.radiusKm} km away
          </p>
          {req.note && <p className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-700">Your message: {req.note}</p>}
          {req.parsed?.specs && Object.keys(req.parsed.specs).some((k) => SPEC_LABEL[k]) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {Object.entries(req.parsed.specs)
                .filter(([k]) => SPEC_LABEL[k])
                .map(([k, v]) => (
                  <Badge key={k}>
                    <span className="font-normal text-stone-500">{SPEC_LABEL[k]}:</span> {String(v)}
                  </Badge>
                ))}
            </div>
          )}
        </Card>

        <Card className={clsx("p-5", req.status === "OPEN" ? "border-red-200 bg-red-50" : waitingForPart ? "border-amber-200 bg-amber-50" : "bg-emerald-50 border-emerald-200")}>
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-600">
            <Clock className="size-3.5" aria-hidden /> {req.status === "OPEN" ? "Waiting since" : waitingForPart ? "Waiting for the part since" : req.receivedAt ? "Part reached you in" : "Was open for"}
          </p>
          <p className="mt-1 font-mono text-3xl font-extrabold text-stone-900" aria-live="off">{duration(elapsed)}</p>
          {req.downtimeCostPerHour > 0 && (
            <>
              <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-600">
                <IndianRupee className="size-3.5" aria-hidden /> Money lost while waiting
              </p>
              <p className={clsx("mt-1 text-2xl font-extrabold", req.status === "OPEN" || waitingForPart ? "text-red-700" : "text-stone-900")}>{inr(lost)}</p>
              <p className="text-xs text-stone-500">at {inr(req.downtimeCostPerHour)} per hour</p>
            </>
          )}
        </Card>
      </div>

      {accepted && (
        <Card className={clsx("mt-4 p-5", req.receivedAt ? "border-emerald-300" : "border-amber-300")}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold">
                {req.receivedAt ? "Part received. Your machine can run again!" : `${accepted.supplier.name} will give you the part`}
              </p>
              <p className="text-sm text-stone-600">
                {accepted.qty} pieces{accepted.partOffered ? ` of ${accepted.partOffered}` : ""} from {accepted.supplier.name}
                {accepted.price ? ` · ${inr(accepted.price)} each` : ""}
                {!req.receivedAt && <> · they said about {minutes(accepted.etaMinutes)} to reach you</>}
              </p>
            </div>
            <ContactButtons offer={accepted} label={req.partLabel} />
          </div>
          <DeliverySteps req={req} now={now} />
          {!req.receivedAt && isMine && (
            <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-stone-100 pt-4">
              <span className="text-sm text-stone-600">Got the part in your hands?</span>
              <Button variant="success" loading={busy === "received"} onClick={() => act(() => api.markReceived(req.id), "received")}>
                <PackageCheck className="size-5" aria-hidden /> Yes, I got the part
              </Button>
            </div>
          )}
        </Card>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            Replies from shops <span className="text-stone-400">({offers.length})</span>
            {req.status === "OPEN" && (
              <span className="flex items-center gap-1 text-xs font-medium text-red-700">
                <Radio className="size-3.5 animate-pulse" aria-hidden /> updates by itself
              </span>
            )}
          </h2>
          <div className="mt-3 space-y-3">
            {offers.length === 0 && (
              <Card className="p-6 text-center text-sm text-stone-600">
                {req.status === "OPEN" ? (
                  <>
                    <span className="text-base font-semibold text-stone-800">Your request has been sent. Replies will appear here.</span>
                    <br />
                    {seen} of {req.targets.length} shops have seen it so far. You don&apos;t need to refresh the page.
                  </>
                ) : (
                  "No shop replied."
                )}
              </Card>
            )}
            {offers.map((o, i) => (
              <Card key={o.id} className={clsx("p-4", o.status === "ACCEPTED" && "ring-2 ring-emerald-400", o.status === "DECLINED" && "opacity-60")}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {i === 0 && req.status === "OPEN" && <Badge tone="green">Fastest</Badge>}
                      {o.status === "ACCEPTED" && <Badge tone="green">You chose this</Badge>}
                      {o.condition !== "NEW" && <Badge tone="amber">{CONDITION_LABEL[o.condition]}</Badge>}
                      <span className="text-xs text-stone-500">{timeAgo(o.createdAt, now)}</span>
                    </div>
                    <p className="mt-1 flex items-center gap-1 font-bold">
                      {o.supplier.name}
                      {o.supplier.verified && <BadgeCheck className="size-4 text-sky-600" aria-label="Verified" />}
                    </p>
                    <p className="text-sm text-stone-600">
                      {TYPE_LABEL[o.supplier.type]} · {o.supplier.area}
                      {o.partOffered && <> · will give <strong>{o.partOffered}</strong></>}
                    </p>
                    {o.note && <p className="mt-1 text-sm text-stone-700">“{o.note}”</p>}
                  </div>
                  <div className="flex items-center gap-5 sm:text-right">
                    <div>
                      <p className="text-xl font-extrabold">{minutes(o.etaMinutes)}</p>
                      <p className="text-xs text-stone-500">to reach you</p>
                    </div>
                    <div>
                      <p className="text-xl font-extrabold">{o.qty}</p>
                      <p className="text-xs text-stone-500">pieces · {o.price ? `${inr(o.price)} each` : "ask price"}</p>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <ContactButtons offer={o} label={req.partLabel} />
                  {req.status === "OPEN" && isMine && (
                    <Button variant="success" size="sm" loading={busy === o.id} onClick={() => act(() => api.accept(req.id, o.id), o.id)}>
                      <CheckCircle2 className="size-4" aria-hidden /> Choose this shop
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
          {req.status === "OPEN" && isMine && (
            <div className="mt-4 text-right">
              <Button variant="ghost" size="sm" loading={busy === "cancel"} onClick={() => confirm("Cancel this request? Shops will stop seeing it.") && act(() => api.cancel(req.id), "cancel")}>
                <XCircle className="size-4" aria-hidden /> I don&apos;t need it anymore
              </Button>
            </div>
          )}
          {req.status === "OPEN" && !isMine && (
            <p className="mt-4 text-sm text-stone-500">Only {req.requester.name} can choose a shop for this request.</p>
          )}
        </section>

        <aside>
          <h2 className="text-lg font-bold">Shops we asked ({req.targets.length})</h2>
          <p className="text-xs text-stone-500">★ has this part in stock · ✓ replied · 👁 has seen it</p>
          <Card className="mt-3 divide-y divide-stone-100">
            {req.targets.map((t) => {
              const offered = req.responses.some((r) => r.supplierId === t.businessId);
              return (
                <div key={t.businessId} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="w-3 text-brand-600">{t.hasListedStock ? "★" : ""}</span>
                  <span className="min-w-0 flex-1 truncate">{t.business.name}</span>
                  <span className="text-xs text-stone-500">{t.distanceKm} km</span>
                  {offered ? (
                    <CheckCircle2 className="size-4 text-emerald-600" aria-label="Replied" />
                  ) : t.seenAt ? (
                    <Eye className="size-4 text-stone-400" aria-label="Seen" />
                  ) : (
                    <span className="size-4" />
                  )}
                </div>
              );
            })}
            {req.targets.length === 0 && <p className="p-3 text-sm text-stone-500">No shops in this area yet. Search again with a bigger distance.</p>}
          </Card>
        </aside>
      </div>
    </div>
  );
}

function DeliverySteps({ req, now }: { req: UrgentRequest; now: number }) {
  const steps = [
    { icon: Handshake, title: "Shop chosen", at: req.fulfilledAt },
    { icon: Truck, title: "Part is on the way", at: req.dispatchedAt },
    { icon: PackageCheck, title: "Part received", at: req.receivedAt },
  ];
  const current = steps.findIndex((s) => !s.at);
  return (
    <ol className="mt-5 grid gap-3 sm:grid-cols-3" aria-label="Delivery progress">
      {steps.map((s, i) => {
        const done = !!s.at;
        const active = i === current;
        return (
          <li key={s.title} className={clsx("flex items-center gap-3 rounded-lg border p-3", done ? "border-emerald-200 bg-emerald-50" : active ? "border-amber-300 bg-amber-50" : "border-stone-200 bg-stone-50")}>
            <span className={clsx("grid size-9 shrink-0 place-items-center rounded-full", done ? "bg-emerald-600 text-white" : active ? "bg-amber-500 text-white" : "bg-stone-200 text-stone-500")}>
              {done ? <Check className="size-5" aria-hidden /> : <s.icon className="size-5" aria-hidden />}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-stone-900">
                {i + 1}. {s.title}
              </span>
              <span className="block text-xs text-stone-600">
                {done ? timeAgo(s.at!, now) : active ? (i === 1 ? "Waiting for the shop to send it" : "Waiting for you to confirm") : "Not yet"}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function ContactButtons({ offer, label }: { offer: Offer; label: string }) {
  const msg = `Namaste, this is about my SpareNear request for ${label} (${offer.qty} pieces). I want to take it from you. When can I get it?`;
  return (
    <div className="flex gap-2">
      <a href={telLink(offer.supplier.phone)} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-semibold hover:bg-stone-50">
        <Phone className="size-4" aria-hidden /> Call
      </a>
      <a href={waLink(offer.supplier.phone, msg)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700">
        <MessageCircle className="size-4" aria-hidden /> WhatsApp
      </a>
    </div>
  );
}

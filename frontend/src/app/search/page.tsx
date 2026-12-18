"use client";

import clsx from "clsx";
import { BadgeCheck, Camera, CheckCircle2, Clock, Lightbulb, MapPin, MessageCircle, Phone, SearchX, Siren } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { LazyMap, type MapPoint } from "@/components/LazyMap";
import { EXAMPLES, SearchBox } from "@/components/SearchBox";
import { Badge, Button, Card, ErrorBox, Field, inputCls, Spinner } from "@/components/ui";
import { api, ApiError, type MatchLevel, type SearchResponse, type SearchResult, type Urgency } from "@/lib/api";
import { CONDITION_LABEL, inr, minutes, SPEC_LABEL, telLink, timeAgo, TYPE_LABEL, waLink } from "@/lib/format";
import { useSession } from "@/lib/session";

export default function SearchPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <SearchInner />
    </Suspense>
  );
}

// Plain words: will it fit?
const LEVEL: Record<MatchLevel, { label: string; tone: "green" | "blue" | "amber" | "stone" }> = {
  EXACT: { label: "Same part", tone: "green" },
  EQUIVALENT: { label: "Will fit (other brand is OK)", tone: "blue" },
  COMPATIBLE: { label: "Similar, check before using", tone: "amber" },
  RELATED: { label: "Might match, please confirm", tone: "stone" },
};

function SearchInner() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const { current, loading: sessionLoading } = useSession();
  const [radiusKm, setRadiusKm] = useState(30);
  const [condition, setCondition] = useState("");
  const [qty, setQty] = useState(1);
  const [result, setResult] = useState<{ key: string; data?: SearchResponse; error?: ApiError } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  // Each combination of inputs is one search; "loading" means the latest
  // finished search is for different inputs than the ones on screen.
  const key = JSON.stringify([q, current?.id, radiusKm, qty, condition]);
  const loading = !!q && result?.key !== key;
  const data = result?.data ?? null;
  const error = result?.key === key ? (result.error ?? null) : null;

  useEffect(() => {
    if (!q || sessionLoading) return;
    let alive = true;
    api
      .search({ q, businessId: current?.id, radiusKm, qty, condition: condition || undefined })
      .then((d) => alive && setResult({ key, data: d }))
      .catch((e) => alive && setResult((prev) => ({ key, data: prev?.data, error: e instanceof ApiError ? e : new ApiError(0, String(e)) })));
    return () => {
      alive = false;
    };
  }, [key, q, current?.id, radiusKm, qty, condition, sessionLoading]);

  const points = useMemo<MapPoint[]>(() => {
    if (!data) return [];
    const pts: MapPoint[] = [{ id: "origin", lat: data.origin.lat, lng: data.origin.lng, title: data.origin.label, subtitle: "You are here", kind: "origin" }];
    const seen = new Set<string>();
    for (const r of data.results) {
      if (seen.has(r.business.id)) continue;
      seen.add(r.business.id);
      pts.push({
        id: r.business.id,
        lat: r.business.lat,
        lng: r.business.lng,
        title: r.business.name,
        subtitle: `${r.part.brand} ${r.part.partNumber} · ${r.qty} available · ${r.distanceKm} km`,
        kind: r.matchLevel === "EXACT" ? "match" : r.matchLevel === "EQUIVALENT" ? "equivalent" : "compatible",
        highlight: selected === r.business.id,
      });
    }
    return pts;
  }, [data, selected]);

  if (!q) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="mb-4 text-2xl font-bold">Which part do you need?</h1>
        <SearchBox autoFocus />
      </div>
    );
  }

  // Nothing recognised and nothing found: help the person search again.
  const notUnderstood = !!data && data.understanding.source === "text" && data.results.length === 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <SearchBox initial={q} size="md" key={q} />

      {error && (
        <div className="mt-4">
          <ErrorBox message={error.message} details={error.details} />
        </div>
      )}

      {loading && !data && !error && <Spinner label="Looking in shops near you…" />}

      {data && notUnderstood && (
        <div className={clsx("mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]", loading && "opacity-60")}>
          <NotUnderstood query={q} />
          <div className="lg:self-start">
            <UrgentPanel key={`${data.understanding.query}|${qty}|nu`} data={data} qty={qty} radiusKm={radiusKm} startOpen={false} />
          </div>
        </div>
      )}

      {data && !notUnderstood && (
        <div className={clsx("mt-5 space-y-5 transition-opacity", loading && "opacity-60")}>
          <UnderstandingCard data={data} />

          <div className="flex flex-wrap items-end gap-3">
            <Field label="How far can you go?">
              <select className={inputCls} value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))}>
                {[10, 20, 30, 50, 80].map((r) => (
                  <option key={r} value={r}>
                    Up to {r} km
                  </option>
                ))}
              </select>
            </Field>
            <Field label="New or old?">
              <select className={inputCls} value={condition} onChange={(e) => setCondition(e.target.value)}>
                <option value="">Both are OK</option>
                <option value="NEW">New only</option>
                <option value="USED">Old (used) only</option>
                <option value="REFURBISHED">Repaired only</option>
              </select>
            </Field>
            <Field label="How many do you need?">
              <input type="number" min={1} className={clsx(inputCls, "w-28")} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} />
            </Field>
            <p className="ml-auto text-base text-stone-700" aria-live="polite">
              {data.summary.total === 0 ? (
                "No shop nearby has listed this part."
              ) : (
                <>
                  Found at <strong className="text-stone-900">{new Set(data.results.map((r) => r.business.id)).size} places</strong>
                  {data.summary.nearestKm !== null && (
                    <>
                      . Nearest is <strong className="text-stone-900">{data.summary.nearestKm} km</strong> away.
                    </>
                  )}
                </>
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
            <div className="space-y-3">
              {data.results.length === 0 ? (
                <Card className="p-8 text-center">
                  <SearchX className="mx-auto size-10 text-stone-400" aria-hidden />
                  <p className="mt-3 text-lg font-bold">No shop nearby has listed this part yet</p>
                  <p className="mx-auto mt-1 max-w-md text-stone-600">
                    Many shops have parts they never listed. Use the red box to ask <strong>{data.summary.broadcastTotal} shops</strong> near you at once. They will reply here.
                  </p>
                </Card>
              ) : (
                data.results.map((r) => <ResultCard key={r.inventoryId} r={r} query={data.understanding.label} qtyNeeded={qty} selected={selected === r.business.id} onHover={() => setSelected(r.business.id)} />)
              )}
            </div>

            <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
              <UrgentPanel key={`${data.understanding.query}|${qty}|${data.results.length === 0}`} data={data} qty={qty} radiusKm={radiusKm} startOpen={data.results.length === 0} />
              <Card className="overflow-hidden p-2">
                <p className="px-2 pb-2 pt-1 text-sm font-semibold text-stone-700">Where the shops are</p>
                <LazyMap points={points} radius={{ lat: data.origin.lat, lng: data.origin.lng, km: data.radiusKm }} height={320} onSelect={setSelected} />
                <div className="flex flex-wrap gap-3 px-2 pb-1 pt-2 text-xs text-stone-600">
                  <Legend color="#1c1917" label="You" />
                  <Legend color="#15803d" label="Same part" />
                  <Legend color="#257de0" label="Will fit" />
                  <Legend color="#b45309" label="Check first" />
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2.5 rounded-full" style={{ background: color }} aria-hidden />
      {label}
    </span>
  );
}

function NotUnderstood({ query }: { query: string }) {
  return (
    <Card className="p-6">
      <div className="flex items-start gap-3">
        <SearchX className="size-8 shrink-0 text-brand-600" aria-hidden />
        <div>
          <p className="text-lg font-bold">We could not find “{query}”</p>
          <p className="mt-1 text-stone-600">Try one of these:</p>
        </div>
      </div>
      <ul className="mt-4 space-y-3 text-stone-700">
        <li className="flex gap-2">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />
          <span>
            Type the <strong>number written on the old part</strong>, like <code className="rounded bg-stone-100 px-1">6205 2RS</code> or <code className="rounded bg-stone-100 px-1">LC1D09M7</code>
          </span>
        </li>
        <li className="flex gap-2">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />
          <span>
            Or type the <strong>size</strong>, like <code className="rounded bg-stone-100 px-1">25x52x15 bearing</code> or <code className="rounded bg-stone-100 px-1">oil seal 35x52x7</code>
          </span>
        </li>
        <li className="flex gap-2">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />
          <span>
            Or just describe it in your words, Hindi or Marathi is fine: <code className="rounded bg-stone-100 px-1">motor ke liye 25mm bearing</code>
          </span>
        </li>
        <li className="flex gap-2">
          <Camera className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />
          <span>
            Or press <strong>Photo</strong> and take a picture of the part or its box
          </span>
        </li>
      </ul>
      <p className="mt-5 text-sm font-semibold text-stone-500">Examples, tap to try:</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {EXAMPLES.slice(0, 6).map((ex) => (
          <Link key={ex} href={`/search?q=${encodeURIComponent(ex)}`} className="rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-700 hover:border-brand-400">
            {ex}
          </Link>
        ))}
      </div>
    </Card>
  );
}

function UnderstandingCard({ data }: { data: SearchResponse }) {
  const u = data.understanding;
  const specs = Object.entries(u.specs ?? {}).filter(([k]) => SPEC_LABEL[k]);
  const fromPhoto = u.source === "ai-photo";
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-700">
          {fromPhoto ? <Camera className="size-5" aria-hidden /> : <CheckCircle2 className="size-5" aria-hidden />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-stone-600">{fromPhoto ? "From your photo, you need:" : "You are looking for:"}</p>
          <p className="text-xl font-bold text-stone-900">{u.label}</p>
          {specs.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {specs.map(([k, v]) => (
                <Badge key={k} tone="stone" className="text-sm">
                  <span className="font-normal text-stone-500">{SPEC_LABEL[k]}:</span> {String(v)}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>
      {u.category === "BEARING" && (u.equivKey?.endsWith("SEALED") || u.equivKey?.endsWith("SHIELDED")) && (
        <p className="mt-3 flex gap-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">
          <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Good to know: SKF, FAG, NTN and NSK make this same bearing. Any of these brands will fit your machine.</span>
        </p>
      )}
    </Card>
  );
}

function ResultCard({ r, query, qtyNeeded, selected, onHover }: { r: SearchResult; query: string; qtyNeeded: number; selected: boolean; onHover: () => void }) {
  const lv = LEVEL[r.matchLevel];
  const msg = `Namaste ${r.business.contactName.split(" (")[0]}, I found your shop on SpareNear. We urgently need ${r.part.brand} ${r.part.partNumber} (${query}). Is it available now?`;
  const enough = r.qty >= qtyNeeded;
  return (
    <Card className={clsx("p-4 transition", selected && "ring-2 ring-brand-400")}>
      <div onMouseEnter={onHover} onFocus={onHover} className="flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={lv.tone} className="text-sm">
              {lv.label}
            </Badge>
            {r.isSurplus && (
              <Badge tone="violet" className="text-sm">
                Extra stock, often cheaper
              </Badge>
            )}
            {r.condition !== "NEW" && (
              <Badge tone="amber" className="text-sm">
                {CONDITION_LABEL[r.condition]}
              </Badge>
            )}
          </div>
          <p className="mt-2 text-lg font-bold text-stone-900">
            {r.part.brand === "GENERIC" ? "Local brand" : r.part.brand} <span className="font-mono">{r.part.partNumber}</span>
          </p>
          {r.note && r.matchLevel !== "EQUIVALENT" && <p className="mt-1 text-sm text-stone-700">{r.note}</p>}

          <div className="mt-3 space-y-1 text-sm text-stone-700">
            <p className="flex flex-wrap items-center gap-x-1.5 font-semibold text-stone-900">
              {r.business.name}
              {r.business.verified && (
                <span className="inline-flex items-center gap-0.5 text-xs font-medium text-sky-700">
                  <BadgeCheck className="size-4" aria-hidden /> Verified
                </span>
              )}
              <span className="font-normal text-stone-500">· {TYPE_LABEL[r.business.type]}</span>
            </p>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="flex items-center gap-1">
                <MapPin className="size-4 text-stone-400" aria-hidden />
                {r.business.area}, <strong>{r.distanceKm} km</strong>
              </span>
              <span className="flex items-center gap-1">
                <Clock className="size-4 text-stone-400" aria-hidden />
                about {minutes(r.travelMins)} away
              </span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-3 border-t border-stone-100 pt-3 sm:w-48 sm:items-end sm:justify-between sm:border-0 sm:pt-0">
          <div className="sm:text-right">
            <p className={clsx("text-xl font-extrabold sm:text-2xl", enough ? "text-stone-900" : "text-amber-700")}>{r.qty} available</p>
            {!enough && <p className="text-xs font-semibold text-amber-700">Less than you need</p>}
            <p className="mt-1 text-base font-semibold text-stone-800">{r.price ? `${inr(r.price)} each` : "Ask price on call"}</p>
            <p className="text-xs text-stone-500">Stock checked {timeAgo(r.updatedAt)}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <a href={telLink(r.business.phone)} className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-300 px-3 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50">
              <Phone className="size-4" aria-hidden /> Call
            </a>
            <a href={waLink(r.business.phone, msg)} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
              <MessageCircle className="size-4" aria-hidden /> WhatsApp
            </a>
          </div>
        </div>
      </div>
    </Card>
  );
}

function UrgentPanel({ data, qty, radiusKm, startOpen }: { data: SearchResponse; qty: number; radiusKm: number; startOpen: boolean }) {
  const router = useRouter();
  const { current } = useSession();
  const [open, setOpen] = useState(startOpen);
  const [form, setForm] = useState({ qty, urgency: "CRITICAL" as Urgency, cost: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const shops = data.summary.broadcastTotal;

  const send = async () => {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      const req = await api.createRequest({
        requesterId: current.id,
        query: data.understanding.query,
        qtyNeeded: form.qty,
        urgency: form.urgency,
        radiusKm,
        downtimeCostPerHour: Number(form.cost) || 0,
        note: form.note || undefined,
      });
      router.push(`/requests/${req.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, String(e)));
      setBusy(false);
    }
  };

  return (
    <Card className="overflow-hidden border-red-200">
      <div className="flex items-center gap-3 bg-gradient-to-r from-red-600 to-brand-600 p-4 text-white">
        <Siren className="size-7 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold">Need it fast? Ask all shops at once</p>
          <p className="text-sm text-white/90">We will send your request to {shops} shops near you. They reply on this app.</p>
        </div>
        {!open && (
          <Button variant="secondary" onClick={() => setOpen(true)} className="pulse-ring">
            Ask now
          </Button>
        )}
      </div>
      {open && (
        <div className="space-y-4 p-4">
          {!current?.id && <p className="text-sm text-red-700">First choose your company at the top right.</p>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="How many?">
              <input type="number" min={1} className={inputCls} value={form.qty} onChange={(e) => setForm({ ...form, qty: Math.max(1, Number(e.target.value) || 1) })} />
            </Field>
            <Field label="How urgent?">
              <select className={inputCls} value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value as Urgency })}>
                <option value="CRITICAL">Machine stopped, need now</option>
                <option value="HIGH">Need today</option>
                <option value="NORMAL">This week is fine</option>
              </select>
            </Field>
          </div>
          <Field label="Message for shops (optional)">
            <input className={inputCls} placeholder="e.g. for press machine, I can come and collect" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={500} />
          </Field>
          <Field label="Money lost per hour while the machine is stopped, ₹ (optional)" hint="Only you see this. It shows how much waiting costs you.">
            <input type="number" min={0} step={1000} className={inputCls} placeholder="e.g. 25000" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
          </Field>
          {error && <ErrorBox message={error.message} details={error.details} />}
          <Button variant="danger" size="lg" className="w-full" onClick={send} loading={busy} disabled={!current}>
            <Siren className="size-5" aria-hidden /> Send to all nearby shops
          </Button>
        </div>
      )}
    </Card>
  );
}

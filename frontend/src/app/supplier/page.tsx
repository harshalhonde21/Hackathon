"use client";

import clsx from "clsx";
import { Bell, CheckCircle2, Clock, FileSpreadsheet, Inbox, Package, Plus, Recycle, Send, Trash2, Truck } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, Empty, ErrorBox, Field, inputCls, Spinner } from "@/components/ui";
import { api, ApiError, type Condition, type InboxItem, type InventoryItem } from "@/lib/api";
import { CATEGORY_LABEL, CONDITION_LABEL, inr, minutes, progressBadge, timeAgo, TYPE_LABEL } from "@/lib/format";
import { useSession } from "@/lib/session";

export default function SupplierDesk() {
  const { current } = useSession();
  const [tab, setTab] = useState<"inbox" | "stock">("inbox");
  // Keyed by business so switching "acting as" never shows another business's inbox.
  const [loaded, setLoaded] = useState<{ businessId: string; items: InboxItem[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inbox = loaded && loaded.businessId === current?.id ? loaded.items : null;

  const loadInbox = useCallback(() => {
    if (!current) return;
    const businessId = current.id;
    api
      .inbox(businessId)
      .then((items) => setLoaded({ businessId, items }))
      .catch((e: Error) => setError(e.message));
  }, [current]);

  useEffect(() => {
    loadInbox();
    const t = setInterval(loadInbox, 5000);
    return () => clearInterval(t);
  }, [loadInbox]);

  const pending = inbox?.filter((i) => (i.request.status === "OPEN" && !i.myResponse) || (i.myResponse?.status === "ACCEPTED" && !i.request.dispatchedAt)).length ?? 0;

  if (!current) return <Spinner />;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <p className="text-sm text-stone-500">Sell parts</p>
          <h1 className="text-2xl font-bold">{current.name}</h1>
          <p className="text-sm text-stone-600">
            {TYPE_LABEL[current.type]} · {current.area}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Link href="/supplier/import" className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
            <FileSpreadsheet className="size-4" aria-hidden /> Upload my stock list
          </Link>
        </div>
      </div>

      <div className="mt-6 flex gap-1 border-b border-stone-200" role="tablist">
        {[
          { id: "inbox" as const, label: "People asking for parts", icon: Inbox, count: pending },
          { id: "stock" as const, label: "My stock", icon: Package, count: 0 },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={clsx("-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold", tab === t.id ? "border-brand-600 text-brand-800" : "border-transparent text-stone-500 hover:text-stone-800")}
          >
            <t.icon className="size-4" aria-hidden />
            {t.label}
            {t.count > 0 && <span className="rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">{t.count}</span>}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {error && <ErrorBox message={error} />}
        {tab === "inbox" ? <InboxList items={inbox} onChanged={loadInbox} /> : <StockManager key={current.id} businessId={current.id} />}
      </div>
    </div>
  );
}

/* --------------------------------- Inbox --------------------------------- */

function InboxList({ items, onChanged }: { items: InboxItem[] | null; onChanged: () => void }) {
  if (!items) return <Spinner />;
  if (items.length === 0)
    return (
      <Empty icon={<Bell className="size-10" />} title="Nobody is asking for parts right now">
        When a factory near you needs a part, it will show up here. Keep your stock list updated so people can find you.
      </Empty>
    );
  // Chosen by the factory but the part has not reached them yet: most urgent.
  const toSend = items.filter((i) => i.myResponse?.status === "ACCEPTED" && !i.request.receivedAt);
  const open = items.filter((i) => i.request.status === "OPEN");
  const closed = items.filter((i) => i.request.status !== "OPEN" && !toSend.includes(i));
  return (
    <div className="space-y-3">
      {toSend.length > 0 && <h3 className="text-sm font-semibold uppercase tracking-wide text-emerald-700">They chose you. Send the part</h3>}
      {toSend.map((i) => (
        <InboxCard key={i.requestId} item={i} onChanged={onChanged} />
      ))}
      {toSend.length > 0 && open.length > 0 && <h3 className="pt-4 text-sm font-semibold uppercase tracking-wide text-stone-500">People asking for parts</h3>}
      {open.map((i) => (
        <InboxCard key={i.requestId} item={i} onChanged={onChanged} />
      ))}
      {closed.length > 0 && <h3 className="pt-4 text-sm font-semibold uppercase tracking-wide text-stone-500">Finished (last 7 days)</h3>}
      {closed.map((i) => (
        <InboxCard key={i.requestId} item={i} onChanged={onChanged} />
      ))}
    </div>
  );
}

function InboxCard({ item, onChanged }: { item: InboxItem; onChanged: () => void }) {
  const { current } = useSession();
  const r = item.request;
  const stock = item.matchingStock[0];
  const defaultEta = Math.round(((item.distanceKm * 1.3) / 28) * 60) + 20;
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    qty: Math.min(r.qtyNeeded, stock?.qty ?? r.qtyNeeded) || 1,
    price: stock?.price ? String(stock.price) : "",
    eta: String(item.myResponse?.etaMinutes ?? defaultEta),
    condition: (stock?.condition ?? "NEW") as Condition,
    partOffered: stock ? `${stock.part.brand} ${stock.part.partNumber}` : "",
    note: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const isOpen = r.status === "OPEN";
  const accepted = item.myResponse?.status === "ACCEPTED";
  const mustSend = accepted && !r.receivedAt;

  const markSent = async () => {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      await api.markSent(r.id, current.id);
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, String(e)));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      await api.respond(r.id, {
        supplierId: current.id,
        qty: form.qty,
        price: form.price ? Number(form.price) : null,
        etaMinutes: Math.max(1, Number(form.eta) || defaultEta),
        condition: form.condition,
        partOffered: form.partOffered || undefined,
        note: form.note || undefined,
      });
      setOpen(false);
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, String(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className={clsx("p-4", isOpen && !item.myResponse && "border-red-200", mustSend && "border-emerald-300 ring-2 ring-emerald-200", !isOpen && !mustSend && "opacity-75")}>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {item.isNew && isOpen && <Badge tone="red">New</Badge>}
            <Badge tone={progressBadge(r).tone}>{progressBadge(r).label}</Badge>
            {r.urgency === "CRITICAL" && isOpen && <Badge tone="red">Machine stopped, urgent</Badge>}
            {item.hasListedStock && <Badge tone="green">You have this in stock</Badge>}
            <span className="text-xs text-stone-500">{timeAgo(r.createdAt)}</span>
          </div>
          <p className="mt-1.5 text-lg font-bold">
            {r.partLabel} <span className="text-stone-500">· needs {r.qtyNeeded}</span>
          </p>
          <p className="text-sm text-stone-600">
            {r.requester.name}, {r.requester.area} · {item.distanceKm} km from you · they typed “{r.rawQuery}”
          </p>
          {r.note && <p className="mt-1 text-sm text-stone-700">Their message: {r.note}</p>}
          {item.matchingStock.length > 0 && (
            <p className="mt-2 text-sm text-emerald-800">
              You have:{" "}
              {item.matchingStock
                .map((s) => {
                  const fitCheck = r.parsed?.equivKey && s.part.equivKey !== r.parsed.equivKey ? ", check fit" : "";
                  return `${s.part.brand} ${s.part.partNumber} (${s.qty}${s.condition !== "NEW" ? `, ${CONDITION_LABEL[s.condition].toLowerCase()}` : ""}${fitCheck})`;
                })
                .join(", ")}
            </p>
          )}
          {item.myResponse && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-stone-700">
              <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
              You replied: {item.myResponse.qty} pieces{item.myResponse.price ? ` at ${inr(item.myResponse.price)} each` : ""}, can reach in {minutes(item.myResponse.etaMinutes)}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-start gap-2">
          <span className="text-right text-xs text-stone-500">
            {r._count.responses} shop{r._count.responses === 1 ? "" : "s"} replied
          </span>
          {mustSend && !r.dispatchedAt && (
            <Button size="sm" variant="success" loading={busy} onClick={markSent}>
              <Truck className="size-4" aria-hidden /> I have sent the part
            </Button>
          )}
          {mustSend && r.dispatchedAt && (
            <span className="rounded-lg bg-sky-50 px-3 py-1.5 text-sm font-semibold text-sky-800">Sent. Waiting for them to confirm</span>
          )}
          {isOpen && !open && (
            <Button size="sm" variant={item.myResponse ? "secondary" : "primary"} onClick={() => setOpen(true)}>
              <Send className="size-4" aria-hidden /> {item.myResponse ? "Change my reply" : "I have it"}
            </Button>
          )}
        </div>
      </div>

      {open && (
        <div className="mt-4 grid gap-3 border-t border-stone-100 pt-4 sm:grid-cols-3">
          <Field label="Which part will you give?">
            <input className={inputCls} value={form.partOffered} onChange={(e) => setForm({ ...form, partOffered: e.target.value })} placeholder="e.g. FAG 6205-2RSR" />
          </Field>
          <Field label="How many?">
            <input type="number" min={1} className={inputCls} value={form.qty} onChange={(e) => setForm({ ...form, qty: Math.max(1, Number(e.target.value) || 1) })} />
          </Field>
          <Field label="Price for one piece, ₹ (optional)">
            <input type="number" min={0} className={inputCls} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="e.g. 350" />
          </Field>
          <Field label="How soon can it reach them? (minutes)" hint={`Just the road trip takes about ${minutes(Math.round(((item.distanceKm * 1.3) / 28) * 60))}`}>
            <input type="number" min={1} className={inputCls} value={form.eta} onChange={(e) => setForm({ ...form, eta: e.target.value })} />
          </Field>
          <Field label="New or old?">
            <select className={inputCls} value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value as Condition })}>
              <option value="NEW">New</option>
              <option value="USED">Old (used)</option>
              <option value="REFURBISHED">Repaired</option>
            </select>
          </Field>
          <Field label="Message (optional)">
            <input className={inputCls} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. can send by bike now" maxLength={500} />
          </Field>
          {error && (
            <div className="sm:col-span-3">
              <ErrorBox message={error.message} details={error.details} />
            </div>
          )}
          <div className="flex justify-end gap-2 sm:col-span-3">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} loading={busy}>
              <Send className="size-4" aria-hidden /> Send my reply
            </Button>
          </div>
        </div>
      )}
      {error && !open && (
        <div className="mt-3">
          <ErrorBox message={error.message} details={error.details} />
        </div>
      )}
    </Card>
  );
}

/* ------------------------------ Stock manager ---------------------------- */

function StockManager({ businessId }: { businessId: string }) {
  const [items, setItems] = useState<InventoryItem[] | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => api.inventory(businessId).then(setItems).catch((e: Error) => setError(e.message)), [businessId]);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    if (!items) return [];
    return f ? items.filter((i) => `${i.part.brand} ${i.part.partNumber} ${i.part.name}`.toLowerCase().includes(f)) : items;
  }, [items, filter]);

  const patch = async (id: string, data: Partial<Pick<InventoryItem, "qty" | "price" | "isSurplus">>) => {
    try {
      const updated = await api.updateItem(id, data);
      setItems((xs) => xs?.map((x) => (x.id === id ? updated : x)) ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Remove this part from your stock list?")) return;
    await api.deleteItem(id).catch((e: Error) => setError(e.message));
    setItems((xs) => xs?.filter((x) => x.id !== id) ?? null);
  };

  const totalUnits = items?.reduce((s, i) => s + i.qty, 0) ?? 0;
  const surplus = items?.filter((i) => i.isSurplus) ?? [];

  return (
    <div className="space-y-5">
      <AddItem businessId={businessId} onAdded={load} />
      {error && <ErrorBox message={error} />}
      {!items ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Empty icon={<Package className="size-10" />} title="Your stock list is empty">
          Add parts above one by one, or <Link href="/supplier/import" className="font-semibold text-brand-700 underline">upload your stock list</Link> in one go.
        </Empty>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-stone-100 p-3">
            <p className="text-sm text-stone-600">
              <strong className="text-stone-900">{items.length}</strong> parts · <strong className="text-stone-900">{totalUnits}</strong> pieces in total ·{" "}
              <strong className="text-violet-800">{surplus.length}</strong> marked as extra stock
            </p>
            <input className={clsx(inputCls, "ml-auto max-w-60")} placeholder="Find in my stock…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Find in my stock" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-3 py-2">Part</th>
                  <th className="px-3 py-2">New / old</th>
                  <th className="px-3 py-2">How many</th>
                  <th className="px-3 py-2">Price ₹</th>
                  <th className="px-3 py-2" title="Parts you don't need and want to sell">Extra stock?</th>
                  <th className="px-3 py-2">Last changed</th>
                  <th className="px-3 py-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {shown.map((i) => (
                  <tr key={i.id} className={clsx(i.qty === 0 && "text-stone-400")}>
                    <td className="px-3 py-2">
                      <p className="font-semibold">
                        {i.part.brand} <span className="font-mono">{i.part.partNumber}</span>
                      </p>
                      <p className="text-xs text-stone-500">
                        {i.part.name} · {CATEGORY_LABEL[i.part.category]}
                        {i.binLocation && <> · rack {i.binLocation}</>}
                      </p>
                    </td>
                    <td className="px-3 py-2">{CONDITION_LABEL[i.condition]}</td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        defaultValue={i.qty}
                        aria-label={`Quantity of ${i.part.partNumber}`}
                        className={clsx(inputCls, "w-20 py-1")}
                        onBlur={(e) => Number(e.target.value) !== i.qty && patch(i.id, { qty: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        defaultValue={i.price ?? ""}
                        aria-label={`Price of ${i.part.partNumber}`}
                        className={clsx(inputCls, "w-24 py-1")}
                        onBlur={(e) => {
                          const v = e.target.value === "" ? null : Number(e.target.value);
                          if (v !== i.price) patch(i.id, { price: v });
                        }}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <button
                        onClick={() => patch(i.id, { isSurplus: !i.isSurplus })}
                        className={clsx("inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold", i.isSurplus ? "bg-violet-100 text-violet-800" : "bg-stone-100 text-stone-500")}
                        aria-pressed={i.isSurplus}
                      >
                        <Recycle className="size-3" aria-hidden /> {i.isSurplus ? "Yes, selling" : "No"}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-stone-500">
                      <Clock className="mr-1 inline size-3" aria-hidden />
                      {timeAgo(i.updatedAt)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button onClick={() => remove(i.id)} className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600" aria-label={`Remove ${i.part.partNumber}`}>
                        <Trash2 className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

function AddItem({ businessId, onAdded }: { businessId: string; onAdded: () => void }) {
  const [form, setForm] = useState({ text: "", qty: "1", price: "", condition: "NEW" as Condition, isSurplus: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.text.trim()) return;
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      await api.addItem({ businessId, text: form.text, qty: Math.max(0, Number(form.qty) || 0), price: form.price ? Number(form.price) : null, condition: form.condition, isSurplus: form.isSurplus });
      setOk(`Saved “${form.text}” to your stock.`);
      setForm({ text: "", qty: "1", price: "", condition: "NEW", isSurplus: false });
      onAdded();
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, String(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-4">
      <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-[minmax(0,2fr)_90px_110px_150px_auto_auto]">
        <Field label="Add a part to your stock" hint="Type it the way you would say it: “SKF 6205-2RS1”, “A42 belt”, “M18 PNP sensor”">
          <input className={inputCls} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="Part number, size or name" maxLength={200} />
        </Field>
        <Field label="How many">
          <input type="number" min={0} className={inputCls} value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
        </Field>
        <Field label="Price (₹)">
          <input type="number" min={0} className={inputCls} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="optional" />
        </Field>
        <Field label="New or old">
          <select className={inputCls} value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value as Condition })}>
            <option value="NEW">New</option>
            <option value="USED">Old (used)</option>
            <option value="REFURBISHED">Repaired</option>
          </select>
        </Field>
        <label className="flex items-center gap-2 pb-2.5 text-sm">
          <input type="checkbox" checked={form.isSurplus} onChange={(e) => setForm({ ...form, isSurplus: e.target.checked })} className="size-4 accent-violet-600" />
          Extra stock
        </label>
        <Button type="submit" loading={busy}>
          <Plus className="size-4" aria-hidden /> Save
        </Button>
      </form>
      {error && <div className="mt-3"><ErrorBox message={error.message} details={error.details} /></div>}
      {ok && <p className="mt-2 text-sm text-emerald-700">{ok}</p>}
    </Card>
  );
}

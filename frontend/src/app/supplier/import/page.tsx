"use client";

import clsx from "clsx";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, ImageIcon, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Card, ErrorBox, Spinner } from "@/components/ui";
import { api, ApiError, type Condition, type PreviewRow } from "@/lib/api";
import { CATEGORY_LABEL } from "@/lib/format";
import { useSession } from "@/lib/session";

type Row = PreviewRow & { include: boolean; qtyText: string; priceText: string };

type Draft = { fileName: string | null; rows: Row[] };

// The checked-but-not-saved list is kept in this browser tab, so a reload does not lose it.
const draftKey = (businessId: string) => `sparenear-import-draft-${businessId}`;

function readDraft(businessId: string): Draft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(draftKey(businessId)) ?? "null") as Draft | null;
    return d && Array.isArray(d.rows) && d.rows.length ? d : null;
  } catch {
    return null;
  }
}

export default function ImportPage() {
  const { current, error } = useSession();
  if (error) return <div className="mx-auto max-w-6xl px-4 py-6"><ErrorBox message={error} /></div>;
  // Rendered only in the browser with a known business, so the saved draft can be read on first render.
  if (!current) return <Spinner />;
  return <ImportBody key={current.id} businessId={current.id} />;
}

function ImportBody({ businessId }: { businessId: string }) {
  const { current, aiEnabled } = useSession();
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft] = useState(() => readDraft(businessId));
  const [restored, setRestored] = useState(!!draft);
  const [fileName, setFileName] = useState<string | null>(draft?.fileName ?? null);
  const [rows, setRows] = useState<Row[] | null>(draft?.rows ?? null);
  const [busy, setBusy] = useState<"preview" | "commit" | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState<{ created: number; updated: number; skipped: string[] } | null>(null);
  const [drag, setDrag] = useState(false);

  // Remember the unsaved list; forget it once saved or cleared.
  useEffect(() => {
    if (rows) sessionStorage.setItem(draftKey(businessId), JSON.stringify({ fileName, rows } satisfies Draft));
    else sessionStorage.removeItem(draftKey(businessId));
  }, [businessId, fileName, rows]);

  // Warn before leaving the page with parts that are not saved yet.
  useEffect(() => {
    if (!rows) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [rows]);

  const preview = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setBusy("preview");
    setError(null);
    setDone(null);
    setRows(null);
    setRestored(false);
    try {
      const res = await api.importPreview(file);
      setRows(
        res.rows.map((r) => ({
          ...r,
          include: !!(r.equivKey || r.fields.partNumber) && r.qty !== null,
          qtyText: r.qty === null ? "" : String(r.qty),
          priceText: r.price === null ? "" : String(r.price),
        })),
      );
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, String(e)));
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs?.map((r, j) => (j === i ? { ...r, ...patch } : r)) ?? null);

  const selected = rows?.filter((r) => r.include) ?? [];
  const invalid = selected.filter((r) => r.qtyText === "" || Number.isNaN(Number(r.qtyText)));

  const commit = async () => {
    if (!current || !rows) return;
    setBusy("commit");
    setError(null);
    try {
      const res = await api.importCommit(
        current.id,
        selected.map((r) => ({
          fields: r.fields,
          qty: Math.max(0, Math.round(Number(r.qtyText))),
          price: r.priceText === "" ? null : Number(r.priceText),
          condition: r.condition,
          isSurplus: r.isSurplus,
          binLocation: r.binLocation,
        })),
      );
      setDone(res);
      setRows(null);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, String(e)));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <Link href="/supplier" className="text-sm text-stone-500 hover:text-stone-800">
        ← Back
      </Link>
      <h1 className="mt-2 text-2xl font-bold">Upload your stock list</h1>
      <p className="mt-1 text-stone-600">
        Use the Excel file you already have, or simply take a photo of your stock book. We read it for you. You check everything before it is saved.
        {current && <> Saving to <strong>{current.name}</strong>.</>}
      </p>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          preview(e.dataTransfer.files?.[0]);
        }}
        className={clsx("mt-6 rounded-2xl border-2 border-dashed p-8 text-center transition", drag ? "border-brand-500 bg-brand-50" : "border-stone-300 bg-white")}
      >
        <input ref={fileRef} type="file" className="hidden" accept=".xlsx,.xls,.csv,.ods,.tsv,.txt,image/*" onChange={(e) => preview(e.target.files?.[0])} />
        <div className="flex justify-center gap-3 text-stone-400">
          <FileSpreadsheet className="size-9" aria-hidden />
          <ImageIcon className="size-9" aria-hidden />
        </div>
        <p className="mt-3 font-semibold">Drag your file here, or</p>
        <Button size="lg" className="mt-3" onClick={() => fileRef.current?.click()} loading={busy === "preview"}>
          <Upload className="size-5" aria-hidden /> {busy === "preview" ? "Reading your list, please wait…" : aiEnabled ? "Choose Excel file or photo" : "Choose Excel file"}
        </Button>
        <p className="mt-3 text-sm text-stone-500">
          Don&apos;t have one?{" "}
          <a href="/samples/messy-stock-sheet.csv" download className="font-semibold text-brand-700 underline">
            Download an example list
          </a>{" "}
          or{" "}
          <a href="/samples/stock-register-photo.jpg" download className="font-semibold text-brand-700 underline">
            an example photo of a stock book
          </a>{" "}
          to try.
        </p>
      </div>

      {error && (
        <div className="mt-4">
          <ErrorBox message={error.message} details={error.details} />
        </div>
      )}

      {done && (
        <Card className="mt-6 border-emerald-300 p-5">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="size-8 text-emerald-600" aria-hidden />
            <div>
              <p className="font-bold">Saved! Your parts can now be found</p>
              <p className="text-sm text-stone-600">
                {done.created} new part{done.created === 1 ? "" : "s"} added, {done.updated} updated
                {done.skipped.length > 0 && `, ${done.skipped.length} skipped because we could not understand them`}. Factories nearby can now find them.
              </p>
            </div>
            <Link href="/supplier" className="ml-auto text-sm font-semibold text-brand-700 underline">
              View my stock
            </Link>
          </div>
        </Card>
      )}

      {rows && (
        <div className="mt-6">
          <div className="mb-4 flex flex-col gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center">
            <AlertTriangle className="size-6 shrink-0 text-amber-600" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-stone-900">Not saved yet</p>
              <p className="text-sm text-stone-700">
                {restored ? "We kept the list you uploaded before. " : ""}Check the parts below, then press <strong>Save</strong>. Until then, nobody can see them.
              </p>
            </div>
            <Button onClick={commit} loading={busy === "commit"} disabled={selected.length === 0 || invalid.length > 0 || !current}>
              Save {selected.length} part{selected.length === 1 ? "" : "s"} to my stock
            </Button>
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-bold">We found {rows.length} parts in {fileName}. Please check them.</h2>
            <span className="text-sm text-stone-500">Change any number that is wrong. Untick a line to leave it out.</span>
          </div>
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-3 py-2">Save?</th>
                  <th className="px-3 py-2">Your line</th>
                  <th className="px-3 py-2">We understood</th>
                  <th className="px-3 py-2">How many</th>
                  <th className="px-3 py-2">Price ₹</th>
                  <th className="px-3 py-2">New / old</th>
                  <th className="px-3 py-2">Extra stock?</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rows.map((r, i) => (
                  <tr key={`${r.sourceRow}-${i}`} className={clsx(!r.include && "bg-stone-50 text-stone-400")}>
                    <td className="px-3 py-2">
                      <input type="checkbox" className="size-4 accent-brand-600" checked={r.include} onChange={(e) => update(i, { include: e.target.checked })} aria-label={`Include row ${r.sourceRow}`} />
                    </td>
                    <td className="max-w-56 px-3 py-2 text-xs text-stone-500">
                      <span className="mr-1 font-mono text-stone-400">#{r.sourceRow}</span>
                      {r.raw}
                    </td>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-stone-900">
                        {!r.fields.brand || r.fields.brand === "GENERIC" ? "Local brand" : r.fields.brand} {r.fields.partNumber && <span className="font-mono">{String(r.fields.partNumber)}</span>}
                      </p>
                      <p className="text-xs text-stone-600">
                        {r.label} · {CATEGORY_LABEL[r.fields.category] ?? r.fields.category}
                      </p>
                      {r.issue && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-700">
                          <AlertTriangle className="size-3" aria-hidden /> {r.issue}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <input className={clsx("w-20 rounded border px-2 py-1", r.include && r.qtyText === "" ? "border-red-400" : "border-stone-300")} value={r.qtyText} onChange={(e) => update(i, { qtyText: e.target.value })} inputMode="numeric" aria-label={`Quantity row ${r.sourceRow}`} />
                    </td>
                    <td className="px-3 py-2">
                      <input className="w-24 rounded border border-stone-300 px-2 py-1" value={r.priceText} onChange={(e) => update(i, { priceText: e.target.value })} inputMode="decimal" aria-label={`Price row ${r.sourceRow}`} />
                    </td>
                    <td className="px-3 py-2">
                      <select className="rounded border border-stone-300 px-1 py-1" value={r.condition} onChange={(e) => update(i, { condition: e.target.value as Condition })} aria-label={`Condition row ${r.sourceRow}`}>
                        <option value="NEW">New</option>
                        <option value="USED">Old</option>
                        <option value="REFURBISHED">Repaired</option>
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input type="checkbox" className="size-4 accent-violet-600" checked={r.isSurplus} onChange={(e) => update(i, { isSurplus: e.target.checked })} aria-label={`Surplus row ${r.sourceRow}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
            {invalid.length > 0 && <p className="text-sm text-red-700">Please fill in “How many” for {invalid.length} line{invalid.length === 1 ? "" : "s"} (red boxes).</p>}
            <Button variant="ghost" onClick={() => confirm("Remove this list without saving?") && setRows(null)}>
              Remove this list
            </Button>
            <Button size="lg" onClick={commit} loading={busy === "commit"} disabled={selected.length === 0 || invalid.length > 0 || !current}>
              Save {selected.length} part{selected.length === 1 ? "" : "s"} to my stock
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

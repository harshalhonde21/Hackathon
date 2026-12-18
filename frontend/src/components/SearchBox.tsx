"use client";

import clsx from "clsx";
import { Camera, Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/session";

export const EXAMPLES = ["bearing 6205 2rs", "SKF 6205-2RS1", "M18 PNP proximity sensor", "A42 belt", "oil seal 35x52x7", "LC1D09M7", "25x52x15 sealed bearing", "6205 ka bearing chahiye"];

export function SearchBox({ initial = "", size = "lg", autoFocus }: { initial?: string; size?: "lg" | "md"; autoFocus?: boolean }) {
  const router = useRouter();
  const { current, aiEnabled } = useSession();
  const [q, setQ] = useState(initial);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = (text: string) => {
    const t = text.trim();
    if (!t) return;
    router.push(`/search?q=${encodeURIComponent(t)}`);
  };

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setPhotoBusy(true);
    try {
      // The server identifies the part and remembers it, so the search page
      // can look it up again by the description.
      const res = await api.searchPhoto(file, { businessId: current?.id });
      router.push(`/search?q=${encodeURIComponent(res.understanding.query)}&via=photo`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "We could not read the photo. Please try again or type the part.");
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const big = size === "lg";
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(q);
        }}
        className={clsx("flex items-stretch gap-2 rounded-2xl border border-stone-300 bg-white p-2 shadow-sm focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100", big && "p-2.5")}
        role="search"
      >
        <Search className={clsx("ml-2 shrink-0 self-center text-stone-400", big ? "size-6" : "size-5")} aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus={autoFocus}
          aria-label="Part you need"
          placeholder="Part number, size or name"
          className={clsx("min-w-0 flex-1 bg-transparent px-1 text-stone-900 placeholder:text-stone-400 focus:outline-none", big ? "text-lg" : "text-base")}
        />
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={photoBusy || !aiEnabled}
          title={aiEnabled ? "Take a photo of the part or its box" : "Photo search is not available right now"}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-stone-200 px-3 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          {photoBusy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Camera className="size-5" aria-hidden />}
          <span className="hidden sm:inline">{photoBusy ? "Reading photo…" : "Photo"}</span>
        </button>
        <button type="submit" className={clsx("shrink-0 rounded-xl bg-brand-600 font-semibold text-white hover:bg-brand-700", big ? "px-6 text-base" : "px-4 text-sm")}>
          Search
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}

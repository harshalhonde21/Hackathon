"use client";

import { CheckCircle2, LocateFixed } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, Card, ErrorBox, Field, inputCls } from "@/components/ui";
import { api, ApiError, type Business, type BusinessType } from "@/lib/api";
import { useSession } from "@/lib/session";

// Approximate centres of the industrial areas the pilot covers.
const AREAS: Record<string, [number, number]> = {
  "MIDC Hingna": [21.0935, 78.9705],
  "Butibori MIDC": [20.95, 78.955],
  "MIHAN SEZ": [21.043, 79.04],
  "Kalmeshwar MIDC": [21.229, 78.918],
  Wadi: [21.156, 78.998],
  "Hingna Road": [21.115, 79.03],
  Gandhibagh: [21.153, 79.1105],
  Itwari: [21.1565, 79.1145],
  "Central Avenue": [21.1495, 79.1],
  "Kamptee Road": [21.181, 79.089],
};

export default function JoinPage() {
  const { refreshBusinesses, setCurrentId } = useSession();
  const [form, setForm] = useState({ name: "", type: "DEALER" as BusinessType, area: "MIDC Hingna", address: "", phone: "+91 ", contactName: "" });
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [created, setCreated] = useState<Business | null>(null);

  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (p) => setCoords([p.coords.latitude, p.coords.longitude]),
      () => setError(new ApiError(0, "We could not get your location. That's OK, we will use your area.")),
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const [lat, lng] = coords ?? AREAS[form.area];
    try {
      const b = await api.createBusiness({ ...form, lat, lng });
      await refreshBusinesses();
      setCurrentId(b.id);
      setCreated(b);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, String(err)));
    } finally {
      setBusy(false);
    }
  };

  if (created)
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <Card className="p-6 text-center">
          <CheckCircle2 className="mx-auto size-12 text-emerald-600" aria-hidden />
          <h1 className="mt-3 text-xl font-bold">{created.name} has joined SpareNear</h1>
          <p className="mt-2 text-sm text-stone-600">Welcome! Next, add the parts you have so nearby factories can find you.</p>
          <div className="mt-5 flex justify-center gap-3">
            <Link href="/supplier/import" className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
              Upload my stock list
            </Link>
            <Link href="/supplier" className="rounded-lg border border-stone-300 px-4 py-2.5 text-sm font-semibold hover:bg-stone-50">
              Add parts one by one
            </Link>
          </div>
        </Card>
      </div>
    );

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-2xl font-bold">Join the network</h1>
      <p className="mt-1 text-stone-600">For factories, parts shops and repair shops around Nagpur. It is free and takes one minute.</p>
      <Card className="mt-6 p-5">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Your company or shop name">
            <input required minLength={2} className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="We are a">
            <select className={inputCls} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as BusinessType })}>
              <option value="DEALER">Parts shop / trader</option>
              <option value="REPAIR_SHOP">Repair or rewinding shop</option>
              <option value="FACTORY">Factory</option>
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Area">
              <select className={inputCls} value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })}>
                {Object.keys(AREAS).map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Field>
            <Field label="Your exact location (optional)" hint={coords ? "Got it, we will use your location" : "Helps show the right distance to buyers"}>
              <Button type="button" variant="secondary" className="w-full" onClick={locate}>
                <LocateFixed className="size-4" aria-hidden /> Use my location
              </Button>
            </Field>
          </div>
          <Field label="Address">
            <input required minLength={2} className={inputCls} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Plot or shop number, road name" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your name">
              <input required minLength={2} className={inputCls} value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
            </Field>
            <Field label="Mobile number (WhatsApp)">
              <input required className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} inputMode="tel" />
            </Field>
          </div>
          {error && <ErrorBox message={error.message} details={error.details} />}
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Join for free
          </Button>
        </form>
      </Card>
    </div>
  );
}

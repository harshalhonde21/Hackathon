"use client";

import { Info, Table2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LazyMap, type MapPoint } from "@/components/LazyMap";
import { Badge, Card, ErrorBox, Spinner } from "@/components/ui";
import { api, type Stats } from "@/lib/api";
import { CATEGORY_LABEL, inrShort, minutes, progressBadge, timeAgo, TYPE_LABEL } from "@/lib/format";

const SERIES_1 = "#257de0";
const SERIES_2 = "#f47230";
const AXIS = "#78716c";
const GRID = "#e7e5e4";

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);

  useEffect(() => {
    const load = () => api.stats().then(setStats).catch((e: Error) => setError(e.message));
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, []);

  const points = useMemo<MapPoint[]>(
    () =>
      stats?.map.map((b) => ({
        id: b.id,
        lat: b.lat,
        lng: b.lng,
        title: b.name,
        subtitle: `${TYPE_LABEL[b.type]} · ${b.area}${b.verified ? " · verified" : ""}`,
        kind: b.type === "FACTORY" ? "factory" : b.type === "DEALER" ? "dealer" : "repair",
      })) ?? [],
    [stats],
  );

  if (error) return <div className="mx-auto max-w-3xl px-4 py-8"><ErrorBox message={error} /></div>;
  if (!stats) return <Spinner />;

  const timeline = stats.timeline.map((d) => ({ ...d, day: new Date(d.date + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }) }));
  const categories = stats.byCategory.map((c) => ({ name: CATEGORY_LABEL[c.category] ?? c.category, count: c.count }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="text-2xl font-bold">Savings for factories in the area</h1>
      <p className="text-sm text-stone-600">Updates by itself every 15 seconds.</p>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)]">
        <div className="flex flex-col justify-between rounded-xl bg-stone-900 p-6 text-white shadow-sm">
          <div>
            <p className="text-sm font-medium text-stone-300">Money saved by getting parts faster</p>
            <p className="mt-2 text-5xl font-extrabold tracking-tight">{inrShort(stats.impact.rupeesSaved)}</p>
            <p className="mt-2 text-stone-300">
              <strong className="text-white">{stats.impact.downtimeHoursSaved.toLocaleString("en-IN")} hours</strong> less time with machines stopped
            </p>
          </div>
          <p className="mt-6 flex gap-2 text-xs text-stone-400">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            How we count: without SpareNear, an urgent part usually takes about {stats.baselineHours} hours to come from outside Nagpur. We take the hours saved on each request and multiply by the money that factory loses per hour. Includes demo data.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          <Kpi label="Usual time until the part is in hand" value={stats.requests.medianHoursToPart !== null ? `${stats.requests.medianHoursToPart.toFixed(1)} hours` : "—"} sub={`from asking to receiving · earlier about ${stats.baselineHours} hours`} />
          <Kpi label="Usual time to first reply" value={stats.requests.medianMinsToFirstOffer !== null ? minutes(Math.round(stats.requests.medianMinsToFirstOffer)) : "—"} sub="after asking nearby shops" />
          <Kpi label="Requests where the part was found" value={`${Math.round(stats.requests.fulfilmentRate * 100)}%`} sub={`${stats.requests.fulfilled} found · ${stats.requests.open} still waiting`} />
          <Kpi label="Shops and factories joined" value={String(stats.network.businesses)} sub={`${stats.network.factories} factories · ${stats.network.dealers} parts shops · ${stats.network.repairShops} repair shops`} />
          <Kpi label="Spare parts you can find" value={stats.network.stockUnits.toLocaleString("en-IN")} sub={`${stats.network.parts} different parts`} />
          <Kpi label="Extra unused parts now for sale" value={inrShort(stats.network.surplusValue)} sub={`${stats.network.surplusUnits} pieces that were lying idle`} />
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="min-w-0 overflow-hidden p-5">
          <div className="flex items-center gap-2">
            <h2 className="font-bold">Requests in the last 14 days</h2>
            <button onClick={() => setShowTable((s) => !s)} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100" aria-pressed={showTable}>
              <Table2 className="size-3.5" aria-hidden /> {showTable ? "Show chart" : "Show table"}
            </button>
          </div>
          {showTable ? (
            <div className="mt-3 max-h-72 overflow-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-stone-500">
                  <tr>
                    <th className="py-1">Day</th>
                    <th className="py-1 text-right">Asked</th>
                    <th className="py-1 text-right">Part found</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {timeline.map((d) => (
                    <tr key={d.date}>
                      <td className="py-1">{d.day}</td>
                      <td className="py-1 text-right tabular-nums">{d.raised}</td>
                      <td className="py-1 text-right tabular-nums">{d.fulfilled}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-3 h-72 w-full min-w-0">
              <ResponsiveContainer width="99%" height="100%">
                <BarChart data={timeline} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: AXIS }} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: AXIS }} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: "rgb(0 0 0 / 0.04)" }} contentStyle={{ borderRadius: 8, borderColor: GRID, fontSize: 12 }} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "#44403c" }} />
                  <Bar dataKey="raised" name="Asked" fill={SERIES_1} radius={[4, 4, 0, 0]} maxBarSize={14} />
                  <Bar dataKey="fulfilled" name="Part found" fill={SERIES_2} radius={[4, 4, 0, 0]} maxBarSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="min-w-0 overflow-hidden p-5">
          <h2 className="font-bold">Parts most asked for</h2>
          <p className="text-xs text-stone-500">Number of requests by type of part</p>
          <div className="mt-3" style={{ height: Math.max(160, categories.length * 36) }}>
            <ResponsiveContainer width="99%" height="100%">
              <BarChart data={categories} layout="vertical" margin={{ top: 0, right: 28, left: 0, bottom: 0 }}>
                <XAxis type="number" hide allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12, fill: "#44403c" }} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: "rgb(0 0 0 / 0.04)" }} contentStyle={{ borderRadius: 8, borderColor: GRID, fontSize: 12 }} formatter={(v) => [v, "Requests"]} />
                <Bar dataKey="count" fill={SERIES_1} radius={[0, 4, 4, 0]} maxBarSize={16}>
                  <LabelList dataKey="count" position="right" fontSize={12} fill="#44403c" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <h2 className="font-bold">Shops that help the most</h2>
          <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[22rem] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="py-1.5">Shop</th>
                <th className="py-1.5 pl-3 text-right">Replied</th>
                <th className="py-1.5 pl-3 text-right">Chosen</th>
                <th className="py-1.5 pl-3 text-right">Usual delivery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {stats.topSuppliers.map((s) => (
                <tr key={s.id}>
                  <td className="py-2">
                    <p className="font-semibold">{s.name}</p>
                    <p className="text-xs text-stone-500">
                      {TYPE_LABEL[s.type]} · {s.area}
                    </p>
                  </td>
                  <td className="py-2 text-right tabular-nums">{s.offers}</td>
                  <td className="py-2 text-right tabular-nums">{s.accepted}</td>
                  <td className="py-2 text-right tabular-nums">{minutes(s.avgEtaMins)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="font-bold">Latest requests</h2>
          <ul className="mt-3 divide-y divide-stone-100">
            {stats.recent.map((r) => (
              <li key={r.id}>
                <Link href={`/requests/${r.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm hover:bg-stone-50">
                  <Badge tone={progressBadge(r).tone}>{progressBadge(r).label}</Badge>
                  <span className="min-w-0 flex-1 basis-40 truncate font-medium">{r.partLabel}</span>
                  <span className="text-xs text-stone-500">
                    {r.offers} repl{r.offers === 1 ? "y" : "ies"} · {timeAgo(r.createdAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-6 overflow-hidden p-2">
        <div className="flex flex-wrap items-center gap-4 px-3 py-2">
          <h2 className="font-bold">Who has joined</h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-stone-600"><span className="size-2.5 rounded-full bg-[#57534e]" /> Factory</span>
          <span className="inline-flex items-center gap-1.5 text-xs text-stone-600"><span className="size-2.5 rounded-full bg-[#ea580c]" /> Parts shop</span>
          <span className="inline-flex items-center gap-1.5 text-xs text-stone-600"><span className="size-2.5 rounded-full bg-[#7c3aed]" /> Repair shop</span>
        </div>
        <LazyMap points={points} height={420} />
      </Card>
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-stone-500">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-stone-900">{value}</p>
      <p className="mt-1 text-xs text-stone-500">{sub}</p>
    </Card>
  );
}

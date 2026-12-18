"use client";

import { ArrowRight, Clock, Factory, FileSpreadsheet, Handshake, MapPin, Recycle, Siren, Store, Wrench } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { EXAMPLES, SearchBox } from "@/components/SearchBox";
import { api, type Stats } from "@/lib/api";
import { inrShort } from "@/lib/format";
import { useSession } from "@/lib/session";
import { ErrorBox } from "@/components/ui";

export default function Home() {
  const { current, error } = useSession();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    api.stats().then(setStats).catch(() => {});
  }, []);

  return (
    <div>
      <section className="border-b border-stone-200 bg-gradient-to-b from-brand-50 to-background">
        <div className="mx-auto max-w-4xl px-4 pb-14 pt-12 text-center sm:pt-16">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-800 ring-1 ring-brand-200">
            <MapPin className="size-3.5" aria-hidden /> MIDC Hingna · Butibori · MIHAN · Nagpur
          </p>
          <h1 className="text-balance text-4xl font-extrabold tracking-tight text-stone-900 sm:text-5xl">
            Line down for one small part?
            <br />
            <span className="text-brand-600">It&apos;s probably a few km away.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-pretty text-lg text-stone-600">
            Type the part you need. We show you which shops and factories near you have it, how far they are, and the price. Then just call or WhatsApp them.
          </p>

          {error && (
            <div className="mx-auto mt-6 max-w-2xl text-left">
              <ErrorBox message={error} />
            </div>
          )}

          <div className="mx-auto mt-8 max-w-3xl text-left">
            <SearchBox autoFocus />
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {EXAMPLES.map((ex) => (
                <Link key={ex} href={`/search?q=${encodeURIComponent(ex)}`} className="rounded-full border border-stone-300 bg-white px-3 py-1 text-sm text-stone-700 hover:border-brand-400 hover:text-brand-800">
                  {ex}
                </Link>
              ))}
            </div>
            {current && (
              <p className="mt-4 text-center text-sm text-stone-500">
                Showing distance from <strong className="text-stone-700">{current.name}</strong>, {current.area}.
              </p>
            )}
          </div>
        </div>
      </section>

      {stats && (
        <section className="mx-auto grid max-w-5xl grid-cols-2 gap-px overflow-hidden rounded-xl border border-stone-200 bg-stone-200 sm:grid-cols-4 -mt-6 relative mx-4 sm:mx-auto">
          {[
            { v: stats.network.businesses, l: "shops and factories joined" },
            { v: stats.network.stockUnits.toLocaleString("en-IN"), l: "spare parts you can find" },
            { v: stats.requests.medianHoursToPart !== null ? `${stats.requests.medianHoursToPart.toFixed(1)} hours` : "—", l: "usual time until the part is in hand" },
            { v: inrShort(stats.impact.rupeesSaved), l: "money saved for factories" },
          ].map((s) => (
            <div key={s.l} className="bg-white px-4 py-5 text-center">
              <div className="text-2xl font-extrabold text-stone-900">{s.v}</div>
              <div className="mt-1 text-xs text-stone-500">{s.l}</div>
            </div>
          ))}
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-2xl font-bold">How it works</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            { icon: Factory, title: "1. Type or take a photo", body: "Type the number written on your old part, its size, or describe it in your words. Hindi and Marathi are fine. Or take a photo. We also show other brands that fit the same way." },
            { icon: Siren, title: "2. Not found? Ask everyone at once", body: "Press one button and all parts shops and repair shops near you get your request. They reply with how many they have, the price, and how soon they can bring it." },
            { icon: Clock, title: "3. Get your machine running", body: "Choose the best reply and call or WhatsApp the shop directly. You can see when the shop sends the part, and you press one button when it reaches you. No middleman, no waiting for days." },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-stone-200 bg-white p-6">
              <Icon className="size-7 text-brand-600" aria-hidden />
              <h3 className="mt-3 font-bold">{title}</h3>
              <p className="mt-2 text-sm text-stone-600">{body}</p>
            </div>
          ))}
        </div>
      </section>


      <section className="border-t border-stone-200">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-center text-2xl font-bold">How SpareNear grows</h2>
          <p className="mx-auto mt-2 max-w-2xl text-center text-stone-600">
            We start small, in one industrial area, and make it work well there first. Then we add the next area.
          </p>
          <ol className="mt-8 grid gap-4 md:grid-cols-4">
            {[
              {
                when: "Now",
                where: "Hingna, Butibori, MIHAN",
                body: `One industrial belt in south-west Nagpur. ${stats ? stats.network.businesses : "16"} factories, parts shops and repair shops that already buy from each other.`,
                now: true,
              },
              { when: "Next 3 months", where: "All of Nagpur", body: "Kalmeshwar, Kamptee, Wadi and the big parts markets in the city. The same shops already supply these factories." },
              { when: "In 6 months", where: "Vidarbha", body: "Amravati, Wardha and Chandrapur industrial areas, with the Nagpur parts shops as the backbone." },
              { when: "In 1 year", where: "Other MIDC areas", body: "Pune, Chhatrapati Sambhajinagar and more, one area at a time, starting with a few factories each." },
            ].map((step, i) => (
              <li key={step.when} className={step.now ? "rounded-xl border-2 border-brand-500 bg-brand-50 p-5" : "rounded-xl border border-stone-200 bg-white p-5"}>
                <p className={step.now ? "text-xs font-bold uppercase tracking-wide text-brand-700" : "text-xs font-bold uppercase tracking-wide text-stone-500"}>
                  Step {i + 1} · {step.when}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-lg font-bold">
                  <MapPin className="size-4 shrink-0 text-brand-600" aria-hidden /> {step.where}
                </p>
                <p className="mt-2 text-sm text-stone-600">{step.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 grid gap-3 rounded-xl bg-stone-100 p-5 text-sm text-stone-700 md:grid-cols-3">
            <p className="flex gap-2"><Siren className="size-5 shrink-0 text-brand-600" aria-hidden /> Every request reaches shops near the factory. Shops that get customers this way list more of their stock.</p>
            <p className="flex gap-2"><Handshake className="size-5 shrink-0 text-brand-600" aria-hidden /> A factory that finds its part in hours tells the next factory. Maintenance people talk to each other.</p>
            <p className="flex gap-2"><Recycle className="size-5 shrink-0 text-brand-600" aria-hidden /> Factories earn money from extra parts lying unused, so they want to keep their list updated.</p>
          </div>
        </div>
      </section>

      <section className="border-t border-stone-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-2 md:items-center">
          <div>
            <h2 className="text-2xl font-bold">Do you sell parts? Get more customers.</h2>
            <p className="mt-3 text-stone-600">
              Parts shops, repair shops, and factories with extra parts lying unused: upload the Excel file you already have, or just take a photo of your stock book. We read it for you, and you check it before saving.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-stone-700">
              <li className="flex gap-2"><FileSpreadsheet className="size-5 text-brand-600" aria-hidden /> Your list can be messy: &quot;12 nos&quot;, &quot;Rs 380/-&quot;, Hinglish notes, all fine</li>
              <li className="flex gap-2"><Recycle className="size-5 text-brand-600" aria-hidden /> Sell extra parts that are lying unused</li>
              <li className="flex gap-2"><Store className="size-5 text-brand-600" aria-hidden /> Factories near you send requests straight to you</li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/supplier/import" className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
                Upload my stock list <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link href="/supplier/join" className="inline-flex items-center gap-2 rounded-lg border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50">
                Join for free
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center text-sm">
            {[
              { icon: Factory, n: stats?.network.factories, l: "Factories" },
              { icon: Store, n: stats?.network.dealers, l: "Parts shops" },
              { icon: Wrench, n: stats?.network.repairShops, l: "Repair shops" },
            ].map(({ icon: Icon, n, l }) => (
              <div key={l} className="rounded-xl border border-stone-200 bg-stone-50 p-5">
                <Icon className="mx-auto size-7 text-stone-500" aria-hidden />
                <div className="mt-2 text-2xl font-extrabold">{n ?? "—"}</div>
                <div className="text-stone-500">{l}</div>
              </div>
            ))}
            <p className="col-span-3 text-xs text-stone-500">Starting in Hingna, Butibori and MIHAN. More areas soon.</p>
          </div>
        </div>
      </section>
    </div>
  );
}

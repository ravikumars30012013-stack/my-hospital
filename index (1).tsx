import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Building2, LocateFixed, MapPin, Phone, Search, Stethoscope, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { AppHeader } from "@/components/AppHeader";
import { BookingDialog } from "@/components/BookingDialog";
import { EmergencyBar } from "@/components/EmergencyBar";
import { LoginScreen } from "@/components/LoginScreen";
import { VoiceAssistant } from "@/components/VoiceAssistant";
import { useLang } from "@/hooks/use-lang";
import { lovable } from "@/integrations/lovable-client";
import { ALL_INDIA_KM, DEPARTMENTS, DISEASES, FIRST_RADIUS_KM, filterCities, filterDiseases, type Disease } from "@/lib/catalog";
import { findOptions, getProfile, type Loc, type Option } from "@/lib/data";
import { geocodePlace } from "@/lib/geo.functions";
import { pick } from "@/lib/i18n";

const LOC_KEY = "my-hospital-location";
const locSchema = z.object({ name: z.string(), lat: z.number(), lng: z.number() });

export const Route = createFileRoute("/")({
  validateSearch: z.object({ kind: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "My Hospital — book a doctor visit near you" },
      { name: "description", content: "Find government hospitals and clinics near you in India and book a 10-minute doctor visit by touch or voice, in 7 languages." },
      { property: "og:title", content: "My Hospital — book a doctor visit near you" },
      { property: "og:description", content: "Government hospitals and clinics across India. Book a 10-minute visit by touch or voice." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const { data: session } = lovable.auth.useSession();
  if (!session) return <LoginScreen />;
  return <PatientHome userId={session.user.id} userName={session.user.name ?? ""} />;
}

function PatientHome({ userId, userName }: { userId: string; userName: string }) {
  const { t, lang } = useLang();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const kind = search.kind === "clinic" ? "clinic" : "government";
  const geocode = useServerFn(geocodePlace);

  const [loc, setLocState] = useState<Loc | null>(null);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [problem, setProblem] = useState("");
  const [disease, setDisease] = useState<Disease | null>(null);
  const [maxKm, setMaxKm] = useState(FIRST_RADIUS_KM);
  const [picked, setPicked] = useState<Option | null>(null);

  useEffect(() => {
    try {
      const saved = locSchema.safeParse(JSON.parse(window.localStorage.getItem(LOC_KEY) ?? "null"));
      if (saved.success) setLocState(saved.data);
    } catch {
      window.localStorage.removeItem(LOC_KEY);
    }
  }, []);

  const setLoc = (next: Loc) => {
    setLocState(next);
    setMaxKm(FIRST_RADIUS_KM);
    window.localStorage.setItem(LOC_KEY, JSON.stringify(next));
  };

  const profile = useQuery({ queryKey: ["profile", userId], queryFn: () => getProfile(userId) });
  const results = useQuery({
    queryKey: ["options", kind, loc?.lat, loc?.lng, disease?.dept ?? null, maxKm],
    queryFn: () => (loc ? findOptions(kind, loc, disease?.dept ?? null, maxKm, 24) : Promise.resolve([])),
    enabled: !!loc,
  });

  const runSearch = async () => {
    const q = query.trim();
    if (q.length < 2) return;
    const city = filterCities(q)[0];
    if (city && city.name.toLowerCase() === q.toLowerCase()) {
      setLoc({ name: city.name, lat: city.lat, lng: city.lng });
      return;
    }
    setSearching(true);
    try {
      const result = await geocode({ data: { q } });
      if (result.found) setLoc({ name: result.name, lat: result.lat, lng: result.lng });
      else toast.error(t("notFound"));
    } catch {
      toast.error(t("notFound"));
    } finally {
      setSearching(false);
    }
  };

  const cities = filterCities(query);
  const diseases = filterDiseases(problem);
  const options = results.data ?? [];

  return (
    <div className="min-h-screen pb-16">
      <AppHeader />
      <main className="mx-auto max-w-5xl space-y-4 px-4 pt-4">
        <EmergencyBar loc={loc} />

        <div role="tablist" className="grid grid-cols-2 gap-2 rounded-2xl bg-card p-1 shadow-soft">
          {(["government", "clinic"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => void navigate({ to: ".", search: { kind: k } })}
              className="flex h-12 items-center justify-center gap-2 rounded-xl font-display text-lg font-bold text-muted-foreground aria-selected:bg-primary aria-selected:text-primary-foreground"
            >
              {k === "government" ? <Building2 className="size-5" /> : <Stethoscope className="size-5" />}
              {t(k === "government" ? "govt" : "clinics")}
            </button>
          ))}
        </div>

        <VoiceAssistant
          kind={kind}
          userId={userId}
          userName={userName}
          profile={profile.data ?? null}
          onLocation={setLoc}
          onDisease={(d) => {
            setDisease(d);
            setProblem("");
          }}
        />

        <section className="rounded-3xl bg-sky-soft p-4 ring-1 ring-sky/30">
          <h2 className="flex items-center gap-2 text-2xl font-bold text-sky">
            <span className="flex size-9 items-center justify-center rounded-full bg-sky text-primary-foreground">1</span>
            {t("step1")}
          </h2>
          {loc && (
            <p className="mt-2 flex items-center gap-2 font-semibold">
              <MapPin className="size-5 text-sky" /> {loc.name}
            </p>
          )}
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void runSearch();
            }}
          >
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("searchPh")}
              aria-label={t("searchPh")}
              className="h-12 min-w-0 flex-1 rounded-xl border border-input bg-card px-3 text-base"
            />
            <button type="submit" disabled={searching} className="flex h-12 items-center gap-2 rounded-xl bg-sky px-4 font-bold text-primary-foreground disabled:opacity-60">
              <Search className="size-5" /> {searching ? t("loading") : t("search")}
            </button>
            <button
              type="button"
              className="flex h-12 items-center gap-2 rounded-xl border-2 border-sky bg-card px-4 font-bold text-sky"
              onClick={() => {
                navigator.geolocation.getCurrentPosition(
                  (pos) => setLoc({ name: t("useGps"), lat: pos.coords.latitude, lng: pos.coords.longitude }),
                  () => toast.error(t("notFound")),
                );
              }}
            >
              <LocateFixed className="size-5" /> {t("useGps")}
            </button>
          </form>
          <ul className="mt-3 flex max-h-28 flex-wrap gap-2 overflow-y-auto">
            {cities.map((city) => (
              <li key={city.name}>
                <button
                  type="button"
                  aria-pressed={loc?.name === city.name}
                  onClick={() => setLoc({ name: city.name, lat: city.lat, lng: city.lng })}
                  className="rounded-full bg-card px-3 py-2 text-sm font-semibold ring-1 ring-sky/30 aria-pressed:bg-sky aria-pressed:text-primary-foreground"
                >
                  {city.name}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl bg-sun-soft p-4 ring-1 ring-sun/40">
          <h2 className="flex items-center gap-2 text-2xl font-bold text-accent-foreground">
            <span className="flex size-9 items-center justify-center rounded-full bg-sun text-foreground">2</span>
            {t("step2")}
          </h2>
          {disease ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-sun px-4 py-2 font-bold">{pick(disease.names, lang)}</span>
              <span className="font-semibold">→ {pick(DEPARTMENTS[disease.dept], lang)}</span>
              <button type="button" onClick={() => setDisease(null)} className="flex items-center gap-1 rounded-full bg-card px-3 py-2 text-sm font-semibold">
                <X className="size-4" /> {t("clear")}
              </button>
            </div>
          ) : (
            <>
              <input
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
                placeholder={t("problemPh")}
                aria-label={t("problemPh")}
                className="mt-3 h-12 w-full rounded-xl border border-input bg-card px-3 text-base"
              />
              <ul className="mt-3 flex max-h-44 flex-wrap gap-2 overflow-y-auto">
                {(diseases.length > 0 ? diseases : DISEASES).map((d) => (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => setDisease(d)}
                      className={`rounded-full px-3 py-2 text-sm font-semibold ring-1 ${d.emergency ? "bg-emergency-soft text-emergency ring-emergency/40" : "bg-card ring-sun/50"}`}
                    >
                      {pick(d.names, lang)}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {disease?.emergency && (
            <p role="alert" className="mt-3 flex gap-2 rounded-2xl bg-emergency p-3 font-semibold text-emergency-foreground">
              <AlertTriangle className="size-6 shrink-0" /> {t("emergencyWarn")}
            </p>
          )}
          <p className="mt-3 text-sm text-muted-foreground">{t("noDiagnosis")}</p>
        </section>

        <section className="rounded-3xl bg-leaf-soft p-4 ring-1 ring-leaf/30">
          <h2 className="flex items-center gap-2 text-2xl font-bold text-leaf">
            <span className="flex size-9 items-center justify-center rounded-full bg-leaf text-primary-foreground">3</span>
            {t(disease ? "step3" : "placesNear")}
          </h2>
          {!loc ? (
            <p className="mt-3 font-medium">{t("step1")}</p>
          ) : results.isLoading ? (
            <p className="mt-3">{t("loading")}</p>
          ) : results.isError ? (
            <p role="alert" className="mt-3 font-medium text-destructive">{t("vFailed")}</p>
          ) : (
            <>
              {options.length === 0 && <p className="mt-3 font-medium">{t("none")}</p>}
              <ul className="mt-3 grid gap-3 md:grid-cols-2">
                {options.map((option) => (
                  <li key={`${option.place.id}-${option.deskKey}`} className="rounded-2xl bg-card p-4 shadow-soft">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-lg font-bold leading-tight">{option.doctor?.name ?? t("dutyDoctor")}</p>
                        <p className="text-sm font-semibold text-primary">
                          {pick(DEPARTMENTS[option.department], lang)}
                          {option.doctor?.qualification ? ` · ${option.doctor.qualification}` : ""}
                        </p>
                        <p className="mt-1 font-semibold">{option.place.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {[option.place.address, option.place.city, option.place.state].filter(Boolean).join(", ")}
                        </p>
                        {option.doctor && (
                          <p className="text-sm text-muted-foreground">
                            {[option.doctor.opd_room && `Room ${option.doctor.opd_room}`, option.doctor.languages, option.doctor.fee > 0 ? `₹${option.doctor.fee}` : ""].filter(Boolean).join(" · ")}
                          </p>
                        )}
                        {option.place.phone && (
                          <a href={`tel:${option.place.phone}`} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-sky">
                            <Phone className="size-4" /> {option.place.phone}
                          </a>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        <span className="rounded-full bg-leaf-soft px-3 py-1 text-sm font-bold text-leaf">{option.place.distance_km.toFixed(1)} km</span>
                        <button type="button" onClick={() => setPicked(option)} className="h-11 rounded-xl bg-primary px-5 font-bold text-primary-foreground">
                          {t("book")}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {maxKm === FIRST_RADIUS_KM && options.length < 24 && (
                <button type="button" onClick={() => setMaxKm(ALL_INDIA_KM)} className="mt-3 h-11 rounded-xl border-2 border-leaf bg-card px-4 font-bold text-leaf">
                  {t("showMore")}
                </button>
              )}
            </>
          )}
        </section>
      </main>
      <BookingDialog option={picked} userId={userId} profile={profile.data ?? null} defaultName={userName} onClose={() => setPicked(null)} />
    </div>
  );
}

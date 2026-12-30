"use client";

import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import { agency } from "@/config/agency";
import { monthLabel } from "@/lib/format";
import { stopNames, whenLabel, whoLabel } from "@/lib/recap";
import { BUDGETS, DURATIONS, LIMITS, MOMENTS, PACES, todayISO, validateTrip, WISHES, type Errors, type Trip } from "@/lib/trip";
import { live } from "@/store/live";
import { scroller } from "@/store/scroller";
import { useFlight } from "@/store/useFlight";
import { useTrip } from "@/store/useTrip";
import { SkyIllustration } from "@/components/ui/Illustrations";
import { Choices, ErrorText, Field, Stepper } from "./fields";
import { Stops } from "./Stops";
import { Ticket, type Phase } from "./Ticket";

const STEPS = [
  ["Où", "Où rêvez-vous d’être ?"],
  ["Quand", "Quand partez-vous ?"],
  ["Avec qui", "Avec qui, et comment ?"],
  ["Vous", "Comment vous joindre ?"],
] as const;

const nextDay = (v: string) => { const d = new Date(v + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

/** 7. Le formulaire et son billet, côte à côte. */
export function TripForm() {
  const { trip, step, set, setStep, notice, say, reset } = useTrip();
  const { mobile, reduced } = useFlight();
  const [errors, setErrors] = useState<Errors>({});
  const [phase, setPhase] = useState<Phase>("edit");
  const [demo, setDemo] = useState(false);
  const [failure, setFailure] = useState("");
  const [today, setToday] = useState("");
  const [trap, setTrap] = useState("");
  const head = useRef<HTMLHeadingElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const stub = useRef<HTMLDivElement>(null);
  const flight = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    setToday(todayISO());
    fetch("/api/voyage").then((r) => r.json()).then((r: { demo?: boolean }) => setDemo(r.demo === true)).catch(() => {});
    return () => void flight.current?.kill();
  }, []);

  const months = today ? Array.from({ length: 18 }, (_, i) => {
    const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }) : [];

  const change = (p: Partial<Trip>) => {
    set(p);
    setFailure("");
    // une erreur corrigée disparaît tout de suite
    setErrors((e) => { const n = { ...e }; for (const k of Object.keys(p)) delete n[k as keyof Trip]; return n; });
  };
  useEffect(() => { if (trip.stops.length || trip.surprise) setErrors(({ stops: _, ...e }) => e); }, [trip.stops, trip.surprise]);

  const focusError = (e: Errors) => requestAnimationFrame(() => {
    const first = Object.keys(e)[0];
    if (!first) return;
    const el = document.getElementById(first);
    el?.focus({ preventScroll: true });
    (el?.closest("fieldset, .champ") ?? el)?.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
  });

  /** Ramène le haut du comptoir à l'écran quand sa hauteur a changé. */
  const bringUp = () => {
    const r = root.current?.getBoundingClientRect();
    if (r && (r.top < 0 || r.top > window.innerHeight * 0.5)) scroller.jump(r.top + window.scrollY - (mobile ? 12 : 96));
  };

  const go = (n: number) => {
    if (n > step) {
      for (let i = step; i < n; i++) {
        const e = validateTrip(trip, i);
        if (Object.keys(e).length) { setErrors(e); if (i !== step) setStep(i); focusError(e); return; }
      }
    }
    setErrors({});
    setFailure("");
    setStep(n);
    requestAnimationFrame(() => {
      head.current?.focus({ preventScroll: true });
      bringUp();
    });
  };

  const tear = (isDemo: boolean) => {
    const done = () => {
      setPhase("torn");
      setDemo(isDemo);
      if (stub.current) stub.current.style.cssText = "";
      requestAnimationFrame(() => { bringUp(); head.current?.focus({ preventScroll: true }); });
    };
    if (reduced || !body.current || !stub.current) return done();
    live.depart.t = 0;
    const r = body.current.getBoundingClientRect();
    const v = body.current.parentElement?.dataset.vertical === "true";
    stub.current.style.transition = "none";
    flight.current = gsap.timeline()
      // les pointillés cèdent d'un bord à l'autre
      .to(stub.current, { rotation: v ? 1.4 : 3.2, x: v ? 0 : 20, y: v ? 24 : 6, transformOrigin: v ? "100% 0%" : "0% 100%", duration: 0.55, ease: "power2.in" })
      .to(stub.current, { rotation: v ? 0.6 : 1.4, x: v ? 0 : 30, y: v ? 30 : 0, duration: 0.5, ease: "power2.out" })
      .to(body.current, { x: window.innerWidth * 0.76 - (r.left + r.width / 2), y: -(r.top + r.height * 0.3), scale: 0.05, rotation: -9, duration: 1.5, ease: "power2.in" }, 0.6)
      .to(body.current, { autoAlpha: 0, duration: 0.25 }, 1.85)
      .to(live.depart, { t: 1, duration: 3.2, ease: "none" }, 1.7)
      .call(done, undefined, 2.15);
  };

  const send = async () => {
    if (phase !== "edit") return;
    const e = validateTrip(trip);
    if (Object.keys(e).length) {
      const at = [0, 1, 2, 3].find((i) => Object.keys(validateTrip(trip, i)).length) ?? 3;
      const own = validateTrip(trip, at);
      setErrors(own);
      if (at !== step) setStep(at);
      if (stub.current) stub.current.style.transform = "";
      focusError(own);
      return;
    }
    setFailure("");
    setPhase("sending");
    say("Envoi de votre demande.");
    const back = (m: string) => {
      setPhase("edit");
      if (stub.current) stub.current.style.transform = "";
      setFailure(m);
    };
    try {
      const r = await fetch("/api/voyage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trip, website: trap }), signal: AbortSignal.timeout(20_000) });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; demo?: boolean; reason?: string; errors?: Errors };
      if (r.ok && j.ok) return tear(j.demo === true);
      if (j.reason === "validation" && j.errors) {
        back("Quelques champs sont à revoir.");
        const keys = Object.keys(j.errors);
        const at = [0, 1, 2, 3].find((i) => keys.some((k) => k in validateTrip({ ...trip, ...blank }, i))) ?? 3;
        setErrors(j.errors);
        setStep(at);
        focusError(j.errors);
        return;
      }
      if (j.reason === "rate") return back("Vous avez envoyé plusieurs demandes en peu de temps. Réessayez dans dix minutes : votre saisie est conservée.");
      back("L’envoi n’a pas abouti. Votre billet est intact : réessayez dans un instant.");
    } catch {
      back("La connexion a été interrompue. Votre billet est intact : vérifiez votre réseau, puis réessayez.");
    }
  };

  const again = () => {
    flight.current?.kill();
    live.depart.t = 0;
    reset();
    setErrors({});
    setPhase("edit");
    requestAnimationFrame(() => { bringUp(); head.current?.focus({ preventScroll: true }); });
  };

  const torn = phase === "torn";
  const e = errors;
  const contact = [agency.contact.phone, agency.contact.email].filter(Boolean).join(" ou ");
  const names = stopNames(trip);
  const showTicket = !mobile || step === 3 || torn;

  return (
    <div ref={root} id="billet" className="comptoir" data-envole={torn}>
      {mobile && !torn && step < 3 && (
        <p className="resume num" aria-hidden="true">
          <strong>{names.length ? names.join(" → ") : "Votre billet"}</strong>
          <span>{[whenLabel(trip), whoLabel(trip)].filter(Boolean).join(", ")}</span>
        </p>
      )}
      <div className="questions">
        {torn ? (
          <div className="fin">
            <h3 ref={head} tabIndex={-1} className="sous-titre">{demo ? "Rien n’a été envoyé." : "Votre demande est partie."}</h3>
            <p className="texte">
              {demo
                ? "Ce site est en démonstration : l’envoi n’est pas encore branché. Votre billet s’est envolé pour l’exemple, mais personne ne l’a reçu."
                : `Un conseiller la lit et vous répond à ${trip.email.trim()}. Gardez ce talon : il résume votre voyage.`}
            </p>
            <button type="button" className="btn btn-ligne" onClick={again}>Composer un autre voyage</button>
          </div>
        ) : (
          <form noValidate aria-label="Composer mon voyage" onSubmit={(ev) => { ev.preventDefault(); if (step < 3) go(step + 1); else void send(); }}>
            <ol className="etapes">
              {STEPS.map(([s], i) => (
                <li key={s}><button type="button" className="lien" aria-current={i === step ? "step" : undefined} data-ici={i === step} disabled={phase === "sending"} onClick={() => i !== step && go(i)}>{s}</button></li>
              ))}
            </ol>
            <h3 ref={head} tabIndex={-1} className="question">{STEPS[step][1]}<span className="sr-only"> Étape {step + 1} sur 4.</span></h3>

            {step === 0 && <Stops error={e.stops} />}

            {step === 1 && (
              <>
                <Choices id="dateMode" legend="Vos dates" type="radio" options={["Un mois", "Des dates précises"]} value={trip.dateMode === "month" ? "Un mois" : "Des dates précises"} onChange={(v) => { setErrors({}); set({ dateMode: v === "Un mois" ? "month" : "dates" }); }} />
                {trip.dateMode === "month" ? (
                  <>
                    <div className="champ" data-valide={Boolean(trip.month)}>
                      <label htmlFor="month">Mois du départ</label>
                      <select id="month" value={trip.month} aria-invalid={e.month ? true : undefined} aria-describedby={e.month ? "month-erreur" : undefined} onChange={(v) => change({ month: v.target.value })}>
                        <option value="">Choisir un mois</option>
                        {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
                      </select>
                      <ErrorText id="month">{e.month}</ErrorText>
                    </div>
                    <Choices id="duration" legend="Durée" type="radio" options={DURATIONS} value={trip.duration} error={e.duration} onChange={(v) => change({ duration: v })} />
                  </>
                ) : (
                  <div className="duo">
                    <Field id="start" label="Départ" type="date" min={today || undefined} value={trip.start} error={e.start} onChange={(v) => { const s = v.target.value; change(trip.end && s && trip.end <= s ? { start: s, end: "" } : { start: s }); }} />
                    <Field id="end" label="Retour" type="date" min={trip.start ? nextDay(trip.start) : today || undefined} value={trip.end} error={e.end} onChange={(v) => change({ end: v.target.value })} />
                  </div>
                )}
                <label className="coche"><input type="checkbox" checked={trip.flexible} onChange={() => change({ flexible: !trip.flexible })} /><span>Mes dates sont flexibles</span></label>
              </>
            )}

            {step === 2 && (
              <>
                <div className="duo">
                  <Stepper id="adults" label="Adultes" one="adulte" value={trip.adults} min={LIMITS.adults[0]} max={LIMITS.adults[1]} error={e.adults} onChange={(n) => change({ adults: n })} />
                  <Stepper id="children" label="Enfants" one="enfant" value={trip.children} min={LIMITS.children[0]} max={LIMITS.children[1]} error={e.children} onChange={(n) => change({ children: n })} />
                </div>
                <Choices id="wishes" legend="Vos envies" optional type="checkbox" options={WISHES} value={trip.wishes} onChange={(v) => change({ wishes: trip.wishes.includes(v) ? trip.wishes.filter((x) => x !== v) : [...trip.wishes, v] })} />
                <Choices id="pace" legend="Votre rythme" type="radio" options={PACES} value={trip.pace} error={e.pace} onChange={(v) => change({ pace: v })} />
                <Choices id="budget" legend="Budget par personne" optional type="radio" options={BUDGETS} value={trip.budget} onChange={(v) => change({ budget: v })} />
              </>
            )}

            {step === 3 && (
              <>
                <Field id="name" label="Votre nom" autoComplete="name" maxLength={120} value={trip.name} error={e.name} onChange={(v) => change({ name: v.target.value })} />
                <Field id="email" label="Votre e-mail" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={200} value={trip.email} error={e.email} onChange={(v) => change({ email: v.target.value })} />
                <div className="duo">
                  <Field id="phone" label="Téléphone" optional type="tel" autoComplete="tel" maxLength={25} value={trip.phone} error={e.phone} onChange={(v) => change({ phone: v.target.value })} />
                  <div className="champ" data-valide={Boolean(trip.moment)}>
                    <label htmlFor="moment">Moment préféré<span className="option"> (facultatif)</span></label>
                    <select id="moment" value={trip.moment} onChange={(v) => change({ moment: v.target.value })}>
                      <option value="">Peu importe</option>
                      {MOMENTS.map((m) => <option key={m}>{m}</option>)}
                    </select>
                  </div>
                </div>
                <div className="champ" data-valide={Boolean(trip.message)}>
                  <label htmlFor="message">Votre message<span className="option"> (facultatif)</span></label>
                  <textarea id="message" rows={3} maxLength={3000} value={trip.message} aria-invalid={e.message ? true : undefined} aria-describedby={e.message ? "message-erreur" : undefined} onChange={(v) => change({ message: v.target.value })} />
                  <ErrorText id="message">{e.message}</ErrorText>
                </div>
                <div className="piege" aria-hidden="true"><label>Ne pas remplir<input tabIndex={-1} name="website" autoComplete="off" value={trap} onChange={(v) => setTrap(v.target.value)} /></label></div>
                {agency.commitments.length > 0 && <ul className="aide">{agency.commitments.map((c) => <li key={c}>{c}</li>)}</ul>}
                {demo && <p className="demo-note">Site en démonstration : l’envoi n’est pas encore branché, votre demande ne partira pas.</p>}
                <p className="aide">Vos informations servent uniquement à préparer ce voyage. <a href="/informations#confidentialite">Confidentialité</a></p>
              </>
            )}

            <p className="echec" role="alert">{failure}{failure && contact && ` Vous pouvez aussi nous joindre : ${contact}.`}</p>
            <div className="suite">
              {step > 0 && <button type="button" className="btn btn-ligne" disabled={phase === "sending"} onClick={() => go(step - 1)}>Retour</button>}
              <button type="submit" className="btn btn-corail" aria-disabled={phase === "sending"}>{step < 3 ? "Continuer" : phase === "sending" ? "Envoi en cours" : "Envoyer ma demande"}</button>
            </div>
          </form>
        )}
      </div>
      {showTicket && (
        <div className="billet-place">
          <Ticket trip={trip} phase={phase} canTear={step === 3} demo={demo} vertical={mobile} bodyRef={body} stubRef={stub} onTear={() => void send()} />
        </div>
      )}
      <p className="sr-only" aria-live="polite">{notice}</p>
    </div>
  );
}
/** Voyage vide, pour savoir à quelle étape appartient un champ. */
const blank: Partial<Trip> = { stops: [], surprise: false, month: "", start: "", end: "", duration: "", adults: 0, children: -1, pace: "", name: "", email: "", phone: "x", message: "x".repeat(3001) };

export function TripSection() {
  const gl = useFlight((s) => s.gl);
  return (
    <section id="mon-voyage" className="air voyage" aria-labelledby="voyage-titre">
      {gl === "none" && <div className="ciel-voyage"><SkyIllustration /></div>}
      <h2 id="voyage-titre" className="titre"><span>Dites-nous où vous</span><span>rêvez d’être.</span></h2>
      <TripForm />
    </section>
  );
}

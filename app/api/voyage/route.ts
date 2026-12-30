import { NextResponse } from "next/server";
import { destinationById } from "@/config/destinations";
import { dateLabel, monthLabel, plural } from "@/lib/format";
import { sanitizeTrip, validateTrip, type Trip } from "@/lib/trip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW = 10 * 60 * 1000;
const MAX = 5;
/** Limitation en mémoire, par instance. Pour plusieurs instances, brancher un stockage partagé. */
const hits = new Map<string, number[]>();

function limited(ip: string) {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > WINDOW) hits.delete(k);
  const list = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW);
  if (list.length >= MAX) return true;
  list.push(now);
  hits.set(ip, list);
  return false;
}

const isConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.TRIP_TO_EMAIL && process.env.TRIP_FROM_EMAIL);

/** Indique à l'interface si l'envoi réel est configuré, pour l'annoncer avant la saisie. */
export function GET() {
  return NextResponse.json({ demo: !isConfigured() });
}

function summary(t: Trip) {
  const where = t.stops.length ? t.stops.map((s) => destinationById(s)?.name).join(" → ") : "";
  const when =
    t.dateMode === "month" ? `${monthLabel(t.month)}, ${t.duration}` : `du ${dateLabel(t.start)} au ${dateLabel(t.end)}`;
  return [
    ["Étapes", [where, t.surprise ? "Surprenez-moi" : ""].filter(Boolean).join(" + ")],
    ["Quand", when + (t.flexible ? " (dates flexibles)" : "")],
    ["Voyageurs", `${plural(t.adults, "adulte")}${t.children ? `, ${plural(t.children, "enfant")}` : ""}`],
    ["Envies", t.wishes.join(", ")],
    ["Rythme", t.pace],
    ["Budget par personne", t.budget],
    ["Nom", t.name.trim()],
    ["E-mail", t.email.trim()],
    ["Téléphone", t.phone.trim()],
    ["Moment préféré", t.moment],
    ["Message", t.message.trim()],
  ].filter(([, v]) => v) as [string, string][];
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
  const raw = await req.text().catch(() => "");
  if (raw.length > 20_000) return NextResponse.json({ ok: false, reason: "invalid" }, { status: 413 });
  let body: Record<string, unknown>;
  try {
    const p: unknown = JSON.parse(raw);
    if (!p || typeof p !== "object") throw new Error();
    body = p as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, reason: "invalid" }, { status: 400 });
  }

  // Champ piège : une personne ne le voit jamais. On répond comme si tout allait bien.
  if (typeof body.website === "string" && body.website.trim()) return NextResponse.json({ ok: true, demo: false });

  const trip = sanitizeTrip(body.trip);
  // Le serveur peut être dans un autre fuseau : on tolère un jour d'écart.
  const y = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
  const errors = validateTrip(trip, undefined, y);
  if (Object.keys(errors).length) return NextResponse.json({ ok: false, reason: "validation", errors }, { status: 422 });

  if (limited(ip)) return NextResponse.json({ ok: false, reason: "rate" }, { status: 429, headers: { "Retry-After": "600" } });

  if (!isConfigured()) return NextResponse.json({ ok: true, demo: true });

  const rows = summary(trip);
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.TRIP_FROM_EMAIL,
        to: process.env.TRIP_TO_EMAIL!.split(",").map((s) => s.trim()),
        reply_to: trip.email.trim(),
        subject: `Demande de voyage : ${trip.name.trim().replace(/[\r\n]+/g, " ")}`,
        text: rows.map(([k, v]) => `${k} : ${v}`).join("\n"),
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!r.ok) throw new Error(`Resend a répondu ${r.status}`);
    return NextResponse.json({ ok: true, demo: false });
  } catch (err) {
    console.error("[voyage] échec de l'envoi :", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, reason: "send" }, { status: 502 });
  }
}

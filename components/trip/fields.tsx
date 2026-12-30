"use client";

import type { InputHTMLAttributes, ReactNode } from "react";

export function ErrorText({ id, children }: { id: string; children?: string }) {
  return children ? <p id={`${id}-erreur`} className="erreur">{children}</p> : null;
}

export function Field({ id, label, optional, error, children, ...p }: { id: string; label: string; optional?: boolean; error?: string; children?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="champ" data-valide={Boolean(p.value) && !error}>
      <label htmlFor={id}>{label}{optional && <span className="option"> (facultatif)</span>}</label>
      {children ?? <input id={id} name={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-erreur` : undefined} {...p} />}
      <ErrorText id={id}>{error}</ErrorText>
    </div>
  );
}

/** Choix unique ou multiple : de vraies cases, donc le clavier et les lecteurs d'écran suivent. */
export function Choices({ id, legend, optional, type, options, value, error, onChange }: {
  id: string; legend: string; optional?: boolean; type: "radio" | "checkbox"; options: readonly string[]; value: string | string[]; error?: string; onChange: (v: string) => void;
}) {
  const on = (o: string) => (Array.isArray(value) ? value.includes(o) : value === o);
  return (
    <fieldset aria-describedby={error ? `${id}-erreur` : undefined}>
      <legend>{legend}{optional && <span className="option"> (facultatif)</span>}</legend>
      <div className="choix">
        {options.map((o, i) => (
          <label key={o} className="case">
            <input
              id={i === 0 ? id : undefined} type={type} name={id} value={o} checked={on(o)} aria-invalid={error ? true : undefined} onChange={() => onChange(o)}
              onClick={() => { if (type === "radio" && optional && on(o)) onChange(""); }}
            />
            <span>{o}</span>
          </label>
        ))}
      </div>
      <ErrorText id={id}>{error}</ErrorText>
    </fieldset>
  );
}

export function Stepper({ id, label, one, value, min, max, error, onChange }: { id: string; label: string; one: string; value: number; min: number; max: number; error?: string; onChange: (n: number) => void }) {
  return (
    <div className="champ">
      <div className="compteur" role="group" aria-labelledby={`${id}-nom`}>
        <span id={`${id}-nom`}>{label}</span>
        <button type="button" id={id} aria-label={`Retirer un ${one}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        <output className="num" aria-live="polite">{value}</output>
        <button type="button" aria-label={`Ajouter un ${one}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </div>
      <ErrorText id={id}>{error}</ErrorText>
    </div>
  );
}

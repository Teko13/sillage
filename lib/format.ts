export const price = (v: number | null) =>
  v === null ? "Sur devis" : `À partir de ${new Intl.NumberFormat("fr-FR").format(v)} € par personne`;

export const plural = (n: number, one: string, many = one + "s") => `${n} ${n > 1 ? many : one}`;

export const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** "2027-05" → "mai 2027" */
export const monthLabel = (v: string) => {
  const [y, m] = v.split("-");
  return m ? `${MONTHS[Number(m) - 1]} ${y}` : "";
};
/** "2027-05-12" → "12 mai 2027" */
export const dateLabel = (v: string) => {
  const [y, m, d] = v.split("-");
  return d ? `${Number(d)}${Number(d) === 1 ? "er" : ""} ${MONTHS[Number(m) - 1]} ${y}` : "";
};

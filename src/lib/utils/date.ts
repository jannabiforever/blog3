// Parsed by hand: `new Date("YYYY-MM-DD")` is UTC midnight, which shifts the
// day when formatted in a time zone west of UTC.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function shortDate(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${Number(d)}`;
}

export function dottedDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${y} · ${m} · ${d}`;
}

export function year(iso: string): string {
  return iso.split("-")[0];
}

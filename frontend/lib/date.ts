export function todayInSaoPaulo() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

// "YYYY-MM-DD" (ou ISO com hora) -> "dd/mm/aaaa", sem passar por fuso: new Date("2026-12-01") é meia-noite em UTC,
// que em São Paulo ainda é o dia 30/11, e a data apareceria um dia antes.
export function formatDateBr(isoDate: string) {
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function isPastDate(isoDate: string) {
  return isoDate.slice(0, 10) < todayInSaoPaulo();
}

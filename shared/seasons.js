// Quarterly Swedish calendar boundaries: Dec, Mar, Jun, Sep at local midnight.
function boundaryUtc(year, month) {
  const offsetHours = month === 6 || month === 9 ? 2 : 1;
  return Date.UTC(year, month - 1, 1, -offsetHours);
}

export function seasonAt(timestamp) {
  const time = Number(timestamp);
  if (!Number.isFinite(time) || time < boundaryUtc(2026, 12)) return null;
  let year = new Date(time).getUTCFullYear();
  for (let y = year - 1; y <= year + 1; y++) {
    for (const month of [3, 6, 9, 12]) {
      const start = boundaryUtc(y, month);
      const nextYear = month === 12 ? y + 1 : y;
      const nextMonth = month === 12 ? 3 : month + 3;
      const end = boundaryUtc(nextYear, nextMonth);
      if (time >= start && time < end) {
        const index = (y - 2026) * 4 + [3, 6, 9, 12].indexOf(month) - 3;
        return { id: String(index + 2), startsAt: start, endsAt: end };
      }
    }
  }
  return null;
}

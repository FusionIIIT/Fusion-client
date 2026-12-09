const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// The server sends IST wall-clock time without an offset (USE_TZ is off), so
// read the parts as they are instead of letting the browser shift them.
export const formatSubmittedAt = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value || "");
  if (!match) return "";
  const [, year, month, day, hour, minute] = match;
  const h = Number(hour);
  const hour12 = String(h % 12 || 12).padStart(2, "0");
  return `${day} ${MONTHS[Number(month) - 1]} ${year}, ${hour12}:${minute} ${h < 12 ? "AM" : "PM"}`;
};

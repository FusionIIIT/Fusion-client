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

// Only the Dean Academic and acadadmin may reopen submitted grades. The other
// academic admin roles see the Grade Status page too, but not the
// Resubmission column or its export field. The backend enforces the same rule
// on the roles the account holds.
export const RESUBMISSION_ROLES = ["Dean Academic", "acadadmin"];
export const canAllowResubmission = (role) => RESUBMISSION_ROLES.includes(role);

// SWAYAM switch: on shows only SWAYAM courses, off shows every course. The
// server marks each row with is_swayam (course code starts with SW).
const inSwayamScope = (row, swayamOnly) =>
  !swayamOnly || Boolean(row.is_swayam);

export const filterGradeStatus = (
  rows,
  { showSubmitted, showNotSubmitted, swayamOnly },
) =>
  rows.filter((row) => {
    if (!inSwayamScope(row, swayamOnly)) return false;
    if (row.submitted === "Submitted" && !showSubmitted) return false;
    if (row.submitted === "Not Submitted" && !showNotSubmitted) return false;
    return true;
  });

// Submitted / Not Submitted counts follow the SWAYAM switch; the SWAYAM count
// is always every SWAYAM course of the term.
export const gradeStatusCounts = (rows, swayamOnly) => {
  const scoped = rows.filter((row) => inSwayamScope(row, swayamOnly));
  const count = (list, test) => list.filter(test).length;
  return {
    swayam: count(rows, (r) => r.is_swayam),
    submitted: count(scoped, (r) => r.submitted === "Submitted"),
    notSubmitted: count(scoped, (r) => r.submitted === "Not Submitted"),
    verified: count(scoped, (r) => r.verified === "Verified"),
    validated: count(scoped, (r) => r.validated === "Validated"),
    total: scoped.length,
  };
};

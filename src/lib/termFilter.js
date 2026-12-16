// Term filters with an "All" choice, and the links dashboard cards open.
//
// A dashboard count covers every pending item across all terms, so a card
// opens its page with ?view=pending: the page starts on All years / All
// semesters with the Pending tab, and the list matches the count.

export const ALL = "all";

const asOption = (option) =>
  typeof option === "string" ? { value: option, label: option } : option;

export const withAll = (options, label) => [
  { value: ALL, label },
  ...options.map(asOption),
];

// Request params without the filters set to All (or left empty).
export const termParams = (params) =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) =>
        value !== undefined && value !== null && value !== "" && value !== ALL,
    ),
  );

// Actions such as allotment run for one term only.
export const isSingleTerm = (year, semesterType) =>
  Boolean(year) &&
  Boolean(semesterType) &&
  year !== ALL &&
  semesterType !== ALL;

export const dashboardLink = (path, extra = {}) =>
  `${path}?${new URLSearchParams({ view: "pending", ...extra })}`;

export const dashboardStart = (searchParams) => ({
  fromDashboard: searchParams.get("view") === "pending",
  type: searchParams.get("type"),
});

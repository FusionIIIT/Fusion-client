import {
  FAC_PENDING_URL,
  adminPendingCountsRoute,
  deanThesisExaminerPanelDashboardRoute,
  hodDashboardRoute,
  supervisorDashboardRoute,
} from "../../routes/academicRoutes";
import { dashboardLink } from "../../lib/termFilter";
import { HOD_ROLES, matchesRole } from "../../ui/nav/roles";

const listLength = (rows) => (Array.isArray(rows) ? rows.length : 0);

const adminCount = (key) => (data) => Number(data?.counts?.[key]) || 0;

export const PENDING_QUEUES = [
  {
    key: "swayamReplace",
    label: "Swayam replacement requests",
    to: "/academics/swayam",
    type: "replace",
    url: adminPendingCountsRoute,
    count: adminCount("swayamReplace"),
  },
  {
    key: "swayamExtra",
    label: "Swayam extra credit requests",
    to: "/academics/swayam",
    type: "extra",
    url: adminPendingCountsRoute,
    count: adminCount("swayamExtra"),
  },
  {
    key: "add",
    label: "Add requests",
    to: "/academics/add-bl-courses",
    url: adminPendingCountsRoute,
    count: adminCount("add"),
  },
  {
    key: "drop",
    label: "Drop requests",
    to: "/academics/drop-courses",
    url: adminPendingCountsRoute,
    count: adminCount("drop"),
  },
  {
    key: "replacement",
    label: "Replacement requests",
    to: "/academics/replacement-allocation",
    url: adminPendingCountsRoute,
    count: adminCount("replacement"),
  },
  {
    key: "phdCourses",
    label: "PG / Ph.D. course requests",
    to: "/academics/thesis-course-requests",
    type: "course",
    url: adminPendingCountsRoute,
    count: adminCount("phdCourses"),
  },
  {
    key: "thesisEnrolments",
    label: "Thesis enrolments",
    to: "/academics/thesis-course-requests",
    type: "thesis",
    url: adminPendingCountsRoute,
    count: adminCount("thesisEnrolments"),
  },
  {
    key: "progressSeminars",
    label: "Progress seminar enrolments",
    to: "/academics/thesis-course-requests",
    type: "seminar",
    url: adminPendingCountsRoute,
    count: adminCount("progressSeminars"),
  },
  {
    key: "teachingCredits",
    label: "Teaching credit enrolments",
    to: "/academics/thesis-course-requests",
    type: "teaching_credit",
    url: adminPendingCountsRoute,
    count: adminCount("teachingCredits"),
  },
  {
    key: "thesisProposals",
    label: "Thesis proposals to review",
    to: "/thesis-research/thesis-review",
    // An HOD's Thesis Review page is the HOD queue (next card).
    notRoles: HOD_ROLES,
    url: supervisorDashboardRoute,
    count: (data) => listLength(data?.pending),
  },
  {
    key: "hodThesisProposals",
    label: "Thesis proposals to review",
    to: "/thesis-research/thesis-review",
    roles: HOD_ROLES,
    url: hodDashboardRoute,
    count: (data) => listLength(data?.pending),
  },
  {
    key: "stipends",
    label: "TA stipend approvals",
    to: "/academics/ta-management",
    url: FAC_PENDING_URL,
    count: (data) => listLength(data?.stipends),
  },
  {
    key: "examinerPanels",
    label: "Examiner panels to rank",
    to: "/thesis-research/pg-examiner-panel",
    url: deanThesisExaminerPanelDashboardRoute,
    count: (data) =>
      (Array.isArray(data?.panels) ? data.panels : []).filter(
        (panel) => panel?.status === "dean_pending",
      ).length,
  },
];

// Each card opens its page on all pending items (and, where the page shows
// one kind at a time, on the kind the card counts), so the list matches.
PENDING_QUEUES.forEach((queue) => {
  // eslint-disable-next-line no-param-reassign
  queue.link = dashboardLink(queue.to, queue.type ? { type: queue.type } : {});
});

export function queuesFor(reachablePaths, role) {
  const reachable = new Set(reachablePaths);
  return PENDING_QUEUES.filter(
    (queue) =>
      reachable.has(queue.to) &&
      (!queue.roles || matchesRole(role, queue.roles)) &&
      (!queue.notRoles || !matchesRole(role, queue.notRoles)),
  );
}

// Queues that read the same endpoint share one request.
export function requestsFor(queues) {
  const byUrl = new Map();
  queues.forEach((queue) => {
    const existing = byUrl.get(queue.url);
    if (existing) existing.push(queue);
    else byUrl.set(queue.url, [queue]);
  });
  return [...byUrl.entries()].map(([url, group]) => ({ url, queues: group }));
}

export function countsByPath(queues, counts) {
  const totals = {};
  queues.forEach((queue) => {
    const value = Number(counts?.[queue.key]) || 0;
    if (value) totals[queue.to] = (totals[queue.to] ?? 0) + value;
  });
  return totals;
}

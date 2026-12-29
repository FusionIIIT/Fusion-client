import { Button, Stack, Tabs, Text } from "@mantine/core";
import PropTypes from "prop-types";

import ExportButtons from "../../components/ExportButtons";
import FusionTable from "../../components/FusionTable";
import { formatStamp } from "../../lib/datetime";

const STATUS_LABEL = {
  supervisor_pending: "Awaiting supervisor",
  hod_pending: "Awaiting HOD",
  hod_rejected: "Sent back by HOD",
  hod_approved: "Awaiting Dean",
  dean_pending: "Awaiting Dean",
  dean_rejected: "Sent back by Dean",
  dean_approved: "Approved",
  returned_to_student: "With student to correct",
};

const day = (value) => (value ? formatStamp(value).day : "");

// [heading, value of a proposal, only in the downloaded file]
const COLUMNS = [
  ["Roll No", (t) => t.student_roll],
  ["Student", (t) => t.student_name],
  [
    "Programme",
    (t) => (t.programme_category === "PHD" ? "PhD" : t.programme_category),
  ],
  ["Supervisor", (t) => t.supervisor?.name],
  ["Co-supervisor", (t) => t.co_supervisor?.name, true],
  ["Category", (t) => t.category, true],
  ["Broad area", (t) => t.broad_area, true],
  ["Theme", (t) => t.research_theme],
  ["Status", (t) => STATUS_LABEL[t.status] ?? t.status],
  ["Submitted on", (t) => day(t.submitted_on), true],
  ["Last action", (t) => day(t.updated_on)],
  ["HOD remarks", (t) => t.hod_remarks, true],
  ["Dean remarks", (t) => t.dean_remarks, true],
];
const SHOWN = COLUMNS.filter(([, , fileOnly]) => !fileOnly);

const asTable = (proposals) => ({
  columns: COLUMNS.map(([heading]) => ({ key: heading, label: heading })),
  rows: proposals.map((t) =>
    Object.fromEntries(COLUMNS.map(([heading, value]) => [heading, value(t)])),
  ),
});

// The proposals to act on, those acted on in the last six months, and the
// older ones under Historical. One that still needs action never moves there.
export default function ThesisReviewTabs({
  pending,
  reviewed,
  onOpen,
  openLabel = () => "Review",
}) {
  const tabs = [
    { value: "pending", label: "Pending", proposals: pending },
    ...reviewed.map((tab) => ({
      ...tab,
      proposals: tab.proposals.filter((t) => !t.historical),
    })),
    {
      value: "historical",
      label: "Historical",
      proposals: reviewed.flatMap((tab) =>
        tab.proposals.filter((t) => t.historical),
      ),
    },
  ];

  return (
    <Tabs defaultValue="pending">
      <Tabs.List>
        {tabs.map(({ value, label, proposals }) => (
          <Tabs.Tab key={value} value={value}>
            {`${label} (${proposals.length})`}
          </Tabs.Tab>
        ))}
      </Tabs.List>

      {tabs.map(({ value, label, proposals }) => (
        <Tabs.Panel key={value} value={value} pt="md">
          <Stack gap="xs">
            {value !== "pending" && (
              <Text size="sm" c="dimmed">
                {value === "historical"
                  ? "Last acted on more than six months ago."
                  : "Acted on in the last six months. Older ones are under Historical."}
              </Text>
            )}
            {proposals.length > 0 && (
              <ExportButtons
                filename={`Thesis Reviews ${label}`}
                getTable={() => asTable(proposals)}
              />
            )}
            <FusionTable
              columnNames={[...SHOWN.map(([heading]) => heading), "Action"]}
              elements={proposals.map((t) => ({
                id: t.id,
                ...Object.fromEntries(
                  SHOWN.map(([heading, cell]) => [heading, cell(t) || "—"]),
                ),
                Action: (
                  <Button
                    size="xs"
                    onClick={() => onOpen(t)}
                    aria-label={`${openLabel(t) === "Consent" ? "Consent to" : openLabel(t)} thesis for ${t.student_name}`}
                  >
                    {openLabel(t)}
                  </Button>
                ),
              }))}
              ariaLabel={`${label} thesis reviews`}
              emptyMessage="No thesis reviews here."
            />
          </Stack>
        </Tabs.Panel>
      ))}
    </Tabs>
  );
}

const proposalsShape = PropTypes.arrayOf(
  PropTypes.shape({
    id: PropTypes.number.isRequired,
    historical: PropTypes.bool,
  }),
);

ThesisReviewTabs.propTypes = {
  pending: proposalsShape.isRequired,
  reviewed: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      proposals: proposalsShape.isRequired,
    }),
  ).isRequired,
  onOpen: PropTypes.func.isRequired,
  openLabel: PropTypes.func,
};

import { useState } from "react";
import {
  Alert,
  Badge,
  Card,
  Group,
  Modal,
  ScrollArea,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import PropTypes from "prop-types";

import ExportButtons from "../../components/ExportButtons";
import { PageTabs } from "../../ui/components/PageTabs";
import { scholarDetailsRoute } from "../../routes/academicRoutes";
import { formatStamp } from "../../lib/datetime";
import { ScholarDataState, useScholarData } from "./ScholarData";

const orDash = (value) =>
  value === null || value === undefined || value === "" ? "—" : value;

function Field({ label, children }) {
  return (
    <div>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="sm">{orDash(children)}</Text>
    </div>
  );
}

Field.propTypes = {
  label: PropTypes.string.isRequired,
  children: PropTypes.node,
};

// columns: [heading, row => cell]
function Rows({ columns, rows, label }) {
  return (
    <ScrollArea type="auto">
      <Table striped withTableBorder aria-label={label}>
        <Table.Thead>
          <Table.Tr>
            {columns.map(([heading]) => (
              <Table.Th key={heading}>{heading}</Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((row, index) => (
            // The server sends these in order and they never change in place.
            // eslint-disable-next-line react/no-array-index-key
            <Table.Tr key={index}>
              {columns.map(([heading, cell]) => (
                <Table.Td key={heading}>{orDash(cell(row))}</Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </ScrollArea>
  );
}

Rows.propTypes = {
  columns: PropTypes.arrayOf(
    PropTypes.arrayOf(PropTypes.oneOfType([PropTypes.string, PropTypes.func])),
  ).isRequired,
  rows: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  label: PropTypes.string.isRequired,
};

const REGISTRATIONS = [
  ["Semester", (r) => r.semester],
  ["Academic year", (r) => r.academic_session],
  ["Credits", (r) => r.credits],
  ["Status", (r) => r.status],
];
const THESIS_GRADE = ["Grade", (r) => r.grade];

const MILESTONES = [
  ["Milestone", (r) => r.name],
  ["Semester", (r) => r.semester],
  ["Date", (r) => r.date && formatStamp(r.date).day],
  ["Status", (r) => r.status],
];

const COURSES = [
  ["Course code", (c) => c.coursecode],
  ["Course", (c) => c.coursename],
  ["Credits", (c) => c.credits],
  ["Grade", (c) => c.grade],
];

const cells = (columns, row) =>
  Object.fromEntries(columns.map(([heading, cell]) => [heading, cell(row)]));

const toTable = (headings, rows) => ({
  columns: headings.map((label) => ({ key: label, label })),
  rows,
});

// One line per registration and milestone.
const thesisTable = ({ registrations, milestones, results }) => {
  const shown = results ? [...REGISTRATIONS, THESIS_GRADE] : REGISTRATIONS;
  return toTable(
    ["Record", ...shown.map(([heading]) => heading), "Date"],
    [
      ...registrations.map((r) => ({
        Record: "Thesis registration",
        ...cells(shown, r),
      })),
      ...milestones.map((r) => ({ Record: r.name, ...cells(MILESTONES, r) })),
    ],
  );
};

function ThesisRecord({ data }) {
  const { scholar, proposal, registrations, milestones, results } = data;
  const external = [
    proposal?.external_name,
    proposal?.external_discipline,
    proposal?.external_institution,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Stack gap="lg">
      {registrations.length + milestones.length > 0 && (
        <ExportButtons
          filename={`${scholar.roll_no} Thesis Record`}
          getTable={() => thesisTable(data)}
        />
      )}
      <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="sm">
        <Field label="Programme">{scholar.programme}</Field>
        <Field label="Discipline">{scholar.discipline}</Field>
        <Field label="Admission year">{scholar.admission_year}</Field>
        <Field label="Current semester">{scholar.semester}</Field>
        <Field label="Status">{scholar.status}</Field>
        <Field label="Supervisor">{scholar.supervisor ?? "Not recorded"}</Field>
        <Field label="Co-supervisor">{scholar.co_supervisor}</Field>
        <Field label="External co-supervisor">{external}</Field>
      </SimpleGrid>

      <Stack gap="xs">
        <Title order={5}>Thesis proposal</Title>
        {proposal ? (
          <>
            <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="sm">
              <Field label="Category">{proposal.category}</Field>
              <Field label="Broad area">{proposal.broad_area}</Field>
              <Field label="Submitted on">
                {formatStamp(proposal.submitted_on).day}
              </Field>
              <Field label="Approval">{scholar.proposal_status}</Field>
            </SimpleGrid>
            <Field label="Research theme">{proposal.research_theme}</Field>
            <Field label="RPC committee">{proposal.committee.join(", ")}</Field>
          </>
        ) : (
          <Text size="sm" c="dimmed">
            The student has not filled in the Thesis Proposal yet.
          </Text>
        )}
      </Stack>

      <Stack gap="xs">
        <Title order={5}>Thesis registrations</Title>
        {registrations.length ? (
          <Rows
            label="Thesis registrations"
            columns={results ? [...REGISTRATIONS, THESIS_GRADE] : REGISTRATIONS}
            rows={registrations}
          />
        ) : (
          <Text size="sm" c="dimmed">
            No thesis registration yet.
          </Text>
        )}
      </Stack>

      <Stack gap="xs">
        <Title order={5}>Milestones</Title>
        {milestones.length ? (
          <Rows label="Milestones" columns={MILESTONES} rows={milestones} />
        ) : (
          <Text size="sm" c="dimmed">
            No seminar, examination or submission recorded yet.
          </Text>
        )}
      </Stack>
    </Stack>
  );
}

const point = (value) => Number(value).toFixed(1);

// One line per course of every announced semester.
const gradesTable = (results) =>
  toTable(
    [
      "Semester",
      "Academic year",
      ...COURSES.map(([heading]) => heading),
      "SPI",
      "CPI",
    ],
    results
      .filter((term) => term.announced)
      .flatMap((term) =>
        term.courses.map((course) => ({
          Semester: term.label,
          "Academic year": term.academic_year,
          ...cells(COURSES, course),
          SPI: Number(point(term.spi)),
          CPI: Number(point(term.cpi)),
        })),
      ),
  );

function Results({ results, rollNo }) {
  if (!results.length) {
    return (
      <Text size="sm" c="dimmed">
        No semester grades in Fusion yet.
      </Text>
    );
  }
  return (
    <Stack gap="md">
      {results.some((term) => term.announced) && (
        <ExportButtons
          filename={`${rollNo} Semester Grades`}
          getTable={() => gradesTable(results)}
        />
      )}
      {results.map((term) => (
        <Card key={term.label} withBorder padding="sm" radius="md">
          <Group justify="space-between" mb={term.announced ? "xs" : 0}>
            <Text fw={600} size="sm">
              {[term.label, term.academic_year].filter(Boolean).join(" · ")}
            </Text>
            {term.announced ? (
              <Group gap="xs">
                <Badge variant="light">SPI {point(term.spi)}</Badge>
                <Badge variant="light">CPI {point(term.cpi)}</Badge>
              </Group>
            ) : (
              <Badge color="gray" variant="light">
                Result not announced
              </Badge>
            )}
          </Group>
          {term.announced && (
            <Rows
              label={`${term.label} grades`}
              columns={COURSES}
              rows={term.courses}
            />
          )}
        </Card>
      ))}
      {results.some((term) => !term.announced) && (
        <Alert color="blue">
          Grades appear here once the academic office announces the result for
          that semester.
        </Alert>
      )}
    </Stack>
  );
}

Results.propTypes = {
  rollNo: PropTypes.string.isRequired,
  results: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      announced: PropTypes.bool.isRequired,
    }),
  ).isRequired,
};

ThesisRecord.propTypes = {
  data: PropTypes.shape({
    scholar: PropTypes.shape({
      roll_no: PropTypes.string.isRequired,
      programme: PropTypes.string,
      discipline: PropTypes.string,
      admission_year: PropTypes.number,
      semester: PropTypes.number,
      status: PropTypes.string,
      supervisor: PropTypes.string,
      co_supervisor: PropTypes.string,
      proposal_status: PropTypes.string,
    }).isRequired,
    proposal: PropTypes.shape({
      category: PropTypes.string,
      broad_area: PropTypes.string,
      research_theme: PropTypes.string,
      external_name: PropTypes.string,
      external_discipline: PropTypes.string,
      external_institution: PropTypes.string,
      submitted_on: PropTypes.string,
      committee: PropTypes.arrayOf(PropTypes.string),
    }),
    registrations: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
    milestones: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
    results: PropTypes.arrayOf(PropTypes.shape({})),
  }).isRequired,
};

const TABS = [
  { value: "thesis", label: "Thesis" },
  { value: "grades", label: "Semester Grades" },
];

export default function ScholarDetails({ rollNo, name, onClose }) {
  const { data, error, retry } = useScholarData(scholarDetailsRoute(rollNo));
  const [tab, setTab] = useState("thesis");

  return (
    <Modal opened onClose={onClose} title={`${name} (${rollNo})`} size="70rem">
      {!data && (
        <ScholarDataState
          error={error}
          title="Could not load this scholar"
          onRetry={retry}
        />
      )}
      {data && (
        <>
          {/* An HOD gets the thesis record only. */}
          {data.results && (
            <PageTabs value={tab} onChange={setTab} tabs={TABS} />
          )}
          {data.results && tab === "grades" ? (
            <Results results={data.results} rollNo={rollNo} />
          ) : (
            <ThesisRecord data={data} />
          )}
        </>
      )}
    </Modal>
  );
}

ScholarDetails.propTypes = {
  rollNo: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
};

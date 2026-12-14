import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import {
  Alert,
  Button,
  Group,
  Modal,
  Select,
  Stack,
  Text,
} from "@mantine/core";
import axios from "axios";
import { allow_grade_resubmission } from "./routes/examinationRoutes";

const hasSection = (offering) =>
  Boolean(offering.section_label) && offering.section_label !== "—";

export const sectionLabel = (offering) =>
  hasSection(offering) ? `Section ${offering.section_label}` : "No section";

const optionValue = (offering) => String(offering.course_instructor_id ?? "");

/**
 * Lets Dean Academic / acadadmin reopen one submitted section of a course so its
 * instructor can upload the grades again. `offerings` are Grade Status rows of
 * one course; with more than one, the user picks the section.
 */
export default function AllowResubmissionModal({
  opened,
  onClose,
  offerings,
  academicYear,
  semesterType,
  onAllowed,
}) {
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const choices = offerings.filter(
    (o) => o.submitted === "Submitted" && !o.resubmit_open,
  );

  useEffect(() => {
    if (!opened) return;
    setError(null);
    setSelected(choices.length === 1 ? optionValue(choices[0]) : null);
    // Reset only when the modal opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  const target = choices.find((o) => optionValue(o) === selected);

  const handleAllow = async () => {
    if (!target) return;
    setSaving(true);
    setError(null);
    try {
      const { data } = await axios.post(
        allow_grade_resubmission,
        {
          course_id: target.course_id,
          academic_year: academicYear,
          semester_type: semesterType,
          course_instructor_id: target.course_instructor_id ?? null,
        },
        {
          headers: {
            Authorization: `Token ${localStorage.getItem("authToken")}`,
          },
        },
      );
      onAllowed(target, data);
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || "Could not allow resubmission.");
    } finally {
      setSaving(false);
    }
  };

  const course = offerings[0];

  return (
    <Modal opened={opened} onClose={onClose} title="Allow grade resubmission">
      <Stack gap="sm">
        {course && (
          <Text fw={500}>
            {course.course_code} — {course.course_name}
          </Text>
        )}
        {choices.length === 0 ? (
          <Text size="sm" c="dimmed">
            No submitted section of this course is waiting to be reopened.
            Sections already open for resubmission are not listed.
          </Text>
        ) : (
          <Select
            label="Section"
            data={choices.map((o) => ({
              value: optionValue(o),
              label: `${sectionLabel(o)} — ${o.professor_name}`,
            }))}
            value={selected}
            onChange={setSelected}
            placeholder="Choose the section to reopen"
            allowDeselect={false}
            required
          />
        )}
        {target && (
          <Text size="sm">
            {target.professor_name} will be able to upload the grades
            {hasSection(target) ? ` of ${sectionLabel(target)}` : ""} again. The
            new upload will need to be verified again. Other sections stay
            locked.
          </Text>
        )}
        {error && (
          <Alert color="red" title="Error">
            {error}
          </Alert>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button
            color="orange"
            onClick={handleAllow}
            disabled={!target}
            loading={saving}
          >
            Allow resubmission
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

AllowResubmissionModal.propTypes = {
  opened: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  offerings: PropTypes.arrayOf(
    PropTypes.shape({
      course_id: PropTypes.number,
      course_code: PropTypes.string,
      course_name: PropTypes.string,
      course_instructor_id: PropTypes.number,
      section_label: PropTypes.string,
      professor_name: PropTypes.string,
      submitted: PropTypes.string,
      resubmit_open: PropTypes.bool,
    }),
  ).isRequired,
  academicYear: PropTypes.string,
  semesterType: PropTypes.string,
  onAllowed: PropTypes.func.isRequired,
};

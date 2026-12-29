import {
  Divider,
  Grid,
  Select,
  Text,
  TextInput,
  Textarea,
} from "@mantine/core";
import PropTypes from "prop-types";

import { choosable, hasExternal } from "./proposalForm";

const HALF = { base: 12, md: 6 };

export default function ThesisProposalFields({
  form,
  onChange,
  faculty,
  errors = {},
  disabled = false,
  externalNote,
}) {
  const external = hasExternal(form);

  const text = (field, label, placeholder, maxLength, required = external) => (
    <TextInput
      label={label}
      placeholder={placeholder}
      type={field === "external_email" ? "email" : "text"}
      maxLength={maxLength}
      required={required}
      value={form[field] ?? ""}
      onChange={(event) => onChange({ [field]: event.currentTarget.value })}
      error={errors[field]}
      disabled={disabled}
    />
  );
  const guide = (field, other, label, placeholder, required) => (
    <Select
      label={label}
      placeholder={placeholder}
      data={choosable(faculty, form[field], form[other])}
      searchable
      required={required}
      clearable={!required}
      allowDeselect={!required}
      value={form[field] || null}
      onChange={(value) => onChange({ [field]: value })}
      error={errors[field]}
      disabled={disabled}
    />
  );

  return (
    <>
      <Grid gutter="md">
        <Grid.Col span={HALF}>
          <Select
            label="Category"
            data={["Regular", "Sponsored", "External"]}
            allowDeselect={false}
            required
            value={form.category || null}
            onChange={(category) => onChange({ category })}
            error={errors.category}
            disabled={disabled}
          />
        </Grid.Col>
        <Grid.Col span={HALF}>
          {text("broad_area", "Broad Area", "e.g. Machine Learning", 200, true)}
        </Grid.Col>
        <Grid.Col span={12}>
          <Textarea
            label="Research Theme"
            placeholder="Describe the research theme..."
            minRows={3}
            autosize
            required
            value={form.research_theme ?? ""}
            onChange={(event) =>
              onChange({ research_theme: event.currentTarget.value })
            }
            error={errors.research_theme}
            disabled={disabled}
          />
        </Grid.Col>
        <Grid.Col span={HALF}>
          {guide(
            "supervisor_id",
            "co_supervisor_id",
            "Supervisor",
            "Search faculty...",
            true,
          )}
        </Grid.Col>
        <Grid.Col span={HALF}>
          {guide(
            "co_supervisor_id",
            "supervisor_id",
            "Co-Supervisor",
            "Optional",
            false,
          )}
        </Grid.Col>
      </Grid>

      <Divider
        label="External Co-Supervisor (if any)"
        labelPosition="left"
        my="md"
      />
      <Text size="sm" c="dimmed" mb="sm">
        {externalNote}
      </Text>
      <Grid gutter="md">
        <Grid.Col span={HALF}>
          {text("external_name", "Name", "Full name", 100)}
        </Grid.Col>
        <Grid.Col span={HALF}>
          {text("external_email", "Email", "email@institution.edu", 254)}
        </Grid.Col>
        <Grid.Col span={HALF}>
          {text(
            "external_discipline",
            "Discipline",
            "e.g. Computer Science",
            100,
          )}
        </Grid.Col>
        <Grid.Col span={HALF}>
          {text(
            "external_institution",
            "Institution",
            "University / Organisation",
            200,
          )}
        </Grid.Col>
      </Grid>
    </>
  );
}

ThesisProposalFields.propTypes = {
  form: PropTypes.objectOf(PropTypes.string).isRequired,
  onChange: PropTypes.func.isRequired,
  faculty: PropTypes.arrayOf(
    PropTypes.shape({ value: PropTypes.string, label: PropTypes.string }),
  ).isRequired,
  errors: PropTypes.objectOf(PropTypes.string),
  disabled: PropTypes.bool,
  externalNote: PropTypes.string.isRequired,
};

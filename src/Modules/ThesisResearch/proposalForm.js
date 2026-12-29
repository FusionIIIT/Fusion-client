// The details on a thesis proposal, as the student and the academic office
// fill them in. The server checks the same rules.

export const EMPTY_PROPOSAL = {
  category: "Regular",
  broad_area: "",
  research_theme: "",
  supervisor_id: null,
  co_supervisor_id: null,
  external_name: "",
  external_email: "",
  external_discipline: "",
  external_institution: "",
};

const REQUIRED = {
  category: "Choose a category.",
  broad_area: "Enter the broad area.",
  research_theme: "Enter the research theme.",
  supervisor_id: "Choose the supervisor.",
};
const EXTERNAL = {
  external_name: "Enter the name.",
  external_email: "Enter the email.",
  external_discipline: "Enter the discipline.",
  external_institution: "Enter the institution.",
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isEmpty = (value) => !String(value ?? "").trim();

export const hasExternal = (form) =>
  Object.keys(EXTERNAL).some((field) => !isEmpty(form[field]));

// {field: message} for what is still wrong; empty when it can be sent.
export function proposalErrors(form) {
  const needed = hasExternal(form) ? { ...REQUIRED, ...EXTERNAL } : REQUIRED;
  const errors = Object.fromEntries(
    Object.entries(needed).filter(([field]) => isEmpty(form[field])),
  );
  if (!isEmpty(form.external_email) && !EMAIL.test(form.external_email.trim()))
    errors.external_email = "Enter a valid email address.";
  return errors;
}

export const facultyOptions = (faculty) =>
  faculty.map((f) => ({
    value: f.id,
    label: f.name.trim() || f.id,
    active: f.active !== false,
  }));

// Someone who has left can stay on a proposal but not be newly chosen.
export const choosable = (options, chosen, other) =>
  options.filter(
    (option) =>
      option.value !== other && (option.active || option.value === chosen),
  );

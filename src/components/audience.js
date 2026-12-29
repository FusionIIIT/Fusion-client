// The audience of an announcement or a calendar event: a type and its targets.
export const defaultAudienceValue = () => ({
  audienceType: "all",
  targets: [],
  summaryLabel: "Everyone",
});

const NOUNS = { individual: "user" };

// What is missing, or null when the audience can be sent.
export const audienceError = ({ audienceType, targets }) =>
  audienceType === "all" || targets.length
    ? null
    : `Please select at least one ${NOUNS[audienceType] ?? audienceType}`;

export const audiencePayload = ({ audienceType, targets }) => ({
  audience_type: audienceType,
  targets,
});

// The option meant by each typed name: the one with that label, or that
// username in "Name (username)", else the only one containing it.
export function findTyped(names, options) {
  const found = [];
  const missing = [];
  names.forEach((name) => {
    const text = name.toLowerCase();
    const labelled = options.map((o) => ({
      value: o.value,
      label: o.label.toLowerCase(),
    }));
    const exact = labelled.find(
      ({ label }) => label === text || label.endsWith(`(${text})`),
    );
    const containing = labelled.filter(({ label }) => label.includes(text));
    const match = exact ?? (containing.length === 1 ? containing[0] : null);
    if (match) found.push(match.value);
    else missing.push(name);
  });
  return { found, missing };
}

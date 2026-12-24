// Columns of the Pre-Registration report after Course Slot. A UG batch shows
// its pre-registration choices; a PG or PhD batch (the report's pg_phd flag)
// shows the course registered or requested in each slot, then the thesis
// registration and the thesis proposal's supervisor approval.
export function preRegColumns(data) {
  if (data?.pg_phd) {
    return [
      { label: "Course", value: (row) => row.choices?.[0] },
      { label: "Thesis", value: (row) => row.thesis },
      { label: "Supervisor", value: (row) => row.supervisor },
    ];
  }
  return Array.from({ length: data?.max_choices || 0 }, (_, i) => ({
    label: `Choice ${i + 1}`,
    value: (row) => row.choices?.[i],
  }));
}

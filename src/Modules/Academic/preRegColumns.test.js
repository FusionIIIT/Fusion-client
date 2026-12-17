import { describe, expect, it } from "vitest";

import { preRegColumns } from "./preRegColumns";

const cells = (data, row) =>
  preRegColumns(data).map((column) => [column.label, column.value(row)]);

describe("preRegColumns", () => {
  it("gives a UG report one column per choice", () => {
    expect(
      cells({ max_choices: 2 }, { choices: ["CS101-Programming"] }),
    ).toEqual([
      ["Choice 1", "CS101-Programming"],
      ["Choice 2", undefined],
    ]);
  });

  it("gives a PG or PhD report the course, thesis and supervisor", () => {
    expect(
      cells(
        { pg_phd: true, max_choices: 1 },
        {
          choices: ["CS5001-Deep Learning (approval pending)"],
          thesis: "Not registered",
          supervisor: "Approved by Dean",
        },
      ),
    ).toEqual([
      ["Course", "CS5001-Deep Learning (approval pending)"],
      ["Thesis", "Not registered"],
      ["Supervisor", "Approved by Dean"],
    ]);
  });
});

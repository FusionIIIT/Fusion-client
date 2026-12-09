import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import DemandFeeTable from "./DemandFeeTable";

const demand = (withMess) => ({
  programme_short: "B-TECH",
  batch_year: 2023,
  category_label: "PWD/SC/ST",
  academic_fee_display: "18,500.00",
  mess_fee_display: "15,000.00",
  total_display: withMess ? "33,500.00" : "18,500.00",
});

describe("DemandFeeTable", () => {
  it("with mess: both fees and the Total row", () => {
    render(<DemandFeeTable demand={demand(true)} withMess />);
    expect(screen.getByText("Mess Fee")).toBeTruthy();
    expect(screen.getByText("Total Rs. =")).toBeTruthy();
    expect(screen.getByText("33,500.00/-")).toBeTruthy();
  });

  it("without mess: the academic fee alone, with no Total row", () => {
    render(<DemandFeeTable demand={demand(false)} withMess={false} />);
    expect(screen.queryByText("Mess Fee")).toBeNull();
    expect(screen.queryByText("Total Rs. =")).toBeNull();
    expect(screen.getAllByText("18,500.00/-")).toHaveLength(1);
  });
});

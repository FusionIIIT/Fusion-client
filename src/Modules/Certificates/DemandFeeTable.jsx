import PropTypes from "prop-types";

import classes from "./BonafideCertificate.module.css";

// The demand letter's fee table, as on the printed letter.
export default function DemandFeeTable({ demand, withMess }) {
  return (
    <table className={`${classes.feeTable} ${classes.demandFeeTable}`}>
      <tbody>
        <tr>
          <td>{demand.programme_short}</td>
          <td>Category</td>
          <td>Fee</td>
          <td>Amount</td>
        </tr>
        <tr>
          <td rowSpan={withMess ? 2 : 1}>{demand.batch_year}</td>
          <td rowSpan={withMess ? 2 : 1}>{demand.category_label}</td>
          <td>Academic Fee</td>
          <td>{demand.academic_fee_display}/-</td>
        </tr>
        {/* Without mess there is a single fee row, so no Total row. */}
        {withMess && (
          <>
            <tr>
              <td>Mess Fee</td>
              <td>{demand.mess_fee_display}/-</td>
            </tr>
            <tr>
              <td colSpan={3} style={{ textAlign: "right" }}>
                Total Rs. =
              </td>
              <td>{demand.total_display}/-</td>
            </tr>
          </>
        )}
      </tbody>
    </table>
  );
}

DemandFeeTable.propTypes = {
  demand: PropTypes.shape({
    programme_short: PropTypes.string,
    batch_year: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    category_label: PropTypes.string,
    academic_fee_display: PropTypes.string,
    mess_fee_display: PropTypes.string,
    total_display: PropTypes.string,
  }).isRequired,
  withMess: PropTypes.bool.isRequired,
};

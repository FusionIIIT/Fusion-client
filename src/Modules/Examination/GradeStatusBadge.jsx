import PropTypes from "prop-types";
import { Badge } from "@mantine/core";
import { IconCheck, IconX, IconClock } from "@tabler/icons-react";

const STATUS_CONFIG = {
  submitted: {
    Submitted: { color: "green", icon: IconCheck },
    "Not Submitted": { color: "red", icon: IconX },
  },
  verified: {
    Verified: { color: "blue", icon: IconCheck },
    "Not Verified": { color: "orange", icon: IconClock },
  },
  validated: {
    Validated: { color: "purple", icon: IconCheck },
    "Not Validated": { color: "gray", icon: IconClock },
  },
};

export default function GradeStatusBadge({ status, type }) {
  const config = STATUS_CONFIG[type]?.[status] || {
    color: "gray",
    icon: IconX,
  };
  const IconComponent = config.icon;
  return (
    <Badge
      color={config.color}
      variant="filled"
      leftSection={<IconComponent size={12} />}
      size="sm"
    >
      {status}
    </Badge>
  );
}

GradeStatusBadge.propTypes = {
  status: PropTypes.string.isRequired,
  type: PropTypes.oneOf(["submitted", "verified", "validated"]).isRequired,
};

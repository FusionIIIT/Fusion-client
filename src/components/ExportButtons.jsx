import { useState } from "react";
import { Button, Group } from "@mantine/core";
import { showNotification } from "@mantine/notifications";
import { IconDownload } from "@tabler/icons-react";
import PropTypes from "prop-types";

import { downloadCsv, downloadExcel } from "../helper/exportTable";

const KINDS = [
  { label: "Excel", save: downloadExcel },
  { label: "CSV", save: downloadCsv },
];

// Downloads `getTable()`, a { columns, rows } read when a button is pressed.
export default function ExportButtons({ filename, getTable }) {
  const [saving, setSaving] = useState(null);

  const download = async ({ label, save }) => {
    const table = getTable();
    if (!table?.rows.length) {
      showNotification({ message: "There are no rows to download." });
      return;
    }
    setSaving(label);
    try {
      await save({ ...table, filename });
    } catch {
      showNotification({
        title: "Download failed",
        message: `The ${label} file could not be made. Please try again.`,
        color: "red",
      });
    } finally {
      setSaving(null);
    }
  };

  return (
    <Group gap="xs" justify="flex-end" wrap="nowrap">
      {KINDS.map((kind) => (
        <Button
          key={kind.label}
          size="xs"
          variant="light"
          leftSection={<IconDownload size={14} />}
          loading={saving === kind.label}
          onClick={() => download(kind)}
          aria-label={`Download ${filename} as ${kind.label}`}
        >
          {kind.label}
        </Button>
      ))}
    </Group>
  );
}

ExportButtons.propTypes = {
  filename: PropTypes.string.isRequired,
  getTable: PropTypes.func.isRequired,
};

import PropTypes from "prop-types";
import {
  Box,
  Button,
  Card,
  Grid,
  Group,
  Modal,
  Paper,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import {
  Check,
  Download,
  Images,
  MagnifyingGlass,
  Warning,
} from "@phosphor-icons/react";
import {
  batchYearToAcademicYear,
  getCurrentAcademicYear,
} from "../AdminUpcomingBatchesUtils";
import StudentTable from "./StudentTable";

// The visible width of the popup body, less the 20px padding on each side;
// sticky so it stays in view when the table is scrolled sideways.
const STAY_IN_VIEW = {
  position: "sticky",
  left: "20px",
  width: "calc(100cqw - 40px)",
};

function StudentListModal({
  opened,
  onClose,
  selectedBatch,
  studentList,
  studentSearchQuery,
  setStudentSearchQuery,
  selectedStudents,
  isAllSelected,
  isBulkReporting,
  updatingReportStatus,
  editingStudent,
  deletingStudent,
  getFilteredStudents,
  handleBulkStatusChange,
  handleSelectAll,
  handleStudentSelect,
  handleReportedStatusChange,
  handleEditStudent,
  handleDeleteStudent,
  setShowExportModal,
  onExportImages,
  isExportingImages,
}) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Text size="lg" fw={600} c="#3498db">
          📋 Students in {selectedBatch?.displayBranch || "Branch"} -{" "}
          {selectedBatch?.programme} (
          {selectedBatch
            ? batchYearToAcademicYear(selectedBatch.year)
            : getCurrentAcademicYear()}
          )
        </Text>
      }
      size="90vw"
      centered
      padding="md"
      // The popup body is the one scroll area, in both directions: the batch
      // details and search bar scroll away upwards, the table's header row then
      // sticks to the top, and the left-right scrollbar stays at the bottom of
      // the popup. The details and search bar keep still when scrolling sideways.
      styles={{
        content: {
          maxWidth: "95vw",
          height: "90vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        },
        body: {
          padding: 0,
          flex: 1,
          minHeight: 0,
          overflow: "auto",
          // Lets the parts below size themselves to the visible width (cqw).
          containerType: "inline-size",
        },
      }}
    >
      <Stack gap="md" style={{ width: "max-content", padding: "20px" }}>
        {selectedBatch && (
          <Card
            withBorder
            padding="md"
            style={{ backgroundColor: "#f8f9fa", ...STAY_IN_VIEW }}
          >
            <Grid>
              <Grid.Col span={6}>
                <Text size="sm">
                  <strong>Programme:</strong> {selectedBatch.programme}
                </Text>
                <Text size="sm">
                  <strong>Branch:</strong> {selectedBatch.displayBranch}
                </Text>
                <Text size="sm">
                  <strong>Academic Year:</strong>{" "}
                  {selectedBatch
                    ? batchYearToAcademicYear(selectedBatch.year)
                    : getCurrentAcademicYear()}
                </Text>
              </Grid.Col>
              <Grid.Col span={6}>
                <Text size="sm">
                  <strong>Total Seats:</strong> {selectedBatch.totalSeats}
                </Text>
                <Text size="sm">
                  <strong>Filled Seats:</strong> {selectedBatch.filledSeats}
                </Text>
                <Text size="sm">
                  <strong>Available Seats:</strong>{" "}
                  {selectedBatch.availableSeats}
                </Text>
              </Grid.Col>
            </Grid>
          </Card>
        )}

        {/* Search and Export Controls */}
        <Box
          style={{
            backgroundColor: "#f8fafc",
            borderRadius: "8px",
            padding: "20px",
            border: "1px solid #e2e8f0",
            ...STAY_IN_VIEW,
          }}
        >
          <Group justify="space-between" align="center">
            <TextInput
              placeholder="Search"
              value={studentSearchQuery}
              onChange={(event) =>
                setStudentSearchQuery(event.currentTarget.value)
              }
              leftSection={<MagnifyingGlass size={18} color="#6b7280" />}
              size="md"
              radius="md"
              style={{
                flex: 1,
                maxWidth: "450px",
                fontSize: "14px",
              }}
              styles={{
                input: {
                  border: "1px solid #d1d5db",
                  backgroundColor: "#ffffff",
                },
              }}
            />
            <Group gap="md">
              <Text
                size="sm"
                c="#6b7280"
                fw={500}
                style={{ minWidth: "120px" }}
              >
                Showing {getFilteredStudents().length} of {studentList.length}{" "}
                students
              </Text>
              {/* Bulk Status Change Buttons */}
              {selectedStudents.size > 0 && (
                <Group gap="sm">
                  <Button
                    leftSection={<Check size={18} />}
                    onClick={() => handleBulkStatusChange("REPORTED")}
                    disabled={isBulkReporting}
                    loading={isBulkReporting}
                    variant="filled"
                    color="green"
                    size="md"
                    radius="md"
                    style={{
                      fontWeight: 500,
                      backgroundColor: "#16a34a",
                      minWidth: "130px",
                      transition: "all 0.2s ease",
                    }}
                  >
                    Report ({selectedStudents.size})
                  </Button>
                  <Button
                    leftSection={<Warning size={18} />}
                    onClick={() => handleBulkStatusChange("WITHDRAWAL")}
                    disabled={isBulkReporting}
                    loading={isBulkReporting}
                    variant="filled"
                    color="red"
                    size="md"
                    radius="md"
                    style={{
                      fontWeight: 500,
                      backgroundColor: "#dc2626",
                      minWidth: "130px",
                      transition: "all 0.2s ease",
                    }}
                  >
                    Withdraw ({selectedStudents.size})
                  </Button>
                </Group>
              )}
              <Button
                leftSection={<Download size={18} />}
                onClick={() => setShowExportModal(true)}
                disabled={studentList.length === 0}
                variant="filled"
                color="blue"
                size="md"
                radius="md"
                style={{
                  fontWeight: 500,
                  backgroundColor: "#2563eb",
                  minWidth: "140px",
                  transition: "all 0.2s ease",
                }}
              >
                Export Data
              </Button>
              <Button
                leftSection={<Images size={18} />}
                onClick={onExportImages}
                loading={isExportingImages}
                disabled={studentList.length === 0}
                variant="light"
                color="teal"
                size="md"
                radius="md"
                style={{
                  fontWeight: 500,
                  minWidth: "150px",
                  transition: "all 0.2s ease",
                }}
              >
                Export Images
              </Button>
            </Group>
          </Group>
        </Box>

        {studentList.length > 0 ? (
          <div
            style={{
              border: "1px solid #e0e0e0",
              borderRadius: "8px",
              // clip, not hidden: hidden would make this a scroll area of its
              // own and the header row would stop sticking to the popup.
              overflow: "clip",
              boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
              // As narrow as the columns allow, but at least the visible width.
              width: "min-content",
              minWidth: "calc(100cqw - 40px)",
            }}
          >
            <StudentTable
              getFilteredStudents={getFilteredStudents}
              selectedStudents={selectedStudents}
              isAllSelected={isAllSelected}
              handleSelectAll={handleSelectAll}
              handleStudentSelect={handleStudentSelect}
              updatingReportStatus={updatingReportStatus}
              handleReportedStatusChange={handleReportedStatusChange}
              editingStudent={editingStudent}
              deletingStudent={deletingStudent}
              handleEditStudent={handleEditStudent}
              handleDeleteStudent={handleDeleteStudent}
              selectedBatch={selectedBatch}
            />
          </div>
        ) : (
          <Paper
            padding="xl"
            style={{
              textAlign: "center",
              backgroundColor: "#f8f9fa",
              ...STAY_IN_VIEW,
            }}
          >
            <Text size="lg" c="dimmed">
              No students found in this batch
            </Text>
            <Text size="sm" c="dimmed" mt="xs">
              Students will appear here after they are uploaded and allocated
              roll numbers
            </Text>
          </Paper>
        )}
      </Stack>
    </Modal>
  );
}

StudentListModal.propTypes = {
  opened: PropTypes.bool,
  onClose: PropTypes.func,
  selectedBatch: PropTypes.instanceOf(Object),
  studentList: PropTypes.arrayOf(PropTypes.shape({})),
  studentSearchQuery: PropTypes.string,
  setStudentSearchQuery: PropTypes.func,
  selectedStudents: PropTypes.instanceOf(Set),
  isAllSelected: PropTypes.bool,
  isBulkReporting: PropTypes.bool,
  updatingReportStatus: PropTypes.oneOfType([
    PropTypes.string,
    PropTypes.number,
  ]),
  editingStudent: PropTypes.oneOfType([
    PropTypes.string,
    PropTypes.number,
    PropTypes.instanceOf(Object),
  ]),
  deletingStudent: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  getFilteredStudents: PropTypes.func,
  handleBulkStatusChange: PropTypes.func,
  handleSelectAll: PropTypes.func,
  handleStudentSelect: PropTypes.func,
  handleReportedStatusChange: PropTypes.func,
  handleEditStudent: PropTypes.func,
  handleDeleteStudent: PropTypes.func,
  setShowExportModal: PropTypes.func,
  onExportImages: PropTypes.func,
  isExportingImages: PropTypes.bool,
};

export default StudentListModal;

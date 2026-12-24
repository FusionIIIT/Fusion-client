import React, { useEffect, useState, useCallback } from "react";
import {
  Card,
  Box,
  Title,
  Text,
  Button,
  Group,
  Tabs,
  Modal,
  Loader,
  Alert,
  Badge,
  SegmentedControl,
  Stack,
  Divider,
  Tooltip,
} from "@mantine/core";
import { showNotification } from "@mantine/notifications";
import axios from "axios";
import { courseLabel } from "../../lib/course";

import {
  phdCourseSlotsRoute,
  phdCourseSlotCoursesRoute,
  phdSubmitCourseRequestRoute,
  phdMyCourseRequestsRoute,
  studentThesisEnrollmentRoute,
  studentProgressSeminarEnrollmentRoute,
  studentTeachingCreditEnrollmentRoute,
} from "../../routes/academicRoutes";
import tabClasses from "../../ui/styles/tabs.module.css";
import FusionTable from "../../components/FusionTable";
import { formatDate } from "../../lib/datetime";
import { StatusBadge } from "../../ui/components/StatusBadge";
import SlotCard from "./components/SlotCard";
import SlotRow from "./components/SlotRow";
import SlotSelect from "./components/SlotSelect";
import RequestDetail from "./components/RequestDetail";
import {
  courseRequestBody,
  offerableCourses,
  registeredCourse,
  slotReady,
  sortSlots,
  sourceNote,
  sourceOf,
  takenCourseIds,
} from "./lib/blSlot";
import { getApiErrorMessage } from "../../helper/apiError";

const SUMMARY_COLUMNS = ["Type", "Slot", "Detail", "Credits"];
const REQUEST_COLUMNS = [
  "Type",
  "Slot",
  "Detail",
  "Credits",
  "Status",
  "Remarks",
  "Requested",
];

const REG_BADGE_COLOR = {
  pending: "yellow",
  verified: "green",
  rejected: "red",
};

function authHeaders() {
  return { Authorization: `Token ${localStorage.getItem("authToken")}` };
}

// ─────────────────────────────────────────────────────────────────────────────
// Register tab: one combined form covering courses, thesis, progress
// seminar and teaching credit for the student's current semester.
// ─────────────────────────────────────────────────────────────────────────────
function PhDCourseRegisterForm() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [slots, setSlots] = useState([]);
  const [semesterNo, setSemesterNo] = useState(null);
  const [registrationOpen, setRegistrationOpen] = useState(true);
  const [registrationMessage, setRegistrationMessage] = useState("");
  const [thesisInfo, setThesisInfo] = useState(null);
  const [seminarInfo, setSeminarInfo] = useState(null);
  const [teachingCreditInfo, setTeachingCreditInfo] = useState(null);

  const [selectedThesis, setSelectedThesis] = useState("");
  const [thesisCredits, setThesisCredits] = useState("6");
  const [selectedSeminar, setSelectedSeminar] = useState("");
  const [selectedTeachingCredit, setSelectedTeachingCredit] = useState("");
  const [hasCourseRequestThisSemester, setHasCourseRequestThisSemester] =
    useState(false);

  // isStale() lets a caller discard this fetch's results if a newer fetch
  // cycle has since started -- guards against React StrictMode's double
  // effect-invocation on mount silently wiping out selections the user
  // already made while the first (superseded) fetch was still in flight.
  const fetchAll = useCallback(async (isStale = () => false) => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      setError("No auth token found");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [
        slotsRes,
        thesisRes,
        seminarRes,
        teachingCreditRes,
        myRequestsRes,
      ] = await Promise.all([
        axios.get(phdCourseSlotsRoute, { headers: authHeaders() }),
        // The semester being registered into, which for PG can be ahead of
        // the current one (whichever "PG Registration" window is open).
        axios.get(studentThesisEnrollmentRoute, {
          headers: authHeaders(),
          params: { registration: 1 },
        }),
        axios.get(studentProgressSeminarEnrollmentRoute, {
          headers: authHeaders(),
          params: { registration: 1 },
        }),
        axios.get(studentTeachingCreditEnrollmentRoute, {
          headers: authHeaders(),
          params: { registration: 1 },
        }),
        axios.get(phdMyCourseRequestsRoute, { headers: authHeaders() }),
      ]);

      const slotList = slotsRes.data.slots || [];
      const withCourses = await Promise.all(
        slotList.map(async (slot) => {
          const res = await axios.get(phdCourseSlotCoursesRoute, {
            params: { slot_id: slot.id },
            headers: authHeaders(),
          });
          return {
            ...slot,
            courses: res.data.courses || [],
            sourceCourses: res.data.source_courses
              ? res.data.source_courses.filter((c) => !c.claimed_by)
              : null,
            selectedCourse: "",
            selectedSource: "",
          };
        }),
      );
      if (isStale()) return;
      setSlots(sortSlots(withCourses));
      setSemesterNo(slotsRes.data.semester_no ?? null);
      setRegistrationOpen(slotsRes.data.registration_open !== false);
      setRegistrationMessage(slotsRes.data.registration_message || "");
      setThesisInfo(thesisRes.data);
      // PG students have a fixed credit value per evaluation_type -- no free
      // choice: 3 for a block-graded (S/X) semester, 12 for the decimal-graded
      // semester (fixed regardless of any earlier block-graded semesters;
      // those are additional thesis credit, not a substitute for any part of it).
      if (
        thesisRes.data.programme_category === "PG" &&
        thesisRes.data.thesis_slot
      ) {
        setThesisCredits(
          thesisRes.data.thesis_slot.evaluation_type === "blocks_sx"
            ? "3"
            : "12",
        );
      }
      setSeminarInfo(seminarRes.data);
      setTeachingCreditInfo(teachingCreditRes.data);
      setHasCourseRequestThisSemester(
        (myRequestsRes.data.requests || []).some(
          (r) =>
            r.semester_no === slotsRes.data.semester_no &&
            r.status !== "rejected",
        ),
      );
    } catch (err) {
      if (isStale()) return;
      if (err.response?.status !== 403) {
        setError(getApiErrorMessage(err));
      }
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let stale = false;
    fetchAll(() => stale);
    return () => {
      stale = true;
    };
  }, [fetchAll]);

  const pickCourse = (idx, val) => {
    const slot = slots[idx];
    const course = (slot?.courses || []).find(
      (c) => String(c.id) === String(val),
    );
    // Only a plain slot gates on a prior grade; a BL slot gates on its source
    // course instead, and its list here is the replacement pool.
    if (!slot?.sourceCourses && val && course && course.bl_eligible === false) {
      showNotification({
        title: "Not eligible for this backlog course",
        message: course.bl_grade
          ? `You can only register a BL course if your grade in it is below C+. Your grade in ${course.code} is ${course.bl_grade}.`
          : `You can only register a BL course you previously took and scored below C+ in. No grade record found for ${course.code}.`,
        color: "red",
        autoClose: 8000,
      });
      setSlots((prev) =>
        prev.map((s, i) => (i === idx ? { ...s, selectedCourse: null } : s)),
      );
      return;
    }
    setSlots((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, selectedCourse: val } : s)),
    );
  };

  // Picking a new source drops any replacement chosen for the previous one.
  const pickSource = (idx, val) => {
    setSlots((prev) =>
      prev.map((s, i) =>
        i === idx ? { ...s, selectedSource: val, selectedCourse: "" } : s,
      ),
    );
  };

  // One combined registration per semester: once anything has been
  // submitted -- a course request, or a thesis/seminar/teaching-credit
  // registration -- that semester's registration is closed. No re-opening
  // the form to add more later; status lives entirely in "My Requests".
  const isActiveReg = (reg) => !!reg && reg.status !== "rejected";
  const hasSubmittedThisSemester =
    hasCourseRequestThisSemester ||
    isActiveReg(thesisInfo?.registration) ||
    isActiveReg(seminarInfo?.registration) ||
    isActiveReg(teachingCreditInfo?.registration);

  const coursesToSubmit = slots.filter(slotReady);
  const thesisProposalApproved =
    !!thesisInfo?.thesis_proposal?.status &&
    thesisInfo.thesis_proposal.status === "dean_approved";
  const canEnrollThesis =
    thesisProposalApproved &&
    thesisInfo?.thesis_slot &&
    !isActiveReg(thesisInfo?.registration);
  const canEnrollSeminar =
    seminarInfo?.thesis_proposal_approved &&
    seminarInfo?.progress_seminar_slot &&
    !isActiveReg(seminarInfo?.registration);
  const canEnrollTeachingCredit =
    teachingCreditInfo?.comprehensive_exam_passed &&
    teachingCreditInfo?.teaching_credit_slot &&
    !isActiveReg(teachingCreditInfo?.registration);

  const willEnrollThesis = canEnrollThesis && !!selectedThesis;
  const willEnrollSeminar = canEnrollSeminar && !!selectedSeminar;
  const willEnrollTeachingCredit =
    canEnrollTeachingCredit && !!selectedTeachingCredit;

  const nothingSelected =
    coursesToSubmit.length === 0 &&
    !willEnrollThesis &&
    !willEnrollSeminar &&
    !willEnrollTeachingCredit;

  const summaryRows = [
    ...coursesToSubmit.map((s) => {
      const course = registeredCourse(s);
      const source = sourceOf(s);
      return {
        key: `course-${s.id}`,
        type: "Course",
        slot: s.name,
        detail: course ? `${course.code} – ${course.name}` : "Invalid",
        note: sourceNote(course?.code, source?.code, source?.registration_type),
        credits: course ? course.credit : "—",
      };
    }),
    ...(willEnrollThesis
      ? [
          (() => {
            const slot = thesisInfo.thesis_slot;
            const t = (slot.theses || []).find(
              (x) => String(x.id) === selectedThesis,
            );
            return {
              key: "thesis",
              type: "Thesis",
              slot: slot.name,
              detail: t ? `${t.code} – ${t.name}` : "Invalid",
              credits: thesisCredits,
            };
          })(),
        ]
      : []),
    ...(willEnrollSeminar
      ? [
          (() => {
            const slot = seminarInfo.progress_seminar_slot;
            const s = (slot.seminars || []).find(
              (x) => String(x.id) === selectedSeminar,
            );
            return {
              key: "seminar",
              type: "Progress Seminar",
              slot: slot.name,
              detail: s ? `${s.code} – ${s.name}` : "Invalid",
              credits: s ? s.credit : "—",
            };
          })(),
        ]
      : []),
    ...(willEnrollTeachingCredit
      ? [
          (() => {
            const slot = teachingCreditInfo.teaching_credit_slot;
            const c = (slot.teaching_credits || []).find(
              (x) => String(x.id) === selectedTeachingCredit,
            );
            return {
              key: "teaching-credit",
              type: "Teaching Credit",
              slot: slot.name,
              detail: c ? courseLabel(c) : "Invalid",
              credits: c ? c.credit : "—",
            };
          })(),
        ]
      : []),
  ];

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const calls = coursesToSubmit.map((s) =>
        axios.post(phdSubmitCourseRequestRoute, courseRequestBody(s), {
          headers: authHeaders(),
        }),
      );
      if (willEnrollThesis) {
        calls.push(
          axios.post(
            studentThesisEnrollmentRoute,
            { credits: parseInt(thesisCredits, 10) },
            { headers: authHeaders() },
          ),
        );
      }
      if (willEnrollSeminar) {
        calls.push(
          axios.post(
            studentProgressSeminarEnrollmentRoute,
            {},
            { headers: authHeaders() },
          ),
        );
      }
      if (willEnrollTeachingCredit) {
        calls.push(
          axios.post(
            studentTeachingCreditEnrollmentRoute,
            {},
            { headers: authHeaders() },
          ),
        );
      }
      await Promise.all(calls);
      showNotification({
        title: "Success",
        message: "Registration submitted. Awaiting Academic approval.",
        color: "green",
      });
      setPreview(false);
      setSelectedThesis("");
      setSelectedSeminar("");
      setSelectedTeachingCredit("");
    } catch (err) {
      showNotification({
        title: "Submit failed",
        message: getApiErrorMessage(err),
        color: "red",
        autoClose: 8000,
      });
    } finally {
      setSubmitting(false);
      // Refetch regardless: a partial failure still creates some requests, so
      // reflect them and lock the form instead of allowing a duplicate re-POST.
      fetchAll();
    }
  };

  if (loading) return <Loader />;
  if (error) return <Alert color="red">{error}</Alert>;

  if (hasSubmittedThisSemester) {
    return (
      <Card withBorder p="md">
        <Text size="sm" ta="center">
          Your registration request has already been submitted for
          {semesterNo ? ` Semester ${semesterNo}` : " this semester"}. Check the{" "}
          <b>My Requests</b> tab for status.
        </Text>
      </Card>
    );
  }

  if (!registrationOpen) {
    return (
      <Card withBorder p="md">
        <Text size="sm" ta="center" c="dimmed">
          {registrationMessage || "Registration is not open right now."} You can
          view your existing requests in the <b>My Requests</b> tab.
        </Text>
      </Card>
    );
  }

  return (
    <Stack gap="md">
      {semesterNo && (
        <Text size="sm" fw={600} ta="center" c="dimmed">
          Semester {semesterNo} Registration
        </Text>
      )}

      {/* Courses */}
      <Card withBorder p="md">
        <Title order={5} mb="md">
          Courses
        </Title>
        {slots.length === 0 ? (
          <Text size="sm" c="dimmed">
            No course slots available for your current semester.
          </Text>
        ) : (
          slots.map((s, i) => {
            const source = sourceOf(s);
            const taken = takenCourseIds(slots);
            return (
              <SlotCard key={s.id} name={s.name}>
                {s.sourceCourses ? (
                  <>
                    <SlotRow
                      primary="Source course"
                      secondary={
                        source
                          ? `Grade ${source.grade} — registers as ${source.registration_type}`
                          : "A course you scored below C+ in"
                      }
                      control={
                        s.sourceCourses.length === 0 ? (
                          <Text size="sm" c="dimmed">
                            No course of yours is below C+.
                          </Text>
                        ) : (
                          <SlotSelect
                            label={`Source course for ${s.name}`}
                            placeholder="Select the course to clear…"
                            value={s.selectedSource}
                            onChange={(val) => pickSource(i, val)}
                            options={offerableCourses(
                              s.sourceCourses,
                              taken,
                              s.selectedSource,
                            ).map((c) => ({
                              value: String(c.id),
                              label: `${courseLabel(c)} — ${c.grade} · ${c.registration_type}`,
                            }))}
                          />
                        )
                      }
                    />
                    {source && source.replaceable && (
                      <SlotRow
                        primary="Replace with"
                        secondary={`${source.code} was an open elective, so another course can stand in for it -- or pick it again to retake it`}
                        control={
                          <SlotSelect
                            label={`Replacement course for ${s.name}`}
                            placeholder="Select course…"
                            value={s.selectedCourse}
                            onChange={(val) => pickCourse(i, val)}
                            options={offerableCourses(s.courses, taken, [
                              s.selectedCourse,
                              s.selectedSource,
                            ]).map((c) => ({
                              value: String(c.id),
                              label: courseLabel(c),
                            }))}
                          />
                        }
                      />
                    )}
                    {source && !source.replaceable && (
                      <SlotRow
                        primary="Registers"
                        secondary={`${source.code} was not an open elective, so it has to be cleared by retaking it`}
                        control={
                          <Badge color="blue" variant="light">
                            {source.code} · {source.registration_type}
                          </Badge>
                        }
                      />
                    )}
                  </>
                ) : (
                  <SlotRow
                    primary="Course"
                    control={
                      <SlotSelect
                        label={`Course for ${s.name}`}
                        placeholder="Select course…"
                        value={s.selectedCourse}
                        onChange={(val) => pickCourse(i, val)}
                        options={offerableCourses(
                          s.courses,
                          taken,
                          s.selectedCourse,
                        ).map((c) => ({
                          value: String(c.id),
                          label: courseLabel(c),
                        }))}
                      />
                    }
                  />
                )}
              </SlotCard>
            );
          })
        )}
      </Card>

      {/* Thesis */}
      <Card withBorder p="md">
        <Group gap="xs" align="center" mb="md">
          <Title order={5}>Thesis</Title>
          {!isActiveReg(thesisInfo?.registration) &&
            !thesisProposalApproved && (
              <Tooltip label="Your thesis proposal must be dean-approved before you can enroll.">
                <Badge
                  color="red"
                  variant="light"
                  styles={{ label: { whiteSpace: "normal" } }}
                >
                  Requires Dean-Approved Proposal
                </Badge>
              </Tooltip>
            )}
        </Group>
        {isActiveReg(thesisInfo?.registration) ? (
          <Badge color={REG_BADGE_COLOR[thesisInfo.registration.status]}>
            {thesisInfo.registration.credits} credits —{" "}
            {thesisInfo.registration.status}
          </Badge>
        ) : !thesisInfo?.thesis_slot ? (
          <Text size="sm" c="dimmed">
            No thesis slot configured for your current semester.
          </Text>
        ) : (
          <SlotCard name={thesisInfo.thesis_slot.name}>
            <SlotRow
              primary="Thesis"
              control={
                <SlotSelect
                  label="Thesis"
                  placeholder="Select thesis…"
                  disabled={!thesisProposalApproved}
                  value={selectedThesis}
                  onChange={(val) => setSelectedThesis(val || "")}
                  options={(thesisInfo.thesis_slot.theses || []).map((t) => ({
                    value: String(t.id),
                    label: courseLabel(t),
                  }))}
                />
              }
            />
            <SlotRow
              primary="Credits"
              secondary={
                thesisInfo.programme_category === "PG"
                  ? "Fixed for your programme"
                  : null
              }
              control={
                thesisInfo.programme_category === "PG" ? (
                  <Badge color="blue" variant="light">
                    {thesisCredits} credits
                  </Badge>
                ) : (
                  <SegmentedControl
                    disabled={!thesisProposalApproved || !selectedThesis}
                    value={thesisCredits}
                    onChange={setThesisCredits}
                    data={["3", "6", "9", "12"].map((v) => ({
                      label: v,
                      value: v,
                    }))}
                    color="blue"
                  />
                )
              }
            />
          </SlotCard>
        )}
      </Card>

      {/* Progress Seminar */}
      <Card withBorder p="md">
        <Group gap="xs" align="center" mb="md">
          <Title order={5}>Progress Seminar</Title>
          {!isActiveReg(seminarInfo?.registration) &&
            !seminarInfo?.thesis_proposal_approved && (
              <Tooltip label="Your thesis proposal must be dean-approved before you can enroll.">
                <Badge
                  color="red"
                  variant="light"
                  styles={{ label: { whiteSpace: "normal" } }}
                >
                  Requires Dean-Approved Proposal
                </Badge>
              </Tooltip>
            )}
        </Group>
        {isActiveReg(seminarInfo?.registration) ? (
          <Badge color={REG_BADGE_COLOR[seminarInfo.registration.status]}>
            {seminarInfo.registration.status}
          </Badge>
        ) : !seminarInfo?.progress_seminar_slot ? (
          <Text size="sm" c="dimmed">
            No progress seminar slot configured for your current semester.
          </Text>
        ) : (
          <SlotCard name={seminarInfo.progress_seminar_slot.name}>
            <SlotRow
              primary="Seminar"
              control={
                <SlotSelect
                  label="Progress seminar"
                  placeholder="Select seminar…"
                  value={selectedSeminar}
                  onChange={(val) => setSelectedSeminar(val || "")}
                  options={(
                    seminarInfo.progress_seminar_slot.seminars || []
                  ).map((s) => ({
                    value: String(s.id),
                    label: courseLabel(s),
                  }))}
                />
              }
            />
          </SlotCard>
        )}
      </Card>

      {/* Teaching Credit */}
      <Card withBorder p="md">
        <Group gap="xs" align="center" mb="md">
          <Title order={5}>Teaching Credit</Title>
          {!isActiveReg(teachingCreditInfo?.registration) &&
            !teachingCreditInfo?.comprehensive_exam_passed && (
              <Tooltip label="Comprehensive Examination must be passed before you can enroll.">
                <Badge
                  color="red"
                  variant="light"
                  styles={{ label: { whiteSpace: "normal" } }}
                >
                  Requires Comprehensive Exam
                </Badge>
              </Tooltip>
            )}
        </Group>
        {isActiveReg(teachingCreditInfo?.registration) ? (
          <Badge
            color={REG_BADGE_COLOR[teachingCreditInfo.registration.status]}
          >
            {teachingCreditInfo.registration.status}
          </Badge>
        ) : !teachingCreditInfo?.teaching_credit_slot ? (
          <Text size="sm" c="dimmed">
            No teaching credit slot configured for your current semester.
          </Text>
        ) : (
          <SlotCard name={teachingCreditInfo.teaching_credit_slot.name}>
            <SlotRow
              primary="Teaching credit"
              control={
                <SlotSelect
                  label="Teaching credit"
                  placeholder="Select teaching credit…"
                  value={selectedTeachingCredit}
                  onChange={(val) => setSelectedTeachingCredit(val || "")}
                  options={(
                    teachingCreditInfo.teaching_credit_slot.teaching_credits ||
                    []
                  ).map((t) => ({
                    value: String(t.id),
                    label: courseLabel(t),
                  }))}
                />
              }
            />
          </SlotCard>
        )}
      </Card>

      <Button
        fullWidth
        styles={{ label: { whiteSpace: "normal" } }}
        disabled={nothingSelected}
        onClick={() => setPreview(true)}
      >
        Review &amp; Submit
      </Button>

      <Modal
        opened={preview}
        onClose={() => setPreview(false)}
        title="Confirm Semester Registration"
        size="xl"
      >
        {nothingSelected ? (
          <Text size="sm" c="dimmed">
            Nothing selected.
          </Text>
        ) : (
          <FusionTable
            columnNames={SUMMARY_COLUMNS}
            ariaLabel="Registration summary"
            elements={summaryRows.map((r) => ({
              id: r.key,
              Type: r.type,
              Slot: r.slot,
              Detail: <RequestDetail detail={r.detail} note={r.note} />,
              Credits: r.credits,
            }))}
          />
        )}
        <Divider my="md" />
        <Group justify="flex-end">
          <Button variant="outline" onClick={() => setPreview(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            loading={submitting}
            disabled={nothingSelected}
          >
            Submit
          </Button>
        </Group>
      </Modal>
    </Stack>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// My Requests tab: status across all four registration types.
// ─────────────────────────────────────────────────────────────────────────────

// The enrollment responses that hold a registration, one per semester: the
// current and the registration semester are often the same one.
function withRegistration(infos) {
  const seen = new Set();
  return infos.filter((info) => {
    const semester = info?.registration?.semester_no;
    if (semester === undefined || seen.has(semester)) return false;
    seen.add(semester);
    return true;
  });
}

function PhDMyCourseRequests() {
  const [requests, setRequests] = useState([]);
  const [thesisInfos, setThesisInfos] = useState([]);
  const [seminarInfos, setSeminarInfos] = useState([]);
  const [teachingCreditInfos, setTeachingCreditInfos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    // A PG student can register ahead into the semester the calendar opens,
    // so read each registration for the current semester and for the
    // registration semester.
    const bothSemesters = (route) =>
      Promise.all([
        axios.get(route, { headers: authHeaders() }),
        axios.get(route, {
          headers: authHeaders(),
          params: { registration: 1 },
        }),
      ]).then((responses) => responses.map((res) => res.data));
    try {
      const [coursesRes, thesisData, seminarData, teachingCreditData] =
        await Promise.all([
          axios.get(phdMyCourseRequestsRoute, { headers: authHeaders() }),
          bothSemesters(studentThesisEnrollmentRoute),
          bothSemesters(studentProgressSeminarEnrollmentRoute),
          bothSemesters(studentTeachingCreditEnrollmentRoute),
        ]);
      setRequests(coursesRes.data.requests || []);
      setThesisInfos(thesisData);
      setSeminarInfos(seminarData);
      setTeachingCreditInfos(teachingCreditData);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  if (loading) return <Loader />;
  if (error) return <Alert color="red">{error}</Alert>;

  const rows = [
    ...requests.map((r) => ({
      key: `course-${r.id}`,
      type: "Course",
      slot: r.slot,
      detail: r.course_name ? `${r.course} – ${r.course_name}` : r.course,
      note: sourceNote(r.course, r.source_course, r.registration_type),
      credits: r.credit ?? "—",
      semester: r.semester_no,
      status: r.status,
      remarks: r.remarks,
      requestedAt: r.requested_at,
    })),
    ...withRegistration(thesisInfos).map((info) => ({
      key: `thesis-${info.registration.semester_no}`,
      type: "Thesis",
      slot: info.thesis_slot?.name || "—",
      detail: (() => {
        const t = info.thesis_slot?.resolved_thesis;
        return t ? `${t.code} – ${t.name}` : "Thesis";
      })(),
      credits: info.registration.credits,
      semester: info.registration.semester_no,
      status: info.registration.status,
      remarks: info.registration.remarks,
      requestedAt: info.registration.registered_on,
    })),
    ...withRegistration(seminarInfos).map((info) => ({
      key: `seminar-${info.registration.semester_no}`,
      type: "Progress Seminar",
      slot: info.progress_seminar_slot?.name || "—",
      detail: (() => {
        const sem = info.progress_seminar_slot?.resolved_seminar;
        return sem ? `${sem.code} – ${sem.name}` : "—";
      })(),
      credits: info.progress_seminar_slot?.resolved_seminar?.credit ?? "—",
      semester: info.registration.semester_no,
      status: info.registration.status,
      remarks: info.registration.remarks,
      requestedAt: info.registration.registered_on,
    })),
    ...withRegistration(teachingCreditInfos).map((info) => ({
      key: `teaching-credit-${info.registration.semester_no}`,
      type: "Teaching Credit",
      slot: info.teaching_credit_slot?.name || "—",
      detail: (() => {
        const t = info.teaching_credit_slot?.resolved_teaching_credit;
        return t ? `${t.code} – ${t.name}` : "—";
      })(),
      credits:
        info.teaching_credit_slot?.resolved_teaching_credit?.credit ?? "—",
      semester: info.registration.semester_no,
      status: info.registration.status,
      remarks: info.registration.remarks,
      requestedAt: info.registration.registered_on,
    })),
  ];

  const rowsBySemester = new Map();
  rows.forEach((r) => {
    const key = r.semester ?? "—";
    if (!rowsBySemester.has(key)) rowsBySemester.set(key, []);
    rowsBySemester.get(key).push(r);
  });
  const semesterGroups = Array.from(rowsBySemester.entries()).sort(
    (a, b) => (b[0] === "—" ? 0 : b[0]) - (a[0] === "—" ? 0 : a[0]),
  );

  return (
    <Card withBorder p="md">
      <Title order={5} mb="sm">
        My Requests
      </Title>
      {!rows.length ? (
        <Text size="sm" c="dimmed">
          You haven&apos;t submitted any registration requests yet.
        </Text>
      ) : (
        semesterGroups.map(([semester, groupRows]) => (
          <Box key={semester} mb="lg">
            <Text fw={600} size="sm" mb="xs">
              Semester {semester}
            </Text>
            <FusionTable
              columnNames={REQUEST_COLUMNS}
              ariaLabel={`Semester ${semester} registration requests`}
              elements={groupRows.map((r) => ({
                id: r.key,
                Type: r.type,
                Slot: r.slot,
                Detail: <RequestDetail detail={r.detail} note={r.note} />,
                Credits: r.credits,
                Status: <StatusBadge status={r.status} />,
                Remarks: r.remarks || "—",
                Requested: formatDate(r.requestedAt),
              }))}
            />
          </Box>
        ))
      )}
    </Card>
  );
}

export default function PhDCourseRegistration() {
  const [activeTab, setActiveTab] = useState("register");

  return (
    <Card withBorder p={{ base: "sm", sm: "md" }}>
      <Tabs
        value={activeTab}
        onChange={setActiveTab}
        variant="pills"
        color="blue"
      >
        <Tabs.List className={tabClasses.list}>
          <Tabs.Tab value="register" className={tabClasses.tab}>
            Register
          </Tabs.Tab>
          <Tabs.Tab value="requests" className={tabClasses.tab}>
            My Requests
          </Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="register" pt="md">
          {activeTab === "register" && <PhDCourseRegisterForm />}
        </Tabs.Panel>

        <Tabs.Panel value="requests" pt="md">
          {activeTab === "requests" && <PhDMyCourseRequests />}
        </Tabs.Panel>
      </Tabs>
    </Card>
  );
}

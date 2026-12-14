import axios from "axios";
import { download_grades_prof } from "./routes/examinationRoutes";

/** "CS2002 - Computer Organization" + section A -> CS2002_Computer_Organization_Section_A_Grades_2026-27.pdf */
export function gradeSheetFilename(courseLabel, section, academicYear) {
  const [code, ...rest] = String(courseLabel || "Course").split(" - ");
  const name = (rest.join(" - ") || "Grades")
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9_-]/g, "");
  const sectionPart = section ? `_Section_${section}` : "";
  return `${code.trim()}_${name}${sectionPart}_Grades_${academicYear}.pdf`;
}

const blobText = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });

async function serverError(err) {
  const data = err.response?.data;
  if (data instanceof Blob) {
    try {
      return JSON.parse(await blobText(data))?.error || null;
    } catch {
      return null;
    }
  }
  return data?.error || null;
}

/**
 * Downloads the submitted grade sheet PDF of one course (one section when
 * courseInstructorId is given). Throws an Error with the server's message.
 */
/**
 * Saves a blob under `filename`. The object URL is released a little later:
 * revoking it straight after click() makes Chrome lose the name and save the
 * file under a random id.
 */
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function downloadGradeSheetPdf({
  role,
  academicYear,
  semesterType,
  programmeType,
  courseId,
  courseInstructorId,
  filename,
}) {
  let resp;
  try {
    resp = await axios.post(
      download_grades_prof,
      {
        Role: role,
        academic_year: academicYear,
        semester_type: semesterType,
        programme_type: programmeType,
        course_id: courseId,
        course_instructor: courseInstructorId ?? undefined,
      },
      {
        headers: {
          Authorization: `Token ${localStorage.getItem("authToken")}`,
        },
        responseType: "blob",
      },
    );
  } catch (err) {
    throw new Error((await serverError(err)) || "Could not create the PDF.");
  }
  saveBlob(new Blob([resp.data], { type: "application/pdf" }), filename);
}

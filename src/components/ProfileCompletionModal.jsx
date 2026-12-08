import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useDispatch } from "react-redux";
import axios from "axios";
import {
  Alert,
  Box,
  Button,
  Center,
  FileInput,
  Grid,
  Group,
  Loader,
  Modal,
  Paper,
  Radio,
  Select,
  Stack,
  Text,
  TextInput,
  Textarea,
  ThemeIcon,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import {
  Bank,
  IdentificationCard,
  Info,
  MapPin,
  Phone,
  ShieldCheck,
  Upload,
  UsersThree,
  Warning,
} from "@phosphor-icons/react";
import { setMustCompleteProfile } from "../redux/userslice";
import {
  host,
  profileCompletionRoute,
  profileCompletionSubmitRoute,
} from "../routes/globalRoutes";
import { STUDENT_FIELDS_CONFIG } from "../Modules/Program_curriculum/Acad_admin/AdminUpcomingBatchesConstants";
import HindiKeyboard from "../Modules/Program_curriculum/Acad_admin/components/HindiKeyboard";

const OFFICIAL_DOCUMENTS_NOTE =
  "Make sure every detail matches your official documents, especially your Class X / XII marksheet or grade sheet (or another official document).";

export const chancesLeftText = (n) =>
  `You have ${n} ${n === 1 ? "chance" : "chances"} left to update your details.`;

const HALF = { base: 12, sm: 6 };
// a student's age, in years, that a date of birth has to give (as the server)
const AGE_RANGE = [15, 70];
const INVALID_BIRTH_DATE = `Enter a valid date of birth (age ${AGE_RANGE[0]} to ${AGE_RANGE[1]})`;
const LAST_CHANCE =
  "This is your last chance: your details lock after you submit.";
const NO_CHANCES_LEFT =
  "No chances left — contact the academic office to correct your details.";

// YYYY-MM-DD of the local calendar day `years` years ago
const localDateYearsAgo = (years) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const THIRD = { base: 12, sm: 6, md: 4 };

const PWD_OTHER = "Any other (remarks)";
const PWD_LABELS = { YES: "Yes", NO: "No" };

// The category and remarks go only with a Yes, and only remarks for "Any other".
const pwdPayload = ({ pwd, pwd_category, pwd_category_remarks }) => {
  const yes = pwd === "YES";
  return {
    pwd,
    pwd_category: yes ? pwd_category || "" : "",
    pwd_category_remarks:
      yes && pwd_category === PWD_OTHER ? pwd_category_remarks || "" : "",
  };
};

// "Are you an Indian student?" (as the server checks them)
const INDIAN = ["INDIAN", "INDIA"];
const isIndianWord = (value) =>
  INDIAN.includes(
    String(value || "")
      .trim()
      .toUpperCase(),
  );
const PASSPORT_NUMBER = /^[A-Z0-9]{6,20}$/;
const FOREIGN_PHONE = /^\d{7,15}$/;
// filled in by the student when Fusion holds none (server: open_fields)
const IDENTITY_FIELDS = [
  ["father_name", "Father's name"],
  ["mother_name", "Mother's name"],
  ["personal_email", "Personal email"],
];
const PERSON_NAME = /^[A-Za-z][A-Za-z .'-]*$/;
// the account keeps parent names in 70 characters
const PARENT_NAME_MAX = 70;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INSTITUTE_EMAIL_DOMAIN = "@iiitdmj.ac.in";

function imgSrc(value) {
  if (!value) return "";
  return value.startsWith("data:") ? value : `${host}${value}`;
}

function Section({ icon, title, children }) {
  return (
    <Paper withBorder radius="md" p="md" shadow="xs">
      <Group gap="xs" mb="md">
        <ThemeIcon variant="light" radius="md" size="lg" color="blue">
          {icon}
        </ThemeIcon>
        <Text fw={600} size="sm">
          {title}
        </Text>
      </Group>
      <Grid gutter="sm">{children}</Grid>
    </Paper>
  );
}

Section.propTypes = {
  icon: PropTypes.node.isRequired,
  title: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
};

// "complete": the forced first-login popup (cannot be closed).
// "update": the same form reopened from the profile page for a student who
// still has a chance left; it can be closed and reports back on success.
function ProfileCompletionModal({
  mode = "complete",
  onClose = undefined,
  onSubmitted = undefined,
}) {
  const dispatch = useDispatch();
  const isUpdate = mode === "update";
  const isMobile = useMediaQuery("(max-width: 768px)");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const token = sessionStorage.getItem("authToken");
    axios
      .get(profileCompletionRoute, {
        headers: { Authorization: `Token ${token}` },
      })
      .then(({ data }) =>
        setForm({ ...data.data, is_indian: data.data?.is_indian !== false }),
      )
      .catch(() =>
        notifications.show({
          title: "Could not load profile",
          message: "Please refresh and try again.",
          color: "red",
        }),
      )
      .finally(() => setLoading(false));
  }, []);

  const set = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleImage = (file, field, maxKB) => {
    if (!file) {
      set(field, "");
      return;
    }
    const okType =
      ["image/png", "image/jpeg", "image/jpg"].includes(file.type) ||
      /\.(png|jpe?g)$/i.test(file.name);
    if (!okType) {
      notifications.show({
        title: "Invalid file type",
        message: "Only PNG, JPG, or JPEG images are allowed.",
        color: "red",
      });
      return;
    }
    if (file.size > maxKB * 1024) {
      notifications.show({
        title: "File too large",
        message: `Must be ≤ ${maxKB} KB (selected ${Math.round(file.size / 1024)} KB).`,
        color: "red",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set(field, reader.result);
    reader.readAsDataURL(file);
  };

  const indian = form?.is_indian !== false;
  const isOpen = (field) => (form?.open_fields || []).includes(field);

  const validate = () => {
    const e = {};
    const req = [
      ["phone_number", "Mobile number"],
      ["blood_group", "Blood group"],
      ["income_group", "Income group"],
      ["income", "Income"],
      ["address", "Address"],
      ...(indian
        ? [
            ["aadhar_number", "Aadhaar number"],
            ["apaar_id", "APAAR ID"],
            ["hindi_name", "Name (Hindi)"],
            ["state", "State"],
          ]
        : [
            ["passport_number", "Passport number"],
            ["country", "Country"],
            ["nationality", "Nationality"],
          ]),
    ];
    req.forEach(([f, label]) => {
      if (!String(form[f] || "").trim()) e[f] = `${label} is required`;
    });
    if (indian && form.aadhar_number && !/^\d{12}$/.test(form.aadhar_number))
      e.aadhar_number = "Aadhaar number must be exactly 12 digits";
    if (indian && form.apaar_id && !/^\d{12}$/.test(form.apaar_id))
      e.apaar_id = "APAAR ID must be exactly 12 digits";
    if (!indian) {
      const passport = String(form.passport_number || "")
        .trim()
        .toUpperCase();
      if (passport && !PASSPORT_NUMBER.test(passport))
        e.passport_number =
          "Passport number must be 6 to 20 letters and digits";
      if (isIndianWord(form.country))
        e.country = "Country cannot be India for a foreign student";
      if (isIndianWord(form.nationality))
        e.nationality = "Nationality cannot be Indian for a foreign student";
    }
    IDENTITY_FIELDS.filter(([f]) => isOpen(f)).forEach(([f, label]) => {
      const value = String(form[f] || "").trim();
      if (!value) e[f] = `${label} is required`;
      else if (f === "personal_email") {
        if (!EMAIL.test(value)) e[f] = "Enter a valid email address";
        else if (value.toLowerCase().endsWith(INSTITUTE_EMAIL_DOMAIN))
          e[f] = "Give your personal email, not the institute one";
      } else if (value.length > PARENT_NAME_MAX)
        e[f] = `${label} may be at most ${PARENT_NAME_MAX} characters`;
      else if (!PERSON_NAME.test(value))
        e[f] = `${label} may have only letters, spaces, dots and hyphens`;
    });
    // the Latin spelling is the name field; this one has to be Devanagari
    if (
      indian &&
      form.hindi_name &&
      !(
        /[\u0900-\u097F]/.test(form.hindi_name) &&
        /^[\u0900-\u097F\u200c\u200d\s.'-]+$/.test(form.hindi_name)
      )
    )
      e.hindi_name = "Name (Hindi) must be written in Devanagari, not English";
    if (!form.photo) e.photo = "Passport photo is required";
    if (!form.signature) e.signature = "Signature is required";
    const father = String(form.father_mobile || "").trim();
    const mother = String(form.mother_mobile || "").trim();
    if (!father && !mother)
      e.father_mobile =
        "At least one of father's or mother's mobile is required";
    const phone = String(form.phone_number || "").trim();
    if (phone && (phone === father || phone === mother))
      e.phone_number = "Your mobile must not match a parent's mobile";
    [
      ["phone_number", phone, "Mobile number"],
      ["father_mobile", father, "Father's mobile"],
      ["mother_mobile", mother, "Mother's mobile"],
    ].forEach(([f, value, label]) => {
      if (!value) return;
      if (indian && !/^\d{10}$/.test(value))
        e[f] = `${label} must be exactly 10 digits`;
      else if (!indian && !FOREIGN_PHONE.test(value))
        e[f] = `${label} must be 7 to 15 digits, with the country code`;
    });
    if (form.income && Number.isNaN(Number(form.income)))
      e.income = "Income must be a valid number";
    if (
      form.blood_group === "Other" &&
      !String(form.blood_group_remarks || "").trim()
    )
      e.blood_group_remarks = "Please specify the blood group";
    if (form.request) {
      // students with a profile request confirm these two as well
      // a foreign student is not asked for a category (General)
      if (indian && !form.category) e.category = "Category is required";
      const dob = String(form.date_of_birth || "");
      if (!dob) e.date_of_birth = "Date of birth is required";
      else if (
        !/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
        dob < localDateYearsAgo(AGE_RANGE[1]) ||
        dob > localDateYearsAgo(AGE_RANGE[0])
      )
        e.date_of_birth = INVALID_BIRTH_DATE;
      if (!form.pwd) e.pwd = "PWD is required";
      if (form.pwd === "YES") {
        if (!form.pwd_category) e.pwd_category = "PWD category is required";
        else if (
          form.pwd_category === PWD_OTHER &&
          !String(form.pwd_category_remarks || "").trim()
        )
          e.pwd_category_remarks = "Please describe the disability";
      }
    }
    if (form.wants_bank_details) {
      [
        ["bank_name", "Bank name"],
        ["bank_account_no", "Account number"],
        ["ifsc_code", "IFSC"],
      ].forEach(([f, label]) => {
        if (!String(form[f] || "").trim()) e[f] = `${label} is required`;
      });
      if (form.bank_account_no && !/^\d{9,18}$/.test(form.bank_account_no))
        e.bank_account_no = "Account number must be 9 to 18 digits";
      if (
        form.ifsc_code &&
        !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(form.ifsc_code).toUpperCase())
      )
        e.ifsc_code = "IFSC must be 11 characters, like SBIN0001234";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) {
      notifications.show({
        title: "Incomplete",
        message: "Please fix the highlighted fields.",
        color: "orange",
      });
      return;
    }
    setSaving(true);
    try {
      const token = sessionStorage.getItem("authToken");
      const payload = {
        is_indian: indian,
        ...(indian
          ? {
              aadhar_number: form.aadhar_number,
              apaar_id: form.apaar_id,
              hindi_name: form.hindi_name,
              state: form.state,
              country: "India",
              nationality: "Indian",
            }
          : {
              passport_number: String(form.passport_number || "")
                .trim()
                .toUpperCase(),
              country: form.country,
              nationality: form.nationality,
            }),
        ...Object.fromEntries(
          IDENTITY_FIELDS.filter(([f]) => isOpen(f)).map(([f]) => [
            f,
            String(form[f] || "").trim(),
          ]),
        ),
        photo: form.photo,
        signature: form.signature,
        phone_number: form.phone_number,
        parent_email: form.parent_email,
        father_occupation: form.father_occupation,
        mother_occupation: form.mother_occupation,
        father_mobile: form.father_mobile,
        mother_mobile: form.mother_mobile,
        minority: form.minority,
        blood_group: form.blood_group,
        blood_group_remarks: form.blood_group_remarks,
        income_group: form.income_group,
        income: form.income,
        address: form.address,
        ...(form.wants_bank_details
          ? {
              bank_name: form.bank_name,
              bank_account_no: form.bank_account_no,
              ifsc_code: String(form.ifsc_code || "").toUpperCase(),
            }
          : {}),
        // the count this form was loaded with: a submit from a stale tab is
        // refused instead of silently spending the student's last chance
        ...(form.request
          ? {
              ...(indian ? { category: form.category } : {}),
              date_of_birth: form.date_of_birth,
              ...pwdPayload(form),
              submissions: form.submissions ?? 0,
            }
          : {}),
      };
      const { data } = await axios.post(profileCompletionSubmitRoute, payload, {
        headers: { Authorization: `Token ${token}` },
      });
      if (data.success) {
        notifications.show({
          title: isUpdate ? "Details updated" : "Profile completed",
          message: isUpdate
            ? "Your details have been saved."
            : "Thank you! You can now use the portal.",
          color: "green",
        });
        if (isUpdate) onSubmitted?.();
        else dispatch(setMustCompleteProfile(false));
      }
    } catch (error) {
      if (error.response?.data?.errors) setErrors(error.response.data.errors);
      notifications.show({
        title: "Submission failed",
        message: error.response?.data?.message || "Please try again.",
        color: "red",
      });
    } finally {
      setSaving(false);
    }
  };

  const frozen = (label, value) => (
    <Grid.Col span={THIRD}>
      <TextInput
        label={label}
        value={value || "—"}
        readOnly
        variant="filled"
        styles={{ input: { cursor: "default", color: "#495057" } }}
      />
    </Grid.Col>
  );

  // a parent name or the personal email: the student fills it when Fusion
  // holds none, otherwise it is shown read-only
  const identityField = (field, label, span = THIRD) =>
    isOpen(field) ? (
      <Grid.Col span={span}>
        <TextInput
          label={label}
          value={form[field] || ""}
          onChange={(e) => set(field, e.target.value)}
          required
          error={errors[field]}
        />
      </Grid.Col>
    ) : (
      <Grid.Col span={span}>
        <TextInput
          label={label}
          value={form[field] || "—"}
          readOnly
          variant="filled"
          styles={{ input: { cursor: "default", color: "#495057" } }}
        />
      </Grid.Col>
    );

  const imgPreview = (value, h) =>
    value && (
      <Box
        mt={8}
        style={{
          width: "fit-content",
          padding: 4,
          borderRadius: 8,
          border: "1px solid #e2e8f0",
          background: "#f8fafc",
        }}
      >
        <img
          src={imgSrc(value)}
          alt="preview"
          style={{ height: h, borderRadius: 4, display: "block" }}
        />
      </Box>
    );

  return (
    <Modal
      opened
      onClose={isUpdate ? onClose : () => {}}
      withCloseButton={isUpdate}
      closeOnClickOutside={false}
      closeOnEscape={isUpdate}
      fullScreen={isMobile}
      size="62rem"
      centered
      radius="lg"
      padding={0}
      overlayProps={{ backgroundOpacity: 0.6, blur: 4 }}
      scrollAreaComponent={undefined}
      styles={{ body: { padding: 0 } }}
    >
      {loading || !form ? (
        <Center py={80}>
          <Loader />
        </Center>
      ) : (
        <Box>
          {/* Header band */}
          <Box
            p="lg"
            style={{
              background: "linear-gradient(135deg,#2563eb,#1e3a8a)",
              color: "white",
            }}
          >
            <Group gap="sm" wrap="nowrap">
              <ThemeIcon size={44} radius="md" variant="white" color="blue">
                <IdentificationCard size={26} />
              </ThemeIcon>
              <div>
                <Text fw={700} size="xl">
                  {isUpdate ? "Update your details" : "Complete your profile"}
                </Text>
                <Text size="sm" c="blue.1">
                  {isUpdate
                    ? "Correct your details and submit. This uses one of your chances."
                    : "Verify your details and fill the required fields to access the portal."}
                </Text>
              </div>
            </Group>
          </Box>

          <Stack gap="md" p="lg">
            <Alert
              variant="light"
              color="blue"
              icon={<Info size={18} />}
              radius="md"
            >
              Fields marked with{" "}
              <Text span c="red" fw={700}>
                *
              </Text>{" "}
              are required. Your existing details are pre-filled where
              available.
            </Alert>
            <Alert
              variant="light"
              color="orange"
              icon={<Warning size={18} />}
              radius="md"
            >
              <Text size="sm" fw={600}>
                {OFFICIAL_DOCUMENTS_NOTE}
              </Text>
              {form.request && (
                <Text size="sm" mt={4}>
                  {chancesLeftText(form.chances_left)}
                </Text>
              )}
              {isUpdate && form.request && form.chances_left === 1 && (
                <Text size="sm" mt={4} fw={600}>
                  {LAST_CHANCE}
                </Text>
              )}
              {form.request && form.chances_left === 0 && (
                <Text size="sm" mt={4} fw={600}>
                  {NO_CHANCES_LEFT}
                </Text>
              )}
            </Alert>

            <Paper withBorder radius="md" p="md" shadow="xs">
              <Radio.Group
                label="Are you an Indian student?"
                description="Foreign students give their passport number instead of Aadhaar."
                value={indian ? "yes" : "no"}
                onChange={(v) => {
                  set("is_indian", v === "yes");
                  // India / Indian, prefilled for most, is no foreign answer
                  if (v === "no")
                    ["country", "nationality"].forEach((f) => {
                      if (isIndianWord(form[f])) set(f, "");
                    });
                }}
                required
              >
                <Group mt="xs">
                  <Radio value="yes" label="Yes" />
                  <Radio value="no" label="No" />
                </Group>
              </Radio.Group>
            </Paper>

            <Section
              icon={<ShieldCheck size={18} />}
              title="Verified details (read-only)"
            >
              {frozen("Roll Number", form.roll_number)}
              {frozen("Name", form.name)}
              {frozen("Discipline", form.discipline)}
              {form.programme_type === "pg" &&
                frozen("Specialization", form.specialization)}
              {frozen("Gender", form.gender)}
              {!form.request && frozen("Category", form.category)}
              {identityField("father_name", "Father's Name")}
              {identityField("mother_name", "Mother's Name")}
              {!form.request && frozen("Date of Birth", form.date_of_birth)}
              {!form.request && frozen("PWD", PWD_LABELS[form.pwd] || "No")}
              {!form.request &&
                form.pwd === "YES" &&
                frozen("PWD category", form.pwd_category)}
              {!form.request &&
                form.pwd === "YES" &&
                form.pwd_category === PWD_OTHER &&
                frozen("PWD remarks", form.pwd_category_remarks)}
              {frozen("Admission Mode", form.admission_mode)}
            </Section>

            <Section
              icon={<IdentificationCard size={18} />}
              title="Identity & documents"
            >
              {form.request && (
                <>
                  {indian && (
                    <Grid.Col span={HALF}>
                      <Select
                        label="Category"
                        placeholder="Select category"
                        data={STUDENT_FIELDS_CONFIG.category.options}
                        value={form.category || null}
                        onChange={(v) => set("category", v)}
                        required
                        error={errors.category}
                      />
                    </Grid.Col>
                  )}
                  <Grid.Col span={HALF}>
                    <TextInput
                      type="date"
                      label="Date of Birth"
                      value={form.date_of_birth || ""}
                      onChange={(e) => set("date_of_birth", e.target.value)}
                      description={`Age ${AGE_RANGE[0]} to ${AGE_RANGE[1]}`}
                      min={localDateYearsAgo(AGE_RANGE[1])}
                      max={localDateYearsAgo(AGE_RANGE[0])}
                      required
                      error={errors.date_of_birth}
                    />
                  </Grid.Col>
                  <Grid.Col span={HALF}>
                    <Select
                      label="PWD"
                      description="Person with disability"
                      data={STUDENT_FIELDS_CONFIG.pwd.options}
                      value={form.pwd || null}
                      onChange={(v) => set("pwd", v)}
                      required
                      error={errors.pwd}
                    />
                  </Grid.Col>
                  {form.pwd === "YES" && (
                    <Grid.Col span={HALF}>
                      <Select
                        label="PWD category"
                        placeholder="Select PWD category"
                        data={STUDENT_FIELDS_CONFIG.pwdCategory.options}
                        value={form.pwd_category || null}
                        onChange={(v) => set("pwd_category", v)}
                        required
                        error={errors.pwd_category}
                      />
                    </Grid.Col>
                  )}
                  {form.pwd === "YES" && form.pwd_category === PWD_OTHER && (
                    <Grid.Col span={12}>
                      <TextInput
                        label="PWD remarks"
                        placeholder="Describe the disability"
                        value={form.pwd_category_remarks || ""}
                        onChange={(e) =>
                          set("pwd_category_remarks", e.target.value)
                        }
                        required
                        error={errors.pwd_category_remarks}
                      />
                    </Grid.Col>
                  )}
                </>
              )}
              {indian ? (
                <>
                  <Grid.Col span={HALF}>
                    <TextInput
                      label="Aadhaar No."
                      placeholder="12-digit Aadhaar number"
                      value={form.aadhar_number || ""}
                      onChange={(e) =>
                        set(
                          "aadhar_number",
                          e.target.value.replace(/\D/g, "").slice(0, 12),
                        )
                      }
                      maxLength={12}
                      required
                      error={errors.aadhar_number}
                    />
                  </Grid.Col>
                  <Grid.Col span={HALF}>
                    <TextInput
                      label="APAAR ID"
                      placeholder="12-digit APAAR ID"
                      value={form.apaar_id || ""}
                      onChange={(e) =>
                        set(
                          "apaar_id",
                          e.target.value.replace(/\D/g, "").slice(0, 12),
                        )
                      }
                      maxLength={12}
                      required
                      error={errors.apaar_id}
                    />
                  </Grid.Col>
                  <Grid.Col span={HALF}>
                    <TextInput
                      label="Name (Hindi)"
                      placeholder="पूरा नाम"
                      value={form.hindi_name || ""}
                      onChange={(e) => set("hindi_name", e.target.value)}
                      rightSection={
                        <HindiKeyboard
                          value={form.hindi_name || ""}
                          onChange={(v) => set("hindi_name", v)}
                        />
                      }
                      required
                      error={errors.hindi_name}
                    />
                  </Grid.Col>
                </>
              ) : (
                <Grid.Col span={HALF}>
                  <TextInput
                    label="Passport No."
                    placeholder="As printed on the passport"
                    value={form.passport_number || ""}
                    onChange={(e) =>
                      set(
                        "passport_number",
                        e.target.value
                          .replace(/[^A-Za-z0-9]/g, "")
                          .toUpperCase()
                          .slice(0, 20),
                      )
                    }
                    maxLength={20}
                    required
                    error={errors.passport_number}
                  />
                </Grid.Col>
              )}
              <Grid.Col span={HALF}>
                <FileInput
                  label="Passport Photo"
                  description="PNG, JPG or JPEG • up to 200 KB"
                  placeholder="Upload passport photo"
                  accept="image/png,image/jpeg"
                  clearable
                  leftSection={<Upload size={16} />}
                  onChange={(file) => handleImage(file, "photo", 200)}
                  required
                  error={errors.photo}
                />
                {imgPreview(form.photo, 84)}
              </Grid.Col>
              <Grid.Col span={HALF}>
                <FileInput
                  label="Signature"
                  description="PNG, JPG or JPEG • up to 30 KB"
                  placeholder="Upload signature"
                  accept="image/png,image/jpeg"
                  clearable
                  leftSection={<Upload size={16} />}
                  onChange={(file) => handleImage(file, "signature", 30)}
                  required
                  error={errors.signature}
                />
                {imgPreview(form.signature, 44)}
              </Grid.Col>
            </Section>

            <Section icon={<Phone size={18} />} title="Contact">
              <Grid.Col span={THIRD}>
                <TextInput
                  label="Mobile No."
                  value={form.phone_number || ""}
                  onChange={(e) => set("phone_number", e.target.value)}
                  required
                  error={errors.phone_number}
                />
              </Grid.Col>
              <Grid.Col span={THIRD}>
                <TextInput
                  label="Father's Mobile"
                  description="At least one parent mobile"
                  value={form.father_mobile || ""}
                  onChange={(e) => set("father_mobile", e.target.value)}
                  error={errors.father_mobile}
                />
              </Grid.Col>
              <Grid.Col span={THIRD}>
                <TextInput
                  label="Mother's Mobile"
                  value={form.mother_mobile || ""}
                  onChange={(e) => set("mother_mobile", e.target.value)}
                  error={errors.mother_mobile}
                />
              </Grid.Col>
              <Grid.Col span={HALF}>
                <TextInput
                  label="Parent's Email ID"
                  placeholder="Optional"
                  value={form.parent_email || ""}
                  onChange={(e) => set("parent_email", e.target.value)}
                  error={errors.parent_email}
                />
              </Grid.Col>
              {identityField("personal_email", "Personal Email", HALF)}
            </Section>

            <Section
              icon={<UsersThree size={18} />}
              title="Family & background"
            >
              <Grid.Col span={HALF}>
                <TextInput
                  label="Father's Job"
                  placeholder="Optional"
                  value={form.father_occupation || ""}
                  onChange={(e) => set("father_occupation", e.target.value)}
                />
              </Grid.Col>
              <Grid.Col span={HALF}>
                <TextInput
                  label="Mother's Job"
                  placeholder="Optional"
                  value={form.mother_occupation || ""}
                  onChange={(e) => set("mother_occupation", e.target.value)}
                />
              </Grid.Col>
              <Grid.Col span={HALF}>
                <TextInput
                  label="Minority"
                  placeholder="Optional"
                  value={form.minority || ""}
                  onChange={(e) => set("minority", e.target.value)}
                />
              </Grid.Col>
              <Grid.Col span={form.blood_group === "Other" ? THIRD : HALF}>
                <Select
                  label="Blood Group"
                  placeholder="Select"
                  data={STUDENT_FIELDS_CONFIG.bloodGroup.options}
                  value={form.blood_group || ""}
                  onChange={(v) => set("blood_group", v)}
                  required
                  searchable
                  error={errors.blood_group}
                />
              </Grid.Col>
              {form.blood_group === "Other" && (
                <Grid.Col span={THIRD}>
                  <TextInput
                    label="Blood Group (specify)"
                    value={form.blood_group_remarks || ""}
                    onChange={(e) => set("blood_group_remarks", e.target.value)}
                    required
                    error={errors.blood_group_remarks}
                  />
                </Grid.Col>
              )}
            </Section>

            <Section icon={<MapPin size={18} />} title="Address & financial">
              {indian ? (
                <Grid.Col span={THIRD}>
                  <Select
                    label="State"
                    placeholder="Select state"
                    data={STUDENT_FIELDS_CONFIG.state.options}
                    value={form.state || ""}
                    onChange={(v) => set("state", v)}
                    required
                    searchable
                    error={errors.state}
                  />
                </Grid.Col>
              ) : (
                <>
                  <Grid.Col span={THIRD}>
                    <TextInput
                      label="Country"
                      value={form.country || ""}
                      onChange={(e) => set("country", e.target.value)}
                      required
                      error={errors.country}
                    />
                  </Grid.Col>
                  <Grid.Col span={THIRD}>
                    <TextInput
                      label="Nationality"
                      value={form.nationality || ""}
                      onChange={(e) => set("nationality", e.target.value)}
                      required
                      error={errors.nationality}
                    />
                  </Grid.Col>
                </>
              )}
              <Grid.Col span={HALF}>
                <Select
                  label="Income Group"
                  placeholder="Select"
                  data={STUDENT_FIELDS_CONFIG.incomeGroup.options}
                  value={form.income_group || ""}
                  onChange={(v) => set("income_group", v)}
                  required
                  error={errors.income_group}
                />
              </Grid.Col>
              <Grid.Col span={HALF}>
                <TextInput
                  label="Income"
                  placeholder="Annual family income"
                  value={form.income || ""}
                  onChange={(e) =>
                    set("income", e.target.value.replace(/[^\d.]/g, ""))
                  }
                  required
                  error={errors.income}
                />
              </Grid.Col>
              <Grid.Col span={12}>
                <Textarea
                  label="Address"
                  minRows={2}
                  autosize
                  value={form.address || ""}
                  onChange={(e) => set("address", e.target.value)}
                  required
                  error={errors.address}
                />
              </Grid.Col>
            </Section>

            {form.wants_bank_details && (
              <Section icon={<Bank size={18} />} title="Bank details (stipend)">
                <Grid.Col span={THIRD}>
                  <TextInput
                    label="Bank name"
                    value={form.bank_name || ""}
                    onChange={(e) => set("bank_name", e.target.value)}
                    required
                    error={errors.bank_name}
                  />
                </Grid.Col>
                <Grid.Col span={THIRD}>
                  <TextInput
                    label="Account number"
                    inputMode="numeric"
                    value={form.bank_account_no || ""}
                    onChange={(e) =>
                      set("bank_account_no", e.target.value.replace(/\D/g, ""))
                    }
                    maxLength={18}
                    required
                    error={errors.bank_account_no}
                  />
                </Grid.Col>
                <Grid.Col span={THIRD}>
                  <TextInput
                    label="IFSC"
                    placeholder="e.g. SBIN0001234"
                    value={form.ifsc_code || ""}
                    onChange={(e) =>
                      set("ifsc_code", e.target.value.toUpperCase())
                    }
                    maxLength={11}
                    required
                    error={errors.ifsc_code}
                  />
                </Grid.Col>
              </Section>
            )}
          </Stack>

          {/* Sticky submit bar */}
          <Box
            p="md"
            style={{
              position: "sticky",
              bottom: 0,
              background: "white",
              borderTop: "1px solid #e9ecef",
            }}
          >
            <Group justify="flex-end">
              <Button
                onClick={handleSubmit}
                loading={saving}
                disabled={Boolean(form.request) && form.chances_left === 0}
                size="md"
                fullWidth={isMobile}
              >
                {isUpdate ? "Submit changes" : "Submit & Continue"}
              </Button>
            </Group>
          </Box>
        </Box>
      )}
    </Modal>
  );
}

ProfileCompletionModal.propTypes = {
  mode: PropTypes.oneOf(["complete", "update"]),
  onClose: PropTypes.func,
  onSubmitted: PropTypes.func,
};

export default ProfileCompletionModal;

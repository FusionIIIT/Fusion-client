import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import {
  MultiSelect,
  Chip,
  Input,
  Group,
  Loader,
  Text,
  Alert,
} from "@mantine/core";
import {
  IconX,
  IconWorld,
  IconUserCheck,
  IconCertificate,
  IconSchool,
  IconBuilding,
  IconUsers,
} from "@tabler/icons-react";
import axios from "axios";
import { useSelector } from "react-redux";
import {
  announcementAudienceOptionsRoute,
  announcementSearchUsersRoute,
} from "../routes/dashboardRoutes";
import { listBatchesRoute } from "../routes/academicRoutes";
import { allowedProgrammeChoices } from "../ui/nav/roles";
import { findTyped } from "./audience";

export const AUDIENCE_TYPES = [
  { value: "all", label: "Everyone", icon: IconWorld },
  { value: "role", label: "Role", icon: IconUserCheck },
  { value: "programme", label: "Programme", icon: IconCertificate },
  { value: "batch", label: "Batch", icon: IconSchool },
  { value: "department", label: "Department", icon: IconBuilding },
  { value: "individual", label: "Individuals", icon: IconUsers },
];

const PROGRAMME_OPTIONS = [
  { value: "UG", label: "UG" },
  { value: "PG", label: "PG" },
  { value: "PHD", label: "PhD" },
];

const FIELDS = {
  role: { label: "Roles", placeholder: "Select roles" },
  programme: { label: "Programmes", placeholder: "Select programmes" },
  batch: { label: "Batches", placeholder: "Select batches" },
  department: { label: "Departments", placeholder: "Select departments" },
  individual: {
    label: "Individuals",
    placeholder: "Search by name, username or roll no.",
  },
};

const headers = () => ({
  Authorization: `Token ${localStorage.getItem("authToken")}`,
});
const toOptions = (items, label) =>
  (items || []).map((item) => ({ value: String(item.id), label: item[label] }));
const addNew = (options, more) => [
  ...options,
  ...more.filter((m) => !options.some((o) => o.value === m.value)),
];

const searchUsers = (query) =>
  axios
    .get(announcementSearchUsersRoute, {
      params: { q: query },
      headers: headers(),
    })
    .then(({ data }) => toOptions(data, "label"));

function AudienceSelector({ value, onChange, error }) {
  const role = useSelector((state) => state.user.role);
  const [initialLoading, setInitialLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [options, setOptions] = useState({
    programme: allowedProgrammeChoices(role, PROGRAMME_OPTIONS),
    individual: [],
  });
  const [search, setSearch] = useState("");
  const [notFound, setNotFound] = useState("");
  const [searchingUsers, setSearchingUsers] = useState(false);
  const userSearchDebounce = useRef(null);

  useEffect(() => {
    Promise.all([
      axios.get(announcementAudienceOptionsRoute, { headers: headers() }),
      axios.get(listBatchesRoute, { headers: headers() }),
    ])
      .then(([optionsRes, batchesRes]) =>
        setOptions((prev) => ({
          ...prev,
          role: toOptions(optionsRes.data.roles, "name"),
          department: toOptions(optionsRes.data.departments, "name"),
          batch: toOptions(batchesRes.data, "label"),
        })),
      )
      .catch(() =>
        setFetchError("Could not load audience options. Please try again."),
      )
      .finally(() => setInitialLoading(false));
    return () => clearTimeout(userSearchDebounce.current);
  }, []);

  const { audienceType, targets } = value;

  const choose = (nextTargets, known = options[audienceType]) =>
    onChange({
      audienceType,
      targets: nextTargets,
      summaryLabel: nextTargets
        .map((target) => known.find((o) => o.value === target)?.label ?? target)
        .join(", "),
    });

  const changeType = (type) => {
    setSearch("");
    setNotFound("");
    onChange({
      audienceType: type,
      targets: [],
      summaryLabel: type === "all" ? "Everyone" : "",
    });
  };

  const addUserOptions = (users) =>
    setOptions((prev) => ({
      ...prev,
      individual: addNew(prev.individual, users),
    }));

  // "CSE, ECE," picks both. A user is looked up on the server, so a pasted
  // list of roll numbers works too.
  const pickTyped = async (text) => {
    const names = [
      ...new Set(
        text
          .split(",")
          .map((name) => name.trim())
          .filter(Boolean),
      ),
    ];
    let known = options[audienceType];
    if (audienceType === "individual") {
      setSearchingUsers(true);
      try {
        const results = await Promise.all(names.map(searchUsers));
        known = addNew(known, results.flat());
        addUserOptions(results.flat());
      } catch {
        setNotFound("Could not search for users. Please try again.");
        return;
      } finally {
        setSearchingUsers(false);
      }
    }
    const { found, missing } = findTyped(names, known);
    if (found.length) choose([...new Set([...targets, ...found])], known);
    // Not over something typed while users were being looked up.
    setSearch((now) => (now === text ? missing.join(", ") : now));
    setNotFound(missing.length ? `Not found: ${missing.join(", ")}` : "");
  };

  const handleSearch = (text) => {
    setSearch(text);
    setNotFound("");
    clearTimeout(userSearchDebounce.current);
    if (text.includes(",")) {
      // A pasted list has no comma at its end; one being typed is picked at
      // each comma.
      pickTyped(text);
      return;
    }
    if (audienceType !== "individual" || !text.trim()) return;
    userSearchDebounce.current = setTimeout(() => {
      setSearchingUsers(true);
      searchUsers(text)
        .then(addUserOptions)
        .catch(() => {})
        .finally(() => setSearchingUsers(false));
    }, 400);
  };

  if (initialLoading)
    return (
      <Group gap="xs">
        <Loader size="xs" />
        <Text size="sm" c="dimmed">
          Loading audience options...
        </Text>
      </Group>
    );

  if (fetchError)
    return (
      <Alert icon={<IconX size={16} />} color="red">
        {fetchError}
      </Alert>
    );

  const field = FIELDS[audienceType];

  return (
    <>
      <Input.Wrapper label="Audience" required>
        <Chip.Group value={audienceType} onChange={changeType}>
          <Group gap="xs" my={4}>
            {AUDIENCE_TYPES.map(({ value: type, label, icon: Icon }) => (
              <Chip
                key={type}
                value={type}
                radius="md"
                icon={<Icon size={14} />}
              >
                {label}
              </Chip>
            ))}
          </Group>
        </Chip.Group>
      </Input.Wrapper>

      {field && (
        <MultiSelect
          key={audienceType}
          label={field.label}
          description="Choose one or more, or type names separated by commas."
          placeholder={targets.length ? "" : field.placeholder}
          data={options[audienceType]}
          value={targets}
          onChange={(next) => choose(next)}
          searchValue={search}
          onSearchChange={handleSearch}
          error={notFound || error}
          searchable
          hidePickedOptions
          rightSection={searchingUsers ? <Loader size="xs" /> : null}
          nothingFoundMessage={
            audienceType === "individual"
              ? "Type to search for users"
              : "Nothing found"
          }
          required
        />
      )}
    </>
  );
}

AudienceSelector.propTypes = {
  value: PropTypes.shape({
    audienceType: PropTypes.string.isRequired,
    targets: PropTypes.arrayOf(PropTypes.string).isRequired,
  }).isRequired,
  onChange: PropTypes.func.isRequired,
  error: PropTypes.string,
};

AudienceSelector.defaultProps = {
  error: null,
};

export default AudienceSelector;

import { useCallback, useEffect, useState } from "react";
import { Button, Center, Loader, Stack } from "@mantine/core";
import axios from "axios";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";

import { ErrorState } from "../../ui/components/ErrorState";

export const authHeaders = () => ({
  Authorization: `Token ${localStorage.getItem("authToken")}`,
});

// The server answers for the role the reader is acting in, so a change of role
// asks again.
export function useScholarData(url) {
  const role = useSelector((state) => state.user.role);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError(null);
    axios
      .get(url, { headers: authHeaders(), signal: controller.signal })
      .then((response) => setData(response.data))
      .catch((e) => {
        if (!controller.signal.aborted) setError(e);
      });
    return () => controller.abort();
  }, [url, role, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { data, setData, error, retry };
}

// What stands in for the table until there is data.
export function ScholarDataState({ error, title, onRetry }) {
  if (error) {
    return (
      <Stack align="flex-start">
        <ErrorState error={error} title={title} />
        <Button variant="light" onClick={onRetry}>
          Try again
        </Button>
      </Stack>
    );
  }
  return (
    <Center py="xl">
      <Loader size="sm" aria-label="Loading" />
    </Center>
  );
}

ScholarDataState.propTypes = {
  error: PropTypes.oneOfType([PropTypes.instanceOf(Error), PropTypes.object]),
  title: PropTypes.string.isRequired,
  onRetry: PropTypes.func.isRequired,
};

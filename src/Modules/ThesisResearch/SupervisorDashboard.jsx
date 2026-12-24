import React, { useState, useEffect, useCallback } from "react";
import { Card, Title, Center, Loader, Button, Alert } from "@mantine/core";
import { showNotification } from "@mantine/notifications";
import { IconAlertCircle } from "@tabler/icons-react";
import axios from "axios";
import ThesisReviewTabs from "./ThesisReviewTabs";
import SupervisorReviewModal from "./SupervisorReviewModal";
import { supervisorDashboardRoute } from "../../routes/academicRoutes";

export default function SupervisorDashboard() {
  const [data, setData] = useState({ pending: [], forwarded: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);

  const fetchData = useCallback(async () => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      setError(new Error("Authentication required. Please log in."));
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const headers = { Authorization: `Token ${token}` };
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000);

      const res = await axios.get(supervisorDashboardRoute, {
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      setData(res.data || { pending: [], forwarded: [] });
      setError(null);
    } catch (e) {
      if (axios.isCancel(e)) {
        setError(new Error("Request timeout. Please try again."));
      } else if (e.response?.status === 401) {
        setError(new Error("Session expired. Please log in again."));
      } else if (e.response?.status === 403) {
        setError(new Error("Access denied. Insufficient permissions."));
      } else {
        setError(
          new Error(
            e.response?.data?.detail ||
              e.message ||
              "Failed to load dashboard data",
          ),
        );
      }
      showNotification({
        title: "Error",
        message: e.response?.data?.detail || e.message || "Failed to load data",
        color: "red",
        icon: <IconAlertCircle />,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleRefresh = useCallback(() => {
    setSelected(null);
    fetchData();
  }, [fetchData]);

  if (loading) {
    return (
      <Center style={{ height: 200 }}>
        <Loader size="lg" aria-label="Loading dashboard data" />
      </Center>
    );
  }

  if (error) {
    return (
      <Alert
        icon={<IconAlertCircle size={16} />}
        title="Error"
        color="red"
        withCloseButton
        onClose={() => setError(null)}
      >
        {error.message}
        <Button size="xs" variant="outline" onClick={fetchData} mt="sm">
          Retry
        </Button>
      </Alert>
    );
  }

  return (
    <Card shadow="sm" p="lg" radius="md" withBorder>
      <Title order={3} mb="md" ta="center">
        Supervisor Dashboard
      </Title>

      <ThesisReviewTabs
        pending={data.pending}
        reviewed={[
          { value: "forwarded", label: "Forwarded", proposals: data.forwarded },
        ]}
        onOpen={setSelected}
        openLabel={(t) => (t.my_consent_given ? "Review" : "Consent")}
      />

      {selected && (
        <SupervisorReviewModal
          thesis={selected}
          onClose={() => setSelected(null)}
          refresh={handleRefresh}
        />
      )}
    </Card>
  );
}

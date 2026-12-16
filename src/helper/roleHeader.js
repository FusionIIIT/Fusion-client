// Sends the role the user is acting as (the role picker in the top bar) with
// every write to Fusion, as the X-Fusion-Role header. The server checks it
// against the roles the user holds and records it with each change, for the
// System Admin's User activity page (Fusion/audit.py). Reads get nothing.
import axios from "axios";

import { host } from "../routes/globalRoutes";

const WRITES = ["POST", "PUT", "PATCH", "DELETE"];
const NO_ROLE = ["", "Guest-User"];
// A header value outside Latin-1 (an en dash, Hindi) makes the browser refuse the
// whole request; such a role is left out and the server falls back to the request body.
const HEADER_SAFE = /^[\x20-\x7e\xa0-\xff]*$/;

function isRelative(url) {
  return url.startsWith("/") && !url.startsWith("//");
}

function isFusion(url, apiHost) {
  const target = String(url || "");
  if (isRelative(target)) return true;
  // An empty host means same-origin (production): only relative URLs are Fusion's.
  return Boolean(apiHost) && target.startsWith(apiHost);
}

export function installRoleHeader(
  store,
  axiosInstance = axios,
  apiHost = host,
) {
  const id = axiosInstance.interceptors.request.use((config) => {
    const method = String(config.method || "GET").toUpperCase();
    const url =
      config.baseURL && !/^https?:|^\/\//.test(config.url || "")
        ? `${config.baseURL}${config.url || ""}`
        : config.url;
    const role = store.getState()?.user?.role ?? "";
    if (
      WRITES.includes(method) &&
      !NO_ROLE.includes(role) &&
      HEADER_SAFE.test(role) &&
      isFusion(url, apiHost)
    ) {
      config.headers.set("X-Fusion-Role", role);
    }
    return config;
  });
  return () => axiosInstance.interceptors.request.eject(id);
}

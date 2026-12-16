import axios from "axios";
import { describe, expect, it } from "vitest";

import { installRoleHeader } from "./roleHeader";

const HOST = "http://127.0.0.1:8000";

// A redux-like store whose role the test can change.
function fakeStore(role) {
  const state = { user: { role } };
  return {
    getState: () => state,
    setRole: (next) => {
      state.user.role = next;
    },
  };
}

// An axios instance that never touches the network and remembers each request's headers.
function recordingAxios() {
  const seen = [];
  const instance = axios.create({
    adapter: (config) => {
      seen.push(config.headers);
      return Promise.resolve({
        data: {},
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      });
    },
  });
  return { instance, seen };
}

const roleOf = (headers) => headers.get("X-Fusion-Role");

describe("installRoleHeader", () => {
  it("adds the acting role to writes to Fusion", async () => {
    const { instance, seen } = recordingAxios();
    installRoleHeader(fakeStore("HOD (CSE)"), instance, HOST);
    await instance.post(`${HOST}/examination/api/x/`, {});
    expect(roleOf(seen[0])).toBe("HOD (CSE)");
  });

  it("leaves reads alone", async () => {
    const { instance, seen } = recordingAxios();
    installRoleHeader(fakeStore("HOD (CSE)"), instance, HOST);
    await instance.get(`${HOST}/examination/api/x/`);
    expect(roleOf(seen[0])).toBeFalsy();
  });

  it("never sends the role to another site", async () => {
    const { instance, seen } = recordingAxios();
    installRoleHeader(fakeStore("HOD (CSE)"), instance, HOST);
    await instance.post("https://other.example/x", {});
    expect(roleOf(seen[0])).toBeFalsy();
  });

  it("sends nothing for a guest", async () => {
    const { instance, seen } = recordingAxios();
    installRoleHeader(fakeStore("Guest-User"), instance, HOST);
    await instance.post(`${HOST}/api/x/`, {});
    expect(roleOf(seen[0])).toBeFalsy();
  });

  it("reads the role at request time", async () => {
    const { instance, seen } = recordingAxios();
    const store = fakeStore("student");
    installRoleHeader(store, instance, HOST);
    await instance.patch(`${HOST}/api/x/`, {});
    store.setRole("acadadmin");
    await instance.delete(`${HOST}/api/x/`);
    expect(seen.map(roleOf)).toEqual(["student", "acadadmin"]);
  });

  it("with a same-origin host (production), only relative URLs count", async () => {
    const { instance, seen } = recordingAxios();
    installRoleHeader(fakeStore("HOD (CSE)"), instance, "");
    await instance.put("/api/x/", {});
    await instance.put("https://other.example/x", {});
    await instance.put("//other.example/x", {});
    expect(roleOf(seen[0])).toBe("HOD (CSE)");
    expect(roleOf(seen[1])).toBeFalsy();
    expect(roleOf(seen[2])).toBeFalsy();
  });

  it("leaves out a role a browser cannot send as a header, so the write still goes", async () => {
    const { instance, seen } = recordingAxios();
    const eject = installRoleHeader(fakeStore("HOD – CSE"), instance, HOST);
    await instance.post("/examination/api/x/", {});
    expect(roleOf(seen[0])).toBeUndefined();
    eject();
  });
});

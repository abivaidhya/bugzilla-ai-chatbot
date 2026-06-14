const axios = require("axios");
const { config } = require("../config/config");

const client = axios.create({
  baseURL: config.bugzillaBaseUrl,
  timeout: 10000,
});
function authParams() {
  return config.bugzillaApiKey
    ? { api_key: config.bugzillaApiKey }
    : {};
}

/*
function makeMockBug({ id, summary, status, severity, priority, product, component }) {
  const created = new Date(Date.now() - 1000 * 60 * 60 * 24 * (id % 14));
  const changed = new Date(created.getTime() + 1000 * 60 * 30 * (id % 48));

  return {
    id,
    summary,
    status,
    severity,
    priority,
    product,
    component,
    version: "unspecified",
    creator: "reporter@example.com",
    assigned_to: "triage@example.com",
    cc: ["qa@example.com"],
    creation_time: created.toISOString(),
    last_change_time: changed.toISOString(),
  };
}
*/
const bugzillaService = {
  /*
  async searchBugs(filters = {}) {
    // Merge auth params with incoming filters
    const params = {
      ...authParams(),
      ...filters,
  };
    try {
      console.log(
        "FULL URL:",
        `${client.defaults.baseURL}/bug`
      );
      console.log(
        "REQUEST PARAMS:",
        JSON.stringify(params, null, 2)
      );

      const response = await client.get("/bug", {
        params: {
          id: 35
        }
      });
      return response.data.bugs || [];
    } catch (error) {
      console.error("BUGZILLA RESPONSE:",JSON.stringify(error.response?.data, null, 2));
      throw error;
    }
  },
  */
  async searchBugs(filters = {}) {
    const params = {
      ...authParams(),
      limit: 10,
    };
  
    if (filters.severity) {
      params.severity = filters.severity;
    }
  
    if (filters.status) {
      params.status = filters.status;
    }
  
    if (filters.product) {
      params.product = filters.product;
    }
  
    if (filters.created_within_days) {
      const days = Number(filters.created_within_days);
  
      if (!Number.isNaN(days)) {
        const date = new Date();
        date.setDate(date.getDate() - days);
  
        params.creation_time = date.toISOString();
      }
    }
  
    // IMPORTANT FIX
    // Mozilla Bugzilla requires at least one search field
    if (Object.keys(filters).length === 0) {
      params.quicksearch = "firefox";
    }
  
    console.log("FINAL BUGZILLA PARAMS:", JSON.stringify(params, null, 2));
  
    try {
      const response = await client.get("/bug", {
        params,
      });
  
      return response.data.bugs || [];
    } catch (error) {
      console.error("BUGZILLA STATUS:", error.response?.status);
      console.error(
        "BUGZILLA RESPONSE:",
        JSON.stringify(error.response?.data, null, 2)
      );
  
      throw error;
    }
  },
  async getBug(bugId) {
    const response = await client.get(`/bug/${bugId}`, {
      params: authParams(),
    });

    return response.data.bugs?.[0] || null;
  },

  async createBug(payload) {
    const response = await client.post(
      "/bug",
      {
        product: payload.product,
        component: payload.component,
        summary: payload.summary,
        description: payload.description,
        severity: payload.severity || "normal",
      },
      {
        params: authParams(),
      }
    );

    return response.data;
  },

  async updateBug(bugId, payload) {
    const response = await client.put(
      `/bug/${bugId}`,
      payload,
      {
        params: authParams(),
      }
    );

    return response.data;
  },
};

/*
function matchesFilters(bug, filters) {
  if (!filters || typeof filters !== "object") return true;
  if (filters.severity && String(bug.severity).toLowerCase() !== String(filters.severity).toLowerCase()) {
    return false;
  }
  if (filters.status && String(bug.status).toLowerCase() !== String(filters.status).toLowerCase()) {
    return false;
  }
  if (filters.product && String(bug.product).toLowerCase() !== String(filters.product).toLowerCase()) {
    return false;
  }
  if (filters.component && String(bug.component).toLowerCase() !== String(filters.component).toLowerCase()) {
    return false;
  }
  if (filters.created_within_days) {
    const days = Number(filters.created_within_days);
    if (Number.isFinite(days)) {
      const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
      if (new Date(bug.creation_time).getTime() < cutoff) return false;
    }
  }
  return true;
}

const MOCK_DB = {
  bugs: [
    makeMockBug({
      id: 12345,
      summary: "Login fails with 500 when MFA enabled",
      status: "NEW",
      severity: "high",
      priority: "P1",
      product: "WebApp",
      component: "Auth",
    }),
    makeMockBug({
      id: 12346,
      summary: "Intermittent API timeouts on /v1/search",
      status: "ASSIGNED",
      severity: "high",
      priority: "P2",
      product: "Backend",
      component: "Search",
    }),
    makeMockBug({
      id: 12347,
      summary: "UI misalignment on settings page",
      status: "NEW",
      severity: "low",
      priority: "P3",
      product: "WebApp",
      component: "UI",
    }),
    makeMockBug({
      id: 12348,
      summary: "Crash when exporting report to CSV",
      status: "REOPENED",
      severity: "medium",
      priority: "P2",
      product: "WebApp",
      component: "Reports",
    }),
  ],
  nextId: 20000,
};

const bugzillaService = {
  async searchBugs(filters = {}, { requestId, log } = {}) {
    log?.info?.({ requestId, filters }, "Mock Bugzilla searchBugs");
    await sleep(120);

    const bugs = MOCK_DB.bugs.filter((b) => matchesFilters(b, filters));
    return { bugs };
  },

  async getBug(bugId, { requestId, log } = {}) {
    log?.info?.({ requestId, bugId }, "Mock Bugzilla getBug");
    await sleep(90);

    const id = Number(bugId);
    const bug = MOCK_DB.bugs.find((b) => b.id === id);

    if (!bug) {
      return { bugs: [] };
    }

    return {
      bugs: [
        {
          ...bug,
          comments: [
            {
              id: 1,
              creator: "reporter@example.com",
              creation_time: bug.creation_time,
              text: "Initial report. Steps to reproduce: ... Expected: ... Actual: ...",
            },
            {
              id: 2,
              creator: "triage@example.com",
              creation_time: nowIso(),
              text: "Triage: confirming issue; assigning to team.",
            },
          ],
        },
      ],
    };
  },

  async createBug(payload = {}, { requestId, log } = {}) {
    log?.info?.({ requestId, payloadKeys: Object.keys(payload || {}) }, "Mock Bugzilla createBug");
    await sleep(160);

    const id = MOCK_DB.nextId++;
    const bug = makeMockBug({
      id,
      summary: payload.summary || payload.title || "Untitled bug",
      status: "NEW",
      severity: payload.severity || "normal",
      priority: payload.priority || "P3",
      product: payload.product || "WebApp",
      component: payload.component || "General",
    });

    MOCK_DB.bugs.unshift(bug);
    return { id };
  },

  async updateBug(bugId, payload = {}, { requestId, log } = {}) {
    log?.info?.(
      { requestId, bugId, payloadKeys: Object.keys(payload || {}) },
      "Mock Bugzilla updateBug"
    );
    await sleep(140);

    const id = Number(bugId);
    const idx = MOCK_DB.bugs.findIndex((b) => b.id === id);
    if (idx === -1) {
      return { ok: false, message: "Bug not found", ids: [id] };
    }

    const current = MOCK_DB.bugs[idx];
    const updated = {
      ...current,
      ...payload,
      // normalize common fields
      status: payload.status || current.status,
      summary: payload.summary || current.summary,
      last_change_time: nowIso(),
    };
    MOCK_DB.bugs[idx] = updated;

    return { ok: true, ids: [id], changes: Object.keys(payload || {}) };
  },
};

*/

module.exports = { bugzillaService }; 


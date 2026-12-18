/*
 * L2 Approval Widget - dynamic Zoho People implementation
 * Form: field_service_job
 * Queue status: Pending L2
 * Approve: Approved - Ready for Payroll
 * Send back: Returned for Correction
 *
 * Read/write operations use the Zoho People embedded widget SDK.
 * No sample jobs or hardcoded employee data are used.
 */

const CONFIG = {
  formName: "field_service_job",
  pageSize: 200,
  maxPages: 50,
  pendingStatus: "Pending L2",
  approvedStatus: "Approved - Ready for Payroll",
  returnedStatus: "Returned for Correction",
  statusFieldCandidates: ["job_status", "Job Status"],
  noteFieldCandidates: [
    "l2_approval_note",
    "manager_note",
    "correction_note",
    "remarks",
    "Remarks"
  ]
};

const state = {
  allJobs: [],
  visibleJobs: [],
  selectedMonth: "",
  selectedEmployee: "",
  search: "",
  currentJob: null,
  components: [],
  statusField: "job_status",
  noteField: null,
  busy: false
};

const $ = id => document.getElementById(id);
const norm = v =>
  String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

function value(record, candidates, fallback = "") {
  if (!record || typeof record !== "object") return fallback;

  const keys = Object.keys(record);

  for (const candidate of candidates) {
    const match = keys.find(k => norm(k) === norm(candidate));

    if (
      match !== undefined &&
      record[match] !== null &&
      record[match] !== undefined
    ) {
      return record[match];
    }
  }

  return fallback;
}

function numeric(v) {
  if (v === null || v === undefined || v === "") return 0;

  const n = Number(
    String(v).replace(/,/g, "").replace(/[^\d.-]/g, "")
  );

  return Number.isFinite(n) ? n : 0;
}

function safe(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function money(v) {
  return "AED " + numeric(v).toLocaleString("en-AE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function hours(v) {
  return numeric(v).toFixed(1);
}

function setNotice(message, type = "info") {
  const el = $("statusMessage");

  if (el) {
    el.className = `notice ${type}`;
    el.textContent = message;
  }
}

function responseRows(response) {
  if (Array.isArray(response)) return response;
  if (response && Array.isArray(response.data)) return response.data;
  if (response && Array.isArray(response.records)) return response.records;

  return [];
}

function recordId(record) {
  const direct = value(record, [
    "recordId",
    "recordid",
    "Zoho_ID",
    "ID",
    "id",
    "Record ID",
    "t_14996000000085479_PK"
  ], "");

  return String(direct || "");
}

function lookupText(v) {
  if (v && typeof v === "object") {
    return String(
      v.name ||
      v.display_value ||
      v.value ||
      v.Employee ||
      ""
    );
  }

  return String(v ?? "");
}

function employeeName(job) {
  return lookupText(
    value(job, [
      "employee1",
      "Employee",
      "Employee Name",
      "employee"
    ], "Unassigned")
  ) || "Unassigned";
}

function jobLabel(job) {
  return String(
    value(job, [
      "job_number",
      "job_name",
      "Job Number",
      "Job Name",
      "Name",
      "name",
      "recordId"
    ], recordId(job) || "Field Service Job")
  );
}

function monthKey(raw) {
  if (!raw) return "";

  const s = String(raw).trim();

  let m = s.match(/^(\d{4})-(\d{1,2})/);

  if (m) {
    return `${m[1]}-${String(m[2]).padStart(2, "0")}`;
  }

  m = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[-\s,]?(\d{4})$/);

  if (m) {
    const months = [
      "jan", "feb", "mar", "apr", "may", "jun",
      "jul", "aug", "sep", "oct", "nov", "dec"
    ];

    const ix = months.indexOf(m[2].toLowerCase());

    if (ix >= 0) {
      return `${m[3]}-${String(ix + 1).padStart(2, "0")}`;
    }
  }

  m = s.match(/^([A-Za-z]{3})[-\s](\d{4})$/);

  if (m) {
    const months = [
      "jan", "feb", "mar", "apr", "may", "jun",
      "jul", "aug", "sep", "oct", "nov", "dec"
    ];

    const ix = months.indexOf(m[1].toLowerCase());

    if (ix >= 0) {
      return `${m[2]}-${String(ix + 1).padStart(2, "0")}`;
    }
  }

  const d = new Date(s);

  if (!Number.isNaN(d.getTime())) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }

  return s;
}

function getJob(job) {
  const normal = numeric(value(job, [
    "total_normal_hours1",
    "total_normal_hours",
    "Normal Hours",
    "normal_hours"
  ], 0));

  const ot = numeric(value(job, [
    "total_ot_hours1",
    "total_ot_hours",
    "OT Hours",
    "overtime_hours"
  ], 0));

  const total =
    numeric(value(job, [
      "total_job_hours1",
      "total_job_hours",
      "Total Hours"
    ], normal + ot)) || normal + ot;

  return {
    raw: job,
    id: recordId(job),
    label: jobLabel(job),
    employee: employeeName(job),
    workMonth: monthKey(value(job, [
      "work_month",
      "Work Month"
    ], "")),
    status: String(value(job, [
      "job_status",
      "Job Status"
    ], "")).trim(),
    normal,
    ot,
    total,
    cost: numeric(value(job, [
      "total_job_cost",
      "Total Job Cost",
      "Job Cost"
    ], 0)),
    project: value(job, [
      "project_id",
      "Project ID",
      "project",
      "Project"
    ], "—"),
    projectName: value(job, [
      "project_name",
      "Project Name",
      "vessel_name",
      "Vessel Name"
    ], "—"),
    remarks: value(job, [
      "remarks",
      "Remarks",
      "job_description",
      "Job Description"
    ], "")
  };
}

/* Fetch all Field Service Job records */

async function fetchAllJobs() {
  const all = [];

  for (let page = 0; page < CONFIG.maxPages; page++) {
    const response = await ZOHO.People.API.getBulkRecords({
      formName: CONFIG.formName,
      startIndex: page * CONFIG.pageSize,
      limit: CONFIG.pageSize
    });

    const batch = responseRows(response);

    all.push(...batch);

    if (batch.length < CONFIG.pageSize) break;

    if (page === CONFIG.maxPages - 1) {
      console.warn(
        "L2 widget reached the configured pagination cap."
      );
    }
  }

  return all;
}

/* Discover actual form field names */

async function discoverFields() {
  try {
    state.components =
      await ZOHO.People.API.getFormComponents({
        formName: CONFIG.formName
      });

    const components = Array.isArray(state.components)
      ? state.components
      : [];

    const findLabel = candidates => {
      const found = components.find(c => {
        const label = c.labelname || c.labelName || "";
        const display = c.displayname || c.displayName || "";

        return candidates.some(
          x => norm(x) === norm(label) ||
               norm(x) === norm(display)
        );
      });

      return found
        ? (found.labelname || found.labelName || found.displayname)
        : null;
    };

    state.statusField =
      findLabel(CONFIG.statusFieldCandidates) || "job_status";

    state.noteField =
      findLabel(CONFIG.noteFieldCandidates);

  } catch (e) {
    console.warn(
      "Could not discover form components; using configured API field names.",
      e
    );
  }
}

/* Filter pending L2 jobs */

function filteredJobs() {
  return state.allJobs.map(getJob).filter(j => {
    if (j.status !== CONFIG.pendingStatus) return false;

    if (
      state.selectedMonth &&
      j.workMonth !== state.selectedMonth
    ) {
      return false;
    }

    if (
      state.selectedEmployee &&
      j.employee !== state.selectedEmployee
    ) {
      return false;
    }

    const q = state.search.toLowerCase();

    if (
      q &&
      !`${j.label} ${j.employee} ${j.project} ${j.projectName}`
        .toLowerCase()
        .includes(q)
    ) {
      return false;
    }

    return true;
  });
}

function groupByEmployee(jobs) {
  const map = new Map();

  jobs.forEach(j => {
    if (!map.has(j.employee)) {
      map.set(j.employee, {
        employee: j.employee,
        count: 0,
        normal: 0,
        ot: 0,
        total: 0,
        cost: 0
      });
    }

    const x = map.get(j.employee);

    x.count++;
    x.normal += j.normal;
    x.ot += j.ot;
    x.total += j.total;
    x.cost += j.cost;
  });

  return [...map.values()].sort(
    (a, b) => a.employee.localeCompare(b.employee)
  );
}

/* Render dashboard */

function render() {
  const jobs = filteredJobs();

  state.visibleJobs = jobs;

  const groups = groupByEmployee(jobs);

  const total = {
    count: jobs.length,
    normal: 0,
    ot: 0,
    hours: 0,
    cost: 0
  };

  jobs.forEach(j => {
    total.normal += j.normal;
    total.ot += j.ot;
    total.hours += j.total;
    total.cost += j.cost;
  });

  $("employeeCount").textContent = groups.length;
  $("jobCount").textContent = total.count;
  $("hoursTotal").textContent = hours(total.hours);
  $("costTotal").textContent = money(total.cost);
  $("recordCount").textContent = `${jobs.length} pending jobs`;

  const currentEmployee = $("employeeFilter").value;

  const employeeNames = [
    ...new Set(
      state.allJobs
        .map(getJob)
        .filter(j =>
          j.status === CONFIG.pendingStatus &&
          (!state.selectedMonth ||
            j.workMonth === state.selectedMonth)
        )
        .map(j => j.employee)
    )
  ].sort();

  $("employeeFilter").innerHTML =
    `<option value="">All employees</option>` +
    employeeNames.map(n =>
      `<option value="${safe(n)}">${safe(n)}</option>`
    ).join("");

  $("employeeFilter").value =
    employeeNames.includes(currentEmployee)
      ? currentEmployee
      : "";

  $("summaryRows").innerHTML = groups.length
    ? groups.map(g => `
      <tr>
        <td><strong>${safe(g.employee)}</strong></td>
        <td>${g.count}</td>
        <td>${hours(g.normal)}</td>
        <td>${hours(g.ot)}</td>
        <td><b>${hours(g.total)}</b></td>
        <td>${money(g.cost)}</td>
        <td><span class="status-pill">${CONFIG.pendingStatus}</span></td>
        <td>
          <button class="small-btn review"
            data-employee="${safe(g.employee)}">
            View jobs
          </button>
        </td>
      </tr>
    `).join("")
    : `
      <tr>
        <td colspan="8" class="empty">
          No jobs with status “${safe(CONFIG.pendingStatus)}”
          found for the selected filters.
        </td>
      </tr>
    `;

  $("summaryFoot").innerHTML = jobs.length
    ? `
      <tr>
        <td>Total (${groups.length} employees)</td>
        <td>${total.count}</td>
        <td>${hours(total.normal)}</td>
        <td>${hours(total.ot)}</td>
        <td>${hours(total.hours)}</td>
        <td>${money(total.cost)}</td>
        <td colspan="2"></td>
      </tr>
    `
    : "";

  $("jobRows").innerHTML = jobs.length
    ? jobs.map(j => `
      <tr>
        <td>
          <button class="link-btn" data-open="${safe(j.id)}">
            ${safe(j.label)}
          </button>
        </td>
        <td>${safe(j.employee)}</td>
        <td>${safe(j.workMonth || "—")}</td>
        <td>${hours(j.normal)}</td>
        <td>${hours(j.ot)}</td>
        <td><b>${hours(j.total)}</b></td>
        <td>${money(j.cost)}</td>
        <td><span class="status-pill">${safe(j.status)}</span></td>
        <td>
          <div class="row-actions">
            <button class="small-btn review"
              data-open="${safe(j.id)}">
              Review
            </button>
          </div>
        </td>
      </tr>
    `).join("")
    : `
      <tr>
        <td colspan="9" class="empty">No pending L2 jobs.</td>
      </tr>
    `;
}

function showList() {
  $("listView").classList.remove("hidden");
  $("detailView").classList.add("hidden");

  state.currentJob = null;

  render();
}

/* Open individual job */

async function showJob(jobId) {
  const j = state.allJobs
    .map(getJob)
    .find(x => x.id === String(jobId));

  if (!j) {
    setNotice(
      "Could not identify the selected job record. Check the record ID returned by getBulkRecords.",
      "error"
    );
    return;
  }

  state.currentJob = j;

  $("listView").classList.add("hidden");

  const detail = $("detailView");

  detail.classList.remove("hidden");

  detail.innerHTML = `
    <div class="detail-header">
      <div>
        <button id="backBtn" class="back-btn">
          ← Back to L2 queue
        </button>
        <h2 style="margin-top:14px">
          ${safe(j.label)} · ${safe(j.employee)}
        </h2>
      </div>
      <span class="status-pill">${safe(j.status)}</span>
    </div>
    <div class="notice info">
      Loading the latest job record and Daily Entries…
    </div>
  `;

  $("backBtn").addEventListener("click", showList);

  try {
    const [recordData, sectionData] = await Promise.all([
      ZOHO.People.API.getFormRecord({
        formName: CONFIG.formName,
        recordId: j.id
      }),

      ZOHO.People.API.getFormDatabySection({
        formName: CONFIG.formName,
        recordId: j.id
      })
    ]);

    renderJobDetail(
      j,
      recordData || j.raw,
      sectionData || {}
    );

  } catch (e) {
    console.error("Job detail fetch failed", e);

    renderJobDetail(j, j.raw, {});

    setNotice(
      "Job details loaded from the queue record, but the full section/daily-entry fetch failed. Check the browser console and form permissions.",
      "warning"
    );
  }
}

/* Find Daily Entries tabular section */

function findDailyEntries(sectionData) {
  const roots = Array.isArray(sectionData)
    ? sectionData
    : [sectionData];

  for (const root of roots) {
    if (!root || typeof root !== "object") continue;

    const sections = root.tabularSections || root;

    if (!sections || typeof sections !== "object") continue;

    for (const [key, val] of Object.entries(sections)) {
      if (
        norm(key).includes("dailyentr") &&
        Array.isArray(val)
      ) {
        return val;
      }
    }
  }

  for (const root of roots) {
    if (!root || typeof root !== "object") continue;

    const sections = root.tabularSections || root;

    const arrays = Object.values(sections).filter(Array.isArray);

    if (arrays.length) return arrays[0];
  }

  return [];
}

/* Render job detail */

function renderJobDetail(j, record, sectionData) {
  const detail = $("detailView");

  const daily = findDailyEntries(sectionData);

  const data = {
    ...j.raw,
    ...record
  };

  const fields = [
    ["Employee", lookupText(value(data, ["employee1", "Employee"], j.employee))],
    ["Work month", value(data, ["work_month", "Work Month"], j.workMonth || "—")],
    ["Job status", value(data, ["job_status", "Job Status"], j.status)],
    ["Normal hours", hours(value(data, ["total_normal_hours1", "total_normal_hours"], j.normal))],
    ["OT hours", hours(value(data, ["total_ot_hours1", "total_ot_hours"], j.ot))],
    ["Total hours", hours(value(data, ["total_job_hours1", "total_job_hours"], j.total))],
    ["Job cost", money(value(data, ["total_job_cost", "Total Job Cost"], j.cost))],
    ["Project", value(data, ["project_id", "Project ID", "project", "Project"], j.project)],
    ["Project / vessel", value(data, ["project_name", "Project Name", "vessel_name"], j.projectName)],
    ["Remarks", value(data, ["remarks", "Remarks", "job_description"], j.remarks || "—")]
  ];

  const dailyRows = daily.map(row => ({
    date: value(row, ["date", "entry_date", "Date"], "—"),
    start: value(row, ["start_time", "from_time", "Start Time"], "—"),
    end: value(row, ["end_time", "to_time", "End Time"], "—"),
    normal: value(row, ["normal_hours", "Normal Hours"], "—"),
    ot: value(row, ["overtime_hours", "ot_hours", "OT Hours"], "—"),
    dry: value(row, ["dry_dock", "Dry Dock"], "—"),
    long: value(row, ["long_trip", "Long Trip"], "—"),
    out: value(row, ["outstation_type", "Outstation Type"], "—"),
    total: value(row, ["day_total", "Day Total"], "—")
  }));

  const costBreakdown = value(
    data,
    ["cost_breakdown", "Cost Breakdown"],
    ""
  );

  detail.innerHTML = `
    <div class="detail-header">
      <div>
        <button id="backBtn" class="back-btn">
          ← Back to L2 queue
        </button>
        <h2 style="margin-top:14px">
          ${safe(j.label)} · ${safe(j.employee)}
        </h2>
      </div>
      <span class="status-pill">${safe(j.status)}</span>
    </div>

    <div class="detail-grid">
      ${fields.map(([label, val]) => `
        <div class="detail-field">
          <label>${safe(label)}</label>
          <strong>${safe(val)}</strong>
        </div>
      `).join("")}
    </div>

    <section class="panel">
      <div class="panel-heading">
        <h3>Daily Entries · Read only</h3>
        <span class="muted">${dailyRows.length} rows</span>
      </div>

      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Start</th>
              <th>End</th>
              <th>Normal hrs</th>
              <th>OT hrs</th>
              <th>Dry dock</th>
              <th>Long trip</th>
              <th>Outstation</th>
              <th>Day total</th>
            </tr>
          </thead>

          <tbody>
            ${dailyRows.length
              ? dailyRows.map(r => `
                <tr>
                  <td>${safe(r.date)}</td>
                  <td>${safe(r.start)}</td>
                  <td>${safe(r.end)}</td>
                  <td>${safe(r.normal)}</td>
                  <td>${safe(r.ot)}</td>
                  <td>${safe(r.dry)}</td>
                  <td>${safe(r.long)}</td>
                  <td>${safe(r.out)}</td>
                  <td>${safe(r.total)}</td>
                </tr>
              `).join("")
              : `
                <tr>
                  <td colspan="9" class="empty">
                    No Daily Entries returned. Verify the tabular section name and form access.
                  </td>
                </tr>
              `
            }
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel">
      <h3>System cost breakdown</h3>
      <div>
        ${costBreakdown
          ? safe(costBreakdown).replace(/\|\|/g, "<br>")
          : "No cost breakdown available on this record."
        }
      </div>
    </section>

    <section class="panel">
      <h3>L2 decision</h3>

      <label for="managerNote">
        Manager note (required when sending back)
      </label>

      <textarea
        id="managerNote"
        class="note-input"
        placeholder="Enter the reason for returning this job for correction…"
      ></textarea>

      <p class="note-help">
        ${
          state.noteField
            ? "The note will be saved in the detected field: " + safe(state.noteField)
            : "No dedicated L2 note field was detected. The status can be changed, but the note will not be saved to the record unless a note field is configured."
        }
      </p>

      <div class="detail-actions" style="margin-top:14px">
        <button id="approveBtn" class="btn btn-green">
          Approve L2
        </button>

        <button id="sendBackBtn" class="btn btn-red">
          Send Back for Correction
        </button>
      </div>
    </section>
  `;

  $("backBtn").addEventListener("click", showList);

  $("approveBtn").addEventListener(
    "click",
    () => performDecision("approve")
  );

  $("sendBackBtn").addEventListener(
    "click",
    () => performDecision("return")
  );
}

/* L2 approve / return action */

async function performDecision(action) {
  if (state.busy || !state.currentJob) return;

  const j = state.currentJob;

  if (j.status !== CONFIG.pendingStatus) {
    setNotice(
      "This job is no longer Pending L2. Refresh the queue before taking action.",
      "warning"
    );
    return;
  }

  if (!j.id) {
    setNotice(
      "Record ID was not returned for this job. No update was attempted.",
      "error"
    );
    return;
  }

  const note = $("managerNote")?.value.trim() || "";

  if (action === "return" && !note) {
    $("managerNote").focus();

    setNotice(
      "Please enter a manager note before sending the job back.",
      "warning"
    );

    return;
  }

  const newStatus = action === "approve"
    ? CONFIG.approvedStatus
    : CONFIG.returnedStatus;

  const confirmText = action === "approve"
    ? `Approve ${j.label} for payroll eligibility?`
    : `Send ${j.label} back for correction?`;

  if (!window.confirm(confirmText)) return;

  state.busy = true;

  $("approveBtn").disabled = true;
  $("sendBackBtn").disabled = true;

  setNotice(`Updating ${j.label}… please wait.`);

  try {
    const input = {};

    input[state.statusField] = newStatus;

    if (action === "return" && state.noteField) {
      input[state.noteField] = note;
    }

    const response = await ZOHO.People.API.updateFormData({
      formName: CONFIG.formName,
      recordId: j.id,
      input
    });

    const responseText = JSON.stringify(response || {});

    const success = (
      responseText.includes("Successfully Updated") ||
      responseText.includes("Data updated successfully") ||
      (
        response &&
        (
          response.status === 0 ||
          response.code === 0 ||
          response.result?.message === "Successfully Updated"
        )
      )
    );

    if (!success) {
      throw new Error(
        responseText || "Zoho People did not confirm the update."
      );
    }

    setNotice(
      action === "approve"
        ? `${j.label} approved. Job status is now ${newStatus}.`
        : `${j.label} returned. Job status is now ${newStatus}${
            state.noteField
              ? " and the note was saved."
              : "; note was not saved because no note field was detected."
          }`,
      "success"
    );

    await reloadJobs(false);

    showList();

  } catch (e) {
    console.error("L2 decision update failed", e);

    setNotice(
      `Update failed for ${j.label}: ${e.message || String(e)}. The job was not removed from the queue.`,
      "error"
    );

    $("approveBtn").disabled = false;
    $("sendBackBtn").disabled = false;

  } finally {
    state.busy = false;
  }
}

/* Reload queue */

async function reloadJobs(showMessage = true) {
  if (state.busy) return;

  $("refreshBtn").disabled = true;

  if (showMessage) {
    setNotice("Fetching Field Service Jobs from Zoho People…");
  }

  try {
    const raw = await fetchAllJobs();

    state.allJobs = raw;

    const pending = raw
      .map(getJob)
      .filter(j => j.status === CONFIG.pendingStatus);

    const noIds = pending.filter(j => !j.id).length;

    render();

    if (showMessage) {
      setNotice(
        `Loaded ${raw.length} Field Service Job records. ` +
        `${pending.length} currently have status “${CONFIG.pendingStatus}”.` +
        `${
          noIds
            ? ` Warning: ${noIds} pending records did not expose a record ID.`
            : ""
        }`,
        noIds ? "warning" : "success"
      );
    }

  } catch (e) {
    console.error("L2 job fetch failed", e);

    const message = e?.message || String(e);

    if (/parentwindow reference not found/i.test(message)) {
      setNotice(
        "Zoho People loaded the Web Tab, but the People SDK cannot reach its parent window. Reload the entire Zoho People page (not only this tab) and reopen this Web Tab. If it continues, the external Web Tab SDK bridge needs investigation; this is not yet evidence of a form-name or permission error.",
        "error"
      );

    } else {
      setNotice(
        `Could not fetch Field Service Job records: ${message}. Check the form link name, SDK response, and the Web Tab user's read permission.`,
        "error"
      );
    }

    $("summaryRows").innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          Unable to load records.
        </td>
      </tr>
    `;

    $("jobRows").innerHTML = `
      <tr>
        <td colspan="9" class="empty">
          Unable to load records.
        </td>
      </tr>
    `;

  } finally {
    $("refreshBtn").disabled = false;
  }
}

/* Event listeners */

function setup() {
  $("monthFilter").value =
    new Date().toISOString().slice(0, 7);

  state.selectedMonth = $("monthFilter").value;

  $("monthFilter").addEventListener("change", e => {
    state.selectedMonth = e.target.value;
    render();
  });

  $("employeeFilter").addEventListener("change", e => {
    state.selectedEmployee = e.target.value;
    render();
  });

  $("searchFilter").addEventListener("input", e => {
    state.search = e.target.value;
    render();
  });

  $("refreshBtn").addEventListener(
    "click",
    () => reloadJobs(true)
  );

  $("summaryRows").addEventListener("click", e => {
    const btn = e.target.closest("[data-employee]");

    if (btn) {
      state.selectedEmployee = btn.dataset.employee;
      $("employeeFilter").value = state.selectedEmployee;
      render();
    }
  });

  $("jobRows").addEventListener("click", e => {
    const btn = e.target.closest("[data-open]");

    if (btn) {
      showJob(btn.dataset.open);
    }
  });
}

/*
 * Web Tab initialization and diagnostics.
 * Initialize once after the page has loaded.
 * Call People APIs only after init() resolves.
 */

window.addEventListener("load", async () => {
  setup();

  try {
    if (
      !window.ZOHO ||
      !ZOHO.embeddedApp ||
      !ZOHO.People?.API
    ) {
      throw new Error(
        "Zoho People JS SDK did not load. Confirm the SDK script is available in widget.html and open this page from the People Plus Web Tab."
      );
    }

    console.info(
      "[L2 Widget] Page loaded inside Zoho People",
      {
        url: window.location.href,
        referrer: document.referrer,
        inFrame: window.self !== window.top,
        parentAvailable: !!window.parent
      }
    );

    await ZOHO.embeddedApp.init();

    console.info(
      "[L2 Widget] ZOHO.embeddedApp.init() resolved."
    );

    await discoverFields();

    await reloadJobs(true);

  } catch (e) {
    console.error(
      "[L2 Widget] Initialization / SDK bridge failed",
      e
    );

    const message = e?.message || String(e);

    if (/parentwindow reference not found/i.test(message)) {
      setNotice(
        "The Zoho People SDK could not communicate with its parent window. Reload the full Zoho People Plus page and reopen this Web Tab. See the browser console for [L2 Widget] diagnostics.",
        "error"
      );

    } else {
      setNotice(message, "error");
    }
  }
});

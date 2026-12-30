
const STORAGE_KEY = "horaire_v2";
const LEGACY_KEY = "horaire_v1";

const $ = id => document.getElementById(id);
const uid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);

const blank = () => ({
  lessons: [],
  notes: [],
  objectives: [],
  subjects: [],
  revisions: [],
  focusSessions: [],
  settings: { examDate: "" }
});

function load() {
  try {
    let v = JSON.parse(localStorage.getItem(STORAGE_KEY));

    if (v) {
      return {
        ...blank(),
        ...v,
        settings: { ...blank().settings, ...v.settings }
      };
    }

    let old = JSON.parse(localStorage.getItem(LEGACY_KEY));

    return old ? { ...blank(), ...old } : blank();
  } catch {
    return blank();
  }
}

let state = load();
let weekOffset = 0;
let monthOffset = 0;
let selectedDate = iso(new Date());
let timerMode = "focus";
let timerSeconds = 1500;
let timerInterval = null;
let timerRunning = false;

let cloudClient = null;
let cloudUser = null;
let authMode = "signin";
let syncTimer = null;
let cloudReady = false;

const PRODUCTION_URL = "https://examia-vert.vercel.app/";

// --------------------------------------------------
// LOCAL STORAGE AND CLOUD SYNCHRONIZATION
// --------------------------------------------------

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    render();
    scheduleCloudSave();
  } catch (e) {
    alert(
      "Browser storage is full or unavailable. Export a backup and clear old data."
    );
    console.error(e);
  }
}

function setSyncStatus(label, kind = "") {
  $("syncStatus").textContent = "● " + label;
  $("syncStatus").className = "sync-status " + kind;
}

function scheduleCloudSave() {
  if (!cloudClient || !cloudUser || !cloudReady) return;

  clearTimeout(syncTimer);

  setSyncStatus("Saving…", "syncing");

  syncTimer = setTimeout(saveCloud, 650);
}

async function saveCloud() {
  if (!cloudClient || !cloudUser || !cloudReady) return;

  const snapshot = JSON.parse(JSON.stringify(state));

  const { error } = await cloudClient
    .from("horaire_workspaces")
    .upsert(
      {
        user_id: cloudUser.id,
        data: snapshot,
        updated_at: new Date().toISOString()
      },
      { onConflict: "user_id" }
    );

  if (error) {
    console.error(error);
    setSyncStatus("Sync issue · local backup active", "sync-error");
  } else {
    setSyncStatus("Cloud synced", "synced");
  }
}

async function loadCloud(user) {
  cloudUser = user;
  cloudReady = false;

  setSyncStatus("Loading cloud…", "syncing");

  const { data, error } = await cloudClient
    .from("horaire_workspaces")
    .select("data")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error(error);

    setSyncStatus("Cloud unavailable", "sync-error");

    $("loginError").textContent =
      "Could not load your cloud workspace. Check that supabase/schema.sql was run and your config.js values are correct.";

    return;
  }

  if (data?.data) {
    state = {
      ...blank(),
      ...data.data,
      settings: {
        ...blank().settings,
        ...data.data.settings
      }
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } else {
    const { error: insertError } = await cloudClient
      .from("horaire_workspaces")
      .upsert(
        {
          user_id: user.id,
          data: state,
          updated_at: new Date().toISOString()
        },
        { onConflict: "user_id" }
      );

    if (insertError) {
      console.error(insertError);

      $("loginError").textContent =
        "Could not initialize your cloud workspace: " +
        insertError.message;

      return;
    }
  }

  cloudReady = true;

  showApp();
  setSyncStatus("Cloud synced", "synced");
}

// --------------------------------------------------
// SUPABASE INITIALIZATION
// --------------------------------------------------

function initCloud() {
  const cfg = window.HORAIRE_SUPABASE || {};

  if (
    !window.supabase ||
    !cfg.url ||
    !cfg.anonKey ||
    cfg.url.includes("YOUR-") ||
    cfg.anonKey.includes("YOUR-")
  ) {
    $("cloudSetupHint").textContent =
      "Supabase is not configured yet. Add your project URL and anon key to config.js.";

    $("authSubmit").disabled = true;
    $("authMode").disabled = true;

    $("loginError").textContent =
      "Complete the Supabase setup steps in README.md first.";

    return;
  }

  // Remove an accidentally added REST API suffix.
  const projectUrl = cfg.url
    .replace(/\/rest\/v1\/?$/i, "")
    .replace(/\/+$/, "");

  cloudClient = window.supabase.createClient(
    projectUrl,
    cfg.anonKey
  );

  cloudClient.auth.getSession().then(({ data, error }) => {
    if (error) console.error(error);

    if (data?.session) {
      loadCloud(data.session.user);
    }
  });

  cloudClient.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN" && session?.user) {
      loadCloud(session.user);
    }

    if (event === "SIGNED_OUT") {
      cloudUser = null;
      cloudReady = false;

      $("app").classList.add("hidden");
      $("lockScreen").classList.remove("hidden");

      setSyncStatus("Signed out");
    }
  });
}

// --------------------------------------------------
// AUTHENTICATION
// --------------------------------------------------

$("authForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!cloudClient) return;

  $("loginError").textContent = "";
  $("authSubmit").disabled = true;

  $("authSubmit").textContent =
    authMode === "signin"
      ? "Signing in…"
      : "Creating account…";

  try {
    const email = $("authEmail").value.trim();
    const password = $("authPassword").value;

    let result;

    if (authMode === "signin") {
      result = await cloudClient.auth.signInWithPassword({
        email,
        password
      });
    } else {
      // Create account and specify the production redirect URL.
      result = await cloudClient.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: PRODUCTION_URL
        }
      });
    }

    if (result.error) {
      throw result.error;
    }

    if (authMode === "signup" && !result.data.session) {
      $("loginError").textContent =
        "Account created successfully. Check your email to confirm your account, then sign in.";
    } else if (result.data.user && !result.data.session) {
      $("loginError").textContent =
        "Check your email to confirm your account, then sign in.";
    }
  } catch (err) {
    console.error("Authentication error:", err);

    $("loginError").textContent =
      err.message || "Authentication failed.";
  } finally {
    $("authSubmit").disabled = false;

    $("authSubmit").innerHTML =
      authMode === "signin"
        ? 'Sign in <span>↗</span>'
        : 'Create account <span>↗</span>';
  }
});

$("authMode").onclick = () => {
  authMode = authMode === "signin" ? "signup" : "signin";

  $("authSubmit").innerHTML =
    authMode === "signin"
      ? 'Sign in <span>↗</span>'
      : 'Create account <span>↗</span>';

  $("authMode").textContent =
    authMode === "signin"
      ? "Need an account? Create one"
      : "Already registered? Sign in";

  $("loginError").textContent = "";
};

$("togglePassword").onclick = () => {
  const input = $("authPassword");

  input.type =
    input.type === "password" ? "text" : "password";

  $("togglePassword").textContent =
    input.type === "password" ? "Show" : "Hide";
};

$("lockBtn").onclick = async () => {
  if (cloudClient) {
    await cloudClient.auth.signOut();
  }
};

// Initialize Supabase.
initCloud();

// --------------------------------------------------
// DATE UTILITIES
// --------------------------------------------------

function iso(d) {
  const x = new Date(
    d.getTime() - d.getTimezoneOffset() * 60000
  );

  return x.toISOString().slice(0, 10);
}

function fromISO(s) {
  const [y, m, d] = s.split("-").map(Number);

  return new Date(y, m - 1, d);
}

function esc(s = "") {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function mins(t) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

function duration(l) {
  return Math.max(0, mins(l.end) - mins(l.start));
}

function monday(d) {
  const x = new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate()
  );

  x.setDate(x.getDate() - (x.getDay() + 6) % 7);

  return x;
}

function weekStart() {
  const d = monday(new Date());

  d.setDate(d.getDate() + weekOffset * 7);

  return d;
}

function nice(d, o = { day: "numeric", month: "short" }) {
  return d.toLocaleDateString(undefined, o);
}

function showApp() {
  $("lockScreen").classList.add("hidden");
  $("app").classList.remove("hidden");

  render();
}

// --------------------------------------------------
// LESSON MANAGEMENT
// --------------------------------------------------

const dlg = $("lessonDialog");

function openLesson(l = null) {
  $("lessonForm").reset();

  $("lessonId").value = l?.id || "";

  $("dialogTitle").textContent =
    l ? "Edit lesson" : "Add a lesson";

  $("subject").value = l?.subject || "";
  $("day").value = String(l?.day ?? 1);
  $("category").value = l?.category || "Core subject";
  $("startTime").value = l?.start || "08:00";
  $("endTime").value = l?.end || "09:30";
  $("lessonComment").value = l?.comment || "";
  $("lessonError").textContent = "";

  dlg.showModal();
}

$("addLessonTop").onclick = () => openLesson();
$("emptyAdd").onclick = () => openLesson();

$("closeDialog").onclick = () => dlg.close();
$("cancelDialog").onclick = () => dlg.close();

$("lessonForm").onsubmit = e => {
  e.preventDefault();

  const id = $("lessonId").value;

  const l = {
    id: id || uid(),
    subject: $("subject").value.trim(),
    day: +$("day").value,
    category: $("category").value,
    start: $("startTime").value,
    end: $("endTime").value,
    comment: $("lessonComment").value.trim(),
    done: id
      ? state.lessons.find(x => x.id === id)?.done || false
      : false
  };

  if (mins(l.end) <= mins(l.start)) {
    return $("lessonError").textContent =
      "End time must be later than start time.";
  }

  const conflict = state.lessons.find(
    x =>
      x.id !== id &&
      x.day === l.day &&
      mins(l.start) < mins(x.end) &&
      mins(l.end) > mins(x.start)
  );

  if (conflict) {
    return $("lessonError").textContent =
      `Time conflict with ${conflict.subject} (${conflict.start}–${conflict.end}).`;
  }

  state.lessons = id
    ? state.lessons.map(x => x.id === id ? l : x)
    : [...state.lessons, l];

  dlg.close();

  persist();
};

function lessonAction(id) {
  const l = state.lessons.find(x => x.id === id);

  if (!l) return;

  const a = prompt(
    `${l.subject}\n${l.start}–${l.end}\n\nType: edit, done, delete`,
    "edit"
  )?.toLowerCase();

  if (a === "edit") openLesson(l);

  if (a === "done") {
    l.done = !l.done;
    persist();
  }

  if (a === "delete" && confirm("Delete this lesson?")) {
    state.lessons = state.lessons.filter(x => x.id !== id);
    persist();
  }
}

// --------------------------------------------------
// WEEKLY TIMETABLE
// --------------------------------------------------

$("prevWeek").onclick = () => {
  weekOffset--;
  renderWeek();
};

$("nextWeek").onclick = () => {
  weekOffset++;
  renderWeek();
};

$("todayBtn").onclick = () => {
  weekOffset = 0;
  renderWeek();
};

$("printBtn").onclick = () => window.print();

function renderWeek() {
  const s = weekStart();
  const e = new Date(s);

  e.setDate(e.getDate() + 6);

  $("weekLabel").textContent =
    `${nice(s)} — ${nice(e, {
      day: "numeric",
      month: "short",
      year: "numeric"
    })}`;

  const body = $("timetableBody");

  body.innerHTML = "";

  for (let h = 6; h <= 22; h++) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");

    td.textContent = String(h).padStart(2, "0") + ":00";

    tr.append(td);

    for (let day = 1; day <= 7; day++) {
      const actual = day === 7 ? 0 : day;
      const cell = document.createElement("td");

      state.lessons
        .filter(
          l =>
            l.day === actual &&
            Math.floor(mins(l.start) / 60) === h
        )
        .sort((a, b) => mins(a.start) - mins(b.start))
        .forEach(l => {
          const b = document.createElement("button");

          b.className =
            "lesson " +
            (l.done ? "completed " : "") +
            (
              l.category === "Practice exam"
                ? "amber-card"
                : l.category === "Revision"
                  ? "green-card"
                  : ""
            );

          b.innerHTML = `
            <span class="done-mark">${l.done ? "✓" : ""}</span>
            <b>${esc(l.subject)}</b>
            <small>${l.start}–${l.end}</small>
          `;

          b.title = l.comment || "Click to manage";
          b.onclick = () => lessonAction(l.id);

          cell.append(b);
        });

      tr.append(cell);
    }

    body.append(tr);
  }

  $("emptyState").classList.toggle(
    "hidden",
    state.lessons.length > 0
  );
}

// --------------------------------------------------
// DASHBOARD
// --------------------------------------------------

function renderHeader() {
  const h = new Date().getHours();

  $("greeting").textContent =
    h < 12
      ? "Good morning."
      : h < 18
        ? "Good afternoon."
        : "Good evening.";

  $("todayLabel").textContent = nice(new Date(), {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function renderStats() {
  const total = state.lessons.length;

  const done = state.lessons.filter(x => x.done).length;

  const minutes = state.lessons.reduce(
    (a, x) => a + duration(x),
    0
  );

  $("lessonCount").textContent = total;
  $("doneCount").textContent = done;

  $("completionRate").textContent =
    (total ? Math.round(done / total * 100) : 0) +
    "% completion";

  $("studyHours").textContent =
    (minutes / 60).toFixed(minutes % 60 ? 1 : 0) + "h";

  $("noteCount").textContent = state.notes.length;
}

function renderCountdown() {
  const date = state.settings.examDate;

  $("examDate").value = date || "";

  if (!date) {
    $("countdownValue").textContent = "Set your exam date";

    $("countdownCaption").textContent =
      "Choose your examination date to activate the countdown.";

    return;
  }

  const diff = Math.ceil(
    (fromISO(date) - new Date(new Date().toDateString())) /
    86400000
  );

  $("countdownValue").textContent =
    diff > 0
      ? `${diff} days remaining`
      : diff === 0
        ? "Examination day"
        : `${Math.abs(diff)} days since the date`;

  $("countdownCaption").textContent = nice(fromISO(date), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

$("saveExamDate").onclick = () => {
  state.settings.examDate = $("examDate").value;
  persist();
};

// --------------------------------------------------
// DAILY OBJECTIVES
// --------------------------------------------------

function renderObjectives() {
  const list = $("objectivesList");

  list.innerHTML = state.objectives.length
    ? state.objectives
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(o => `
          <div class="objective-row ${o.done ? "is-done" : ""}">
            <input
              type="checkbox"
              data-objective="${o.id}"
              ${o.done ? "checked" : ""}
            >

            <div>
              <b>${esc(o.text)}</b>
              <small>
                ${nice(fromISO(o.date), {
                  weekday: "short",
                  day: "numeric",
                  month: "short"
                })}
              </small>
            </div>

            <button
              data-del-objective="${o.id}"
              class="delete-btn"
            >×</button>
          </div>
        `)
        .join("")
    : `
      <div class="empty-mini">
        No daily objectives yet. Add the outcomes you want to complete.
      </div>
    `;

  list.querySelectorAll("[data-objective]").forEach(c => {
    c.onchange = () => {
      const o = state.objectives.find(
        x => x.id === c.dataset.objective
      );

      o.done = c.checked;

      persist();
    };
  });

  list.querySelectorAll("[data-del-objective]").forEach(b => {
    b.onclick = () => {
      state.objectives = state.objectives.filter(
        x => x.id !== b.dataset.delObjective
      );

      persist();
    };
  });
}

$("objectiveDate").value = iso(new Date());

$("objectiveForm").onsubmit = e => {
  e.preventDefault();

  state.objectives.push({
    id: uid(),
    date: $("objectiveDate").value,
    text: $("objectiveText").value.trim(),
    done: false
  });

  $("objectiveText").value = "";

  persist();
};

// --------------------------------------------------
// SUBJECT PERFORMANCE
// --------------------------------------------------

function renderSubjects() {
  const p = $("subjectPerformance");

  p.innerHTML = state.subjects.length
    ? state.subjects.map(s => `
        <article class="performance-card">
          <div class="performance-top">
            <div>
              <b>${esc(s.name)}</b>
              <small>Target: ${s.target}%</small>
            </div>

            <strong>${s.score}%</strong>
          </div>

          <div class="progress-track">
            <span style="width:${s.score}%"></span>
          </div>

          <small class="performance-status">
            ${
              s.score >= s.target
                ? "Target reached"
                : `${s.target - s.score} percentage points to target`
            }
          </small>

          <button
            class="delete-btn"
            data-del-subject="${s.id}"
          >Remove subject</button>
        </article>
      `).join("")
    : `
      <div class="empty-mini">
        Add subjects and record your latest practice scores to monitor performance.
      </div>
    `;

  p.querySelectorAll("[data-del-subject]").forEach(b => {
    b.onclick = () => {
      const id = b.dataset.delSubject;

      if (confirm("Remove this subject and its revision topics?")) {
        const name = state.subjects.find(
          s => s.id === id
        )?.name;

        state.subjects = state.subjects.filter(
          s => s.id !== id
        );

        state.revisions = state.revisions.filter(
          r => r.subject !== name
        );

        persist();
      }
    };
  });

  const select = $("revisionSubject");
  const old = select.value;

  select.innerHTML = state.subjects.length
    ? state.subjects.map(s => `
        <option value="${esc(s.name)}">
          ${esc(s.name)}
        </option>
      `).join("")
    : '<option value="">Add a subject first</option>';

  if (state.subjects.some(s => s.name === old)) {
    select.value = old;
  }
}

$("subjectForm").onsubmit = e => {
  e.preventDefault();

  const name = $("subjectName").value.trim();
  const score = +$("subjectScore").value;
  const target = +$("subjectTarget").value;

  if (score < 0 || score > 100 || target < 1 || target > 100) {
    return alert("Scores must be between 0 and 100.");
  }

  const s = state.subjects.find(
    x => x.name.toLowerCase() === name.toLowerCase()
  );

  if (s) {
    s.score = score;
    s.target = target;
  } else {
    state.subjects.push({
      id: uid(),
      name,
      score,
      target
    });
  }

  $("subjectName").value = "";
  $("subjectScore").value = "";

  persist();
};

// --------------------------------------------------
// REVISION TRACKER
// --------------------------------------------------

function renderRevisions() {
  const el = $("revisionList");

  el.innerHTML = state.revisions.length
    ? state.revisions
        .slice()
        .sort((a, b) => a.due.localeCompare(b.due))
        .map(r => `
          <div class="revision-row">
            <div>
              <b>${esc(r.topic)}</b>
              <small>
                ${esc(r.subject)} · Review ${nice(fromISO(r.due))}
              </small>
            </div>

            <select data-revision="${r.id}">
              <option ${r.status === "To review" ? "selected" : ""}>
                To review
              </option>

              <option ${r.status === "In progress" ? "selected" : ""}>
                In progress
              </option>

              <option ${r.status === "Mastered" ? "selected" : ""}>
                Mastered
              </option>
            </select>

            <button
              class="delete-btn"
              data-del-revision="${r.id}"
            >×</button>
          </div>
        `).join("")
    : `
      <div class="empty-mini">
        Revision topics will appear here. Mark each topic as in progress or mastered.
      </div>
    `;

  el.querySelectorAll("[data-revision]").forEach(s => {
    s.onchange = () => {
      state.revisions.find(
        r => r.id === s.dataset.revision
      ).status = s.value;

      persist();
    };
  });

  el.querySelectorAll("[data-del-revision]").forEach(b => {
    b.onclick = () => {
      state.revisions = state.revisions.filter(
        r => r.id !== b.dataset.delRevision
      );

      persist();
    };
  });
}

$("revisionDue").value = iso(new Date());

$("revisionForm").onsubmit = e => {
  e.preventDefault();

  if (!$("revisionSubject").value) {
    return alert("Add a subject first.");
  }

  state.revisions.push({
    id: uid(),
    subject: $("revisionSubject").value,
    topic: $("revisionTopic").value.trim(),
    due: $("revisionDue").value,
    status: "To review"
  });

  $("revisionTopic").value = "";

  persist();
};

// --------------------------------------------------
// CALENDAR
// --------------------------------------------------

function renderCalendar() {
  const base = new Date();

  const month = new Date(
    base.getFullYear(),
    base.getMonth() + monthOffset,
    1
  );

  const year = month.getFullYear();
  const m = month.getMonth();

  $("monthLabel").textContent =
    month.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric"
    });

  const grid = $("calendarGrid");

  grid.innerHTML = [
    "MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"
  ].map(x => `
    <div class="calendar-weekday">${x}</div>
  `).join("");

  const offset = (month.getDay() + 6) % 7;
  const days = new Date(year, m + 1, 0).getDate();

  for (let i = 0; i < offset; i++) {
    grid.insertAdjacentHTML(
      "beforeend",
      '<div class="calendar-day blank"></div>'
    );
  }

  for (let d = 1; d <= days; d++) {
    const dt = new Date(year, m, d);
    const key = iso(dt);

    const hasLesson = state.lessons.some(
      l => l.day === dt.getDay()
    );

    const hasObj = state.objectives.some(
      o => o.date === key
    );

    const b = document.createElement("button");

    b.className =
      "calendar-day" +
      (key === selectedDate ? " selected" : "") +
      (key === iso(new Date()) ? " today" : "");

    b.innerHTML = `
      <span>${d}</span>
      ${hasLesson || hasObj ? "<i></i>" : ""}
    `;

    b.onclick = () => {
      selectedDate = key;
      renderCalendar();
    };

    grid.append(b);
  }

  const day = fromISO(selectedDate);

  const items = state.lessons.filter(
    l => l.day === day.getDay()
  );

  const objs = state.objectives.filter(
    o => o.date === selectedDate
  );

  $("selectedDatePlan").innerHTML =
    `<b>${nice(day, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    })}</b>` +

    (
      items.length
        ? items.map(l => `
            <p>◷ ${l.start}–${l.end} · ${esc(l.subject)}</p>
          `).join("")
        : "<p>No recurring lessons for this weekday.</p>"
    ) +

    (
      objs.length
        ? objs.map(o => `
            <p>${o.done ? "✓" : "○"} ${esc(o.text)}</p>
          `).join("")
        : ""
    );
}

$("prevMonth").onclick = () => {
  monthOffset--;
  renderCalendar();
};

$("nextMonth").onclick = () => {
  monthOffset++;
  renderCalendar();
};

// --------------------------------------------------
// NOTES
// --------------------------------------------------

function renderNotes() {
  const el = $("notesList");

  el.innerHTML = state.notes.length
    ? state.notes.map(n => `
        <article class="note-item">
          <h3>${esc(n.title)}</h3>
          <p>${esc(n.text)}</p>

          <div class="note-meta">
            <span>
              ${esc(n.subject || "General")} ·
              ${new Date(n.created).toLocaleDateString()}
            </span>

            <button data-del-note="${n.id}">
              Delete
            </button>
          </div>
        </article>
      `).join("")
    : `
      <div class="note-item">
        <p>No notes yet. Add a reminder or reflection.</p>
      </div>
    `;

  el.querySelectorAll("[data-del-note]").forEach(b => {
    b.onclick = () => {
      state.notes = state.notes.filter(
        n => n.id !== b.dataset.delNote
      );

      persist();
    };
  });

  const select = $("noteSubject");
  const old = select.value;

  select.innerHTML =
    '<option value="">General</option>' +
    state.subjects.map(s => `
      <option>${esc(s.name)}</option>
    `).join("");

  if (state.subjects.some(s => s.name === old)) {
    select.value = old;
  }
}

$("noteForm").onsubmit = e => {
  e.preventDefault();

  state.notes.unshift({
    id: uid(),
    title: $("noteTitle").value.trim(),
    text: $("noteText").value.trim(),
    subject: $("noteSubject").value,
    created: new Date().toISOString()
  });

  $("noteForm").reset();

  persist();
};

// --------------------------------------------------
// FOCUS TIMER
// --------------------------------------------------

function renderFocus() {
  const total = state.focusSessions.reduce(
    (a, s) => a + s.minutes,
    0
  );

  $("focusMinutes").textContent = total + " min";

  $("focusLog").innerHTML = state.focusSessions.length
    ? state.focusSessions
        .slice(-5)
        .reverse()
        .map(s => `
          <p>
            ${nice(new Date(s.date), {
              day: "numeric",
              month: "short"
            })} · ${s.minutes} min focus
          </p>
        `).join("")
    : "Completed focus sessions will appear here.";
}

function timerPaint() {
  $("timerDisplay").textContent =
    String(Math.floor(timerSeconds / 60)).padStart(2, "0") +
    ":" +
    String(timerSeconds % 60).padStart(2, "0");

  $("timerStatus").textContent =
    timerRunning
      ? "IN SESSION"
      : timerMode === "focus"
        ? "READY TO FOCUS"
        : "BREAK TIME";

  $("timerStart").textContent =
    timerRunning ? "Pause" : "Start session";
}

function stopTimer() {
  clearInterval(timerInterval);

  timerInterval = null;
  timerRunning = false;

  timerPaint();
}

function setMode(mode) {
  stopTimer();

  timerMode = mode;
  timerSeconds = mode === "focus" ? 1500 : 300;

  document.querySelectorAll("[data-mode]").forEach(b => {
    b.classList.toggle(
      "active",
      b.dataset.mode === mode
    );
  });

  timerPaint();
}

document.querySelectorAll("[data-mode]").forEach(b => {
  b.onclick = () => setMode(b.dataset.mode);
});

$("timerStart").onclick = () => {
  if (timerRunning) {
    stopTimer();
    return;
  }

  timerRunning = true;
  timerPaint();

  timerInterval = setInterval(() => {
    timerSeconds--;

    timerPaint();

    if (timerSeconds <= 0) {
      stopTimer();

      if (timerMode === "focus") {
        state.focusSessions.push({
          id: uid(),
          minutes: 25,
          date: new Date().toISOString()
        });

        persist();

        alert("Focus session complete. Take a short break.");
      } else {
        alert("Break complete. Ready for another focus session?");
      }

      setMode(timerMode === "focus" ? "break" : "focus");
    }
  }, 1000);
};

$("timerReset").onclick = () => {
  stopTimer();

  timerSeconds = timerMode === "focus" ? 1500 : 300;

  timerPaint();
};

// --------------------------------------------------
// MAIN RENDER
// --------------------------------------------------

function render() {
  renderHeader();
  renderStats();
  renderCountdown();
  renderWeek();
  renderObjectives();
  renderSubjects();
  renderRevisions();
  renderFocus();
  renderCalendar();
  renderNotes();
}

// --------------------------------------------------
// BACKUP EXPORT / IMPORT
// --------------------------------------------------

$("exportBtn").onclick = () => {
  const blob = new Blob(
    [JSON.stringify(state, null, 2)],
    { type: "application/json" }
  );

  const a = document.createElement("a");

  a.href = URL.createObjectURL(blob);

  a.download =
    `horaire-backup-${iso(new Date())}.json`;

  a.click();

  URL.revokeObjectURL(a.href);
};

$("importBtn").onclick = () => {
  $("importFile").click();
};

$("importFile").onchange = async e => {
  const f = e.target.files[0];

  if (!f) return;

  try {
    const d = JSON.parse(await f.text());

    if (
      !Array.isArray(d.lessons) ||
      !Array.isArray(d.notes)
    ) {
      throw Error();
    }

    if (
      confirm(
        "Replace all current Horaire data with this backup?"
      )
    ) {
      state = {
        ...blank(),
        ...d,
        settings: {
          ...blank().settings,
          ...d.settings
        }
      };

      persist();

      alert("Backup restored.");
    }
  } catch {
    alert("Invalid Horaire backup file.");
  }

  e.target.value = "";
};

// --------------------------------------------------
// NAVIGATION
// --------------------------------------------------

document.querySelectorAll(".nav[href^='#']").forEach(a => {
  a.addEventListener("click", () => {
    document.querySelectorAll(".nav").forEach(n => {
      n.classList.remove("active");
    });

    a.classList.add("active");
  });
});

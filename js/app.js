const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const KEYS = {
  users: "asa_users_v1", session: "asa_session_v1", notes: "asa_notes_v1",
  subjects: "asa_subjects_v1", attempts: "asa_quiz_attempts_v1",
  planner: "asa_planner_v1", tasks: "asa_tasks_v1", profile: "asa_profile_v1",
  preferences: "asa_preferences_v1"
};

function read(key, fallback = []) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    toast("Stored data could not be read and was reset.");
    return fallback;
  }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { toast("Storage is unavailable or full."); return false; }
}
function uuid() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
}
function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase() || "S";
}
function toast(message) {
  const item = document.createElement("div");
  item.className = "toast";
  item.textContent = message;
  $("#toast-root").append(item);
  setTimeout(() => item.remove(), 3200);
}
async function hashPassword(password) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(password));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
function now() { return new Date().toISOString(); }
function userId() { return read(KEYS.session, null)?.userId || null; }
function userRecords(key) { return read(key).filter(item => item.userId === userId()); }

const state = { route: "dashboard", quiz: null, plannerDate: new Date(), plannerView: "monthly" };

function currentUser() {
  const session = read(KEYS.session, null);
  return read(KEYS.users, []).find(user => user.id === session?.userId) || null;
}
function profileFor(user) {
  return read(KEYS.profile, []).find(profile => profile.userId === user?.id) || { fullName: user?.fullName || "", email: user?.email || "" };
}

function applyTheme() {
  const preference = read(KEYS.preferences, {});
  document.documentElement.dataset.theme = preference.theme === "dark" ? "dark" : "light";
}
function toggleTheme() {
  const preference = read(KEYS.preferences, {});
  preference.theme = preference.theme === "dark" ? "light" : "dark";
  write(KEYS.preferences, preference);
  applyTheme();
}

function authMarkup(mode) {
  const register = mode === "register";
  return `
    <div class="auth-heading">
      <span class="auth-form-eyebrow">${register ? "GET STARTED" : "WELCOME BACK"}</span>
      <h2>${register ? "Create your account" : "Good to see you."}</h2>
      <p>${register ? "Set up your personal study space in a few steps." : "Sign in to pick up where you left off."}</p>
    </div>
    <form id="auth-form" class="auth-form" novalidate>
      ${register ? `<div class="field"><label for="auth-name">Full name</label><input class="input" id="auth-name" type="text" autocomplete="name" placeholder="Your name" aria-describedby="auth-name-error" required><div class="error" id="auth-name-error" data-error="name" aria-live="polite"></div></div>` : ""}
      <div class="field"><label for="auth-email">Email address</label><input class="input" id="auth-email" type="email" autocomplete="email" placeholder="you@example.com" aria-describedby="auth-email-error" required><div class="error" id="auth-email-error" data-error="email" aria-live="polite"></div></div>
      <div class="field"><label for="auth-password">Password</label><div class="auth-password-wrap"><input class="input" id="auth-password" type="password" autocomplete="${register ? "new-password" : "current-password"}" placeholder="At least 6 characters" aria-describedby="auth-password-error" minlength="6" required><button class="password-toggle" type="button" aria-label="Show password" aria-controls="auth-password">Show</button></div><div class="error" id="auth-password-error" data-error="password" aria-live="polite"></div></div>
      ${register ? `<div class="field"><label for="auth-confirm">Confirm password</label><input class="input" id="auth-confirm" type="password" autocomplete="new-password" placeholder="Enter your password again" aria-describedby="auth-confirm-error" required><div class="error" id="auth-confirm-error" data-error="confirm" aria-live="polite"></div></div>` : ""}
      <div class="error auth-form-error" data-error="form" role="alert" aria-live="polite"></div>
      <button class="btn auth-submit" type="submit"><span>${register ? "Create account" : "Sign in"}</span><svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="M4.25 10h11.5m-4.5-4.5 4.5 4.5-4.5 4.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    </form>
    <p class="auth-switch">${register ? "Already have an account?" : "New to AI Student?"} <button type="button" id="auth-switch">${register ? "Sign in" : "Create an account"}</button></p>`;
}
function showAuth(mode = "login") {
  $("#auth-screen").hidden = false;
  $("#app").hidden = true;
  $("#auth-form-container").innerHTML = authMarkup(mode);
  $("#auth-switch").addEventListener("click", () => showAuth(mode === "login" ? "register" : "login"));
  $("#auth-form").querySelector(".password-toggle").addEventListener("click", event => {
    const input = $("#auth-password");
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    event.currentTarget.textContent = visible ? "Hide" : "Show";
    event.currentTarget.setAttribute("aria-label", `${visible ? "Hide" : "Show"} password`);
  });
  $("#auth-form").addEventListener("submit", async event => {
    event.preventEventDefault?.();
    event.preventDefault();
    const name = $("#auth-name")?.value.trim();
    const email = $("#auth-email").value.trim().toLowerCase();
    const password = $("#auth-password").value;
    const confirm = $("#auth-confirm")?.value;
    $$("[data-error]", $("#auth-form")).forEach(el => el.textContent = "");
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return $('[data-error="email"]', $("#auth-form")).textContent = "Enter a valid email.";
    if (password.length < 6) return $('[data-error="password"]', $("#auth-form")).textContent = "Use at least 6 characters.";
    if (mode === "register" && !name) return $('[data-error="name"]', $("#auth-form")).textContent = "Full name is required.";
    if (mode === "register" && password !== confirm) return $('[data-error="confirm"]', $("#auth-form")).textContent = "Passwords do not match.";
    const users = read(KEYS.users);
    if (mode === "register") {
      if (users.some(user => user.email === email)) return $('[data-error="email"]', $("#auth-form")).textContent = "An account already uses this email.";
      const user = { id: uuid(), fullName: name, email, passwordHash: await hashPassword(password), createdAt: now() };
      users.push(user);
      write(KEYS.users, users);
      const profiles = read(KEYS.profile);
      profiles.push({ userId: user.id, fullName: name, email, institution: "", course: "", year: "" });
      write(KEYS.profile, profiles);
      write(KEYS.session, { userId: user.id });
    } else {
      const passwordHash = await hashPassword(password);
      const user = users.find(item => item.email === email && item.passwordHash === passwordHash);
      if (!user) return $('[data-error="form"]', $("#auth-form")).textContent = "Incorrect email or password.";
      write(KEYS.session, { userId: user.id });
    }
    enterApp();
  });
}

function enterApp() {
  $("#auth-screen").hidden = true;
  $("#app").hidden = false;
  const user = currentUser();
  const profile = profileFor(user);
  $(".avatar").textContent = initials(profile.fullName || user.fullName);
  navigate("dashboard");
}

function openModal(title, body, onSubmit) {
  $("#modal-root").innerHTML = `<div class="modal-backdrop"><div class="modal card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="card-header"><h2>${esc(title)}</h2><button class="close-button" type="button" aria-label="Close">×</button></div><div class="card-body">${body}</div>
  </div></div>`;
  $(".close-button", $("#modal-root")).addEventListener("click", closeModal);
  $(".modal-backdrop", $("#modal-root")).addEventListener("click", event => { if (event.target.classList.contains("modal-backdrop")) closeModal(); });
  if (onSubmit) onSubmit($("#modal-root"));
  $(".modal", $("#modal-root")).querySelector("input, textarea, select")?.focus();
}
function closeModal() { $("#modal-root").innerHTML = ""; }

function navigate(route) {
  state.route = route;
  $$(".nav-item[data-route]").forEach(item => item.classList.toggle("active", item.dataset.route === route));
  const titles = { dashboard: "Dashboard", notes: "Study Notes", quiz: "Quiz Generator", planner: "Study Planner", tasks: "To-do List", profile: "Profile" };
  $("#page-title").textContent = titles[route];
  $("#sidebar").classList.remove("open");
  $("#sidebar-backdrop").classList.remove("open");
  const renders = { dashboard: renderDashboard, notes: renderNotes, quiz: renderQuiz, planner: renderPlanner, tasks: renderTasks, profile: renderProfile };
  renders[route]?.();
  $("#view-root").focus();
}

function pageHeading(title, subtitle, buttonText, buttonAction) {
  return `<div class="page-heading"><div><h2>${esc(title)}</h2><p class="muted">${esc(subtitle)}</p></div>${buttonText ? `<button class="btn" type="button" id="page-action">${esc(buttonText)}</button>` : ""}</div>`;
}

function renderDashboard() {
  const notes = userRecords(KEYS.notes);
  const tasks = userRecords(KEYS.tasks);
  const sessions = userRecords(KEYS.planner);
  const pending = tasks.filter(task => task.status === "pending").length;
  const completed = tasks.filter(task => task.status === "completed").length;
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = sessions.filter(session => session.date >= today && session.status !== "completed").sort((a,b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`)).slice(0, 4);
  const profile = profileFor(currentUser());
  $("#view-root").innerHTML = `
    <div class="page-heading"><div><h2>Welcome back, ${esc(profile.fullName || "Student")}!</h2><p class="muted">Here is a quick look at your study progress.</p></div></div>
    <div class="stats-grid">
      ${statCard("▤", notes.length, "Study notes")}
      ${statCard("✓", pending, "Pending tasks")}
      ${statCard("✓", completed, "Completed tasks")}
      ${statCard("□", upcoming.length, "Upcoming sessions")}
    </div>
    <div class="dashboard-grid">
      <section class="card"><div class="card-header"><h3>Upcoming sessions</h3><button class="btn small secondary" data-nav="planner">View planner</button></div>${upcoming.length ? `<div class="list">${upcoming.map(item => `<div class="list-item"><div class="list-item-main"><strong>${esc(item.title)}</strong><span>${esc(item.date)} · ${esc(item.startTime)}–${esc(item.endTime)}</span></div></div>`).join("")}</div>` : emptyState("No upcoming sessions", "Plan your first study session.", "planner")}
      <section class="card"><div class="card-header"><h3>Recent notes</h3><button class="btn small secondary" data-nav="notes">All notes</button></div>${notes.length ? `<div class="list">${[...notes].sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0,4).map(item => `<div class="list-item"><div class="list-item-main"><strong>${esc(item.title)}</strong><span>${esc(item.category)}</span></div></div>`).join("")}</div>` : emptyState("No notes yet", "Create your first study note.", "notes")}
    </div>`;
  $$("[data-nav]", $("#view-root")).forEach(button => button.addEventListener("click", () => navigate(button.dataset.nav)));
}
function statCard(icon, value, label) {
  return `<article class="card stat-card"><div class="stat-icon">${icon}</div><strong>${value}</strong><span>${label}</span></article>`;
}
function emptyState(title, copy, route) {
  return `<div class="empty-state"><div><strong>${esc(title)}</strong>${esc(copy)}${route ? `<br><button class="btn small" type="button" data-nav="${route}" style="margin-top:12px">Get started</button>` : ""}</div></div>`;
}

function renderNotes() {
  $("#view-root").innerHTML = `${pageHeading("Study Notes", "Capture, organize, and find what you are learning.", "New note", null)}
    <div class="toolbar"><input class="input" id="note-search" type="search" placeholder="Search notes"><select class="select" id="note-category"><option value="">All categories</option><option>General</option><option>Computer Science</option><option>Mathematics</option><option>Science</option></select></div>
    <div class="notes-grid" id="notes-grid"></div>`;
  $("#page-action").addEventListener("click", () => noteModal());
  const draw = () => {
    const query = $("#note-search").value.toLowerCase();
    const category = $("#note-category").value;
    const notes = userRecords(KEYS.notes).filter(note => (!category || note.category === category) && (!query || `${note.title} ${note.content}`.toLowerCase().includes(query))).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
    $("#notes-grid").innerHTML = notes.length ? notes.map(note => `<article class="card note-card"><span class="badge">${esc(note.category)}</span><h3>${esc(note.title)}</h3><p>${esc(note.content)}</p><div class="card-actions"><button class="btn small secondary" data-edit-note="${note.id}">Edit</button><button class="btn small danger" data-delete-note="${note.id}">Delete</button></div></article>`).join("") : emptyState("No matching notes", "Try another search or create a note.");
    $$("[data-edit-note]").forEach(button => button.addEventListener("click", () => noteModal(userRecords(KEYS.notes).find(note => note.id === button.dataset.editNote))));
    $$("[data-delete-note]").forEach(button => button.addEventListener("click", () => {
      if (!confirm("Delete this note?")) return;
      const notes = read(KEYS.notes).filter(note => note.id !== button.dataset.deleteNote);
      write(KEYS.notes, notes); toast("Note deleted."); draw();
    }));
  };
  $("#note-search").addEventListener("input", draw);
  $("#note-category").addEventListener("change", draw);
  draw();
}
function noteModal(existing) {
  openModal(existing ? "Edit note" : "New note", `<form id="note-form" novalidate><div class="form-grid">
    <div class="field full"><label for="note-title">Title</label><input class="input" id="note-title" maxlength="120" value="${esc(existing?.title || "")}" required><div class="error" data-error="title"></div></div>
    <div class="field full"><label for="note-content">Content</label><textarea class="textarea" id="note-content" maxlength="5000" required>${esc(existing?.content || "")}</textarea><div class="error" data-error="content"></div></div>
    <div class="field full"><label for="note-category">Category</label><select class="select" id="note-category"><option>General</option><option>Computer Science</option><option>Mathematics</option><option>Science</option></select></div>
    </div><div class="actions" style="margin-top:16px"><button class="btn secondary" type="button" data-close>Cancel</button><button class="btn" type="submit">Save note</button></div></form>`, root => {
      if (existing) $("#note-category", root).value = existing.category;
      $('[data-close]', root).addEventListener("click", closeModal);
      $("#note-form", root).addEventListener("submit", event => {
        event.preventDefault();
        const title = $("#note-title", root).value.trim();
        const content = $("#note-content", root).value.trim();
        if (!title) return $('[data-error="title"]', root).textContent = "Title is required.";
        if (!content) return $('[data-error="content"]', root).textContent = "Content is required.";
        const all = read(KEYS.notes);
        if (existing) Object.assign(all.find(note => note.id === existing.id), { title, content, category: $("#note-category", root).value, updatedAt: now() });
        else all.push({ id: uuid(), userId: userId(), title, content, category: $("#note-category", root).value, createdAt: now(), updatedAt: now() });
        write(KEYS.notes, all); closeModal(); toast(existing ? "Note updated." : "Note created."); renderNotes();
      });
  });
}

const questionBank = {
  "Computer Science": [
    { prompt: "Which data structure uses FIFO order?", options: ["Stack", "Queue", "Tree", "Graph"], answer: 1, explanation: "A queue removes items in first-in, first-out order." },
    { prompt: "What is the average search time for a binary search?", options: ["O(n)", "O(log n)", "O(n log n)", "O(1)"], answer: 1, explanation: "Binary search halves the remaining search space." }
  ],
  Mathematics: [
    { prompt: "What is 12 × 8?", options: ["88", "96", "104", "108"], answer: 1, explanation: "12 multiplied by 8 equals 96." },
    { prompt: "What is the derivative of x²?", options: ["x", "2x", "x²", "2"], answer: 1, explanation: "The power rule gives 2x." }
  ],
  Science: [
    { prompt: "What gas do plants absorb during photosynthesis?", options: ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"], answer: 2, explanation: "Plants use carbon dioxide and release oxygen." },
    { prompt: "What is the chemical symbol for water?", options: ["H2O", "O2", "CO2", "NaCl"], answer: 0, explanation: "A water molecule contains two hydrogen atoms and one oxygen atom." }
  ]
};
function renderQuiz() {
  const subjects = [...new Set(["Computer Science", "Mathematics", "Science", ...read(KEYS.subjects).filter(item => item.userId === userId()).map(item => item.name)])];
  if (!state.quiz) state.quiz = { subject: subjects[0], answers: {} };
  $("#view-root").innerHTML = `<div class="quiz-layout">
    <aside class="card"><div class="card-header"><h3>Quiz setup</h3></div><div class="card-body"><div class="field"><label for="quiz-subject">Subject</label><select class="select" id="quiz-subject">${subjects.map(name => `<option>${esc(name)}</option>`).join("")}</select></div><button class="btn" type="button" id="add-subject" style="width:100%;margin-top:10px">Add subject</button><button class="btn secondary" type="button" id="start-quiz" style="width:100%;margin-top:10px">Start quiz</button></div></aside>
    <section id="quiz-workspace"></section></div>`;
  $("#quiz-subject").value = state.quiz.subject;
  $("#add-subject").addEventListener("click", () => openModal("Add subject", `<form id="subject-form"><div class="field"><label for="subject-name">Subject name</label><input class="input" id="subject-name" maxlength="60" required><div class="error"></div></div><div class="actions" style="margin-top:14px"><button class="btn" type="submit">Add subject</button></div></form>`, root => {
    $("#subject-form", root).addEventListener("submit", event => {
      event.preventDefault(); const name = $("#subject-name", root).value.trim();
      if (!name) return $(".error", root).textContent = "Subject name is required.";
      const subjects = read(KEYS.subjects); subjects.push({ id: uuid(), userId: userId(), name }); write(KEYS.subjects, subjects);
      closeModal(); toast("Subject added."); state.quiz.subject = name; renderQuiz();
    });
  }));
  $("#quiz-subject").addEventListener("change", event => { state.quiz.subject = event.target.value; state.quiz.answers = {}; $("#quiz-workspace").innerHTML = ""; });
  $("#start-quiz").addEventListener("click", startQuiz);
  if (state.quiz.questions) drawQuiz();
  else $("#quiz-workspace").innerHTML = `<div class="card empty-state"><div><strong>Ready to practice?</strong>Choose a subject and start the quiz.</div></div>`;
}
function startQuiz() {
  const subject = $("#quiz-subject").value;
  state.quiz = { subject, answers: {}, questions: (questionBank[subject] || questionBank["Computer Science"]).map((item, index) => ({ id: `q-${index}`, ...item, options: item.options })) };
  drawQuiz();
}
function drawQuiz() {
  const { subject, questions, answers } = state.quiz;
  $("#quiz-workspace").innerHTML = `<div class="card question-card"><div class="card-header" style="padding:0 0 12px"><h2>${esc(subject)} quiz</h2><span class="badge">${questions.length} questions</span></div><form id="quiz-form">${questions.map((question,index) => `<fieldset class="question-card" style="border:0;padding:18px 0"><legend><strong>${index + 1}. ${esc(question.prompt)}</strong></legend><div class="options">${question.options.map((option,optionIndex) => `<label class="option"><input type="radio" name="q-${index}" value="${optionIndex}" ${answers[index] === optionIndex ? "checked" : ""}>${esc(option)}</label>`).join("")}</div></fieldset>`).join("")}<div class="actions"><button class="btn" type="submit">Submit quiz</button></div></form></div>`;
  $$("input[type=radio]", $("#quiz-workspace")).forEach(input => input.addEventListener("change", () => { state.quiz.answers[Number(input.name.slice(2))] = Number(input.value); }));
  $("#quiz-form").addEventListener("submit", event => {
    event.preventDefault();
    const unanswered = state.quiz.questions.findIndex((_,index) => state.quiz.answers[index] === undefined);
    if (unanswered !== -1) return toast(`Answer question ${unanswered + 1} before submitting.`);
    const correct = state.quiz.questions.filter((question,index) => state.quiz.answers[index] === question.answer).length;
    const percentage = Math.round(correct / state.quiz.questions.length * 100);
    const attempts = read(KEYS.attempts); attempts.push({ id: uuid(), userId: userId(), subjectName: state.quiz.subject, score: correct, total: state.quiz.questions.length, percentage, createdAt: now() }); write(KEYS.attempts, attempts);
    $("#quiz-workspace").innerHTML = `<div class="card question-card"><h2>Quiz result</h2><p><strong>${correct}/${state.quiz.questions.length}</strong> — ${percentage}%</p><div class="session-list">${state.quiz.questions.map((question,index) => `<div class="card" style="padding:14px"><strong>${esc(question.prompt)}</strong><p class="${state.quiz.answers[index] === question.answer ? "muted" : "error"}">${state.quiz.answers[index] === question.answer ? "Correct" : `Correct answer: ${esc(question.options[question.answer])}`}</p><p class="muted">${esc(question.explanation)}</p></div>`).join("")}</div><div class="actions" style="margin-top:16px"><button class="btn secondary" id="retry-quiz">Retry</button><button class="btn" id="new-quiz">New quiz</button></div></div>`;
    $("#retry-quiz").addEventListener("click", () => { state.quiz.answers = {}; drawQuiz(); });
    $("#new-quiz").addEventListener("click", () => { state.quiz.questions = null; state.quiz.answers = {}; renderQuiz(); });
  });
}

function renderTasks() {
  $("#view-root").innerHTML = `${pageHeading("To-do List", "Keep assignments and study tasks on track.", "Add task", null)}
    <div class="toolbar"><select class="select" id="task-filter"><option value="all">All tasks</option><option value="pending">Pending</option><option value="completed">Completed</option></select></div><section class="card" id="task-list"></section>`;
  $("#page-action").addEventListener("click", () => taskModal());
  const draw = () => {
    const filter = $("#task-filter").value;
    const tasks = userRecords(KEYS.tasks).filter(task => filter === "all" || task.status === filter).sort((a,b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || b.createdAt.localeCompare(a.createdAt));
    $("#task-list").innerHTML = tasks.length ? tasks.map(task => `<div class="task-row ${task.status === "completed" ? "completed" : ""}">
      <input class="task-check" type="checkbox" data-toggle-task="${task.id}" ${task.status === "completed" ? "checked" : ""} aria-label="Mark ${esc(task.title)} complete">
      <div><strong class="task-title">${esc(task.title)}</strong><div class="task-meta">${esc(task.description || "No description")}${task.dueDate ? ` · Due ${esc(task.dueDate)}` : ""}</div></div>
      <span class="badge">${esc(task.priority)}</span><div class="card-actions"><button class="btn small secondary" data-edit-task="${task.id}">Edit</button><button class="btn small danger" data-delete-task="${task.id}" aria-label="Delete task">×</button></div></div>`).join("") : emptyState("No tasks here", "Add a task or change the filter.");
    $$("[data-toggle-task]").forEach(input => input.addEventListener("change", () => {
      const all = read(KEYS.tasks); const task = all.find(item => item.id === input.dataset.toggleTask); task.status = input.checked ? "completed" : "pending"; task.updatedAt = now(); write(KEYS.tasks, all); draw();
    }));
    $$("[data-edit-task]").forEach(button => button.addEventListener("click", () => taskModal(userRecords(KEYS.tasks).find(task => task.id === button.dataset.editTask))));
    $$("[data-delete-task]").forEach(button => button.addEventListener("click", () => { if (!confirm("Delete this task?")) return; write(KEYS.tasks, read(KEYS.tasks).filter(task => task.id !== button.dataset.deleteTask)); draw(); toast("Task deleted."); }));
  };
  $("#task-filter").addEventListener("change", draw); draw();
}
function taskModal(existing) {
  openModal(existing ? "Edit task" : "Add task", `<form id="task-form" novalidate><div class="form-grid">
    <div class="field full"><label for="task-title">Title</label><input class="input" id="task-title" maxlength="120" value="${esc(existing?.title || "")}" required><div class="error" data-error="title"></div></div>
    <div class="field full"><label for="task-description">Description</label><textarea class="textarea" id="task-description">${esc(existing?.description || "")}</textarea></div>
    <div class="field"><label for="task-due">Due date</label><input class="input" id="task-due" type="date" value="${esc(existing?.dueDate || "")}"></div>
    <div class="field"><label for="task-priority">Priority</label><select class="select" id="task-priority"><option>low</option><option>medium</option><option>high</option></select></div></div><div class="actions" style="margin-top:16px"><button class="btn secondary" type="button" data-close>Cancel</button><button class="btn" type="submit">Save task</button></div></form>`, root => {
      if (existing) $("#task-priority", root).value = existing.priority;
      $('[data-close]', root).addEventListener("click", closeModal);
      $("#task-form", root).addEventListener("submit", event => {
        event.preventDefault(); const title = $("#task-title", root).value.trim(); if (!title) return $('[data-error="title"]', root).textContent = "Task title is required.";
        const all = read(KEYS.tasks); const values = { title, description: $("#task-description", root).value.trim(), dueDate: $("#task-due", root).value, priority: $("#task-priority", root).value, updatedAt: now() };
        if (existing) Object.assign(all.find(task => task.id === existing.id), values);
        else all.push({ id: uuid(), userId: userId(), status: "pending", createdAt: now(), ...values });
        write(KEYS.tasks, all); closeModal(); toast(existing ? "Task updated." : "Task created."); renderTasks();
      });
  });
}

function renderPlanner() {
  $("#view-root").innerHTML = `${pageHeading("Study Planner", "Organize sessions by day, week, or month.", "Add session", null)}
    <div class="toolbar" style="justify-content:space-between"><div class="calendar-nav"><button class="icon-button" id="prev-range" aria-label="Previous">‹</button><strong id="range-label"></strong><button class="icon-button" id="next-range" aria-label="Next">›</button></div><select class="select" id="planner-view"><option value="monthly">Month</option><option value="weekly">Week</option><option value="daily">Day</option></select></div><div id="planner-content"></div>`;
  $("#page-action").addEventListener("click", () => sessionModal());
  $("#planner-view").value = state.plannerView;
  $("#planner-view").addEventListener("change", event => { state.plannerView = event.target.value; drawPlanner(); });
  $("#prev-range").addEventListener("click", () => shiftPlanner(-1));
  $("#next-range").addEventListener("click", () => shiftPlanner(1));
  drawPlanner();
}
function shiftPlanner(direction) {
  const date = new Date(state.plannerDate);
  if (state.plannerView === "daily") date.setDate(date.getDate() + direction);
  else if (state.plannerView === "weekly") date.setDate(date.getDate() + direction * 7);
  else date.setMonth(date.getMonth() + direction);
  state.plannerDate = date; drawPlanner();
}
function dateString(date) {
  const year = date.getFullYear(), month = String(date.getMonth()+1).padStart(2,"0"), day = String(date.getDate()).padStart(2,"0");
  return `${year}-${month}-${day}`;
}
function drawPlanner() {
  const date = state.plannerDate;
  const sessions = userRecords(KEYS.planner);
  if (state.plannerView === "daily") {
    $("#range-label").textContent = date.toLocaleDateString(undefined, { weekday:"short", month:"long", day:"numeric", year:"numeric" });
    const daySessions = sessions.filter(session => session.date === dateString(date)).sort((a,b) => a.startTime.localeCompare(b.startTime));
    $("#planner-content").innerHTML = daySessions.length ? `<div class="session-list">${daySessions.map(sessionTemplate).join("")}</div>` : emptyState("Nothing planned", "Add a study session for this day.");
  } else if (state.plannerView === "weekly") {
    const start = new Date(date); start.setDate(date.getDate() - date.getDay());
    $("#range-label").textContent = `${start.toLocaleDateString(undefined,{month:"short",day:"numeric"})} – ${new Date(start.getTime()+6*86400000).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}`;
    const items = [];
    for (let i=0;i<7;i++) { const day = new Date(start); day.setDate(start.getDate()+i); const key=dateString(day); const daySessions=sessions.filter(session=>session.date===key); items.push(`<div class="card" style="padding:14px"><strong>${day.toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})}</strong><div class="session-list" style="margin-top:10px">${daySessions.length ? daySessions.map(sessionTemplate).join("") : '<p class="muted">No sessions</p>'}</div></div>`); }
    $("#planner-content").innerHTML = `<div class="session-list">${items.join("")}</div>`;
  } else {
    $("#range-label").textContent = date.toLocaleDateString(undefined,{month:"long",year:"numeric"});
    const first = new Date(date.getFullYear(),date.getMonth(),1);
    const start = new Date(first); start.setDate(1-first.getDay());
    const cells=[];
    for(let i=0;i<42;i++){const day=new Date(start);day.setDate(start.getDate()+i);const key=dateString(day);const daySessions=sessions.filter(session=>session.date===key);cells.push(`<div class="calendar-cell ${day.getMonth()!==date.getMonth()?"outside":""}"><div class="calendar-day">${day.getDate()}</div>${daySessions.map(session=>`<div class="calendar-session" title="${esc(session.title)}">${esc(session.startTime)} ${esc(session.title)}</div>`).join("")}</div>`);}
    $("#planner-content").innerHTML=`<div class="calendar-grid">${cells.join("")}</div>`;
  }
  $$("[data-edit-session]").forEach(button=>button.addEventListener("click",()=>sessionModal(userRecords(KEYS.planner).find(session=>session.id===button.dataset.editSession))));
  $$("[data-delete-session]").forEach(button=>button.addEventListener("click",()=>{if(confirm("Delete this study session?")){write(KEYS.planner,read(KEYS.planner).filter(session=>session.id!==button.dataset.deleteSession));toast("Session deleted.");drawPlanner();}}));
  $$("[data-complete-session]").forEach(button=>button.addEventListener("change",()=>{const all=read(KEYS.planner);const session=all.find(item=>item.id===button.dataset.completeSession);session.status=button.checked?"completed":"planned";session.updatedAt=now();write(KEYS.planner,all);drawPlanner();}));
}
function sessionTemplate(session) {
  return `<div class="card session-item"><input type="checkbox" data-complete-session="${session.id}" ${session.status==="completed"?"checked":""} aria-label="Complete session"><div><strong>${esc(session.title)}</strong><div class="muted">${esc(session.subjectName)} · ${esc(session.startTime)}–${esc(session.endTime)}</div></div><div class="actions"><button class="btn small secondary" data-edit-session="${session.id}">Edit</button><button class="btn small danger" data-delete-session="${session.id}">Delete</button></div></div>`;
}
function sessionModal(existing) {
  openModal(existing?"Edit study session":"Add study session",`<form id="session-form" novalidate><div class="form-grid">
    <div class="field full"><label for="session-title">Title</label><input class="input" id="session-title" maxlength="120" value="${esc(existing?.title||"")}" required><div class="error" data-error="title"></div></div>
    <div class="field full"><label for="session-subject">Subject</label><input class="input" id="session-subject" maxlength="60" value="${esc(existing?.subjectName||"")}" required><div class="error" data-error="subject"></div></div>
    <div class="field"><label for="session-date">Date</label><input class="input" id="session-date" type="date" value="${esc(existing?.date||dateString(state.plannerDate))}" required></div>
    <div class="field"><label for="session-description">Description</label><input class="input" id="session-description" value="${esc(existing?.description||"")}"></div>
    <div class="field"><label for="session-start">Start time</label><input class="input" id="session-start" type="time" value="${esc(existing?.startTime||"17:00")}" required></div>
    <div class="field"><label for="session-end">End time</label><input class="input" id="session-end" type="time" value="${esc(existing?.endTime||"18:00")}" required></div></div><div class="error" data-error="time"></div><div class="actions" style="margin-top:14px"><button class="btn secondary" type="button" data-close>Cancel</button><button class="btn" type="submit">Save session</button></div></form>`,root=>{
      $('[data-close]',root).addEventListener("click",closeModal);
      $("#session-form",root).addEventListener("submit",event=>{
        event.preventDefault(); const title=$("#session-title",root).value.trim(),subject=$("#session-subject",root).value.trim(),date=$("#session-date",root).value,start=$("#session-start",root).value,end=$("#session-end",root).value;
        if(!title)return $('[data-error="title"]',root).textContent="Title is required.";
        if(!subject)return $('[data-error="subject"]',root).textContent="Subject is required.";
        if(!date||!start||!end)return $('[data-error="time"]',root).textContent="Date and times are required.";
        if(end<=start)return $('[data-error="time"]',root).textContent="End time must be after start time.";
        const all=read(KEYS.planner);const overlap=all.some(item=>item.userId===userId()&&item.id!==existing?.id&&item.date===date&&start<item.endTime&&end>item.startTime);
        if(overlap&&!confirm("This overlaps another session. Save it anyway?"))return;
        const values={title,subjectName:subject,subjectId:"",date,startTime:start,endTime:end,description:$("#session-description",root).value.trim(),updatedAt:now()};
        if(existing)Object.assign(all.find(item=>item.id===existing.id),values);else all.push({id:uuid(),userId:userId(),status:"planned",createdAt:now(),...values});
        write(KEYS.planner,all);closeModal();toast(existing?"Session updated.":"Session created.");drawPlanner();
      });
  });
}

function renderProfile() {
  const user=currentUser(), profile=profileFor(user);
  $("#view-root").innerHTML=`<div class="page-heading"><div><h2>Student Profile</h2><p class="muted">Manage your basic student information.</p></div></div><div class="profile-grid"><aside class="card profile-summary"><div class="profile-avatar">${esc(initials(profile.fullName||user.fullName))}</div><h3>${esc(profile.fullName||user.fullName)}</h3><p class="muted">${esc(profile.email||user.email)}</p></aside><section class="card"><div class="card-header"><h3>Profile details</h3></div><div class="card-body"><form id="profile-form" novalidate><div class="form-grid">
    <div class="field"><label for="profile-name">Full name</label><input class="input" id="profile-name" value="${esc(profile.fullName||user.fullName)}" required></div>
    <div class="field"><label for="profile-email">Email</label><input class="input" id="profile-email" type="email" value="${esc(profile.email||user.email)}" required></div>
    <div class="field"><label for="profile-institution">College/institution</label><input class="input" id="profile-institution" value="${esc(profile.institution||"")}"></div>
    <div class="field"><label for="profile-course">Course/department</label><input class="input" id="profile-course" value="${esc(profile.course||"")}"></div>
    <div class="field full"><label for="profile-year">Year/semester</label><input class="input" id="profile-year" value="${esc(profile.year||"")}"></div></div><div class="error" id="profile-error"></div><div class="actions"><button class="btn" type="submit">Save profile</button></div></form></div></section></div>`;
  $("#profile-form").addEventListener("submit",event=>{
    event.preventDefault();const name=$("#profile-name").value.trim(),email=$("#profile-email").value.trim().toLowerCase();
    if(!name)return $("#profile-error").textContent="Full name is required.";
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return $("#profile-error").textContent="Enter a valid email.";
    const all=read(KEYS.profile),record=all.find(item=>item.userId===user.id)||{userId:user.id};Object.assign(record,{fullName:name,email,institution:$("#profile-institution").value.trim(),course:$("#profile-course").value.trim(),year:$("#profile-year").value.trim()});
    if(!all.includes(record))all.push(record);write(KEYS.profile,all);const users=read(KEYS.users),current=users.find(item=>item.id===user.id);current.fullName=name;current.email=email;write(KEYS.users,users);$(".avatar").textContent=initials(name);toast("Profile saved.");renderProfile();
  });
}

$$("[data-route]").forEach(button => button.addEventListener("click", event => { event.preventDefault(); navigate(button.dataset.route); }));
$("#theme-toggle").addEventListener("click",toggleTheme);
$("#top-theme-toggle").addEventListener("click",toggleTheme);
$("#menu-button").addEventListener("click",()=>{$("#sidebar").classList.add("open");$("#sidebar-backdrop").classList.add("open");});
$("#sidebar-backdrop").addEventListener("click",()=>{$("#sidebar").classList.remove("open");$("#sidebar-backdrop").classList.remove("open");});
$("#logout-button").addEventListener("click",()=>{write(KEYS.session,null);state.quiz=null;showAuth("login");toast("Logged out.");});

applyTheme();
if (read(KEYS.session,null)?.userId && currentUser()) enterApp(); else showAuth("login");

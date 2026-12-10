const STORAGE_KEYS = {
    session: "clearwithin.currentReflection",
    saved: "clearwithin.savedReflections",
    personality: "clearwithin.personality",
    untangler: "clearwithin.untangler",
    factFear: "clearwithin.factFear",
    decisions: "clearwithin.decisions",
    values: "clearwithin.values",
    actions: "clearwithin.actions",
    patternPermission: "clearwithin.patternPermission"
};

const state = {
    sessionId: null,
    stage: 0,
    messages: [],
    summary: null,
    personality: "balanced",
    mode: "free",
    feeling: null
};

const chatBox = document.getElementById("chat");
const input = document.getElementById("user-input");
const sendButton = document.getElementById("send-button");
const typingIndicator = document.getElementById("typing-indicator");
const inputError = document.getElementById("input-error");

function createId() {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function safeParse(value, fallback) {
    try {
        return value ? JSON.parse(value) : fallback;
    } catch {
        return fallback;
    }
}

function loadState() {
    const savedSession = safeParse(localStorage.getItem(STORAGE_KEYS.session), null);
    if (savedSession && Array.isArray(savedSession.messages) && savedSession.messages.length) {
        state.sessionId = savedSession.sessionId || null;
        state.stage = Number.isInteger(savedSession.stage) ? savedSession.stage : 0;
        state.messages = savedSession.messages;
        state.summary = savedSession.summary || null;
        state.mode = savedSession.mode || "free";
        state.feeling = savedSession.feeling || null;
    }
    state.personality = localStorage.getItem(STORAGE_KEYS.personality) || "balanced";
    const radio = document.querySelector(`input[name="personality"][value="${state.personality}"]`);
    if (radio) radio.checked = true;
}

function persistState() {
    localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(state));
}

function showView(viewName) {
    document.querySelectorAll(".view").forEach(view => view.classList.remove("active"));
    const target = document.getElementById(`${viewName}-view`);
    if (target) target.classList.add("active");
    document.querySelectorAll(".main-nav [data-view]").forEach(button => {
        const isToolsView = ["tools", "untangler", "fact-fear", "decision", "perspective", "values", "actions", "insights"].includes(viewName);
        const isActive = button.dataset.view === viewName || (isToolsView && button.dataset.view === "tools");
        button.classList.toggle("active", isActive);
        if (isActive) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (viewName === "reflection") {
        setTimeout(() => input.focus(), 80);
    }
    if (viewName === "saved") renderSavedReflections();
    if (viewName === "insights") renderInsights();
}

function addMessage(text, sender, persist = true) {
    const message = document.createElement("div");
    message.className = `message ${sender}`;
    message.textContent = text;
    chatBox.appendChild(message);
    chatBox.scrollTop = chatBox.scrollHeight;
    if (persist) {
        state.messages.push({ text, sender });
        persistState();
    }
}

function renderConversation() {
    chatBox.innerHTML = "";
    state.messages.forEach(message => addMessage(message.text, message.sender, false));
}

function resetReflection() {
    state.sessionId = createId();
    state.stage = 0;
    state.messages = [];
    state.summary = null;
    state.feeling = null;
    persistState();
    renderConversation();
    document.querySelectorAll("[data-feeling]").forEach(item => item.classList.remove("selected"));
    addMessage("Take your time. What's been sitting on your mind lately?", "bot");
}

function escapeForRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractSubject(text) {
    const cleaned = text
        .replace(/^(i am|i'm|i feel|i'm feeling|i keep thinking about|i keep worrying about)\s*/i, "")
        .replace(/[.!?]+$/, "")
        .trim();
    return cleaned.length > 120 ? `${cleaned.slice(0, 117)}...` : cleaned;
}

function hasSeriousDistress(text) {
    return /\b(suicide|suicidal|kill myself|end my life|hurt myself|self-harm|can't go on|cannot go on)\b/i.test(text);
}

/*
 * Prototype response adapter.
 * Replace getPrototypeResponse with an API-backed adapter when a secure backend exists.
 * UI code never needs to know whether a response came from this script or a real service.
 */
function getPrototypeResponse(userText) {
    if (hasSeriousDistress(userText)) {
        return "I'm glad you named this. This sounds serious, and you deserve support beyond a reflection exercise. Please reach out to someone you trust or a local crisis service now. If you may act soon, contact emergency services or go to a nearby emergency department.";
    }

    const previousUserText = state.messages
        .filter(message => message.sender === "user")
        .slice(-3)
        .map(message => message.text.toLowerCase());
    const repeated = previousUserText.filter(text => {
        const words = text.split(/\W+/).filter(word => word.length > 4);
        const currentWords = userText.toLowerCase().split(/\W+/).filter(word => word.length > 4);
        return words.some(word => currentWords.includes(word));
    }).length >= 2;
    if (repeated) {
        return "We seem to be returning to a similar concern. The useful next step may not be to think it through again, but to identify one missing piece of information or choose one small action. Would you rather explore the underlying concern, gather information, or try a small step?";
    }

    const stageResponses = [
        text => `Thank you for putting that into words. I’m hearing: “${extractSubject(text)}.” What part of this feels hardest to hold right now?`,
        text => `We can slow this down. Separating what you know from what you fear may help. When you say “${extractSubject(text)},” what is a fact in the situation, and what is a fear or assumption?`,
        text => `What feels like a choice you can name in one sentence? It may help to name both the possibilities you want and the fears that are attached to each one.`,
        text => `There may be more than one valid way to see this. What is one benefit and one cost of the direction you are leaning toward?`,
        text => `You don't need to force a conclusion here. What feels even slightly clearer than when you began, and what is still genuinely uncertain?`,
        () => `What would be a small, reversible step you could take? It should be one you can learn from without requiring the entire decision to be resolved at once.`
    ];

    const response = stageResponses[Math.min(state.stage, stageResponses.length - 1)];
    return typeof response === "function" ? response(userText) : response;
}

function buildSummary() {
    const userMessages = state.messages.filter(message => message.sender === "user").map(message => message.text);
    const focus = userMessages[0] ? extractSubject(userMessages[0]) : "This reflection";
    const latest = userMessages.length ? extractSubject(userMessages[userMessages.length - 1]) : "The situation is still taking shape.";

    const concerns = [
        "The concern may involve uncertainty, competing needs, or fear of a consequence.",
        "Specific worries should remain marked as interpretations until they are supported by information."
    ];

    return {
        focus,
        concerns: concerns.join(" "),
        facts: "Facts are the parts of the situation supported by direct experience or verified information. Review the conversation and name these separately.",
        assumptions: "Assumptions and fears include predictions that have not yet been confirmed. Consider how you are responding to them.",
        values: "Notice which needs are pulling at you: stability, independence, connection, growth, honesty, or something else.",
        perspectives: "Each option may carry both a cost and a benefit. Compare them without asking one side to disappear.",
        clarity: `The reflection began around “${focus}.” The most recent concern was “${latest}.”`,
        questions: "What information would make this decision clearer? What is reversible, and what is not?",
        nextSteps: "Choose one small step that gives you real information rather than asking you to resolve the whole decision."
    };
}

function renderSummary() {
    state.summary = buildSummary();
    persistState();
    const content = document.getElementById("summary-content");
    content.innerHTML = "";
    const sections = [
        ["What you were thinking about", state.summary.focus],
        ["Key concerns", state.summary.concerns],
        ["Facts and assumptions", `${state.summary.facts} ${state.summary.assumptions}`],
        ["Values and priorities", state.summary.values],
        ["Perspectives explored", state.summary.perspectives],
        ["What seems clearer", state.summary.clarity],
        ["Questions that remain", state.summary.questions],
        ["Possible next steps", state.summary.nextSteps]
    ];
    sections.forEach(([title, text]) => {
        const section = document.createElement("article");
        section.className = "summary-section";
        const heading = document.createElement("h2");
        heading.textContent = title;
        const paragraph = document.createElement("p");
        paragraph.textContent = text;
        section.append(heading, paragraph);
        content.appendChild(section);
    });
}

function handleUserInput() {
    const text = input.value.trim();
    inputError.textContent = "";
    if (!text) {
        inputError.textContent = "Write a few words before sending.";
        input.focus();
        return;
    }
    if (text.length > 3000) {
        inputError.textContent = "Please keep this reflection under 3000 characters.";
        return;
    }

    addMessage(text, "user");
    input.value = "";
    sendButton.disabled = true;
    typingIndicator.hidden = false;

    window.setTimeout(() => {
        const response = getPrototypeResponse(text);
        typingIndicator.hidden = true;
        sendButton.disabled = false;
        addMessage(response, "bot");
        state.stage += 1;
        persistState();
        if (state.stage >= 6) {
            renderSummary();
            showView("summary");
        }
        input.focus();
    }, state.personality === "direct" ? 500 : 700);
}

function getSavedReflections() {
    return safeParse(localStorage.getItem(STORAGE_KEYS.saved), []);
}

function saveReflection() {
    renderSummary();
    const saved = getSavedReflections();
    const existingIndex = saved.findIndex(item => item.sessionId === state.sessionId);
    const title = state.summary.focus.length > 52 ? `${state.summary.focus.slice(0, 49)}...` : state.summary.focus;
    const reflection = {
        id: existingIndex >= 0 ? saved[existingIndex].id : createId(),
        sessionId: state.sessionId,
        title,
        date: new Date().toISOString(),
        preview: state.summary.clarity,
        summary: state.summary,
        messages: state.messages
    };
    if (existingIndex >= 0) saved[existingIndex] = reflection;
    else saved.unshift(reflection);
    localStorage.setItem(STORAGE_KEYS.saved, JSON.stringify(saved));
    document.getElementById("save-summary-button").textContent = "Reflection saved";
    showView("saved");
}

function openSavedReflection(id) {
    const reflection = getSavedReflections().find(item => item.id === id);
    if (!reflection) return;
    state.messages = reflection.messages || [];
    state.summary = reflection.summary || null;
    state.sessionId = reflection.sessionId || createId();
    state.stage = 7;
    persistState();
    renderConversation();
    renderSummary();
    showView("reflection");
}

function deleteSavedReflection(id) {
    const saved = getSavedReflections().filter(item => item.id !== id);
    localStorage.setItem(STORAGE_KEYS.saved, JSON.stringify(saved));
    renderSavedReflections();
}

function renderSavedReflections() {
    const list = document.getElementById("saved-list");
    const search = document.getElementById("reflection-search");
    const query = search ? search.value.trim().toLowerCase() : "";
    const saved = getSavedReflections().filter(reflection => {
        if (!query) return true;
        return `${reflection.title} ${reflection.preview}`.toLowerCase().includes(query);
    });
    list.innerHTML = "";
    if (!saved.length) {
        list.innerHTML = '<div class="saved-empty"><svg class="empty-illustration" viewBox="0 0 100 76" aria-hidden="true"><path d="M22 18h42a8 8 0 0 1 8 8v33H30a8 8 0 0 1-8-8V18Z"/><path d="M30 59a8 8 0 0 1 8-8h34"/><path class="empty-accent" d="M43 32h17M43 40h12M79 19v13M73 25h13"/></svg><p>No saved reflections yet.</p><p>When you finish a reflection, you can keep a private summary here.</p></div>';
        return;
    }
    saved.forEach(reflection => {
        const card = document.createElement("article");
        card.className = "saved-card";
        const date = new Date(reflection.date);
        card.innerHTML = `
            <div>
                <time datetime="${reflection.date}">${date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}</time>
                <h2></h2>
                <p></p>
            </div>
            <div class="saved-card-actions">
                <button class="icon-button open-saved" type="button" aria-label="Open reflection">Open</button>
                <button class="icon-button delete-saved" type="button" aria-label="Delete reflection">Delete</button>
            </div>`;
        card.querySelector("h2").textContent = reflection.title;
        card.querySelector("p").textContent = reflection.preview;
        card.querySelector(".open-saved").addEventListener("click", () => openSavedReflection(reflection.id));
        card.querySelector(".delete-saved").addEventListener("click", () => deleteSavedReflection(reflection.id));
        list.appendChild(card);
    });
}

document.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => showView(button.dataset.view));
});

document.getElementById("explore-button").addEventListener("click", () => {
    document.getElementById("explore-note").classList.toggle("open");
});

document.getElementById("new-reflection-button").addEventListener("click", () => {
    if (confirm("Start a new reflection? The current unsaved conversation will be replaced.")) resetReflection();
});

document.getElementById("send-button").addEventListener("click", handleUserInput);
input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        handleUserInput();
    }
});

document.getElementById("save-summary-button").addEventListener("click", saveReflection);
document.getElementById("continue-reflection-button").addEventListener("click", () => showView("reflection"));

document.querySelectorAll('input[name="personality"]').forEach(radio => {
    radio.addEventListener("change", event => {
        state.personality = event.target.value;
        localStorage.setItem(STORAGE_KEYS.personality, state.personality);
    });
});

function createCategoryEditor(categories) {
    const result = document.getElementById("untangler-result");
    result.innerHTML = "";
    categories.forEach(category => {
        const label = document.createElement("label");
        label.textContent = category.label;
        const input = document.createElement("input");
        input.value = category.value;
        input.setAttribute("aria-label", category.label);
        label.appendChild(input);
        result.appendChild(label);
    });
}

function untangleText(text) {
    const normalized = text.toLowerCase();
    const categories = [
        { label: "Personal desire", value: /want|wish|hope|need|prefer/.test(normalized) ? "Something the writer wants or hopes for is present." : "Not clearly identified." },
        { label: "External expectation", value: /parent|family|friend|boss|people|expect|should/.test(normalized) ? "An outside expectation may be influencing the situation." : "Not clearly identified." },
        { label: "Fear", value: /fear|scared|afraid|worry|disappoint|fail|regret/.test(normalized) ? "There may be concern about a difficult or unwanted outcome." : "Not clearly identified." },
        { label: "Uncertainty", value: /don't know|unsure|uncertain|not sure|whether|what if/.test(normalized) ? "The available information or likely outcome is unclear." : "Not clearly identified." },
        { label: "Concern", value: text.trim() ? "The reflection is still organized as possible concerns, not confirmed conclusions." : "No concern provided." },
        { label: "Unanswered question", value: "What information or personal preference would help you decide?" }
    ];
    return categories;
}

document.getElementById("untangle-button").addEventListener("click", () => {
    const input = document.getElementById("untangler-input");
    const text = input.value.trim();
    if (!text) {
        input.focus();
        return;
    }
    const categories = untangleText(text);
    createCategoryEditor(categories);
    localStorage.setItem(STORAGE_KEYS.untangler, JSON.stringify({ text, categories }));
});

const savedUntangler = safeParse(localStorage.getItem(STORAGE_KEYS.untangler), null);
if (savedUntangler) {
    document.getElementById("untangler-input").value = savedUntangler.text || "";
    if (savedUntangler.categories) createCategoryEditor(savedUntangler.categories);
}

document.getElementById("save-fact-fear").addEventListener("click", () => {
    const ids = ["known-input", "assumed-input", "fear-input", "support-input", "challenge-input", "missing-input"];
    const analysis = {};
    ids.forEach(id => {
        analysis[id] = document.getElementById(id).value.trim();
    });
    localStorage.setItem(STORAGE_KEYS.factFear, JSON.stringify(analysis));
    const button = document.getElementById("save-fact-fear");
    button.textContent = "Analysis saved";
    setTimeout(() => { button.textContent = "Save analysis"; }, 1400);
});

const savedFactFear = safeParse(localStorage.getItem(STORAGE_KEYS.factFear), null);
if (savedFactFear) {
    Object.entries(savedFactFear).forEach(([id, value]) => {
        const element = document.getElementById(id);
        if (element) element.value = value;
    });
}

function addDecisionOption(name = "", details = "") {
    const options = document.getElementById("decision-options");
    const row = document.createElement("div");
    row.className = "decision-option";
    const nameInput = document.createElement("input");
    nameInput.className = "option-name";
    nameInput.placeholder = "Option name";
    nameInput.value = name;
    const detailsInput = document.createElement("textarea");
    detailsInput.className = "option-details";
    detailsInput.placeholder = "Benefits, costs, risks, consequences...";
    detailsInput.value = details;
    row.append(nameInput, detailsInput);
    options.appendChild(row);
}

addDecisionOption();
addDecisionOption();

document.getElementById("add-option-button").addEventListener("click", () => addDecisionOption());

document.getElementById("save-decision").addEventListener("click", () => {
    const name = document.getElementById("decision-name").value.trim();
    if (!name) {
        document.getElementById("decision-name").focus();
        return;
    }
    const options = [...document.querySelectorAll(".decision-option")].map(row => ({
        name: row.querySelector(".option-name").value.trim(),
        details: row.querySelector(".option-details").value.trim()
    })).filter(option => option.name);
    const decision = {
        id: createId(),
        name,
        options,
        priorities: document.getElementById("decision-priorities").value.trim(),
        date: new Date().toISOString()
    };
    const decisions = safeParse(localStorage.getItem(STORAGE_KEYS.decisions), []);
    decisions.unshift(decision);
    localStorage.setItem(STORAGE_KEYS.decisions, JSON.stringify(decisions));
    const button = document.getElementById("save-decision");
    button.textContent = "Decision saved";
    setTimeout(() => { button.textContent = "Save decision"; }, 1400);
});

const perspectiveQuestions = [
    "What would you tell a close friend in this situation?",
    "What might you think about this decision six months from now?",
    "What would you choose if external expectations were removed?",
    "What is another reasonable explanation for what happened?",
    "What might this situation look like from another person's perspective?",
    "What might you be overlooking because of your current concerns?"
];
let perspectiveIndex = 0;
function showPerspective() {
    document.getElementById("perspective-question").textContent = perspectiveQuestions[perspectiveIndex];
}
showPerspective();
document.getElementById("another-perspective").addEventListener("click", () => {
    document.getElementById("perspective-answer").value = "";
    perspectiveIndex = (perspectiveIndex + 1) % perspectiveQuestions.length;
    showPerspective();
});

const valueNames = ["Independence", "Family", "Stability", "Creativity", "Financial security", "Freedom", "Personal growth", "Recognition", "Relationships", "Honesty", "Peace of mind", "Contribution", "Learning", "Achievement"];
const valuesOptions = document.getElementById("values-options");
valueNames.forEach((name, index) => {
    const label = document.createElement("label");
    label.className = "value-option";
    label.innerHTML = `<input type="checkbox" value="${name}"><span>${name}</span><select aria-label="Priority for ${name}"><option value="">Rank</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select>`;
    valuesOptions.appendChild(label);
});

document.getElementById("save-values").addEventListener("click", () => {
    const values = [...document.querySelectorAll(".value-option")].filter(label => label.querySelector("input").checked).map(label => ({
        name: label.querySelector("input").value,
        rank: label.querySelector("select").value
    }));
    localStorage.setItem(STORAGE_KEYS.values, JSON.stringify(values));
    const button = document.getElementById("save-values");
    button.textContent = "Values saved";
    setTimeout(() => { button.textContent = "Save values"; }, 1400);
});

const savedValues = safeParse(localStorage.getItem(STORAGE_KEYS.values), []);
savedValues.forEach(saved => {
    const label = [...document.querySelectorAll(".value-option")].find(item => item.querySelector("input").value === saved.name);
    if (label) {
        label.querySelector("input").checked = true;
        label.querySelector("select").value = saved.rank;
    }
});

function getActions() {
    return safeParse(localStorage.getItem(STORAGE_KEYS.actions), []);
}

function renderActions() {
    const list = document.getElementById("actions-list");
    list.innerHTML = "";
    const actions = getActions();
    if (!actions.length) {
        list.innerHTML = `<div class="saved-empty">${illustration("step")}<p>No steps yet.</p><p>Add one small, optional action when you feel ready.</p></div>`;
        return;
    }
    actions.forEach(action => {
        const item = document.createElement("div");
        item.className = `action-item${action.done ? " done" : ""}`;
        item.innerHTML = `<input type="checkbox" ${action.done ? "checked" : ""}><span class="action-name"></span><time></time><button class="icon-button" type="button">Remove</button>`;
        item.querySelector(".action-name").textContent = action.title;
        item.querySelector("time").textContent = action.due ? new Date(`${action.due}T00:00:00`).toLocaleDateString() : "";
        item.querySelector("input").addEventListener("change", event => {
            action.done = event.target.checked;
            const actions = getActions().map(entry => entry.id === action.id ? action : entry);
            localStorage.setItem(STORAGE_KEYS.actions, JSON.stringify(actions));
            renderActions();
        });
        item.querySelector("button").addEventListener("click", () => {
            localStorage.setItem(STORAGE_KEYS.actions, JSON.stringify(getActions().filter(entry => entry.id !== action.id)));
            renderActions();
        });
        list.appendChild(item);
    });
}

document.getElementById("add-action").addEventListener("click", () => {
    const titleInput = document.getElementById("action-title");
    const title = titleInput.value.trim();
    if (!title) {
        titleInput.focus();
        return;
    }
    const actions = getActions();
    actions.unshift({ id: createId(), title, due: document.getElementById("action-due").value, done: false });
    localStorage.setItem(STORAGE_KEYS.actions, JSON.stringify(actions));
    titleInput.value = "";
    document.getElementById("action-due").value = "";
    renderActions();
});
renderActions();

const searchInput = document.getElementById("reflection-search");
if (searchInput) searchInput.addEventListener("input", renderSavedReflections);

const reflectionMode = document.getElementById("reflection-mode");
if (reflectionMode) {
    reflectionMode.value = state.mode;
    reflectionMode.addEventListener("change", event => {
        state.mode = event.target.value;
        persistState();
    });
}

const conversationPersonality = document.getElementById("conversation-personality");
if (conversationPersonality) {
    conversationPersonality.value = state.personality;
    conversationPersonality.addEventListener("change", event => {
        state.personality = event.target.value;
        localStorage.setItem(STORAGE_KEYS.personality, state.personality);
        const settingsRadio = document.querySelector(`input[name="personality"][value="${state.personality}"]`);
        if (settingsRadio) settingsRadio.checked = true;
        persistState();
    });
}

document.getElementById("checkin-toggle").addEventListener("click", () => {
    const panel = document.getElementById("checkin-panel");
    panel.hidden = !panel.hidden;
});

document.querySelectorAll("[data-feeling]").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll("[data-feeling]").forEach(item => item.classList.remove("selected"));
        button.classList.add("selected");
        state.feeling = button.dataset.feeling;
        persistState();
    });
});

function illustration(name) {
    const drawings = {
        insight: '<svg class="empty-illustration" viewBox="0 0 100 76" aria-hidden="true"><path d="M17 60V16h22v18h22v17h25"/><circle class="empty-accent" cx="39" cy="34" r="3"/><circle class="empty-accent" cx="61" cy="51" r="3"/><path class="empty-accent" d="M61 16h20v13"/></svg>',
        step: '<svg class="empty-illustration" viewBox="0 0 100 76" aria-hidden="true"><path d="M12 61h22V45c0-9 5-14 14-14h14c9 0 14-5 14-14"/><path class="empty-accent" d="M69 17h14v14M48 31c0-9 5-14 14-14"/></svg>'
    };
    return drawings[name] || drawings.insight;
}

function renderInsights() {
    const content = document.getElementById("insights-content");
    const permitted = localStorage.getItem(STORAGE_KEYS.patternPermission) === "true";
    if (!permitted) {
        content.innerHTML = `<div class="saved-empty">${illustration("insight")}<p>Pattern analysis is off.</p><p>Enable it in Settings to review possible themes across saved reflections. No analysis happens without your permission.</p></div>`;
        return;
    }
    const saved = getSavedReflections();
    if (!saved.length) {
        content.innerHTML = `<div class="saved-empty">${illustration("insight")}<p>No saved reflections to compare yet.</p></div>`;
        return;
    }
    const texts = saved.map(item => `${item.title} ${item.preview}`).join(" ").toLowerCase();
    const themes = [
        ["disappointing others", /\b(disappoint|expectation|family)\b/],
        ["career or direction", /\b(job|career|work|role|professional)\b/],
        ["stability and uncertainty", /\b(stability|secure|uncertain|uncertainty|regret)\b/]
    ].filter(([, pattern]) => pattern.test(texts)).map(([name]) => name);
    content.innerHTML = themes.length
        ? `<div class="perspective-card"><p>One possible pattern is worth exploring:</p><h2>${themes.join(", ")}</h2><p>This is a simple theme suggestion based only on saved text. It is not a diagnosis or confirmed fact.</p><div class="settings-actions"><button class="secondary-button" type="button" id="confirm-insight">Confirm</button><button class="danger-button" type="button" id="dismiss-insight">Dismiss</button></div></div>`
        : `<div class="saved-empty">${illustration("insight")}<p>No recurring theme was suggested from the saved reflections.</p></div>`;
    const confirm = document.getElementById("confirm-insight");
    if (confirm) confirm.addEventListener("click", () => { confirm.textContent = "Confirmed"; confirm.disabled = true; });
    const dismiss = document.getElementById("dismiss-insight");
    if (dismiss) dismiss.addEventListener("click", () => { content.innerHTML = '<div class="saved-empty"><p>This suggestion was dismissed.</p></div>'; });
}

const patternPermission = document.getElementById("pattern-permission");
patternPermission.checked = localStorage.getItem(STORAGE_KEYS.patternPermission) === "true";
patternPermission.addEventListener("change", event => {
    localStorage.setItem(STORAGE_KEYS.patternPermission, String(event.target.checked));
    renderInsights();
});

document.getElementById("export-data").addEventListener("click", () => {
    const payload = {
        exportedAt: new Date().toISOString(),
        reflections: getSavedReflections(),
        decisions: safeParse(localStorage.getItem(STORAGE_KEYS.decisions), []),
        values: safeParse(localStorage.getItem(STORAGE_KEYS.values), []),
        actions: getActions()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "clearwithin-data.json";
    link.click();
    URL.revokeObjectURL(url);
});

document.getElementById("delete-data").addEventListener("click", () => {
    if (!confirm("Delete all saved reflections and remove this app's reflection data?")) return;
    [
        STORAGE_KEYS.saved,
        STORAGE_KEYS.session,
        STORAGE_KEYS.untangler,
        STORAGE_KEYS.factFear,
        STORAGE_KEYS.decisions,
        STORAGE_KEYS.values,
        STORAGE_KEYS.actions
    ].forEach(key => localStorage.removeItem(key));
    state.messages = [];
    state.summary = null;
    state.stage = 0;
    renderSavedReflections();
    renderActions();
    alert("Saved data was deleted.");
});

loadState();
if (!state.sessionId) state.sessionId = createId();
if (!state.messages.length) {
    state.messages = [{ text: "Take your time. What's been sitting on your mind lately?", sender: "bot" }];
}
persistState();
renderConversation();
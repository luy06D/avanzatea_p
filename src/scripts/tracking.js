import { api, showMessage } from "./api.js";
import { patientLabel } from "./admin-resources.js";
import "../styles/gestion.css";

export async function mountTracking(root, signal) {
    root.innerHTML = `
        <div class="tracking-page management-page">
            <header class="welcome-section">
                <div>
                    <h1>Seguimiento</h1>
                    <p>Consulta el avance en rutinas, actividades y metas de cada paciente.</p>
                </div>
            </header>
            <div data-message role="status" hidden></div>
            <div class="card card-body">
                <label class="form-label tracking-patient">Paciente
                    <select class="form-select" data-patient disabled></select>
                </label>
            </div>
            <section data-summary class="mt-3" aria-label="Avance del paciente"></section>
        </div>
    `;
    const message = root.querySelector("[data-message]");
    const selector = root.querySelector("[data-patient]");
    const summary = root.querySelector("[data-summary]");
    let request = 0;

    try {
        const [patients, activities] = await Promise.all([api("/patients", { signal }), api("/activities", { signal })]);
        if (signal.aborted) return;
        const activityNames = new Map(activities.map((activity) => [activity.idActividades, activity.name]));
        selector.append(new Option("Selecciona un paciente", ""));
        for (const patient of patients) {
            selector.append(new Option(patientLabel(patient), patient.idPatient));
        }
        selector.disabled = !patients.length;
        if (!patients.length) showMessage(message, "Registra un paciente para consultar su seguimiento.", "info");

        async function refresh() {
            const token = ++request;
            const patient = selector.value;
            summary.replaceChildren();
            showMessage(message);
            if (!patient) return;
            try {
                const data = await api(`/tracking/patients/${patient}`, { signal });
                if (signal.aborted || token !== request) return;
                const counts = document.createElement("p");
                counts.className = "text-muted small mb-2";
                counts.textContent = `Del ${data.from} al ${data.to}`;
                const metrics = document.createElement("div");
                metrics.className = "row g-3 mb-3";
                for (const [label, value, color] of [
                    ["Actividades completadas", `${data.completedActivities} de ${data.executions.length}`, "green"],
                    ["Metas cumplidas", `${data.achievedGoals} de ${data.goals.length}`, "blue"],
                ]) {
                    const column = document.createElement("div");
                    column.className = "col-12 col-sm-6";
                    column.innerHTML = `<div class="card card-stat h-100 ${color}"><div class="card-body">
                        <div class="text-muted"></div><div class="fs-3 fw-bold"></div>
                    </div></div>`;
                    column.querySelector(".text-muted").textContent = label;
                    column.querySelector(".fs-3").textContent = value;
                    metrics.append(column);
                }
                summary.append(counts, metrics);

                const history = new Map();
                for (const execution of data.executions) {
                    const entries = history.get(execution.idActivityDetail) ?? [];
                    entries.push(execution);
                    history.set(execution.idActivityDetail, entries);
                }

                for (const { routine, details } of data.assignments) {
                    const panel = document.createElement("section");
                    panel.className = "card card-body mb-3";
                    const heading = document.createElement("h2");
                    heading.className = "h5";
                    heading.textContent = routine.name;
                    panel.append(heading);
                    for (const detail of details) {
                        const activity = activityNames.get(detail.idActivity);
                        const prior = history.get(detail.idActivityDetail) ?? [];
                        const line = document.createElement("div");
                        line.className = "border-bottom py-2";
                        const name = document.createElement("p");
                        name.className = "mb-1";
                        name.textContent = `${detail.activityOrder}. ${activity ?? "Actividad"} · ${prior.filter((item) => item.completed).length} de ${prior.length} registradas`;
                        line.append(name);
                        if (routine.status === "ACTIVE" && detail.status === "ACTIVE" && routine.startDate <= data.to) {
                            line.append(executionForm(routine, detail, data, prior, async (date, completed) => {
                                await api(`/tracking/routines/${routine.idRoutine}/activities/${detail.idActivityDetail}/executions/${date}`,
                                    { method: "PUT", body: { completed }, signal });
                                if (!signal.aborted && selector.value === patient) await refresh();
                            }, (error) => {
                                if (!signal.aborted && token === request) showMessage(message, error.message);
                            }));
                        }
                        if (prior.length) {
                            const list = document.createElement("small");
                            list.className = "d-block";
                            list.textContent = prior.map((item) =>
                                `${item.executionDate}: ${item.completed ? "Completada" : "No completada"}`).join(" · ");
                            line.append(list);
                        }
                        panel.append(line);
                    }
                    summary.append(panel);
                }

                if (data.goals.length) {
                    const panel = document.createElement("section");
                    panel.className = "card card-body";
                    const title = document.createElement("h2");
                    title.className = "h5";
                    title.textContent = "Metas";
                    const list = document.createElement("ul");
                    const labels = { PENDING: "Pendiente", IN_PROGRESS: "En progreso", ACHIEVED: "Cumplida", INACTIVE: "Inactiva" };
                    for (const goal of data.goals) {
                        const item = document.createElement("li");
                        item.textContent = `${goal.title} · ${labels[goal.status]} · Vence el ${goal.dueDate}`;
                        list.append(item);
                    }
                    list.className = "mb-0";
                    panel.append(title, list);
                    summary.append(panel);
                }
            } catch (error) {
                if (!signal.aborted && token === request) showMessage(message, error.message);
            }
        }

        selector.addEventListener("change", () => void refresh());
    } catch (error) {
        if (!signal.aborted) showMessage(message, error.message);
    }
}

function executionForm(routine, detail, data, prior, save, onError) {
    const form = document.createElement("form");
    form.className = "d-flex align-items-end flex-wrap gap-2 mb-2";
    form.innerHTML = `
        <label>Fecha <input class="form-control form-control-sm" type="date" required></label>
        <label>Resultado
            <select class="form-select form-select-sm" required>
                <option value="">Seleccionar</option>
                <option value="yes">Completada</option>
                <option value="no">No completada</option>
            </select>
        </label>
        <button class="btn btn-sm btn-outline-primary" type="submit">Guardar ejecución</button>
    `;
    const date = form.querySelector("input");
    const status = form.querySelector("select");
    const button = form.querySelector("button");
    date.min = routine.startDate > data.from ? routine.startDate : data.from;
    date.max = data.to;
    date.value = data.to;
    const load = () => {
        const previous = prior.find((item) => item.executionDate === date.value);
        status.value = previous ? (previous.completed ? "yes" : "no") : "";
    };
    date.addEventListener("change", load);
    load();
    form.setAttribute("aria-label", `Registrar ejecución de la actividad ${detail.activityOrder}`);
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        button.disabled = true;
        try {
            await save(date.value, status.value === "yes");
        } catch (error) {
            onError(error);
        } finally {
            button.disabled = false;
        }
    });
    return form;
}

import { api, formValues, showMessage } from "./api.js";
import { guardianFields, resources, routineDetailsResource } from "./admin-resources.js";
import "../styles/gestion.css";

const moduleStyles = {
    pacientes: "patients-page",
    rutinas: "patients-page",
    actividades: "activity-page",
    pictogramas: "pictograms-page",
    metas: "metas-page",
    usuarios: "users-page",
};

function button(label, style = "outline-primary") {
    const element = document.createElement("button");
    element.type = "button";
    element.className = `btn btn-sm btn-${style}`;
    element.textContent = label;
    return element;
}

function control(field, { value = "", optional = false, fixed = false, lookups = {} } = {}) {
    const label = document.createElement("label");
    label.className = "form-label";
    label.textContent = field.label;
    const input = document.createElement(field.choices ? "select" : field.type === "textarea" ? "textarea" : "input");
    input.className = field.choices ? "form-select" : "form-control";
    input.name = field.name;
    if (field.choices) {
        const source = typeof field.choices === "function" ? field.choices(lookups) : field.choices;
        const choices = Array.isArray(source) ? source : Object.entries(source);
        if (!field.multiple) input.append(new Option(optional ? "Todos / sin seleccionar" : "Seleccionar", ""));
        for (const [key, text] of choices) input.append(new Option(text, key));
    } else if (field.type !== "textarea") {
        input.type = field.type ?? "text";
    }
    for (const attribute of ["maxLength", "minLength", "pattern", "min", "max"]) {
        if (field[attribute] !== undefined) input[attribute] = field[attribute];
    }
    input.required = !optional;
    if (field.multiple) {
        input.multiple = true;
        for (const option of input.options) option.selected = (value || []).includes(option.value);
    } else input.value = value ?? "";
    input.disabled = fixed;
    label.append(input);
    return label;
}

export async function mountAdmin(root, page, signal, resource = resources[page]) {
    root.innerHTML = `
        <div class="management-page ${moduleStyles[page] ?? ""}">
        <div class="welcome-section flex-wrap gap-3">
            <div><h1></h1><p data-intro hidden></p></div>
            <div data-actions class="d-flex flex-wrap gap-2"></div>
        </div>
        <div data-message role="status" hidden></div>
        <div data-stats class="row g-3 mb-3" hidden></div>
        <form data-filters class="card card-body mb-3" aria-label="Filtros" hidden></form>
        <section data-editor class="card card-body mb-3" hidden></section>
        <div class="card table-responsive">
            <table class="table table-hover align-middle mb-0">
                <thead><tr></tr></thead><tbody></tbody>
            </table>
        </div>
        <div data-routine-cards class="row g-3" hidden></div>
        </div>`;
    root.querySelector("h1").textContent = resource.title;
    const actions = root.querySelector("[data-actions]");
    const message = root.querySelector("[data-message]");
    const filters = root.querySelector("[data-filters]");
    const editor = root.querySelector("[data-editor]");
    const rows = root.querySelector("tbody");
    const routineCards = root.querySelector("[data-routine-cards]");
    if (page === "rutinas") {
        root.querySelector(".table-responsive").hidden = true;
        routineCards.hidden = false;
    }
    const stats = root.querySelector("[data-stats]");
    const intro = root.querySelector("[data-intro]");
    const description = {
        pacientes: "Consulta las fichas de pacientes y sus especialistas asignados.",
        rutinas: "Organiza actividades con apoyos visuales para cada paciente.",
    }[page];
    if (description) {
        intro.textContent = description;
        intro.hidden = false;
    }
    const add = button(`Registrar ${resource.singular}`, "primary");
    add.disabled = true;
    actions.append(add);
    let lookups = {};
    let listRequest = 0;

    for (const title of [...resource.columns, "Acciones"]) {
        const header = document.createElement("th");
        header.scope = "col";
        header.textContent = title;
        root.querySelector("thead tr").append(header);
    }

    function empty(text) {
        if (page === "rutinas") {
            const message = document.createElement("p");
            message.className = "text-muted";
            message.textContent = text;
            routineCards.replaceChildren(message);
            return;
        }
        const row = rows.insertRow();
        const cell = row.insertCell();
        cell.colSpan = resource.columns.length + 1;
        cell.className = "text-center text-muted";
        cell.textContent = text;
    }

    function render(items) {
        if (page === "pacientes" || page === "rutinas") {
            const entries = page === "pacientes" ? "Pacientes" : "Rutinas";
            stats.innerHTML = `
                <div class="col-6 col-lg-3"><div class="card card-stat blue h-100"><div class="card-body">
                    <div class="text-muted">${entries} en el listado</div><div class="fs-3 fw-bold">${items.length}</div>
                </div></div></div>
                <div class="col-6 col-lg-3"><div class="card card-stat green h-100"><div class="card-body">
                    <div class="text-muted">En estado activo</div><div class="fs-3 fw-bold">${items.filter(({ status }) => status === "ACTIVE").length}</div>
                </div></div></div>`;
            stats.hidden = false;
        }
        rows.replaceChildren();
        routineCards.replaceChildren();
        if (!items.length) empty("No hay registros para mostrar.");
        for (const entry of items) {
            const item = resource.record ? resource.record(entry) : entry;
            const rowActions = document.createElement("div");
            rowActions.className = "d-flex flex-wrap gap-2";
            const values = resource.cells(entry, lookups);
            if (page === "rutinas") {
                const column = document.createElement("div");
                column.className = "col-12 col-md-6 col-xl-4";
                column.innerHTML = `
                    <article class="card routine-card h-100">
                        <div class="card-body d-flex flex-column">
                            <h2 class="h6 fw-bold"></h2>
                            <dl class="routine-facts"></dl>
                        </div>
                    </article>`;
                column.querySelector("h2").textContent = values[0];
                const facts = column.querySelector("dl");
                for (const [index, value] of values.slice(1).entries()) {
                    if (!value) continue;
                    const term = document.createElement("dt");
                    const description = document.createElement("dd");
                    term.textContent = resource.columns[index + 1];
                    description.textContent = value;
                    facts.append(term, description);
                }
                rowActions.classList.add("mt-auto");
                column.querySelector(".card-body").append(rowActions);
                routineCards.append(column);
            } else {
                const row = rows.insertRow();
                for (const [index, value] of values.entries()) {
                    const field = row.insertCell();
                    field.textContent = value || "—";
                    if (index === 0) field.classList.add("record-name");
                }
                row.insertCell().append(rowActions);
            }
            const edit = button("Ver / editar");
            edit.addEventListener("click", () => openEditor(item));
            rowActions.append(edit);
            if (page === "rutinas") {
                const details = button("Actividades");
                details.addEventListener("click", () => {
                    const back = button("Volver a rutinas");
                    back.classList.add("mb-3");
                    const content = document.createElement("div");
                    back.addEventListener("click", () => void mountAdmin(root, page, signal));
                    root.replaceChildren(back, content);
                    void mountAdmin(content, "routineDetails", signal, routineDetailsResource(item));
                });
                rowActions.append(details);
            }
            if (resource.removable) {
                const remove = button("Eliminar", "outline-danger");
                remove.addEventListener("click", async () => {
                    if (!window.confirm(`¿Eliminar ${item.name}?`)) return;
                    remove.disabled = true;
                    try {
                        await api(`${resource.url}/${item[resource.id]}`, { method: "DELETE", signal });
                        if (!signal.aborted) {
                            editor.hidden = true;
                            showMessage(message, "Registro eliminado.", "success");
                            await refresh();
                        }
                    } catch (error) {
                        if (!signal.aborted) showMessage(message, error.message);
                    } finally {
                        remove.disabled = false;
                    }
                });
                rowActions.append(remove);
            }
            if (resource.status) {
                const status = button("Cambiar estado");
                status.addEventListener("click", () => openStatus(item));
                rowActions.append(status);
            }
        }
    }

    async function refresh() {
        const request = ++listRequest;
        const params = new URLSearchParams(Object.entries(formValues(filters)).filter(([, value]) => value));
        const query = params.size ? `?${params}` : "";
        stats.hidden = true;
        rows.replaceChildren();
        empty("Cargando…");
        try {
            const items = await api(`${resource.list ?? resource.url}${query}`, { signal });
            if (request === listRequest && !signal.aborted) render(items);
        } catch (error) {
            if (request !== listRequest || signal.aborted) return;
            rows.replaceChildren();
            empty("No se pudieron cargar los registros.");
            showMessage(message, error.message);
        }
    }

    function openForm(title, fields, values, save) {
        editor.replaceChildren();
        const heading = document.createElement("h2");
        heading.className = "h5";
        heading.textContent = title;
        const form = document.createElement("form");
        const formMessage = document.createElement("div");
        formMessage.hidden = true;
        formMessage.setAttribute("role", "status");
        const inputs = document.createElement("div");
        inputs.className = "row row-cols-1 row-cols-md-2 g-2 mb-3";
        for (const field of fields) {
            inputs.append(control(field, { value: values[field.name] ?? field.initial,
                optional: field.optional, fixed: field.fixed && values[field.name] != null }));
        }
        const submit = button("Guardar", "primary");
        submit.type = "submit";
        const cancel = button("Cancelar", "secondary");
        cancel.classList.add("ms-2");
        cancel.addEventListener("click", () => { editor.hidden = true; });
        form.append(formMessage, inputs, submit, cancel);
        editor.append(heading, form);
        editor.hidden = false;
        heading.tabIndex = -1;
        heading.focus();
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            submit.disabled = true;
            cancel.disabled = true;
            showMessage(formMessage);
            try {
                const values = formValues(form);
                for (const select of form.querySelectorAll("select[multiple]")) {
                    values[select.name] = Array.from(select.selectedOptions, (option) => option.value);
                }
                await save(values);
                if (signal.aborted) return;
                if (editor.contains(form)) editor.hidden = true;
                showMessage(message, "Cambios guardados.", "success");
                await refresh();
            } catch (error) {
                if (!signal.aborted) showMessage(formMessage, error.message);
            } finally {
                submit.disabled = false;
                cancel.disabled = false;
            }
        });
    }

    function openEditor(item) {
        const id = item?.[resource.id];
        const values = item ? (resource.values?.(item) ?? item) : {};
        openForm(`${id ? "Editar" : "Registrar"} ${resource.singular}`, resource.fields(lookups, item), values, (draft) => {
            if (draft.idPerson === undefined && values.idPerson != null) draft.idPerson = values.idPerson;
            return api(id ? `${resource.url}/${id}` : resource.url,
                { method: id ? "PUT" : "POST", body: resource.body(draft), signal });
        });
    }

    function openStatus(item) {
        const choices = resource.allowedStatuses
            ? Object.fromEntries(resource.allowedStatuses[item.status].map((key) => [key, resource.status[key]]))
            : resource.status;
        openForm("Cambiar estado", [{ name: "status", label: "Estado", choices }],
            resource.allowedStatuses ? {} : item, (body) => api(`${resource.url}/${item[resource.id]}/status`, { method: "PATCH", body, signal }));
    }

    if (resource.filters) {
        filters.hidden = false;
        filters.classList.add("management-filters");

        const search = button("Filtrar", "primary");
        search.type = "submit";
        filters.append(search);
        filters.addEventListener("submit", (event) => {
            event.preventDefault();
            showMessage(message);
            void refresh();
        });
    }

    try {
        lookups = Object.fromEntries(await Promise.all(Object.entries(resource.lookups ?? {}).map(
            async ([name, url]) => [name, await api(url, { signal })])));
        if (signal.aborted) return;
        for (const field of [...(resource.filters ?? [])].reverse()) {
            filters.prepend(control(field, { optional: true, lookups }));
        }
        if (lookups.people && !lookups.people.length) {
            showMessage(message, "Registra primero una persona desde el menú Personas.", "info");
        }
        add.disabled = Boolean(lookups.people && !lookups.people.length);
        add.addEventListener("click", () => openEditor());
        if (page === "pacientes") {
            const guardian = button("Registrar representante");
            guardian.disabled = !lookups.people.some((person) => person.documentType === "DNI");
            guardian.addEventListener("click", () => openForm("Registrar representante", guardianFields(lookups), {},
                async ({ idPerson, address, relationship }) => {
                    const saved = await api("/patients/guardians", {
                        method: "POST", body: { idPerson: Number(idPerson), relationship, address: address || null }, signal,
                    });
                    lookups.guardians.push(saved);
                }));
            actions.prepend(guardian);
        }
        await refresh();
    } catch (error) {
        if (!signal.aborted) showMessage(message, error.message);
    }
}

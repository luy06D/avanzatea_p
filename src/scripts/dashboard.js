


const pageContent = document.getElementById("page-content");
const menuItems = document.querySelectorAll(".menu-item");

async function loadPage(page) {
    try {
        const response = await fetch(`../pages/views/${page}.html`);
        if (!response.ok) {
            throw new Error(`No se pudo cargar ${page}.html`);
        }
        const html = await response.text();
        pageContent.innerHTML = html;

    } catch (error) {
        console.error(error);
        pageContent.innerHTML = `
            <div class="alert alert-danger">
                No se pudo cargar el contenido.
            </div>
        `;
    }
}
document.addEventListener("click", function (event) {
    const menuItem = event.target.closest(".menu-item");
    if (!menuItem) {
        return;
    }
    event.preventDefault();
    const page = menuItem.id;
    document.querySelectorAll(".menu-item").forEach(menu => {
        menu.classList.remove("active");
    });

    menuItem.classList.add("active");
    loadPage(page);

});

loadPage("inicio");


// CERRAR SESION

document.addEventListener("click", function (event) {

    if (event.target.closest("#btnCerrarSesion")) {
        event.preventDefault();
        window.location.href = "../pages/auth/login.html";
    }

});

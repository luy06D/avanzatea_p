async function loadComponent(id, file) {
    try {
        const response = await fetch(file);
        if (!response.ok) {
            throw new Error(`No se pudo cargar ${file}`);
        }
        const html = await response.text();
        document.getElementById(id).innerHTML = html;
    } catch (error) {
        console.error(error);

    }

}

loadComponent("sidebar", "../components/sidebar.html");
loadComponent("topbar", "../components/topbar.html");
loadComponent("footer", "../components/footer.html");
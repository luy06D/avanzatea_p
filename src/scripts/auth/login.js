const loginForm = document.getElementById("loginForm");

loginForm.addEventListener("submit", function (event) {
    event.preventDefault();

    window.location.replace("/src/pages/dashboard.html")
});
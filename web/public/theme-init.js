(function () {
  try {
    var saved = localStorage.getItem("caregap-theme");
    if (saved === "dark") {
      document.documentElement.classList.add("dark");
    }
  } catch (e) {}
})();

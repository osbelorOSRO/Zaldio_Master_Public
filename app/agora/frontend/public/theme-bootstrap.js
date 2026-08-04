(function () {
  try {
    var theme = localStorage.getItem("agora.theme");
    if (theme === "light") {
      document.documentElement.classList.add("light");
      return;
    }
    document.documentElement.classList.remove("light");
  } catch {
    document.documentElement.classList.remove("light");
  }
})();

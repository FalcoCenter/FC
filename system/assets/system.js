(() => {
  const titles = {overview:"نظرة عامة",jobs:"طلبات الصيانة",sales:"المبيعات",inventory:"المخزون والمنتجات",customers:"العملاء",team:"الموظفون والصلاحيات",reports:"التقارير المالية",settings:"الإعدادات"};
  const show = (name) => {
    document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + name));
    document.querySelectorAll(".nav-link").forEach(b => b.classList.toggle("active", b.dataset.view === name));
    document.getElementById("pageTitle").textContent = titles[name] || titles.overview;
    document.getElementById("sidebar").classList.remove("open");
  };
  document.querySelectorAll(".nav-link").forEach(b => b.addEventListener("click", () => show(b.dataset.view)));
  document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => show(b.dataset.go)));
  document.getElementById("menuBtn").addEventListener("click", () => document.getElementById("sidebar").classList.toggle("open"));
  document.getElementById("today").textContent = new Intl.DateTimeFormat("ar-EG", {dateStyle:"medium"}).format(new Date());
})();
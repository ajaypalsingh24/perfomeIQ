// Website: sticky header edge, the mobile menu, and "Open PerformIQ" for someone already signed in.
(function () {
  var top = document.querySelector(".top"), menu = document.querySelector(".menu"), nav = document.getElementById("nav");
  var edge = function () { top.classList.toggle("scrolled", window.scrollY > 4); }; edge(); window.addEventListener("scroll", edge, { passive: true });
  if (menu) menu.addEventListener("click", function () { var o = nav.classList.toggle("open"); menu.setAttribute("aria-expanded", String(o)); });
  try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i);
    if (/^sb-.*-auth-token$/.test(k) || k === "vakil-token") { var a = document.querySelector("[data-signin]"); if (a) a.textContent = "Open PerformIQ"; break; } } } catch (e) { /* storage blocked */ }
})();

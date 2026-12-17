// Website: sticky header edge, the mobile menu, and "Open GARUD" for someone already signed in.
(function () {
  var top = document.querySelector(".top"), menu = document.querySelector(".menu"), nav = document.getElementById("nav");
  var edge = function () { top.classList.toggle("scrolled", window.scrollY > 4); }; edge(); window.addEventListener("scroll", edge, { passive: true });
  if (menu) menu.addEventListener("click", function () { var o = nav.classList.toggle("open"); menu.setAttribute("aria-expanded", String(o)); });
  try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i);
    if (/^sb-.*-auth-token$/.test(k) || k === "vakil-token") { var a = document.querySelector("[data-signin]"); if (a) a.textContent = "Open GARUD"; break; } } } catch (e) { /* storage blocked */ }
})();

// Play the homepage teaser when it scrolls into view, unless the visitor prefers less motion.
(function(){
  var v=document.querySelector("video.autoplay"); if(!v||!("IntersectionObserver" in window)) return;
  if(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var user=false, auto=false;
  v.addEventListener("pause",function(){ if(auto) auto=false; else user=true; });
  new IntersectionObserver(function(es){ es.forEach(function(e){
    if(user) return;
    if(e.isIntersecting){ v.play().catch(function(){}); } else if(!v.paused){ auto=true; v.pause(); }
  }); },{threshold:.5}).observe(v);
})();

// Home motion: numbers count up, the app window flattens as it scrolls into view, a soft light follows the
// pointer in the hero, and sections ease in once. Nothing moves for a visitor who prefers less motion.
(function(){
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !("IntersectionObserver" in window)) return;
  var hero = document.querySelector(".hero2");
  if (!hero) return;
  // Counters.
  var fmt = function (n, how) { return how === "inr" ? "\u20b9" + Math.round(n).toLocaleString("en-IN") : String(Math.round(n)); };
  var count = function (el) { var to = Number(el.getAttribute("data-count")) || 0, how = el.getAttribute("data-fmt"), t0 = null, dur = to > 1000 ? 1400 : 900;
    if (!to) return; el.textContent = fmt(0, how);
    var step = function (t) { if (t0 === null) t0 = t; var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(to * e, how); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step); };
  var seen = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; seen.unobserve(e.target);
    if (e.target.hasAttribute("data-count")) { var d = e.target.closest(".window") ? 1900 : 0; setTimeout(function(){ count(e.target); }, d); }
    else e.target.classList.add("in"); }); }, { threshold: 0.25 });
  document.querySelectorAll("[data-count]").forEach(function (el) { seen.observe(el); });
  // Reveals, a few per section, staggered.
  var groups = [".statrow > div", ".three > .card", ".bento > .card", ".versus > *", ".faq details", ".closing .wrap > *", ".vidhome .howvid"];
  groups.forEach(function (sel) { document.querySelectorAll(sel).forEach(function (el, i) { el.classList.add("rv"); el.style.setProperty("--d", String(i % 6)); seen.observe(el); }); });
  document.querySelectorAll(".chain").forEach(function (el) { el.classList.add("rv"); seen.observe(el); });
  // The window: from a tilt to flat as it comes up, and the scan line sized to it.
  var win = document.querySelector(".hero2 .window"), ticking = false;
  var size = function () { if (win) win.style.setProperty("--scanH", (win.offsetHeight - 40) + "px"); };
  var tilt = function () { ticking = false; if (!win || window.innerWidth < 760) return; var r = win.getBoundingClientRect(), vh = window.innerHeight;
    var p = Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.9))), deg = 8 * (1 - p); win.style.transform = "perspective(1800px) rotateX(" + deg.toFixed(2) + "deg)"; };
  // Let the entrance animation finish before scroll takes over the transform.
  setTimeout(function () { if (win) { win.style.animation = "none"; tilt(); } window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(tilt); } }, { passive: true }); }, 1700);
  size(); window.addEventListener("resize", size);
  // The light under the pointer.
  var spot = hero.querySelector(".spot");
  if (spot && window.matchMedia("(pointer:fine)").matches) hero.addEventListener("pointermove", function (e) { var r = hero.getBoundingClientRect();
    spot.style.setProperty("--mx", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%"); spot.style.setProperty("--my", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%"); });
})();

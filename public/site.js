// Website: sticky header edge, the mobile menu, and "Open PerformIQ" for someone already signed in.
(function () {
  var top = document.querySelector(".top"), menu = document.querySelector(".menu"), nav = document.getElementById("nav");
  var edge = function () { top.classList.toggle("scrolled", window.scrollY > 4); }; edge(); window.addEventListener("scroll", edge, { passive: true });
  if (menu) menu.addEventListener("click", function () { var o = nav.classList.toggle("open"); menu.setAttribute("aria-expanded", String(o)); });
  try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i);
    if (/^sb-.*-auth-token$/.test(k) || k === "vakil-token") { var a = document.querySelector("[data-signin]"); if (a) a.textContent = "Open PerformIQ"; break; } } } catch (e) { /* storage blocked */ }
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

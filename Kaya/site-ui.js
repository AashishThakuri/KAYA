document.querySelectorAll("[data-social-toggle]").forEach(toggle => {
  const panel = document.getElementById(toggle.getAttribute("aria-controls"));
  if (!panel) return;

  // Give the feedback controls room. The footer has the same social links.
  const footer = document.querySelector(".kaya-footer");
  const widget = toggle.closest(".social-links-widget");
  if (footer && widget && "IntersectionObserver" in window) {
    const visible = new Set();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      widget.hidden = visible.size > 0;
      if (widget.hidden) {
        panel.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    observer.observe(footer);
    const form = document.getElementById("feedbackForm");
    if (form) observer.observe(form);
  }

  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!expanded));
    panel.hidden = expanded;
  });

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || panel.hidden) return;
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    toggle.focus();
  });

  document.addEventListener("click", event => {
    if (panel.hidden || event.target.closest(".social-links-widget")) return;
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
  });
});

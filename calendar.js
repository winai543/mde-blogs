export function dateInZone(timezone) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts();
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function datePicker(input, locale, timezone) {
  const open = input.nextElementSibling;
  const dialog = document.createElement("dialog");
  dialog.className = "calendar";
  dialog.setAttribute("aria-label", "Choose publication date");
  document.body.append(dialog);
  const today = dateInZone(timezone);
  const fmt = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
    calendar: "gregory",
  });
  let month;
  const iso = (date) => date.toISOString().slice(0, 10);
  function choose(value) {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    dialog.close();
  }
  function draw(focus) {
    const year = month.getUTCFullYear();
    const index = month.getUTCMonth();
    const count = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
    const weekdays = new Intl.DateTimeFormat(locale, {
      weekday: "short",
      timeZone: "UTC",
    });
    dialog.innerHTML = `<div class="calendar-head"><button aria-label="Previous month">‹</button><strong></strong><button aria-label="Next month">›</button><button aria-label="Close calendar">×</button></div>
      <div class="calendar-grid">${Array.from({ length: 7 }, (_, i) => `<span>${weekdays.format(new Date(Date.UTC(2024, 0, 7 + i)))}</span>`).join("")}
      ${"<span></span>".repeat(month.getUTCDay())}
      ${Array.from({ length: count }, (_, i) => {
        const value = iso(new Date(Date.UTC(year, index, i + 1)));
        return `<button type="button" data-date="${value}" aria-label="${value}" aria-pressed="${value === input.value}" ${value === today ? 'aria-current="date"' : ""}>${i + 1}</button>`;
      }).join("")}</div><button class="btn" data-today>Today</button>`;
    dialog.querySelector("strong").textContent = fmt.format(month);
    const [prev, next, close] = dialog.querySelectorAll(
      ".calendar-head button",
    );
    prev.onclick = () => {
      month.setUTCMonth(index - 1);
      draw("prev");
    };
    next.onclick = () => {
      month.setUTCMonth(index + 1);
      draw("next");
    };
    close.onclick = () => dialog.close();
    for (const button of dialog.querySelectorAll("[data-date]"))
      button.onclick = () => choose(button.dataset.date);
    dialog.querySelector("[data-today]").onclick = () => choose(today);
    if (focus === "prev") prev.focus();
    else if (focus === "next") next.focus();
    else
      (
        dialog.querySelector('[aria-pressed="true"]') ??
        dialog.querySelector("[data-date]")
      ).focus();
  }
  open.onclick = () => {
    const parsed = new Date(input.value + "T00:00:00Z");
    month =
      /^\d{4}-\d{2}-\d{2}$/.test(input.value) &&
      !Number.isNaN(+parsed) &&
      parsed.getUTCFullYear() >= 100
        ? parsed
        : new Date(today + "T00:00:00Z");
    month.setUTCDate(1);
    dialog.showModal();
    draw();
  };
  dialog.addEventListener("close", () => open.focus());
}

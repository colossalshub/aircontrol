const lamp = document.getElementById("lamp");
const stateWord = document.getElementById("state-word");
const pin = document.getElementById("pin");
const address = document.getElementById("address");
const padMessage = document.getElementById("pad-message");
const qr = document.getElementById("qr");
const copyButton = document.getElementById("copy");
const empty = document.getElementById("empty");
const phones = document.getElementById("phones");
const paired = document.getElementById("paired");
const forgetRow = document.getElementById("forget-row");
const forgetButton = document.getElementById("forget");
const forgetConfirm = document.getElementById("forget-confirm");
const powerButton = document.getElementById("power");
const powerWord = document.getElementById("power-word");

let powerBusy = false;
let statusFailures = 0;

let qrDrawn = false;
let copyTimer = 0;

function setPower(on) {
  powerButton.classList.toggle("is-on", on);
  powerButton.setAttribute("aria-pressed", on ? "true" : "false");
  powerButton.setAttribute("aria-label", on ? "Turn AirControl off" : "Turn AirControl on");
  powerWord.textContent = on ? "On" : "Off";
}

function setLamp(kind, word) {
  lamp.className = `lamp is-${kind}`;
  stateWord.className = `state is-${kind}`;
  stateWord.textContent = word;
}

function setQr(svg) {
  if (qrDrawn || !svg || !svg.startsWith("<svg") || /<script/i.test(svg)) return;
  qr.innerHTML = svg;
  qrDrawn = true;
}

function pairedLine(count) {
  if (!count) return "";
  if (count === 1) return "1 phone is paired with this PC.";
  return `${count} phones are paired with this PC.`;
}

function renderPhones(list) {
  phones.replaceChildren();
  const rows = Array.isArray(list) ? list : [];
  empty.hidden = rows.length > 0;
  for (const phone of rows) {
    const item = document.createElement("li");
    const dot = document.createElement("span");
    dot.className = phone.live ? "lamp is-on" : "lamp is-on";
    dot.style.opacity = phone.live ? "1" : "0.35";
    const text = document.createElement("div");
    const label = document.createElement("span");
    label.className = "phone-label";
    label.textContent = phone.label || "Phone";
    const addr = document.createElement("span");
    addr.className = "phone-address";
    addr.textContent = phone.address || "";
    const detail = document.createElement("span");
    detail.className = phone.live ? "phone-detail is-live" : "phone-detail";
    detail.textContent = phone.detail || "";
    text.append(label, addr, detail);
    item.append(dot, text);
    phones.appendChild(item);
  }
}

function render(data) {
  const reachable = Boolean(data.reachable);
  const running = Boolean(data.ok);
  if (!powerBusy) setPower(running);
  if (!running) {
    setLamp("off", data.state_label || "Off");
  } else if (!reachable) {
    setLamp("off", "No Wi-Fi");
  } else {
    setLamp("on", "Listening");
  }

  pin.textContent = data.pin || "····";
  address.textContent = reachable ? (data.address || "") : "";
  address.hidden = !reachable;
  copyButton.hidden = !reachable;
  padMessage.hidden = !data.notice;
  padMessage.textContent = data.notice || "";
  if (reachable && data.qr_svg) setQr(data.qr_svg);
  else if (!reachable) {
    qr.replaceChildren();
    qrDrawn = false;
  }

  renderPhones(data.phones);
  const count = Number(data.paired_count) || 0;
  paired.textContent = pairedLine(count);
  forgetRow.hidden = count < 1;
  if (count < 1) forgetConfirm.hidden = true;
}

async function tick() {
  try {
    const res = await fetch("/api/status", { cache: "no-store" });
    if (!res.ok) throw new Error("status");
    statusFailures = 0;
    render(await res.json());
  } catch (_) {
    statusFailures += 1;
    if (statusFailures >= 3) setLamp("off", "Stopped");
  }
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch (_) {
    const field = document.createElement("textarea");
    field.value = value;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.left = "-9999px";
    document.body.appendChild(field);
    field.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    field.remove();
    return ok;
  }
}

copyButton.addEventListener("click", async () => {
  const value = address.textContent.trim();
  if (!value) return;
  const ok = await copyText(value);
  copyButton.textContent = ok ? "Copied" : "Copy address";
  copyButton.classList.toggle("is-copied", ok);
  window.clearTimeout(copyTimer);
  if (!ok) return;
  copyTimer = window.setTimeout(() => {
    copyButton.textContent = "Copy address";
    copyButton.classList.remove("is-copied");
  }, 1200);
});

forgetButton.addEventListener("click", () => {
  forgetConfirm.hidden = false;
});

document.getElementById("forget-no").addEventListener("click", () => {
  forgetConfirm.hidden = true;
});

document.getElementById("forget-yes").addEventListener("click", async () => {
  await fetch("/api/forget", { method: "POST" });
  forgetConfirm.hidden = true;
  tick();
});

powerButton.addEventListener("click", async () => {
  if (powerBusy) return;
  const turningOn = !powerButton.classList.contains("is-on");
  powerBusy = true;
  powerButton.disabled = true;
  setPower(turningOn);
  try {
    const res = await fetch("/api/power", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ on: turningOn }),
    });
    if (res.ok) {
      const data = await res.json();
      setPower(Boolean(data.on));
    }
  } catch (_) {
    setPower(!turningOn);
  } finally {
    powerBusy = false;
    powerButton.disabled = false;
    tick();
  }
});

tick();
window.setInterval(tick, 1000);

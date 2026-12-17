"use strict";
/* The Editor tab: the Minitaur's front panel, laid out like the Moog Minitaur Editor's
   Extended view, with its knobs, lit switches and selectors, and the settings only MIDI
   reaches beside the ones on the synth. It only draws and reports changes: the page sends
   them to the Minitaur, and calls set() with what the Minitaur sends back.

   Knobs: drag up or down (Shift for fine steps), scroll, or use the arrow keys. Double-click
   or Alt-click puts a knob back to its default. Selectors step on click, back with Shift. */
const MinitaurPanel = (() => {
  // Where each setting goes, by section, in rows. Names are the panel's own.
  const LAYOUT = [
    { title: "Oscillators", cls: "osc", rows: [["osc1.wave", "osc2.wave"], ["osc2.freq"], ["osc2.beat"], ["osc.sync", "osc.noteSync"]] },
    { title: "Modulation", cls: "mod", rows: [["lfo.rate", "lfo.shape"], ["lfo.vco", "lfo.vcf"], ["lfo.vco2Only", "lfo.keyTrigger", "lfo.midiSync"], ["lfo.divider"]] },
    { title: "Mix", cls: "mix", rows: [["mix.vco1"], ["mix.vco2"], ["mix.ext"]] },
    { title: "Filter", cls: "filter", rows: [["filter.cutoff"], ["filter.res", "filter.eg"], ["filter.kb", "filter.vel"]] },
    {
      title: "Envelopes", cls: "env", rows: [
        ["vcf.attack", "vcf.decay", "vcf.sustain", "vcf.release"],
        ["vca.attack", "vca.decay", "vca.sustain", "vca.release"],
        ["env.release", "env.trigger", "vcf.delay", "vcf.hold", "vca.delay", "vca.hold"],
      ],
    },
    { title: "Glide", cls: "glide", rows: [["glide.on", "glide.rate", "glide.type", "glide.legato"]] },
    { title: "Pitch bend", cls: "bend", rows: [["bend.down", "bend.up"]] },
    { title: "KB response", cls: "keys", rows: [["key.priority"]] },
    { title: "VCA", cls: "vca", rows: [["vca.vel", "vca.volume", "mod.wheel"]] },
  ];
  // Shorter labels than the settings' names, as printed on the panel.
  const LABELS = {
    "osc1.wave": "1", "osc2.wave": "2", "osc2.freq": "VCO 2 freq", "osc2.beat": "VCO 2 beat freq", "osc.sync": "Hard sync", "osc.noteSync": "Note sync",
    "lfo.vco2Only": "VCO 2 only", "lfo.keyTrigger": "Key trigger", "lfo.midiSync": "MIDI sync", "lfo.divider": "LFO clock divider",
    "vcf.attack": "Attack", "vcf.decay": "Decay", "vcf.sustain": "Sustain", "vcf.release": "Release",
    "vca.attack": "Attack", "vca.decay": "Decay", "vca.sustain": "Sustain", "vca.release": "Release",
    "env.release": "Release", "env.trigger": "EG trigger mode", "vcf.delay": "Filter delay", "vcf.hold": "Filter hold", "vca.delay": "Amp delay", "vca.hold": "Amp hold",
    "glide.on": "Glide", "glide.legato": "Legato", "filter.vel": "Vel sens", "vca.vel": "Vel sens", "vca.volume": "Volume",
  };
  // Short names for the choices round a selector, as printed on a panel.
  const MARKS = {
    // The LFO shapes are drawn, as printed round the knob on the Minitaur, with FILT EG in words.
    "lfo.shape": [{ path: "M1 9 L6 2 L11 9 L16 2 L21 9" }, { path: "M1 10 L1 2 L6 2 L6 10 L11 10 L11 2 L16 2 L16 10 L21 10" },
      { path: "M1 10 L1 2 L11 10 L11 2 L21 10" }, { path: "M1 10 L11 2 L11 10 L21 2 L21 10" },
      { path: "M1 7 L5 7 L5 2 L9 2 L9 10 L13 10 L13 4 L17 4 L17 8 L21 8" }, "FILT EG"],
    "env.trigger": ["LEG ON", "LEG OFF", "RESET"],
    "key.priority": ["LOW", "HIGH", "LAST"],
  };
  // The two wave shapes, as drawn by the Minitaur's wave buttons.
  const WAVES = [["Sawtooth", "M1 11 L11 1 L11 11 L21 1 L21 11"], ["Square", "M1 11 L1 1 L8 1 L8 11 L15 11 L15 1 L22 1 L22 11"]];
  const START = -135; // A knob's pointer at its lowest, in degrees from straight up.
  const SWEEP = 270;

  function create(root, { params, onChange, onRelease = () => {} }) {
    const controls = new Map();
    const values = {};

    const share = (param, value) => (param.type === "select" ? value / Math.max(1, param.options.length - 1) : value / params.top(param));

    function draw(id) {
      const control = controls.get(id);
      if (!control) return;
      const { param, node } = control;
      const value = values[id];
      const text = params.describe(param, value);
      if (param.type === "select" && param.options.length === 2 && control.kind === "switch") {
        node.classList.toggle("lit", params.clamp(param, value) === 1);
        node.setAttribute("aria-pressed", String(params.clamp(param, value) === 1));
        node.title = `${param.name}: ${text}. ${param.help}`;
        control.waves?.forEach((icon, index) => icon.classList.toggle("on", index === params.clamp(param, value)));
        return;
      }
      if (control.kind === "lcd") {
        control.lcd.textContent = text.toUpperCase();
        node.setAttribute("aria-valuenow", String(value));
        node.setAttribute("aria-valuetext", text);
        return;
      }
      control.pointer.style.transform = `rotate(${START + SWEEP * Math.max(0, Math.min(1, share(param, value)))}deg)`;
      control.readout.textContent = text;
      node.setAttribute("aria-valuenow", String(value));
      node.setAttribute("aria-valuetext", text);
      if (control.marks) control.marks.forEach((mark, index) => mark.classList.toggle("on", index === params.clamp(param, value)));
    }

    function change(id, value, { send = true } = {}) {
      const { param } = controls.get(id);
      const kept = params.clamp(param, value);
      if (kept === values[id]) return;
      values[id] = kept;
      draw(id);
      if (send) onChange(param, kept);
    }

    function knob(param, { big = false } = {}) {
      const node = document.createElement("div");
      node.className = `knob${big ? " big" : ""}${param.hood ? " hood" : ""}`;
      node.tabIndex = 0;
      node.setAttribute("role", "slider");
      node.setAttribute("aria-label", param.name);
      node.setAttribute("aria-valuemin", "0");
      node.setAttribute("aria-valuemax", String(param.type === "select" ? param.options.length - 1 : params.top(param)));
      node.title = `${param.name}. ${param.help}${param.type === "select" ? " Click for the next choice, Shift-click for the one before." : " Drag up or down, Shift for fine steps. Double-click for the default."}`;
      const dial = document.createElement("div");
      dial.className = "dial";
      const pointer = document.createElement("div");
      pointer.className = "pointer";
      dial.append(pointer);
      const label = Object.assign(document.createElement("span"), { className: "label", textContent: LABELS[param.id] || param.name });
      const readout = Object.assign(document.createElement("span"), { className: "readout" });
      let marks = null;
      if (param.type === "select") {
        // The choices around the selector, as on the Minitaur's rotary switches.
        node.classList.add("selector");
        const ring = document.createElement("div");
        ring.className = "marks";
        marks = param.options.map((option, index) => {
          const shown = MARKS[param.id]?.[index] ?? option;
          const mark = Object.assign(document.createElement("span"), { title: option });
          if (shown.path) {
            mark.className = "mark-icon";
            mark.innerHTML = `<svg viewBox="0 0 22 12" aria-hidden="true"><path d="${shown.path}"/></svg>`;
          } else mark.textContent = shown;
          const angle = (START + (SWEEP * index) / Math.max(1, param.options.length - 1)) * (Math.PI / 180);
          mark.style.left = `${50 + Math.sin(angle) * 105}%`;
          mark.style.top = `${50 - Math.cos(angle) * 85}%`;
          mark.onclick = (event) => { event.stopPropagation(); change(param.id, index); onRelease(param); };
          ring.append(mark);
          return mark;
        });
        dial.append(ring);
      }
      node.append(dial, label, readout);
      controls.set(param.id, { param, node, pointer, readout, marks, kind: "knob" });

      const step = (by) => change(param.id, values[param.id] + by);
      const fine = param.type === "select" ? 1 : param.seven ? 1 : 16;
      node.addEventListener("keydown", (event) => {
        const big = event.shiftKey ? 1 : param.type === "select" ? 1 : param.seven ? 8 : 512;
        const moves = { ArrowUp: big, ArrowRight: big, ArrowDown: -big, ArrowLeft: -big, PageUp: big * 4, PageDown: -big * 4 };
        if (event.key in moves) {
          event.preventDefault();
          step(event.shiftKey ? Math.sign(moves[event.key]) * fine : moves[event.key]);
          onRelease(param);
        } else if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          change(param.id, event.key === "Home" ? 0 : params.top(param));
          onRelease(param);
        }
      });
      node.addEventListener("wheel", (event) => {
        event.preventDefault();
        step((event.deltaY < 0 ? 1 : -1) * (param.type === "select" ? 1 : event.shiftKey ? fine : param.seven ? 2 : 128));
      }, { passive: false });
      node.addEventListener("dblclick", () => { change(param.id, param.default); onRelease(param); });
      node.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || event.target.closest(".marks span")) return;
        if (event.altKey) {
          change(param.id, param.default);
          onRelease(param);
          return;
        }
        if (param.type === "select") {
          const count = param.options.length;
          change(param.id, (params.clamp(param, values[param.id]) + (event.shiftKey ? count - 1 : 1)) % count);
          onRelease(param);
          return;
        }
        event.preventDefault();
        node.focus();
        node.setPointerCapture(event.pointerId);
        const from = { y: event.clientY, value: values[param.id] };
        node.classList.add("turning");
        const move = (moved) => {
          // 200 pixels turns a knob all the way, or ten times that with Shift.
          const range = params.top(param) / (moved.shiftKey ? 2000 : 200);
          change(param.id, from.value + (from.y - moved.clientY) * range);
        };
        const up = () => {
          node.classList.remove("turning");
          node.removeEventListener("pointermove", move);
          onRelease(param);
        };
        node.addEventListener("pointermove", move);
        node.addEventListener("pointerup", up, { once: true });
        node.addEventListener("pointercancel", up, { once: true });
      });
      return node;
    }

    // A lit square switch, for settings that are off or on.
    function toggle(param) {
      const wrap = document.createElement("div");
      wrap.className = `switch${param.hood ? " hood" : ""}`;
      const node = document.createElement("button");
      node.type = "button";
      node.className = "led";
      node.setAttribute("aria-label", param.name);
      const label = Object.assign(document.createElement("span"), { className: "label", textContent: LABELS[param.id] || param.name });
      wrap.append(node, label);
      // The wave buttons show both shapes, as printed by them on the Minitaur, with the one
      // playing lit: sawtooth with the light off, square with it on.
      let waves = null;
      if (param.id.endsWith(".wave")) {
        const row = document.createElement("span");
        row.className = "wave-icons";
        waves = WAVES.map(([name, path]) => {
          const icon = document.createElement("span");
          icon.className = "wave-icon";
          icon.title = name;
          icon.innerHTML = `<svg viewBox="0 0 24 12" aria-hidden="true"><path d="${path}"/></svg><span>${name === "Sawtooth" ? "OFF" : "ON"}</span>`;
          row.append(icon);
          return icon;
        });
        wrap.append(row);
      }
      node.onclick = () => { change(param.id, params.clamp(param, values[param.id]) === 1 ? 0 : 1); onRelease(param); };
      controls.set(param.id, { param, node, waves, kind: "switch" });
      return wrap;
    }

    // The clock divider's display, with arrows, as on the editor.
    function lcd(param) {
      const node = document.createElement("div");
      node.className = "lcd-control hood";
      node.tabIndex = 0;
      node.setAttribute("role", "spinbutton");
      node.setAttribute("aria-label", param.name);
      node.setAttribute("aria-valuemin", "0");
      node.setAttribute("aria-valuemax", String(param.options.length - 1));
      node.title = `${param.name}. ${param.help}`;
      const display = Object.assign(document.createElement("span"), { className: "lcd" });
      const arrows = document.createElement("span");
      arrows.className = "lcd-arrows";
      const up = Object.assign(document.createElement("button"), { type: "button", textContent: "▲", title: "Shorter" });
      const down = Object.assign(document.createElement("button"), { type: "button", textContent: "▼", title: "Longer" });
      up.onclick = () => { change(param.id, values[param.id] + 1); onRelease(param); };
      down.onclick = () => { change(param.id, values[param.id] - 1); onRelease(param); };
      arrows.append(up, down);
      const label = Object.assign(document.createElement("span"), { className: "label", textContent: LABELS[param.id] || param.name });
      node.append(display, arrows, label);
      node.addEventListener("keydown", (event) => {
        const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
        if (by) {
          event.preventDefault();
          change(param.id, values[param.id] + by);
          onRelease(param);
        }
      });
      controls.set(param.id, { param, node, lcd: display, kind: "lcd" });
      return node;
    }

    function control(id) {
      const param = params.BY_ID.get(id);
      if (param.type === "select" && param.options.length === 2) return toggle(param);
      if (id === "lfo.divider") return lcd(param);
      return knob(param, { big: id === "filter.cutoff" });
    }

    const panel = document.createElement("div");
    panel.className = "moog-panel";
    const brand = document.createElement("div");
    brand.className = "brand-row";
    brand.innerHTML = '<span class="brand">MINITAUR</span><span class="brand-sub">analog bass synthesizer</span>';
    const sections = document.createElement("div");
    sections.className = "panel-sections";
    for (const section of LAYOUT) {
      const box = document.createElement("section");
      box.className = `panel-section ${section.cls}`;
      box.append(Object.assign(document.createElement("h3"), { textContent: section.title }));
      for (const row of section.rows) {
        const line = document.createElement("div");
        line.className = "panel-row";
        line.append(...row.map(control));
        box.append(line);
      }
      if (section.cls === "env") {
        // Labels between the rows, as on the panel.
        box.querySelectorAll(".panel-row")[0].before(Object.assign(document.createElement("span"), { className: "row-note", textContent: "Filter" }));
        box.querySelectorAll(".panel-row")[1].before(Object.assign(document.createElement("span"), { className: "row-note", textContent: "Amplifier" }));
      }
      sections.append(box);
    }
    const logo = Object.assign(document.createElement("div"), { className: "moog-logo", textContent: "moog" });
    sections.querySelector(".panel-section.env").append(logo);
    panel.append(brand, sections);
    root.replaceChildren(panel);

    for (const param of params.ALL) {
      values[param.id] = param.default;
      draw(param.id);
    }

    return {
      // Shows a value without sending it, as when the Minitaur reports a change.
      set(id, value) {
        if (!controls.has(id)) return;
        change(id, value, { send: false });
      },
      setAll(settings) {
        for (const [id, value] of Object.entries(settings)) if (controls.has(id)) {
          values[id] = params.clamp(params.BY_ID.get(id), value);
          draw(id);
        }
      },
      values: () => ({ ...values }),
      // Marks the panel as playing what's on the Minitaur, or not known.
      mark(state) { panel.dataset.state = state; },
    };
  }

  return { LAYOUT, create };
})();

if (typeof module !== "undefined") module.exports = MinitaurPanel;

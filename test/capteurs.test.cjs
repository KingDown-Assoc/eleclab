"use strict";
/* Capteurs résistifs (LDR, thermistance) : courant et puissance comme une résistance, mission ms1. */
const fs = require("fs");
const path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8");

module.exports = function (t, E) {
  // Capteur en série avec R = 1 kΩ sous 5 V : I = U / (R + Rcapteur), P = U·I = Rcapteur·I².
  const serie = (nom, S, Rs) => {
    const r = E.run([{ id: "B", type: "battery", value: 5 }, { id: "R", type: "resistor", value: 1000 }, S],
      [{ id: "1", a: "B:0", b: "R:0" }, { id: "2", a: "R:1", b: "S:0" }, { id: "3", a: "S:1", b: "B:1" }]);
    const I = 5 / (1000 + Rs), s = r.ok ? r.result.S : {};
    t(nom + " : I = U/(R + Rcapteur), P = U·I = Rcapteur·I²", r.ok && Math.abs(s.current - I) < 1e-6 && Math.abs(s.current - r.result.R.current) < 1e-6
      && Math.abs(s.power - s.voltage * s.current) < 1e-12 && Math.abs(s.power - Rs * I * I) < 1e-6, { I: s.current, attendu: I, P: s.power, Pattendu: Rs * I * I });
  };
  // Modèles de la fiche « Sous le capot » : LDR R = 200 kΩ·(200 Ω/200 kΩ)^L ; NTC R = 10 kΩ·e^(3950·(1/T − 1/298,15)).
  serie("LDR (lumière 30 %)", { id: "S", type: "ldr", light: 0.3 }, 200000 * Math.pow(200 / 200000, 0.3));
  serie("Thermistance (40 °C)", { id: "S", type: "thermistor", temp: 40 }, 10000 * Math.exp(3950 * (1 / 313.15 - 1 / 298.15)));

  // Mission ms1 « Lis un capteur de lumière » : son test, tel qu'écrit dans l'UI, sur l'exemple « capteur » de la leçon.
  const builders = read("builders.js");
  const grab = (name) => { const m = builders.match(new RegExp("function " + name + "[\\s\\S]*?\\n}", "m")); if (!m) throw new Error("builder introuvable: " + name); return m[0]; };
  const { comps, wires } = new Function(grab("mkBuilder") + "\n" + grab("buildSensorAnalog") + "\nreturn buildSensorAnalog(0, 0);")();
  const m = read("ElecLab.jsx").match(/id: "ms1"[\s\S]*?\bcheck: (.*) },?\n/);
  if (!m) throw new Error("mission ms1 introuvable dans ElecLab.jsx");
  const check = new Function("return " + m[1])();
  const sim = E.run(comps, wires), ldr = comps.find((c) => c.type === "ldr");
  t("Mission ms1 validée par l'exemple « capteur »", check({ comps, sim }) === true, sim.ok && sim.result[ldr.id]);
};

"use strict";
/* Multimètre (et autres réglages de l'inspecteur) : ce que règle l'élève arrive bien jusqu'au solveur (compNet). */
module.exports = function (t, E) {
  // Pile 9 V → multimètre en mode A → R 100 Ω : le multimètre est un fil qui lit le courant de la boucle.
  {
    const r = E.run([{ id: "B", type: "battery", value: 9 }, { id: "M", type: "multimeter", mode: "A" }, { id: "R", type: "resistor", value: 100 }],
      [{ id: "1", a: "B:0", b: "M:0" }, { id: "2", a: "M:1", b: "R:0" }, { id: "3", a: "R:1", b: "B:1" }]);
    const I = r.ok ? { M: r.result.M.current, R: r.result.R.current, B: r.result.B.current, uR: r.result.R.voltage } : r;
    t("Mode A en série : I = U/R = 90 mA, le même que dans la résistance et la pile", r.ok && Math.abs(I.M - 0.09) < 1e-6 && Math.abs(I.M - I.R) < 1e-6 && Math.abs(Math.abs(I.B) - 0.09) < 1e-6 && Math.abs(I.uR - 9) < 1e-6, I);
  }

  // Mode V en parallèle sur R₂ d'un diviseur 100 Ω / 200 Ω sous 9 V : il lit 6 V sans rien perturber.
  {
    const comps = [{ id: "B", type: "battery", value: 9 }, { id: "R1", type: "resistor", value: 100 }, { id: "R2", type: "resistor", value: 200 }];
    const wires = [{ id: "1", a: "B:0", b: "R1:0" }, { id: "2", a: "R1:1", b: "R2:0" }, { id: "3", a: "R2:1", b: "B:1" }];
    const seul = E.run(comps, wires);
    const r = E.run([...comps, { id: "M", type: "multimeter", mode: "V" }], [...wires, { id: "4", a: "M:0", b: "R2:0" }, { id: "5", a: "M:1", b: "R2:1" }]);
    const v = r.ok ? { M: r.result.M.voltage, iM: r.result.M.current, R2: r.result.R2.voltage, R2seul: seul.result.R2.voltage } : r;
    t("Mode V en parallèle : lit 6 V, tension de R₂ inchangée", r.ok && Math.abs(v.M - 6) < 1e-6 && v.iM === 0 && Math.abs(v.R2 - v.R2seul) < 1e-9, v);
  }

  // Relais : la résistance de bobine choisie dans l'inspecteur (1 kΩ) fixe le courant, pas la valeur par défaut (200 Ω).
  {
    const r = E.run([{ id: "B", type: "battery", value: 6 }, { id: "K", type: "relay", coilR: 1000, state: "open" }],
      [{ id: "1", a: "B:0", b: "K:0" }, { id: "2", a: "K:1", b: "B:1" }]);
    const I = r.ok ? { K: r.result.K.current, B: r.result.B.current } : r;
    t("Relais : bobine de 1 kΩ sous 6 V = 6 mA", r.ok && Math.abs(I.K - 0.006) < 1e-6 && Math.abs(Math.abs(I.B) - 0.006) < 1e-6, I);
  }

  // Étiquette : l'analyse fréquentielle (appelée sur compNet) nomme sa sortie avec l'étiquette de l'élève.
  {
    const cn = E.compNet([{ id: "C", type: "capacitor", value: 10, name: "C filtre" }]);
    t("compNet garde l'étiquette (légende du diagramme de Bode)", cn[0].name === "C filtre", cn[0]);
  }

  // Les deux pointes sur le même nœud : le fil court-circuite l'appareil, qui lit 0 A. La pile, elle, n'est pas en court-circuit.
  for (const M of [{ id: "M", type: "multimeter", mode: "A" }, { id: "M", type: "ammeter" }]) {
    const r = E.run([{ id: "B", type: "battery", value: 9 }, { id: "R", type: "resistor", value: 100 }, M],
      [{ id: "1", a: "B:0", b: "R:0" }, { id: "2", a: "R:1", b: "B:1" }, { id: "3", a: "M:0", b: "R:0" }, { id: "4", a: "M:1", b: "R:0" }]);
    const v = r.ok ? { court: r.shortCircuit, iM: r.result.M.current, iR: r.result.R.current } : r;
    t(M.type + " aux deux pointes sur le même nœud : lit 0 A, sans court-circuit", r.ok && !r.shortCircuit && v.iM === 0 && Math.abs(v.iR - 0.09) < 1e-6, v);
  }

  // Analyse fréquentielle, appelée sur compNet comme dans l'UI : source ~ 5 V → multimètre A → R 1 kΩ.
  // Le multimètre est un fil : toute la tension est sur R (0 dB), la source voit 1 kΩ et débite 5 mA.
  {
    const comps = [{ id: "S", type: "acsource", value: 5, freq: 50 }, { id: "M", type: "multimeter", mode: "A" }, { id: "R", type: "resistor", value: 1000 }];
    const wires = [{ id: "1", a: "S:0", b: "M:0" }, { id: "2", a: "M:1", b: "R:0" }, { id: "3", a: "R:1", b: "S:1" }];
    const a = E.acAnalysis(E.compNet(comps), wires), f = E.freqResponse(E.compNet(comps), wires);
    const v = { gMax: a && a.gMax, Z: a && a.zAtSrc && a.zAtSrc.mag, Ipic: f && f.magPeak };
    t("Mode A en alternatif : 0 dB sur R, impédance 1 kΩ, courant 5 mA", Math.abs(v.gMax) < 0.01 && Math.abs(v.Z - 1000) < 0.01 && Math.abs(v.Ipic - 0.005) < 1e-7, v);
  }

  // Diagramme de Bode : un multimètre en mode V sur R₂ est la sortie, comme un voltmètre. Sans mode, l'UI l'affiche en V : pareil.
  for (const mode of ["V", undefined]) {
    const comps = [{ id: "S", type: "acsource", value: 5, freq: 50 }, { id: "R1", type: "resistor", value: 1000 }, { id: "R2", type: "resistor", value: 3000 }, { id: "M", type: "multimeter", mode }];
    const wires = [{ id: "1", a: "S:0", b: "R1:0" }, { id: "2", a: "R1:1", b: "R2:0" }, { id: "3", a: "R2:1", b: "S:1" }, { id: "4", a: "M:0", b: "R2:0" }, { id: "5", a: "M:1", b: "R2:1" }];
    const a = E.acAnalysis(E.compNet(comps), wires);
    const v = { sortie: a && a.outLabel, gMax: a && a.gMax };
    t("Bode : multimètre " + (mode ? "en mode V" : "sans mode") + " pris comme sortie, R₂/(R₁ + R₂) = −2,5 dB", v.sortie === "voltmètre" && Math.abs(v.gMax - 20 * Math.log10(0.75)) < 0.01, v);
  }
};

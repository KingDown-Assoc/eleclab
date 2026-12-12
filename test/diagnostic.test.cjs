"use strict";
/* Diagnostic du tableau de bord : le verdict suit la simulation (flowCurrent), et la cause
   d'un courant nul est trouvée en refaisant la simulation (findBlocker). */
module.exports = function (t, E) {
  const W = (pairs) => pairs.map(([a, b], i) => ({ id: "w" + i, a, b }));
  const flow = (comps, pairs) => E.flowCurrent(E.run(comps, W(pairs)));
  const cause = (comps, pairs) => { const w = W(pairs); const b = E.findBlocker(comps, w, E.run(comps, w), E.run); return b && b.kind; };
  const bat = (v = 9, rInt) => ({ id: "B", type: "battery", value: v, rInt });
  const R = (id, value = 220) => ({ id, type: "resistor", value });
  const led = { id: "D", type: "led" };
  const loop = (id) => [["B:0", id + ":0"], [id + ":1", "L:0"], ["L:1", "B:1"]];
  const lamp = { id: "L", type: "lamp" };

  // --- Verdict : le courant circule-t-il vraiment ? ---
  t("pile → R → LED : le courant circule (≥ 0,1 mA)", flow([bat(5), R("R"), led], [["B:0", "R:0"], ["R:1", "D:0"], ["D:1", "B:1"]]) >= E.FLOW_SHOWN);
  t("Boucle ouverte : aucun courant (les fuites GMIN ne comptent pas)", flow([bat(), lamp], [["B:0", "L:0"]]) === 0);
  { const I = flow([bat(5), R("R", 1e7)], [["B:0", "R:0"], ["R:1", "B:1"]]); t("Pile 5 V → 10 MΩ : courant réel mais sous 0,1 mA", I > 0 && I < E.FLOW_SHOWN, I); }
  {
    const is = { id: "I", type: "isource", value: 0.01 }, g = { id: "G", type: "ground" };
    t("Source de courant ouverte : son courant imposé ne circule pas", flow([is, R("R", 1000), g], [["I:0", "R:0"], ["I:1", "G:0"]]) === 0);
    t("Source de courant fermée : 10 mA", Math.abs(flow([is, R("R", 1000), g], [["I:0", "R:0"], ["R:1", "G:0"], ["I:1", "G:0"]]) - 0.01) < 1e-6);
  }
  t("Deux piles : l'une en boucle ouverte, l'autre débite", flow([bat(), lamp, { id: "B2", type: "battery", value: 9 }, { id: "L2", type: "lamp" }], [["B:0", "L:0"], ["B2:0", "L2:0"], ["L2:1", "B2:1"]]) >= E.FLOW_SHOWN);
  t("Circuit logique : pas de courant", flow([{ id: "I", type: "in", state: 1 }, { id: "O", type: "out" }], [["I:0", "O:0"]]) === 0);
  t("Pile 5 V → 82 kΩ (61 µA, affiché 0,1 mA) : au-dessus du seuil d'affichage", flow([bat(5), R("R", 82000)], [["B:0", "R:0"], ["R:1", "B:1"]]) >= E.FLOW_SHOWN);
  t("Pile 5 V → 120 kΩ (42 µA, affiché 0,0 mA) : sous le seuil d'affichage", flow([bat(5), R("R", 120000)], [["B:0", "R:0"], ["R:1", "B:1"]]) < E.FLOW_SHOWN);
  t("Pile réglée sur 0 V : les arrondis du calcul ne comptent pas comme un courant", flow([bat(0), R("R"), led], [["B:0", "R:0"], ["R:1", "D:0"], ["D:1", "B:1"]]) === 0);
  t("Le courant de base d'un transistor compte", E.flowCurrent({ ok: true, result: { Q: { current: 0, ib: 1e-3 } }, nodeVoltage: { n: 5 } }) === 1e-3);

  // --- Cause d'un courant nul ---
  t("Interrupteur ouvert", cause([bat(), { id: "S", type: "switch", state: "open" }, lamp], loop("S")) === "switch");
  t("Interrupteur en travers de la pile : le fermer ferait un court-circuit, il n'est pas la cause", cause([bat(), { id: "S", type: "switch", state: "open" }, lamp], [["B:0", "S:0"], ["S:1", "B:1"], ["B:0", "L:0"]]) === null);
  t("Fusible fondu", cause([bat(), { id: "F", type: "fuse", state: "blown" }, lamp], loop("F")) === "fuse");
  t("Condensateur en série", cause([bat(), { id: "C", type: "capacitor", value: 100 }, lamp], loop("C")) === "capacitor");
  t("Condensateur seul sur la pile", cause([bat(), { id: "C", type: "capacitor", value: 100 }], [["B:0", "C:0"], ["C:1", "B:1"]]) === "capacitor");
  t("Va-et-vient sur la mauvaise borne", cause([bat(), { id: "S", type: "spdt", state: "1" }, lamp], [["B:0", "S:0"], ["S:2", "L:0"], ["L:1", "B:1"]]) === "spdt");
  t("LED montée à l'envers", cause([bat(5), R("R"), led], [["B:0", "R:0"], ["R:1", "D:1"], ["D:0", "B:1"]]) === "reversed");
  { const w = W([["B:0", "R:0"], ["R:1", "D:0"], ["D:1", "D2:1"], ["D2:0", "B:1"]]), c = [bat(5), R("R"), led, { id: "D2", type: "diode" }];
    const b = E.findBlocker(c, w, E.run(c, w), E.run); t("LED et diode en série, la diode à l'envers : c'est elle qui est nommée", b && b.kind === "reversed" && b.ids.join() === "D2", b); }
  t("LED sous son seuil (pile 1,5 V)", cause([bat(1.5), R("R"), led], [["B:0", "R:0"], ["R:1", "D:0"], ["D:1", "B:1"]]) === "threshold");
  t("Zener en inverse sous sa tension Zener", cause([bat(3), R("R", 470), { id: "Z", type: "zener", value: 5.1 }], [["B:0", "R:0"], ["R:1", "Z:1"], ["Z:0", "B:1"]]) === "threshold");
  t("Contact de relais ouvert (bobine non alimentée)", cause([bat(), { id: "K", type: "relay", state: "open" }, lamp], [["B:0", "K:2"], ["K:3", "L:0"], ["L:1", "B:1"]]) === "relay");
  t("Relais dont la bobine passe par son propre contact ouvert : le contact est la cause", cause([bat(12), { id: "K", type: "relay", state: "open" }], [["B:1", "K:0"], ["K:1", "K:2"], ["K:3", "B:0"]]) === "relay");
  t("Transistor bloqué (base en l'air)", cause([bat(), R("R", 1000), { id: "Q", type: "npn" }], [["B:0", "R:0"], ["R:1", "Q:0"], ["Q:2", "B:1"]]) === "transistor");
  t("Inverseur CMOS au repos : un transistor bloqué, pas le voltmètre de sortie", cause(
    [bat(5), { id: "P", type: "pmos" }, { id: "N", type: "nmos" }, { id: "V", type: "voltmeter" }],
    [["B:0", "P:2"], ["P:1", "B:1"], ["N:1", "B:1"], ["P:0", "N:0"], ["N:2", "B:1"], ["P:0", "V:0"], ["V:1", "B:1"]]) === "transistor");
  t("Voltmètre en série", cause([bat(), { id: "V", type: "voltmeter" }, lamp], loop("V")) === "voltmeter");
  t("Voltmètre seul sur la pile : il est bien en parallèle", cause([bat(), { id: "V", type: "voltmeter" }], [["B:0", "V:0"], ["V:1", "B:1"]]) === null);
  t("Voltmètre sur une LED à l'envers : la LED est la cause", cause([bat(5), R("R"), led, { id: "V", type: "voltmeter" }], [["B:0", "R:0"], ["R:1", "D:1"], ["D:0", "B:1"], ["V:0", "D:1"], ["V:1", "D:0"]]) === "reversed");
  t("Photorésistance dans le noir mesurée au voltmètre : courant faible, voltmètre hors de cause", cause([bat(5), { id: "P", type: "ldr", light: 0 }, { id: "V", type: "voltmeter" }], [["B:0", "P:0"], ["P:1", "B:1"], ["V:0", "P:0"], ["V:1", "P:1"]]) === null);
  t("Boucle ouverte : pas de cause à nommer", cause([bat(), lamp], [["B:0", "L:0"]]) === null);

  // --- Un pontage qui court-circuiterait une source n'est pas proposé, même derrière une résistance interne ---
  const S = { id: "S", type: "switch", state: "open" };
  t("Pile idéale, interrupteur ouvert et fusible intact en travers : le fermer ferait un court-circuit", cause([bat(), S, { id: "F", type: "fuse", state: "ok" }], [["B:0", "S:0"], ["S:1", "F:0"], ["F:1", "B:1"]]) === null);
  t("Pile r = 2 Ω, interrupteur ouvert en travers : le fermer court-circuiterait la pile", cause([bat(9, 2), S, lamp], [["B:0", "S:0"], ["S:1", "B:1"], ["B:0", "L:0"]]) === null);
  t("Pile r = 2 Ω, diode seule à l'envers en travers : la retourner court-circuiterait la pile", cause([bat(1.5, 2), { id: "D", type: "diode" }], [["B:0", "D:1"], ["D:0", "B:1"]]) === null);
  t("Pile r = 2 Ω, interrupteur ouvert en série avec l'ampoule : il est la cause", cause([bat(9, 2), S, lamp], loop("S")) === "switch");
  t("Pile r = 20 Ω, interrupteur ouvert et charge de 10 Ω : une charge plus faible que r n'est pas un court-circuit", cause([bat(12, 20), S, { id: "P", type: "pot", value: 10 }], [["B:0", "S:0"], ["S:1", "P:0"], ["P:1", "B:1"]]) === "switch");
  t("Pile r = 2 Ω, condensateur seul en travers", cause([bat(9, 2), { id: "C", type: "capacitor", value: 100 }], [["B:0", "C:0"], ["C:1", "B:1"]]) === "capacitor");

  // --- Courant faible (< 0,1 mA) : un semi-conducteur qui conduit n'est pas mis en cause ---
  t("Pile 5 V → 68 kΩ → LED (48 µA) : la LED conduit, c'est la résistance qui limite", cause([bat(5), R("R", 68000), led], [["B:0", "R:0"], ["R:1", "D:0"], ["D:1", "B:1"]]) === null);
  t("Transistor polarisé par 47 MΩ (Ic 36 µA) : il conduit, il n'est pas bloqué", cause([bat(), R("Rc", 1000), R("Rb", 47e6), { id: "Q", type: "npn" }], [["B:0", "Rc:0"], ["Rc:1", "Q:0"], ["B:0", "Rb:0"], ["Rb:1", "Q:1"], ["Q:2", "B:1"]]) === null);

  // --- Courant faible : seul un semi-conducteur bloqué peut être nommé ---
  t("Pile 5 V → 10 MΩ → diode : courant faible, la diode qui conduit n'est pas nommée", cause([bat(5), R("R", 1e7), { id: "D", type: "diode" }], [["B:0", "R:0"], ["R:1", "D:0"], ["D:1", "B:1"]]) === null);
  t("10 MΩ ∥ interrupteur ouvert, puis 1 kΩ : courant faible, l'interrupteur n'est pas nommé", cause([bat(5), R("R1", 1e7), S, R("R2", 1000)], [["B:0", "R1:0"], ["R1:1", "R2:0"], ["B:0", "S:0"], ["S:1", "R2:0"], ["R2:1", "B:1"]]) === null);

  // --- Coût borné : une pièce en bout de chemin n'est pas essayée, et les simulations refaites sont plafonnées ---
  {
    const c = [bat(), { id: "X", type: "switch", state: "open" }, { id: "Y", type: "switch", state: "open" }], p = [["B:0", "X:0"], ["X:1", "Y:0"], ["Y:1", "B:1"]];
    for (let k = 0; k < 20; k++) { c.push({ id: "S" + k, type: "switch", state: "open" }, { id: "L" + k, type: "lamp" }); p.push(["B:0", "S" + k + ":0"], ["S" + k + ":1", "L" + k + ":0"]); }
    const w = W(p); let runs = 0; const run = (a, b) => { runs++; return E.run(a, b); };
    const b = E.findBlocker(c, w, E.run(c, w), run);
    t("22 interrupteurs ouverts, dont 20 menant à une ampoule en l'air : seuls les deux en série sur la pile sont essayés (3 simulations)", b === null && runs === 3, { b, runs });
  }
  {
    const c = [bat()], p = [];
    for (let k = 0; k < 100; k++) { c.push({ id: "S" + k, type: "switch", state: "open" }); p.push([k ? "S" + (k - 1) + ":1" : "B:0", "S" + k + ":0"]); }
    p.push(["S99:1", "B:1"]);
    const w = W(p); let runs = 0; const run = (a, b) => { runs++; return E.run(a, b); };
    const b = E.findBlocker(c, w, E.run(c, w), run);
    t("100 interrupteurs ouverts en série sur la pile : simulations plafonnées (101 pièces → 9 au plus)", b === null && runs <= 9, { b, runs });
  }
  {
    const c = [bat(), { id: "S", type: "switch", state: "open" }, lamp, { id: "X", type: "switch", state: "open" }, { id: "Y", type: "switch", state: "open" }];
    for (let k = 0; k < 6; k++) c.push({ id: "F" + k, type: "switch", state: "open" });
    t("Interrupteur dans la boucle, deux en série sur la pile et six en l'air : l'interrupteur de la boucle est nommé", cause(c, [...loop("S"), ["B:0", "X:0"], ["X:1", "Y:0"], ["Y:1", "B:1"]]) === "switch");
  }
  { const c = [bat(5), R("R"), led, { id: "P", type: "diode" }], w = W([["B:0", "R:0"], ["R:1", "D:1"], ["D:0", "B:1"], ["B:0", "P:1"]]);
    const b = E.findBlocker(c, w, E.run(c, w), E.run); t("LED à l'envers et diode pendante (une borne en l'air) : seule la LED est nommée", b && b.kind === "reversed" && b.ids.join() === "D", b); }
  { const c = [bat(1.5), R("R"), led, { id: "P", type: "diode" }, { id: "R2", type: "resistor", value: 100 }], w = W([["B:0", "R:0"], ["R:1", "D:0"], ["D:1", "B:1"], ["B:0", "R2:0"], ["R2:1", "P:0"]]);
    const b = E.findBlocker(c, w, E.run(c, w), E.run); t("LED sous son seuil et diode au bout d'une résistance pendante : seule la LED est nommée", b && b.kind === "threshold" && b.ids.join() === "D", b); }
  {
    const c = [bat(), { id: "X", type: "switch", state: "open" }, { id: "S", type: "switch", state: "open" }, { id: "T", type: "switch", state: "open" }, lamp];
    const w = W([["B:0", "X:0"], ["X:1", "B:1"], ["B:0", "S:0"], ["S:1", "T:0"], ["T:1", "L:0"], ["L:1", "B:1"]]); let runs = 0; const run = (a, b) => { runs++; return E.run(a, b); };
    const b = E.findBlocker(c, w, E.run(c, w), run);
    t("Deux interrupteurs ouverts en série, plus un en travers de la pile : les deux sont nommés, en une simulation", b && b.kind === "switch" && b.ids.join() === "S,T" && runs === 1, { b, runs });
  }
  { const c = [bat(1.5), { id: "P", type: "diode" }, R("R"), led, { id: "Q", type: "npn" }], w = W([["B:0", "R:0"], ["R:1", "D:0"], ["D:1", "B:1"], ["B:0", "P:0"], ["P:1", "Q:0"]]);
    const b = E.findBlocker(c, w, E.run(c, w), E.run); t("LED sous son seuil et diode qui ne mène qu'à un transistor sans autre fil : seule la LED est nommée", b && b.kind === "threshold" && b.ids.join() === "D", b); }
  { const c = [bat(), lamp, { id: "K", type: "relay", state: "open" }], w = W([["B:0", "L:0"], ["B:0", "K:2"], ["K:3", "B:1"]]); let runs = 0; const run = (a, b) => { runs++; return E.run(a, b); };
    const b = E.findBlocker(c, w, E.run(c, w), run); t("Contact de relais ouvert en travers de la pile : il n'est pas essayé", b === null && runs === 0, { b, runs }); }
  t("AOP → R → interrupteur ouvert → pile dont le − est en l'air : la sortie de l'AOP revient par la masse du calcul, l'interrupteur est nommé",
    cause([bat(), { id: "U", type: "opamp" }, { id: "B2", type: "battery", value: 5 }, R("R", 1000), S], [["B2:0", "U:0"], ["B2:1", "U:1"], ["U:2", "R:0"], ["R:1", "S:0"], ["S:1", "B:0"]]) === "switch");
  {
    // un bloc de 200 résistances pendu à la pile : chaque simulation les recalcule toutes, le plafond les compte
    const def = { comps: [], wires: [], ports: [{ pin: "r0:0", side: "L" }, { pin: "r199:1", side: "R" }] };
    for (let k = 0; k < 200; k++) { def.comps.push(R("r" + k, 10)); if (k) def.wires.push({ id: "i" + k, a: "r" + (k - 1) + ":1", b: "r" + k + ":0" }); }
    const c = [bat(), { id: "X", type: "switch", state: "open" }, { id: "Y", type: "switch", state: "open" }, { id: "K", type: "chip", def }], p = [["B:0", "X:0"], ["X:1", "Y:0"], ["Y:1", "B:1"], ["B:0", "K:0"]];
    for (let k = 0; k < 5; k++) { c.push({ id: "S" + k, type: "switch", state: "open" }, { id: "T" + k, type: "switch", state: "open" }, { id: "L" + k, type: "lamp" }); p.push(["B:0", "S" + k + ":0"], ["S" + k + ":1", "T" + k + ":0"], ["T" + k + ":1", "L" + k + ":0"], ["L" + k + ":1", "B:1"]); }
    const w = W(p), flat = (a, b) => { const f = E.flattenChips(a, b); return E.run(f.comps, f.wires); };
    let runs = 0; const run = (a, b) => { runs++; return flat(a, b); };
    const b = E.findBlocker(c, w, flat(c, w), run);
    t("Bloc de 200 résistances et 12 interrupteurs ouverts : le plafond compte les pièces du bloc (4 simulations, pas 13)", b === null && runs === 4, { b, runs });
  }
  {
    // pont de Graetz puis 13 voies R → LED → transistor dont la base est tirée au − : les essais un par un des diodes épuisent le plafond
    const c = [{ id: "A", type: "acsource", value: 12, freq: 50 }, ...[1, 2, 3, 4].map((k) => ({ id: "D" + k, type: "diode" }))];
    const p = [["A:0", "D1:0"], ["A:1", "D2:0"], ["D3:1", "A:0"], ["D4:1", "A:1"], ["D1:1", "D2:1"], ["D3:0", "D4:0"]];
    for (let k = 0; k < 13; k++) { c.push(R("R" + k, 470), { id: "L" + k, type: "led" }, { id: "Q" + k, type: "npn" }, R("RB" + k, 10000)); p.push(["D1:1", "R" + k + ":0"], ["R" + k + ":1", "L" + k + ":0"], ["L" + k + ":1", "Q" + k + ":0"], ["Q" + k + ":2", "D3:0"], ["Q" + k + ":1", "RB" + k + ":0"], ["RB" + k + ":1", "D3:0"]); }
    t("Pont de Graetz et 13 voies à transistor bloqué : plafond atteint par les diodes, les transistors gardent leur essai groupé et sont nommés", cause(c, p) === "transistor");
  }
  {
    // pile idéale → diode → interrupteur ouvert : fermer l'interrupteur met la diode seule sur la pile, un court-circuit que l'essai voit sans attendre 200 itérations
    const c = [bat(), { id: "D", type: "diode" }, S], w = W([["B:0", "D:0"], ["D:1", "S:0"], ["S:1", "B:1"]]);
    const exp = Math.exp; let calls = 0; Math.exp = (x) => (calls++, exp(x));
    let b; try { b = E.findBlocker(c, w, E.run(c, w), E.run); } finally { Math.exp = exp; }
    t("Essai qui court-circuite la pile par une diode : arrêté après 50 itérations au lieu de 200 (moins de 150 exponentielles)", b === null && calls < 150, { b, calls });
  }
};

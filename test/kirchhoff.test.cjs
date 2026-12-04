"use strict";
/* Lois de Kirchhoff : analyse des nœuds et des mailles (non-régression #3). */
module.exports = function (t, E) {
  // Exemple « kirch » : pile → R₁ → (R₂ ∥ R₃), une dérivation et deux mailles.
  const comps = [{ id: "B", type: "battery", value: 9 }, { id: "R1", type: "resistor", value: 100, name: "R₁" },
    { id: "R2", type: "resistor", value: 200, name: "R₂" }, { id: "R3", type: "resistor", value: 200, name: "R₃" }];
  const wires = [{ id: "1", a: "B:0", b: "R1:1" }, { id: "2", a: "R1:0", b: "R2:1" }, { id: "3", a: "R1:0", b: "R3:1" },
    { id: "4", a: "R2:0", b: "R3:0" }, { id: "5", a: "R3:0", b: "B:1" }];
  const sim = E.run(comps, wires);

  // Appel de la mission m23 : sans libellé fourni.
  const k = E.kirchhoffAnalysis(comps, sim);
  t("Kirchhoff : dérivation détectée (mission m23)", k.ok && k.nodes.some((n) => n.junction), k.ok && k.nodes.map((n) => n.terms.length));
  t("Kirchhoff : Σ I = 0 à chaque nœud", k.ok && k.nodes.every((n) => Math.abs(n.sum) < 1e-6), k.ok && k.nodes.map((n) => n.sum));
  t("Kirchhoff : Σ U = 0 sur les deux mailles", k.ok && k.loops.length === 2 && k.loops.every((l) => Math.abs(l.sum) < 1e-6), k.ok && k.loops.map((l) => l.sum));

  // Appel de la modale : les libellés viennent de l'appelant (compLabel côté UI).
  const kl = E.kirchhoffAnalysis(comps, sim, (c) => "[" + c.id + "]");
  const terms = kl.ok ? kl.nodes.flatMap((n) => n.terms) : [], items = kl.ok ? kl.loops.flatMap((l) => l.items) : [];
  t("Kirchhoff : libellés fournis par l'appelant", items.length > 0 && [...terms, ...items].every((x) => /^\[(B|R1|R2|R3)\]$/.test(x.label)), [...terms, ...items].map((x) => x.label));
  const count = {}; terms.forEach((x) => { count[x.label] = (count[x.label] || 0) + 1; });
  t("Kirchhoff : chaque branche à ses deux nœuds, une fois par maille", terms.length === 8 && Object.values(count).every((n) => n === 2) && kl.loops.every((l) => new Set(l.items.map((x) => x.label)).size === l.items.length), count);

  // Mailles : chaque tour remonte le courant, donc la pile qui débite compte + et les résistances −,
  // quels que soient l'ordre de pose et le sens de branchement des résistances (y compris une branche fermante sans courant).
  const R = (id, value) => ({ id, type: "resistor", value }), P = (id, value) => ({ id, type: "battery", value });
  const W = (...p) => p.map(([a, b], i) => ({ id: "m" + i, a, b }));
  const flip = (ws, id) => ws.map((w) => ({ ...w, a: w.a.startsWith(id + ":") ? id + ":" + (1 - w.a.slice(-1)) : w.a, b: w.b.startsWith(id + ":") ? id + ":" + (1 - w.b.slice(-1)) : w.b }));
  const tours = (cs, ws) => { const ks = E.kirchhoffAnalysis(cs, E.run(cs, ws), (c) => c.id); return ks.ok ? ks.loops.map((l) => l.items.map((x) => x.label + (Math.abs(x.drop) < 1e-6 ? "0" : x.drop > 0 ? "+" : "−"))) : []; };
  const kirchW = W(["B:0", "R1:1"], ["R1:0", "R2:1"], ["R1:0", "R3:1"], ["R2:0", "R3:0"], ["R3:0", "B:1"]);
  const cas = [ // [nom, pile qui débite, composants, fils, résistances toutes à − dans ses mailles ?]
    ["kirch", "B", [P("B", 9), R("R1", 100), R("R2", 200), R("R3", 200)], kirchW, true],
    ["kirch, pile posée en dernier", "B", [R("R1", 100), R("R2", 200), R("R3", 200), P("B", 9)], kirchW, true],
    ["kirch en mégohms, courant de 0,9 µA", "B", [P("B", 9), R("R1", 4.7e6), R("R2", 1e7), R("R3", 1e7)], kirchW, true],
    ["deux piles, courant nul dans R2", "B1", [P("B1", 12), R("R1", 10), R("R3", 10), P("B2", 6), R("R2", 10)], W(["B1:0", "R1:1"], ["R1:0", "R3:1"], ["R3:0", "B1:1"], ["R2:0", "R3:1"], ["B2:0", "R2:1"], ["B2:1", "B1:1"]), true],
    ["pont déséquilibré avec ampèremètre", "B", [P("B", 9), R("R1", 100), R("R3", 100), R("R4", 120), R("R2", 100), { id: "A", type: "ammeter" }], W(["B:0", "R1:1"], ["B:0", "R2:1"], ["R1:0", "R3:1"], ["R2:0", "R4:1"], ["R3:0", "B:1"], ["R4:0", "B:1"], ["R1:0", "A:0"], ["A:1", "R2:0"]), false],
  ];
  for (const [nom, pile, cs, ws, recepteurs] of cas) {
    const ref = tours(cs, ws), avecPile = ref.filter((l) => l.some((x) => x.startsWith(pile)));
    t("Kirchhoff : mailles (" + nom + "), pile qui débite +" + (recepteurs ? " et résistances −" : ""), avecPile.length > 0 && avecPile.every((l) => l.every((x) => (x.startsWith(pile) ? x === pile + "+" : !(recepteurs && x[0] === "R" && x.endsWith("+"))))), ref);
    const changes = cs.filter((c) => c.type === "resistor" && JSON.stringify(tours(cs, flip(ws, c.id))) !== JSON.stringify(ref)).map((c) => c.id);
    t("Kirchhoff : mailles (" + nom + ") inchangées si on retourne une résistance", changes.length === 0, changes);
  }

  // Convention de la modale : courant entrant compté +, sortant −.
  const j = kl.ok && kl.nodes.find((n) => n.junction && n.terms.some((x) => x.label === "[R1]"));
  const I = j ? Object.fromEntries(j.terms.map((x) => [x.label, x.inI])) : {};
  t("Kirchhoff : R₁ entre dans la dérivation (+45 mA), R₂ et R₃ en sortent (−22,5 mA)", Math.abs(I["[R1]"] - 0.045) < 1e-6 && Math.abs(I["[R2]"] + 0.0225) < 1e-6 && Math.abs(I["[R3]"] + 0.0225) < 1e-6, I);
};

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

  // Convention de la modale : courant entrant compté +, sortant −.
  const j = kl.ok && kl.nodes.find((n) => n.junction && n.terms.some((x) => x.label === "[R1]"));
  const I = j ? Object.fromEntries(j.terms.map((x) => [x.label, x.inI])) : {};
  t("Kirchhoff : R₁ entre dans la dérivation (+45 mA), R₂ et R₃ en sortent (−22,5 mA)", Math.abs(I["[R1]"] - 0.045) < 1e-6 && Math.abs(I["[R2]"] + 0.0225) < 1e-6 && Math.abs(I["[R3]"] + 0.0225) < 1e-6, I);

  // Une LED en dérivation compte comme une branche ; un transistor est refusé plutôt que mal compté.
  const lc = [{ id: "B", type: "battery", value: 9 }, { id: "R1", type: "resistor", value: 100 }, { id: "R2", type: "resistor", value: 200 }, { id: "D", type: "led" }];
  const lw = [{ id: "1", a: "B:0", b: "R1:1" }, { id: "2", a: "R1:0", b: "R2:1" }, { id: "3", a: "R1:0", b: "D:0" }, { id: "4", a: "R2:0", b: "D:1" }, { id: "5", a: "D:1", b: "B:1" }];
  const kd = E.kirchhoffAnalysis(lc, E.run(lc, lw), (c) => c.id);
  t("Kirchhoff : LED en dérivation comptée (Σ I = 0, deux mailles)", kd.ok && kd.loops.length === 2 && kd.nodes.every((n) => Math.abs(n.sum) < 1e-6) && kd.nodes.some((n) => n.terms.some((x) => x.label === "D" && Math.abs(x.inI) > 1e-3)), kd.ok ? kd.nodes.map((n) => n.terms.map((x) => x.label + " " + x.inI.toFixed(4)).join(" | ")) : kd);
  const tc = [{ id: "Bcc", type: "battery", value: 5 }, { id: "La", type: "lamp" }, { id: "Q", type: "npn" }, { id: "Rb", type: "resistor", value: 4700 }, { id: "Bb", type: "battery", value: 5 }, { id: "G", type: "ground" }];
  const tw = [["Bcc:0", "La:1"], ["La:0", "Q:0"], ["Q:1", "Rb:0"], ["Rb:1", "Bb:0"], ["Q:2", "G:0"], ["Bcc:1", "G:0"], ["Bb:1", "G:0"]].map(([a, b], i) => ({ id: "t" + i, a, b }));
  const kt = E.kirchhoffAnalysis(tc, E.run(tc, tw), (c) => c.id);
  t("Kirchhoff : transistor refusé plutôt que mal compté", !kt.ok && Array.isArray(kt.unsupported) && kt.unsupported.join() === "Q", kt);

  // Un transistor ou un Arduino posé à côté, sans fil vers le circuit, ne change aucun courant : l'analyse reste faite.
  const iso = [...comps, { id: "Q", type: "npn" }, { id: "ARD", type: "arduino" }];
  const ki = E.kirchhoffAnalysis(iso, E.run(iso, wires), (c) => c.id);
  t("Kirchhoff : transistor et Arduino posés à côté, analyse faite", ki.ok && ki.nodes.some((n) => n.junction) && ki.loops.length === 2, ki);
  const kq = E.kirchhoffAnalysis(iso, E.run(iso, [...wires, { id: "q", a: "Q:1", b: "R1:0" }]), (c) => c.id);
  const ka = E.kirchhoffAnalysis(iso, E.run(iso, [...wires, { id: "g", a: "ARD:gnd", b: "B:1" }]), (c) => c.id);
  t("Kirchhoff : transistor ou Arduino branché sur le circuit, refusé (seul)", kq.unsupported?.join() === "Q" && ka.unsupported?.join() === "ARD", [kq, ka]);

  // Deux Zener en série (4,7 V puis 5,1 V, cathode côté R) ∥ RL : sans convergence, un nœud afficherait « Σ I = 6,78 A ≈ 0 ✓ ».
  const zc = [{ id: "B", type: "battery", value: 12 }, { id: "R", type: "resistor", value: 47 }, { id: "Z1", type: "zener", value: 4.7 }, { id: "Z2", type: "zener", value: 5.1 }, { id: "RL", type: "resistor", value: 100 }];
  const zw = [["B:0", "R:0"], ["R:1", "Z1:1"], ["Z1:0", "Z2:1"], ["Z2:0", "B:1"], ["R:1", "RL:0"], ["RL:1", "B:1"]].map(([a, b], i) => ({ id: "z" + i, a, b }));
  const kz = E.kirchhoffAnalysis(zc, E.run(zc, zw), (c) => c.id);
  t("Kirchhoff : jamais « ≈ 0 » sur un nœud qui ne s'équilibre pas (deux Zener en série)", kz.ok ? kz.nodes.every((n) => Math.abs(n.sum) < 1e-6) : kz.unbalanced === true, kz.ok ? kz.nodes.map((n) => n.sum) : kz);
  // Le refus lui-même, sans dépendre d'un solveur qui ne converge pas : courant de R₂ faussé de moitié.
  const kp = E.kirchhoffAnalysis(comps, { ...sim, result: { ...sim.result, R2: { ...sim.result.R2, current: 1.5 * sim.result.R2.current } } });
  const kn = E.kirchhoffAnalysis(comps, { ...sim, result: { ...sim.result, R2: { ...sim.result.R2, current: NaN } } });
  t("Kirchhoff : un nœud dont Σ I ne s'annule pas (ou vaut NaN) est refusé", !kp.ok && kp.unbalanced === true && kn.unbalanced === true, kp.ok ? kp.nodes.map((n) => n.sum) : [kp, kn]);
  // Circuits sains toujours analysés : une seule Zener en régulation, et un îlot sans masse traversé par 17 A (Σ I de 3 mA par arrondi).
  const z1 = zc.filter((c) => c.id !== "Z1"), z1w = zw.map((w) => (w.b === "Z1:1" ? { ...w, b: "Z2:1" } : w)).filter((w) => w.a !== "Z1:0");
  const il = [{ id: "B", type: "battery", value: 24, rInt: 0.1 }, { id: "R", type: "resistor", value: 1 }, { id: "Z", type: "zener", value: 5.1 }, { id: "RL", type: "resistor", value: 100 }, { id: "G", type: "ground" }, { id: "R2", type: "resistor", value: 10 }];
  const ilw = [["B:0", "R:0"], ["R:1", "Z:1"], ["Z:0", "B:1"], ["R:1", "RL:0"], ["RL:1", "B:1"], ["R2:1", "G:0"]].map(([a, b], i) => ({ id: "f" + i, a, b }));
  const kz1 = E.kirchhoffAnalysis(z1, E.run(z1, z1w), (c) => c.id), kil = E.kirchhoffAnalysis(il, E.run(il, ilw), (c) => c.id);
  t("Kirchhoff : circuits sains toujours analysés (Zener seule, îlot à 17 A, kirch, LED, transistor à côté)", kz1.ok && kil.ok && k.ok && kd.ok && ki.ok, [kz1.ok ? "ok" : kz1, kil.ok ? kil.nodes.map((n) => n.sum) : kil]);
};

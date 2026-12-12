"use strict";
/* Convergence de Newton : Zener en série (le nœud du milieu flotte quand elles bloquent), AOP saturé. */
module.exports = function (t, E) {
  const W = (pairs) => pairs.map(([a, b], i) => ({ id: "w" + i, a, b }));
  // pile → R → Zener en série (cathode côté R) vers le −, RL en parallèle sur la chaîne
  const chain = (V, R, vzs, RL) => {
    const comps = [{ id: "B", type: "battery", value: V }, { id: "R", type: "resistor", value: R }, { id: "RL", type: "resistor", value: RL }];
    const pairs = [["B:0", "R:0"], ["R:1", "RL:0"], ["RL:1", "B:1"]];
    let top = "R:1";
    vzs.forEach((vz, i) => { const id = "Z" + (i + 1); comps.push({ id, type: "zener", value: vz }); pairs.push([top, id + ":1"]); top = id + ":0"; });
    pairs.push([top, "B:1"]);
    return E.run(comps, W(pairs));
  };
  // pire |Σ I| sur les nœuds, recalculée à partir des résultats (current va de na vers nb)
  const maxSumI = (r) => {
    const s = {};
    for (const x of Object.values(r.result)) { s[x.na] = (s[x.na] || 0) - x.current; s[x.nb] = (s[x.nb] || 0) + x.current; }
    return Math.max(...Object.values(s).map(Math.abs));
  };
  const info = (r) => ({ converged: r.converged, sumI: maxSumI(r), URL: r.result.RL.voltage, IZ: r.result.Z1.current });

  {
    // 8,16 V < 4,7 + 5,1 V : les Zener bloquent, RL voit le diviseur 12 × 100 / 147
    const r = chain(12, 47, [4.7, 5.1], 100);
    t("2 Zener en série bloquées : Newton converge, Σ I ≈ 0", r.converged === true && maxSumI(r) < 1e-6, info(r));
    t("2 Zener en série bloquées : U(RL) ≈ 8,16 V, I(Z) ≈ 0",
      Math.abs(r.result.RL.voltage - 1200 / 147) < 1e-3 && Math.abs(r.result.Z1.current) < 1e-6 && Math.abs(r.result.Z2.current) < 1e-6, info(r));
  }
  {
    // pile plus forte : les deux Zener conduisent, RL voit ≈ 4,85 + 5,25 V
    const r = chain(24, 47, [4.7, 5.1], 100);
    t("2 Zener en série passantes : Newton converge, Σ I ≈ 0", r.converged === true && maxSumI(r) < 1e-6, info(r));
    t("2 Zener en série passantes : U(RL) ≈ 10,1 V, I(Z) ≈ 195 mA",
      Math.abs(r.result.RL.voltage - 10.1) < 0.05 && Math.abs(-r.result.Z1.current - 0.195) < 0.005, info(r));
  }
  {
    // 3 × 2,7 V sur 12 V : conduisent (≈ 6,7 mA), sans faux court-circuit
    const r = chain(12, 470, [2.7, 2.7, 2.7], 10000);
    t("3 Zener 2,7 V en série : pas de faux court-circuit", r.converged === true && !r.shortCircuit && maxSumI(r) < 1e-6 && Math.abs(r.result.RL.voltage - 8.47) < 0.05, info(r));
  }

  // AOP suiveur d'une référence Zener 4,7 V (pile → R → Zener, + sur la référence, sortie reliée au −), RL 1 kΩ, Zener optionnelle en sortie
  const follower = (V, R, vz2) => {
    const comps = [{ id: "B", type: "battery", value: V }, { id: "R", type: "resistor", value: R }, { id: "Z", type: "zener", value: 4.7 }, { id: "U", type: "opamp", value: 12 }, { id: "RL", type: "resistor", value: 1000 }, { id: "G", type: "ground" }];
    const pairs = [["B:0", "R:0"], ["R:1", "Z:1"], ["Z:0", "B:1"], ["B:1", "G:0"], ["R:1", "U:0"], ["U:2", "U:1"], ["U:2", "RL:0"], ["RL:1", "B:1"]];
    if (vz2) { comps.push({ id: "Z2", type: "zener", value: vz2 }); pairs.push(["U:2", "Z2:1"], ["Z2:0", "B:1"]); }
    return E.run(comps, W(pairs));
  };
  const opInfo = (r) => ({ converged: r.converged, vout: r.result.U.vout, short: r.shortCircuit });
  {
    // la sortie (≈ 4,84 V) reste sous les 5,1 V de la Zener de sortie : l'AOP doit quitter la saturation
    const r = follower(15, 220, 5.1);
    t("AOP suiveur + Zener en sortie : Newton converge, U(sortie) ≈ 4,84 V", r.converged === true && !r.shortCircuit && Math.abs(r.result.U.vout - 4.837) < 0.01 && Math.abs(r.result.Z2.current) < 1e-6, opInfo(r));
    const r2 = follower(12, 1000, 0);
    t("AOP suiveur : pas de cycle d'un rail à l'autre", r2.converged === true && Math.abs(r2.result.U.vout - 4.822) < 0.01, opInfo(r2));
  }
  {
    // trigger de Schmitt non inverseur (seuils ± 8 V) : la réaction positive garde l'AOP saturé du bon côté
    const schmitt = (vin) => {
      const [p, m] = vin > 0 ? ["S:0", "S:1"] : ["S:1", "S:0"];
      return E.run([{ id: "S", type: "battery", value: Math.abs(vin) }, { id: "G", type: "ground" }, { id: "U", type: "opamp", value: 12 }, { id: "R1", type: "resistor", value: 10000 }, { id: "R2", type: "resistor", value: 15000 }],
        W([[m, "G:0"], [p, "R1:0"], ["R1:1", "U:0"], ["U:0", "R2:0"], ["R2:1", "U:2"], ["U:1", "G:0"]]));
    };
    const hi = schmitt(9), lo = schmitt(-9);
    t("Trigger de Schmitt : sortie saturée à + 12 V puis − 12 V", hi.converged === true && lo.converged === true && Math.abs(hi.result.U.vout - 12) < 1e-3 && Math.abs(lo.result.U.vout + 12) < 1e-3, [opInfo(hi), opInfo(lo)]);
  }
};

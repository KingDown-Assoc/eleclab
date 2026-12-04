"use strict";
/* Circuits venus de l'extérieur (lien #c=, fichier, localStorage) : validation au chargement, et noms
   hérités d'Object.prototype (« constructor », « __proto__ »…) utilisés comme noms de broches ou de pièces. */
const fs = require("fs");
const path = require("path");

module.exports = function (t, E) {
  // --- moteur : un nom de broche ou de pièce n'est jamais confondu avec une propriété d'Object.prototype ---
  {
    const uf = E.makeUF(); uf.union("a:0", "constructor");
    t("makeUF : « constructor » est un nœud comme les autres", uf.find("a:0") === uf.find("constructor") && uf.find("toString") === "toString");
    const r = E.run([{ id: "A", type: "high" }, { id: "O", type: "out" }], [{ id: "1", a: "A:0", b: "O:0" }, { id: "2", a: "O:0", b: "constructor" }]);
    t("Logique : un fil vers « constructor » ne coupe pas le réseau", r.result.O.in === 1, r.result.O);
  }
  {
    const before = new Set(Object.getOwnPropertyNames(Object.prototype));
    const r = E.run([{ id: "__proto__", type: "busin", value: 5, width: 4 }, { id: "o", type: "busout", width: 4 }], [{ id: "1", a: "__proto__#out", b: "o#in", bus: 4 }]);
    const added = Object.getOwnPropertyNames(Object.prototype).filter((k) => !before.has(k));
    added.forEach((k) => delete Object.prototype[k]); // ne pas contaminer les suites suivantes
    t("Bus : une pièce d'id « __proto__ » ne pollue pas Object.prototype", added.length === 0 && r.busVal("o", "in") === 5, added);
  }

  // --- validation : un circuit légitime passe sans perte ---
  const same = (d) => JSON.stringify(E.sanitizeCircuit(d)) === JSON.stringify(d);
  const src = fs.readFileSync(path.join(__dirname, "..", "src", "builders.js"), "utf8").replace(/^\s*export\s*\{[^}]*\}\s*;?\s*$/gm, "");
  const BUILDERS = new Function(src + "\nreturn BUILDERS;")();
  const lossy = Object.keys(BUILDERS).filter((k) => { const { comps, wires } = BUILDERS[k](500, 400); return !same(JSON.parse(JSON.stringify({ components: comps, wires }))); });
  t("Import : les " + Object.keys(BUILDERS).length + " exemples passent sans perte", Object.keys(BUILDERS).length >= 81 && lossy.length === 0, lossy);
  const rich = { components: [
    { id: "c1", type: "ram", x: 10, y: 20, width: 8, cells: 16, mem: [null, null, 42], futur: { a: [1] } }, // case jamais écrite : null ; champ inconnu
    { id: "c2", type: "rom", prog: [16, 33] }, { id: "c3", type: "delay", depth: 2, stages: [1, 2] }, { id: "c4", type: "multimeter", mode: "Ω", orient: 1 },
    { id: "c5", type: "probe", color: "#ffb020" }, { id: "c6", type: "in", state: 1 }, { id: "c7", type: "switch", state: "closed" }, { id: "c8", type: "busin", value: 3, width: 4, const: true },
    { id: "k1", type: "chip", name: "Bloc", def: { name: "Bloc", comps: [{ id: "g1", type: "and" }, { id: "k2", type: "chip", def: { comps: [{ id: "g", type: "not" }], wires: [], ports: [{ pin: "g:0", side: "L" }] } }],
      wires: [{ id: "w1", a: "g1:2", b: "k2:0" }], ports: [{ pin: "g1:0", side: "L", label: "" }, { pin: "k2:0", side: "R", label: "" }] } }],
    wires: [{ id: "w1", a: "c8#out", b: "c1#addr", bus: 4 }, { id: "w2", a: "c6:0", b: "c1:we" }, { id: "w3", a: "c4:0", b: "c7:1", couleur: "bleu" }] };
  t("Import : circuit riche intact (bloc imbriqué, RAM, champs inconnus)", same(rich));
  t("Import : ce qui n'est pas un circuit est refusé", [null, 5, "x", [], {}, { components: {}, wires: [] }, { components: [], wires: "x" }].every((d) => E.sanitizeCircuit(d) === null));

  // --- validation : les valeurs mal typées sont retirées, le reste est gardé ---
  const base = () => ({ components: [{ id: "B", type: "battery", value: 9, name: "pile" }, { id: "R", type: "resistor", value: 100 }], wires: [{ id: "w1", a: "B:0", b: "R:0" }, { id: "w2", a: "R:1", b: "B:1" }] });
  const ok = (s) => { try { const f = E.flattenChips(s.components, s.wires); E.run(f.comps, f.wires); return true; } catch (e) { return e.message; } };
  {
    const d = base(); d.components[0].name = 5; d.components[1].name = { toString: 1 };
    const s = E.sanitizeCircuit(d);
    t("Import : nom non textuel retiré (écran noir #3)", s.components.length === 2 && !("name" in s.components[0]) && !("name" in s.components[1]) && s.components[0].value === 9, s.components);
  }
  {
    const d = base(); d.wires.push({ id: "w3", a: "R:1", b: "constructor" }, { id: "w4", a: "constructor", b: "B:0" }, { id: "w5", a: "zz:0", b: "R:0" }, { id: "w6", a: 5, b: "R:0" }, { id: "w7", a: "R", b: "B:1" }, null, "w8");
    const s = E.sanitizeCircuit(d);
    t("Import : fil retiré si une extrémité n'est pas « pièce:broche » d'une pièce présente", s.wires.map((w) => w.id).join() === "w1,w2" && ok(s) === true, s.wires);
  }
  {
    const d = { components: [{ id: "m", type: "ram", width: 8, mem: 5 }, { id: "m2", type: "ram", width: 2.5, cells: 1e9, mem: [1, "x", null, {}, [2]] }, { id: 7, type: "ram" }, { id: "x" }, null, "c9"], wires: [] };
    const s = E.sanitizeCircuit(d);
    t("Import : mémoire non tableau retirée, cases mal typées à 0, largeur et taille hors limites retirées, id numérique en texte", s.components.length === 3 && s.components[2].id === "7" && !("mem" in s.components[0]) && JSON.stringify(s.components[1].mem) === "[1,0,null,0,0]"
      && !("width" in s.components[1]) && !("cells" in s.components[1]) && ok(s) === true, s.components);
  }
  {
    const s = E.sanitizeCircuit(JSON.parse('{"components":[{"id":"a","type":"busin","value":1e400,"width":4,"orient":1.5,"x":true},{"id":"o","type":"busout","width":4}],"wires":[{"id":"w","a":"a#out","b":"o#in","bus":"quatre"}]}'));
    t("Import : nombre infini (1e400), rotation non entière et types faux retirés", !("value" in s.components[0]) && !("orient" in s.components[0]) && !("x" in s.components[0]) && !("bus" in s.wires[0]) && ok(s) === true, s);
  }
  {
    // main acceptait les nombres écrits en texte par coercition : ils sont convertis, pas retirés
    const s = E.sanitizeCircuit(JSON.parse('{"components":[{"id":"B","type":"battery","value":"9"},{"id":"R","type":"resistor","value":" 100 ","x":"12.5","orient":"1","name":"7"},'
      + '{"id":"S","type":"spdt","state":"2"},{"id":"m","type":"ram","width":"8","cells":"16","mem":["42",null,"x",""]},{"id":"R2","type":"resistor","value":"1e400","y":""}],'
      + '"wires":[{"id":"w1","a":"B:0","b":"R:0","bus":"1"},{"id":"w2","a":"R:1","b":"B:1"}]}'));
    const [b, r, sw, m, r2] = s.components, I = (cs) => E.run(cs, base().wires).result.R.current;
    t("Import : nombres écrits en texte convertis, état « 2 » gardé en texte", b.value === 9 && r.value === 100 && r.x === 12.5 && r.orient === 1 && r.name === "7" && sw.state === "2"
      && m.width === 8 && m.cells === 16 && JSON.stringify(m.mem) === "[42,null,0,0]" && s.wires[0].bus === 1 && !("value" in r2) && !("y" in r2) && I([b, r]) === I(base().components), s);
  }
  {
    // ids et types indexent des objets ordinaires (result[id], TYPE_LABELS[type]) : une clé d'Object.prototype est refusée
    const d = base();
    d.components.push({ id: "c3", type: "constructor" }, { id: "__proto__", type: "capacitor", value: 100 }, { id: "toString", type: "resistor", value: 10 }, { id: "c4", type: "hasOwnProperty" });
    d.wires.push({ id: "w3", a: "__proto__:0", b: "R:0" }, { id: "w4", a: "toString:1", b: "B:1" });
    const s = E.sanitizeCircuit(d);
    t("Import : pièce d'id ou de type « constructor », « __proto__ »… retirée avec ses fils", s.components.map((c) => c.id).join() === "B,R" && s.wires.map((w) => w.id).join() === "w1,w2", s);
  }
  {
    const def = { name: 5, comps: [{ id: "g1", type: "and", def: 3 }, { type: "or" }, { id: "g2", type: "valueOf" }, { id: "constructor", type: "and" }], wires: [{ a: "g1:2", b: "zz:0" }, { id: 4, a: "g1:0", b: "g1:1" }], ports: [null, { pin: 5, side: "L" }, { pin: "g1:2", side: "R" }] };
    const s = E.sanitizeCircuit({ components: [{ id: "k", type: "chip", def }, { id: "o", type: "out" }, { id: "j", type: "chip", def: 5 }], wires: [{ id: "w", a: "k:2", b: "o:0" }] });
    const d = s.components[0].def;
    t("Import : définition de bloc assainie (ports gardés à leur rang)", !("name" in d) && d.comps.length === 1 && !("def" in d.comps[0]) && d.wires.length === 1 && d.wires[0].id === "4"
      && JSON.stringify(d.ports) === '[{},{"side":"L"},{"pin":"g1:2","side":"R"}]' && !("def" in s.components[2]) && ok(s) === true, s);
  }
  {
    // fichier écrit à la main : ids numériques ; ils deviennent du texte, chaque fil garde le sien
    const s = E.sanitizeCircuit({ components: [{ id: 1, type: "battery", value: 9 }, { id: 2, type: "resistor", value: 100 }], wires: [{ id: 5, a: "1:0", b: "2:0" }, { id: 6, a: "2:1", b: "1:1" }] });
    t("Import : ids numériques convertis en texte, fils gardés et distincts", s.components.map((c) => c.id).join() === "1,2" && s.wires.map((w) => w.id).join() === "5,6" && ok(s) === true, s);
  }
  {
    // un bloc imbriqué très profond déborderait la pile : refusé comme « pas un circuit », sans exception
    let def = { comps: [], wires: [] };
    for (let i = 0; i < 100000; i++) def = { comps: [{ id: "k", type: "chip", def }], wires: [] };
    let r; try { r = E.sanitizeCircuit({ components: [{ id: "k", type: "chip", def }], wires: [] }); } catch (e) { r = e; }
    t("Import : bloc imbriqué sur 100 000 niveaux refusé sans planter", r === null, r && r.message);
  }
  {
    // la limite est fixe : Firefox déborde dès 2 000 niveaux, avec une erreur qui n'est pas une RangeError
    const nest = (n) => { let def = { comps: [], wires: [] }; for (let i = 0; i < n; i++) def = { comps: [{ id: "k", type: "chip", def }], wires: [] }; return { components: [{ id: "k", type: "chip", def }], wires: [] }; };
    t("Import : 100 blocs imbriqués acceptés, 101 refusés", E.sanitizeCircuit(nest(99)) !== null && E.sanitizeCircuit(nest(100)) === null);
    // un champ inconnu est gardé tel quel : trop profond, il ferait déborder JSON.stringify (Firefox : vers 1 000 niveaux)
    const deep = (n) => { let v = []; for (let i = 0; i < n; i++) v = [v]; return { components: [{ id: "r", type: "resistor", value: 100, futur: v }], wires: [] }; };
    t("Import : champ inconnu imbriqué sur 5 000 niveaux refusé, sur 300 accepté", E.sanitizeCircuit(deep(5000)) === null && E.sanitizeCircuit(deep(300)) !== null);
  }
};

# Molecule Maker — Plan

An interactive, Molymod-style molecule builder for the web. Users build carbon-based molecules from
ball-and-stick atoms, see them in a simple or realistic layout, get an IUPAC name automatically, and
see real-world information when the molecule is known to PubChem.

## Stack

| Concern | Choice |
| --- | --- |
| Build | Vite 8, TypeScript (strict) |
| 3D | Three.js (`three/webgpu`, WebGPURenderer with automatic WebGL2 fallback), TSL for materials |
| UI | Vue 3 + Pinia, Tailwind 4 |
| Animation | GSAP (3D tweens and UI transitions) |
| Chemistry engine | OpenChemLib (`openchemlib`, pure JS) in a Web Worker |
| Real-world data | PubChem PUG REST (CORS-enabled, no key) |
| Tests | Vitest (+ `@vue/test-utils`, happy-dom), Playwright for end-to-end |

## Existing code

The folder holds a starter from an earlier project ("soft-body"). We keep the `Experience` singleton
structure (Sizes / Time / Camera / Renderer / Environment / World / Debug Inspector), convert it to
TypeScript, and remove the leftovers: `monkey.glb`, `public/draco`, the floor helpers in
`Experience/utils.js`, the placeholder plane in `World.js`, `Resources` (nothing to load), and the
unused `src/assets`. We also rename the package and page title.

## Architecture

Three layers, with dependencies pointing inward only:

```
src/
  core/            Pure TypeScript, no Three/Vue: fully unit-testable
    elements.ts      element table: symbol, valence, colour, radius, mass
    molecule.ts      MoleculeGraph: atoms, bonds, valence queries
    edits.ts         add atom / add ring / remove atom / set bond order / fill H
    fragments.ts     connected-component analysis for "which side to keep"
    rings.ts         ring templates (cyclopropane to cyclohexane, benzene)
    history.ts       undo/redo snapshot stack
    serialise.ts     versioned JSON save format, graph <-> MOL block
    layout/simple.ts textbook layout (straight main chain, perpendicular branches)
    naming/          our own IUPAC namer (see below)
  chem/            Wrappers around external engines
    chemistry.ts     OpenChemLib helpers: canonical SMILES, conformer + MMFF94s, SMILES -> graph
    chem.worker.ts   runs chemistry.ts off the main thread
    chemClient.ts    promise-based worker API with a cache
    layouts.ts       picks simple or realistic positions and aligns them to the screen
    pubchem.ts       lookup + caching
  render/          Three.js scene (the Experience classes)
    MoleculeView.ts  atom/bond meshes kept in sync with the graph
    Picking.ts       hover/click raycasting
    materials.ts     TSL materials (element colours, highlight, fragment tint)
  ui/              Vue components
  stores/          Pinia: molecule store (graph + history + display mode), UI store
```

**Data flow:** the Pinia molecule store owns the `MoleculeGraph`. Every edit goes through the store,
which records a history snapshot. The render layer watches the store and reconciles meshes, and the
naming and lookup pipeline runs (debounced) on each change. Picking events go from the render layer
into the UI store, which opens the right Vue menu at the cursor position.

## Chemistry rules

**Elements and bond slots:** C 4, H 1, O 2, N 3, S 2, P 3, F/Cl/Br/I 1. Charges change these (phase
11); there's no expanded valence.

- A bond of order *n* uses *n* slots on both atoms.
- **Add menu:** an element is greyed out if the selected atom has no free slot. Rings are also listed
  in the add menu; each ring attaches with one single bond, so it needs one free slot.
- **Bond menu:** single, double or triple. Raising the order removes attached hydrogens from either
  end as needed. An option is greyed out only if it still won't fit after removing them.
- **Fill hydrogens:** a button adds an H to every empty slot.
- **Empty slots:** for naming and PubChem lookup, empty slots count as implicit hydrogens. The info
  panel shows "N empty slots" with a quick Fill-H button, so it's clear the model is unfinished.

**Removing an atom:**

1. Delete the atom, then compute the connected components of what remains.
2. Components that are a single hydrogen are deleted along with the atom, since they're its own
   hydrogens.
3. If 0 or 1 non-trivial components remain (a chain end, or an atom inside a ring), remove the atom
   straight away.
4. Otherwise enter "choose a side" mode: each fragment is tinted a different colour, hovering one
   brightens it, and clicking it keeps it and discards the rest. Escape cancels.

## Rendering

- **Atoms:** spheres with a shared geometry. Radius is a scaled covalent radius, so H is clearly
  small and the halogens clearly large.
- **Colours:** Molymod-style. C is near-black (dark grey with a TSL rim/fresnel term so it reads on
  a dark background), H white, O red, N blue, Cl green, F pale green, Br dark red, I purple, S yellow,
  P orange.
- **Bonds:** grey cylinders running between atom surfaces.
  - Double and triple bonds are 2 or 3 thinner parallel cylinders.
  - The offset direction comes from neighbouring atoms, so a double bond lies in the molecule's plane.
- **Highlight:** hovering an atom or bond swaps it to a TSL highlight material (emissive fresnel rim
  with a gentle pulse driven by a time uniform). The cursor becomes a pointer.
- **Click vs drag:** clicks are told apart from OrbitControls drags by a small movement threshold.
- **Animation:** GSAP handles new atoms "popping" in (scale), removed fragments shrinking out, the
  camera re-framing to fit the molecule, and the display-mode switch.

## Display modes

- **Simple mode** (`core/layout/simple.ts`, deterministic and pure):
  - The longest carbon chain lies along X.
  - Branches go perpendicular, alternating ±Y, and recurse with alternating axes.
  - Rings are regular polygons in the plane.
  - Each atom's substituents/hydrogens go in the free orthogonal directions (±Y, ±Z).
  - Tests check that no two atoms overlap and that bond lengths stay constant.
- **Realistic mode:**
  1. Send the molecule to the chemistry worker (each atom tagged with a map number).
  2. OpenChemLib's conformer generator fills empty slots with temporary hydrogens and builds a
     likely conformer, then MMFF94s minimises its energy.
  3. Return coordinates for the user's own atoms only (temporary hydrogens are dropped).
  4. Rotate the result to best match what's on screen (least-squares alignment), so the molecule
     doesn't spin when switching modes or after an edit.
  5. Results are cached per structure in the client.
- **Switching modes:** GSAP tweens every atom from its old position to its new one, and bonds follow
  each frame. Edits made in realistic mode recompute the geometry, then tween into place.

## Naming

1. **Canonical SMILES:** computed by OpenChemLib; it is the cache key and the PubChem query.
2. **Local namer** (`core/naming/`): runs instantly on every edit. Scope for v1:
   - Acyclic and monocyclic compounds.
   - Alkanes, alkenes and alkynes.
   - Haloalkanes, alcohols, thiols, ethers (as alkoxy), amines, aldehydes, ketones,
     carboxylic acids and nitriles.
   - Cycloalkanes and simple substituted benzenes.

   Steps:
   1. Pick the principal characteristic group from a priority table.
   2. Select the parent chain or ring by current IUPAC rules: most principal groups, ring vs chain,
      longest chain, most multiple bonds, lowest locants.
   3. Number it.
   4. Name substituents, including complex ones recursively.
   5. Alphabetise with di-/tri- multipliers, then assemble with suffix and locants.
   6. Anything out of scope returns `null`, and the panel shows the molecular formula with "name not
      available".
3. **PubChem name:** used when the local namer returns nothing (esters, fused rings…). When both
   exist the local name is kept, because PubChem's "IUPAC" names often use trivial names
   ("toluene", "acetylene"); PubChem's common name appears separately as the compound title.

## Real-world lookup (PubChem)

1. `GET /rest/pug/compound/smiles/{smiles}/cids/JSON` gives the CID, or "not found".
2. `/compound/cid/{cid}/property/Title,IUPACName,MolecularFormula,MolecularWeight/JSON`
3. `/compound/cid/{cid}/description/JSON` gives a description paragraph with its source attribution.
4. `/compound/cid/{cid}/PNG` gives a 2D depiction, plus a link out to the PubChem page.

Handling:

- Requests are debounced (~600 ms after the last edit) and stale requests are aborted.
- Results are cached in memory and in `localStorage` by canonical SMILES.
- We stay under PubChem's 5 requests/second limit.
- The info panel shows a "Known compound" badge with the common name, IUPAC name, formula, molar
  mass, description and image. Otherwise it shows "Not found in PubChem", with the formula and mass
  computed locally.

## UI (Vue)

| Component | Purpose |
| --- | --- |
| `TopBar` | Undo / redo, Simple ⇄ Realistic toggle, Fill H, Save, Load, Library, New |
| `AtomMenu` | At the cursor: Add atom…, Remove atom; shows the element and used/free slots |
| `AddPanel` | Element grid (coloured swatches) + ring templates, with unavailable options greyed out and a tooltip saying why |
| `BondMenu` | Single / double / triple, with unavailable orders greyed out |
| `FragmentPicker` | Hint banner during "choose a side" mode |
| `InfoPanel` | Name, formula, mass, empty-slot count, PubChem details |
| `LibraryDialog` | Starter molecules |
| `StartScreen` | Empty state: "Start with a carbon" or pick from the library |

- **Keyboard:** Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Escape (close a menu or cancel), Delete (remove the
  selected atom).
- **Menu animation:** menus animate in with GSAP.

## Undo/redo, save/load, library

- **History:** immutable graph snapshots (molecules are small, so this is simpler and safer than
  inverse commands). Capped at 200 entries. Display mode is not part of history.
- **Save:** download a versioned `.molecule.json` file.
- **Load:** a file picker validates the schema version and contents before replacing the molecule
  (one undo step).
- **Autosave:** the current molecule is kept in `localStorage`, so a refresh doesn't lose work.
- **Library:** stored as SMILES and converted to a graph through OpenChemLib, which also tests the import
  path. Contents: methane, ethane, ethene, ethyne, propane, butane, 2-methylpropane, ethanol,
  methanal, propanone, ethanoic acid, methylamine, chloromethane, cyclohexane and benzene.

## Testing

Tests are written alongside each phase, not at the end.

- **Unit tests (Vitest):**
  - Valence and slot maths, every edit operation, fragment detection (chain end, middle of a chain,
    3- and 4-way branch points, ring atoms).
  - History, serialisation round-trips, and simple-layout invariants.
- **Namer fixtures:** a table of ~150 SMILES → expected names covering every supported class and
  tricky locant and alphabetising cases. Expected names are checked against PubChem once by a
  script, then committed so tests run offline.
- **OpenChemLib integration tests:** OpenChemLib runs in Node. Tests cover SMILES output, 3D shape
  sanity (bond lengths roughly 1.5 Å for C–C, tetrahedral angles close to 109.5°), and library
  import.
- **PubChem client tests:** use mocked `fetch` (found, not found, network error, abort, cache hit).
- **Vue component tests:** greyed-out options, menu actions dispatching the right store edits.
- **Playwright end-to-end:** build propan-2-ol from scratch, remove a middle atom and choose a side,
  undo/redo, mode toggle, save → load round-trip.
- **Rendering:** no pixel tests; logic is kept out of the render layer so it can be tested in `core/`.

## Phases

1. **Setup:** TypeScript conversion, Vue + Pinia mount over the canvas, Vitest + Playwright,
   ESLint/Prettier, clean out leftovers.
2. **Core model:** elements, graph, edits, fragments, history, plus tests.
3. **Rendering:** atom/bond meshes, colours/sizes, simple layout, picking + highlight.
4. **Interaction:** atom menu, add panel (elements + rings), bond menu, remove + choose-a-side, Fill H,
   undo/redo shortcuts.
5. **Realistic mode:** chemistry worker, SMILES, realistic mode, GSAP mode-switch animation.
6. **Naming:** local namer + fixture suite.
7. **PubChem:** client, caching, info panel.
8. **Persistence and library:** save/load/autosave, starter library, start screen.
9. **Polish:** camera framing, menu animations, end-to-end tests. (Deploy to Vercel later.)
10. **Stereochemistry:** optional R/S and E/Z (see below).
11. **Ions and salts:** charges, metal ions, multi-piece molecules (see below).

Each phase ends with something usable in the browser.

## Stereochemistry and ions (phases 10–11)

### Phase 10: Stereochemistry

**What the user gets.** Stereocentres and stereo double bonds start *unspecified*, as now. On an
atom that is a stereocentre, the atom menu shows "Stereo: R · S · Unspecified"; on a double bond
that can be cis/trans, the bond menu shows "E · Z · Unspecified". The choice shows in both 3D views
and the 2D diagram (wedge and hash bonds), names gain descriptors ("(2S)-2-aminopropanoic acid",
"(2E)-but-2-ene"), and PubChem looks up the exact isomer (L-alanine, D-glucose, oleic acid).

**Data model.** Stored geometrically, not as R/S, because R/S can change when a distant edit
changes CIP priorities while the shape stays the same.

- `Atom.parity?: "cw" | "ccw"`: looking from the lowest-id neighbour, the others in ascending id
  order run clockwise or anticlockwise (the SMILES @/@@ idea). A single implicit hydrogen (empty
  slot) counts as a neighbour with id 0.
- `Bond.stereo?: "cis" | "trans"`, on a double bond: the relation between the lowest-id neighbour
  at each end (an implicit H counts as id 0).
- R/S and E/Z are derived for display and naming. Choosing "R" picks whichever parity gives R.

**Keeping stereo through edits** (`core/stereo.ts`, pure and unit-tested):

- An explicit H or new atom taking an implicit hydrogen's place (add atom, Fill H, attach, bond to
  another atom) keeps the shape: its parity is remapped by permutation parity.
- An edit that means the stereo can't exist clears it: two identical substituents, three or fewer
  neighbours, the bond order changes, a stereocentre gains a double bond.
- Undo and redo restore it with everything else.
- Whether a centre or bond is *stereogenic* needs canonical ranking, so the chemistry worker
  reports it: a new `stereo` request returns stereocentres, stereo bonds and their CIP labels,
  fetched after each structural edit like the diagram. Menus use the latest result. A stored
  parity on a non-stereogenic atom is dropped.

**Layouts.**

- Realistic: the worker builds the OCL molecule with `setAtomParity` / `setBondParity` from our
  data, so the conformer is the right isomer.
- Simple: after the textbook layout, each specified stereocentre's handedness is checked (signed
  volume of three neighbours). If it's wrong, one substituent branch is mirrored through the plane
  of the other three. For E/Z, the branch on one end is mirrored across the double bond's axis.
  Mode switches keep their glide animation.
- 2D diagram: parities set on the OCL molecule, then `setStereoBondsFromParity` adds wedges.

**Naming.** The namer exposes each atom's locant in the chosen numbering. Descriptors come from
the worker's CIP labels: "(2R,3S)-…", "(2E)-…", in front of the whole name per P-93. Numbering
ties are then broken by R before S, Z before E (P-31.1.4.3.4). A molecule with an unspecified
stereocentre gets no descriptor for it (as now).

**PubChem.** Isomeric SMILES carry the stereo, so specified molecules find their exact CID.

**Files and storage.** Version 2 of the file format adds `parity` and `stereo`; version 1 files
still open (no stereo). Autosave and My molecules use the same format.

**Library.** Starter SMILES gain their real stereo: L-amino acids, D-sugars, cis oleic acid,
cholesterol, adrenaline, etc. Library tests check the names with descriptors.

### Phase 11: Ions and salts

**What the user gets.** Atoms can carry a charge, set with a "Charge: −2 −1 0 +1 +2" control in
the atom menu (only the values that element allows). Separate pieces can be added for salts: a
new "Add separate atom or ion" in the toolbar's library dialog places a metal ion or any atom near
the molecule. New elements: sodium, potassium, magnesium and calcium, as ions only (Na⁺, K⁺, Mg²⁺,
Ca²⁺, no bonds).

**Chemistry rules.** Valence follows the charge, isoelectronically:

| Element | Charges | Bonds by charge |
| --- | --- | --- |
| C | −1, 0, +1 | 3, 4, 3 |
| N, P | −1, 0, +1 | 2, 3, 4 |
| O, S | −2, −1, 0, +1 | 0, 1, 2, 3 |
| Halogens | −1, 0 | 0, 1 |
| S (also) | +2 | 4 |
| H | −1, 0, +1 | 0, 1, 0 |
| Na, K, Mg, Ca | +1, +1, +2, +2 (fixed) | 0 |

This unlocks charge-separated groups the neutral rules couldn't build: nitro (N⁺–O⁻), phosphate
(P⁺ with O⁻, so nucleotides and ATP), sulfate and DMSO (S⁺/S²⁺ with O⁻), and zwitterionic amino
acids. Lowering the bonds an atom can take removes hydrogens if needed (like a bond order change).
It's refused if heavier bonds would no longer fit.

**Data model.** `Atom.charge?: number` (absent means 0). Molecules may have several pieces. Edits
that "keep one side" only apply when removing an atom splits a piece, not to separate ions.

**Display.**

- Charged atoms get a badge ("+", "−", "2+", "2−") pinned to their upper edge, facing the camera.
  It's a sprite with a canvas-drawn flat badge, depth-tested, sized in screen pixels like the
  outlines.
- Their outline is tinted: blue for positive, red for negative. It fades with the theme like
  other colours.
- The info panel formula shows the net charge (C₂H₃O₂⁻), and salts are written ion by ion (NaCl,
  C₂H₃NaO₂).

**Layouts.** Simple lays each piece out separately. Realistic generates each piece's conformer.
Counter-ions are then placed next to the atom carrying the opposite charge (about 2.8 Å),
otherwise beside the molecule.

**Naming** (local namer, extended):

- Simple anions: chloride, ethanoate (carboxylates), methanolate (alkoxides).
- Simple cations: ammonium, methanaminium, sodium etc.
- Salts: cation then anion ("sodium ethanoate").
- Anything beyond this returns null and PubChem's name shows, as now.

**PubChem, files and library.**

- PubChem: charges and pieces go into the SMILES ("[Na+].CC(=O)[O-]").
- Files: format version 3 adds `charge`.
- Library: a new "Ions and salts" section (sodium chloride, sodium ethanoate, ammonium chloride,
  calcium carbonate, magnesium sulfate). The DNA section gains real nucleotides (dAMP, ATP), and
  nitro compounds (TNT, nitroglycerin) join "Solvents and plastics".

**Testing (both phases).**

- Unit:
  - parity remapping through every edit;
  - valence by charge;
  - charge edits removing hydrogens;
  - file round trips (v1 → v3);
  - namer descriptors and ion names.
- Worker (node): CIP labels and isomer conformers (signed volume).
- Browser: setting R/S and E/Z from the menus and seeing the name change; charging an atom and
  seeing the badge and formula; building a salt; the library's new sections.

## Out of scope for v1

Expanded valence (sulfur or phosphorus beyond what charges allow), fused and bridged ring naming,
esters and amides in the local namer (PubChem will still name them if they are known), and removing
a bond on its own. Stereochemistry and ions are planned above (phases 10–11). Axial chirality,
atropisomers and stereo on rings beyond what R/S at each centre expresses stay out of scope.

## Decisions log

- **Bond order vs full atoms:** changing a bond's order removes as many hydrogens as needed from
  each end atom to free the slots. An order is only greyed out if there still wouldn't be enough
  slots after removing every attached H.
- **RDKit → OpenChemLib (phase 5):** the npm build of RDKit.js only generates 2D coordinates (no
  3D embedding or force field). OpenChemLib has a conformer generator and MMFF94, is pure
  JavaScript (~1.1 MB + 1.35 MB of force-field tables vs RDKit's 7.4 MB WASM) and also covers
  canonical SMILES, so it replaces RDKit entirely.
- **Naming conventions (phase 6):** the local namer follows the IUPAC 2013 recommendations for
  preferred names: rings are senior to chains, the longest chain beats the most multiple bonds
  (so `=CH2` branches become "methylidene"), substituent chains are numbered from the longest
  chain ("propan-2-yl", not "1-methylethyl"), locants are cited except where only one position is
  possible, and the retained names formic/acetic/benzoic acid, formaldehyde, acetaldehyde,
  benzaldehyde, formonitrile, acetonitrile, benzonitrile, phenol and aniline are used. 191 of 220
  fixtures match PubChem exactly; the other 29 differ only by PubChem using trivial names
  (toluene, styrene…) or older locant conventions ("2-chloroethanol"), recorded in the fixtures.
- **Namer gaps (phase 6):** returns null for heteroatom rings, fused/bridged/spiro rings, ring
  assemblies (biphenyl), esters, amides, acyl halides, imines, peroxides, aroyl substituents,
  N-substituted polyamines and phosphorus. Three or more acid groups on a chain get
  "carboxy" prefixes rather than the preferred "…tricarboxylic acid" form (citric acid).
- **Info panel (phase 6):** the name, molecular formula (Hill order) and molar mass are shown
  in a panel now; phase 7 adds the PubChem details to it.
- **PubChem lookups (phase 7):** SMILES comes from the shared chemistry worker; lookups wait for
  500 ms of no edits, cancel when superseded, are spaced ≥220 ms apart, and are cached in memory
  and localStorage (found: 30 days, not found: 1 day). ChEBI descriptions are preferred over
  regulatory notes. Browser tests answer PubChem requests locally and never hit the real service.
- **Persistence (phase 8):** loaded and library molecules are renumbered past the current ids,
  so the view treats them as new (old atoms shrink out, the camera refits) and undo works the
  same way. Autosave writes 300 ms after each change; the display mode is remembered too. The
  app opens on the last session, or on the start screen (element grid + library) when there is
  none. Files are validated strictly (format, version, ids, elements, bond orders, valence,
  connectivity) and errors are explained in a toast. Shortcuts: ⌘/Ctrl+S save, ⌘/Ctrl+O open.
- **Visual style (phase 9):** flat cel shading (`MeshToonNodeMaterial`, two tones) on a light
  background with thick dark outlines (constant 3.5 px on atoms, 2.25 px on bonds, at any zoom).
  Atoms draw their own outline: the sphere is enlarged on screen and each fragment ray-casts the
  true sphere for an exact round silhouette and normal; misses form the ring. For depth, each atom
  (ring included) is a flat disc at the sphere's front-most point, so bonds tuck cleanly under the
  atom instead of poking out through its curved front, unless they point well towards the
  viewer. (An inverted hull sat at the back of the atom and was cut by sideways bonds.) Bond strands use an inverted-hull outline.
  Hover/selection turns outlines blue; the active piece when choosing a side gets its tint. A
  glossy alternative was tried as a toggle and removed.
- **Framing (phase 9):** the camera's view offset centres the molecule in the area the top bar
  and info panel leave free (the panel counts as a left inset on wide screens and a bottom inset
  on narrow ones, decided by width only so the framing doesn't shift when PubChem details make the
  panel taller; its first appearance applies instantly so a loaded molecule starts in place),
  fits use that area, and the camera zooms out when the panel grows. "Fit to view" (button or
  F) refits and undoes panning.
- **Hosting:** deferred; likely Vercel later (static Vite build, no server needed).
- **Theme (light/dark/auto):** "Auto" (the default) follows `prefers-color-scheme` live. Changing theme fades everything over 0.4s: scene colours (background, bonds, each element) are shared TSL uniforms tweened by GSAP, and the page cross-fades via a temporary `theme-changing` class. Dark uses a mid-dark grey canvas (`#3a3a40`) and a brighter atom palette (grey carbon, brighter N/O/Cl/Br/I) from `src/theme.ts`; menu swatches use the same palette. The UI is written light-on-dark; the light theme mirrors the Tailwind palettes it uses (zinc, red, amber, sky, emerald; white overlays become black) in `style.css`, so panels become white with dark text without per-component variants. Menus and panels have a 1px border (atom-outline dark on light, mid grey on dark).
- **Replace atom:** keeps the atom's id and bonds. Allowed when the new element has room for the bonds to non-hydrogen neighbours; hydrogens that no longer fit are removed (newest first), like changing a bond order.
- **My molecules and attaching:** The toolbar's Save button opens a menu: "Save to My molecules" (⌘S) or "Download file" (⇧⌘S, a .molecule.json; downloading alone doesn't add to the list). My molecules is kept in localStorage (newest first; saving the same structure again moves it to the top; capped at 100). The library dialog ("Open a molecule", from the toolbar's Library button or ⌘O) is the one place to open things: My molecules, the starter library, and "Open a file…" in its header. There's no separate Open button. "Attach a molecule…" in an atom's menu opens it for attaching: the pick is renumbered past the current ids, shown beside the molecule (tinted; atoms that can't bond dimmed), and the user clicks which of its atoms bonds on. An atom can bond if it has a free slot or a hydrogen to give up. With only one possible atom it attaches straight away. The whole attach is one undo step.
- **Biological starter molecules:** the library is grouped (everyday, sugars, amino acids, DNA and RNA building blocks). Sugars, amino acids, the five nucleobases and thymidine are included without stereochemistry (glucose rather than D-glucose). Nucleotides (dAMP, ATP) arrived with charges in phase 11, their phosphates written P⁺–O⁻. The local namer names the amino acids; ring sugars, bases and tryptophan get PubChem's name.
- **Fused rings in the simple layout:** rings are the smallest set of smallest rings (shortest cycle through each bond, kept smallest-first if independent over GF(2)). A ring sharing a bond with one already placed is drawn as a polygon on the far side of that bond, sized to it, in the same plane, so indole and purines draw flat and joined. Fused rings still can't be *built* in the editor; they arrive from the library or a file.
- **Naming saved molecules:** "Save to My molecules" (⌘S) opens a dialog with a name (pre-filled with the IUPAC name, or the formula) and an optional description. Saving a structure that's already saved starts from its details and updates that entry. Each card in My molecules has an edit button for the same dialog. Descriptions are stored with the entry; older entries read back with none. Dialogs fade with opacity (not autoAlpha) so they can take focus as soon as they mount.
- **Aromatic rings:** six-membered C/N rings whose bonds alternate single/double (benzene, phenyl, pyridine-like; `core/aromatic.ts`) are drawn with single-strand bonds and a circle inside for the delocalised electrons, instead of one Kekulé structure's double bonds. The molecule itself still stores the alternating orders (naming, PubChem, conformers and bond editing are unchanged); the bond menu notes when a bond is part of such a ring. Five-membered rings like pyrrole don't alternate, so they keep their double bonds.
- **Bonding two atoms (closing rings):** "Bond to another atom…" in an atom's menu, then click the other atom. Both need a free slot or a hydrogen to swap out (like attaching), and they mustn't already be bonded (the bond menu changes order). Only atoms that can take the bond light up while picking; Escape cancels; one undo step. The simple layout's ring finder and fused-ring placement draw the new ring.
- **Structure diagram:** the info panel draws its own 2D skeletal formula with OpenChemLib (`structureDiagram` in the chemistry worker: hydrogens made implicit, coordinates invented, SVG auto-cropped) instead of PubChem's PNG. It's shown for every molecule, known to PubChem or not, scaled 1.8× its natural size up to the box (so small molecules are readable and big ones fit). Black is swapped for `currentColor` so it follows the theme. Stereo notes are suppressed since stereochemistry isn't modelled. It's redrawn only when the non-hydrogen structure changes.
- **Save before starting again:** a session store remembers where the open molecule came from (built new, a starter, a file, or a My molecules entry) and its structure when opened or last saved (`structureKey`, ids aside; persisted so it survives a reload). "New molecule" with unsaved changes asks first: built-new/starter/file offer "Save to My molecules…" (then carry on); a My molecules entry offers "Save changes to “name”" (overwrite, keeping name and description) or "Save as a new molecule…". "Don't save" clears (undoable); Cancel keeps it. A single starting atom, or an unchanged load, doesn't ask.
- **Library cards and search:** every card in My molecules and the starters shows a structure drawing (`CardDiagram`, same OpenChemLib drawing as the info panel via the shared `StructureDrawing`; starters are parsed from SMILES first, and the chemistry client caches both steps). The library dialog has a name search (case- and accent-insensitive, focused on open; Escape clears it, then closes) that filters both lists and hides empty sections.
- **Larger starter library (84 molecules):** sections for everyday molecules, solvents and plastics, food/flavour/vitamins, medicines, sugars, fats and metabolism, amino acids (all 20 standard ones), hormones and neurotransmitters, and DNA/RNA building blocks. Each entry is checked in `tests/library.test.ts` for its formula, local name (or null, where PubChem's is shown), SMILES round trip, and a clean simple layout (no stretched bonds, no overlapping atoms). Adding them uncovered two fixes: the namer now cites a substituent's own locant when it carries one group ("2-chloroethyl", "4-hydroxyphenyl"), and ring substituents splay about the ring's true plane (tilted rings had mis-sized side bonds).
- **Library sections as accordions:** each starter section has a header (chevron, title, count) that opens and closes it with a height animation (grid rows 0fr ↔ 1fr, visibility transitioned so closed content is truly hidden and `inert`). Everyday molecules start open. While searching, every section with a match is open; clearing the search restores what the user had open. Shared by the library dialog and the "Build a molecule" screen.
- **Stereochemistry (phase 10, done):** as planned, with these implementation choices:
  - OCL is fed our own SMILES (`core/smiles.ts`: bracket atoms with hydrogen counts and map numbers, @/@@ and / \\), because OCL drops explicit hydrogens and reorders atoms, which makes setting parities directly fragile. Explicit hydrogens are matched back onto the conformer's by their host atom.
  - A library SMILES's stereo is read into our parities from a 3D conformer of it. Library cards draw straight from SMILES, so they don't queue that work.
  - Edits keep stereo through `Draft.finish` → `carryStereo`.
  - Analysis labels are expressed with hydrogens as 0 so they hold whether a hydrogen is explicit or not.
  - Simple mode:
    - Flat stereocentres get depth: two small branches tilt out like wedge and hash, a centre with an implied hydrogen becomes a shallow pyramid, and a ring atom's free branch tilts out of the ring.
    - Stereo double bonds get 120° substituents.
    - Crowded small branches are swung clear afterwards without changing any configuration.
  - Known limits:
    - A ring-fusion CH with an implied hydrogen can't show its hand in simple mode (realistic mode and the 2D diagram do).
    - Stereo in a substituent gives no local name (PubChem's is shown).
- **Ions and salts (phase 11, done):** as planned, with these choices:
  - S also takes +2 (four bonds), which sulfate needs (S²⁺ with four O⁻); the planned table stopped at +1.
  - Replacing an atom keeps its charge if the new element allows it, otherwise it becomes neutral. Lowering an atom's bonds by charging it removes hydrogens the same way replacing does (the newest are kept).
  - Removing an atom only splits its own piece; other pieces (separate ions) are never offered as sides or removed.
  - "Add separate atom or ion" is a section of the library dialog (open mode only, hidden while searching): Na⁺, K⁺, Mg²⁺, Ca²⁺, F⁻, Cl⁻, Br⁻, I⁻ and any neutral bonding element. Metals aren't in the add/replace grids since they never bond.
  - Layouts: `core/layout/pieces.ts` places pieces rigidly for both modes. Each charged piece's own charged atom goes 2.8 Å from an oppositely charged atom (counter-ions shared out), turned to face away and in the direction with the most room (the fixed partner distance doesn't count towards room); neutral or unpartnered pieces go beside along +X.
  - Realistic mode builds each piece's conformer separately. MMFF94 has no parameters for some charged atoms (carbonate's oxygens, S²⁺), so the generator's unminimised geometry is used when it throws.
  - PubChem: the lookup SMILES turns P⁺–O⁻ and S⁺–O⁻ into P=O and S=O (how PubChem records phosphates, sulfates and DMSO); nitro keeps its charges.
  - Formula: Hill order over everything whenever there's carbon (C₂H₃NaO₂, CCaO₃, as PubChem writes them). Carbon-free salts are written ion by ion, cations first, each ion central atom first (NaCl, MgSO₄, NH₄Cl, CaCl₂, NaOH); several of a many-atom ion would need brackets, so those fall back to Hill. The net charge is a superscript; saved names use Unicode superscripts (C₂H₃O₂⁻ as "C2H3O2⁻").
  - Naming (`core/naming/ions.ts`): carboxylates follow the namer's retained names, so it's "acetate" and "sodium acetate", not "ethanoate" (consistent with "acetic acid"). Anions and cations are only named when every principal group carries the charge; salts list each distinct ion once ("calcium chloride"). Carbonate, sulfate, nitro, phosphate, zwitterions and quaternary ammonium return null (PubChem's name shows).
  - Display: charged atoms' outlines take a deeper (light) or paler (dark) blue/red than the badge fill, so N⁺ and O⁻ keep a visible edge. Badges are sprites with a canvas-drawn mask (pill, inner fill, label in separate channels) coloured in the shader from theme uniforms; 19 px tall via the projection, placed at 0.8 × the radius up the ball and at its front so their own atom doesn't hide them.

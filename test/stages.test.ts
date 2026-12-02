// The stages each release line registers, pinned by hash. Safelight's own
// tests pin the app's copy of them (src/rendering/webgl/essential-stages.test.ts
// in the app), so the GLSL a line builds stays the program the app froze for
// that line's process version. The hashed text also carries the uniform
// labels, and the two copies differ only in the grain's Colour label;
// APP_HASHES records where the app's copy stands, so any other drift shows here.

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { DevelopParams, Line, ProcessingStageContribution } from "../src/safelight";
import { GRAIN_STAGE_ID, VIGNETTE_STAGE_ID, effectsStages } from "../src/stages";

const LINE_HASHES: Record<Line, Record<string, string>> = {
  1: {
    "safelight.effects.vignette": "3dac62ade9e612267b496672e91a2a10fb035fb8b8a23ee224e96b0b5ed58c4e",
    "safelight.effects.grain": "9c4302b3bbef6997f9a61ba753200504694c2c1823af379fefdc98c740c39644",
  },
  2: {
    "safelight.effects.vignette": "51287cbbb0984543d83de81a324ed495b868ddefa277401569cbc262902ffd26",
    "safelight.effects.grain": "629f33c5bdba98575a261669f6a52b0de9e27a9bb8566e66854afbb27a2384c7",
  },
  3: {
    "safelight.effects.vignette": "51287cbbb0984543d83de81a324ed495b868ddefa277401569cbc262902ffd26",
    "safelight.effects.grain": "629f33c5bdba98575a261669f6a52b0de9e27a9bb8566e66854afbb27a2384c7",
  },
};

// The app's copy still labels uGrainColor "Color", so its grain hashes differ
// from LINE_HASHES until its fixture takes the Colour label too.
const APP_HASHES: Record<Line, Record<string, string>> = {
  1: {
    "safelight.effects.vignette": "3dac62ade9e612267b496672e91a2a10fb035fb8b8a23ee224e96b0b5ed58c4e",
    "safelight.effects.grain": "5ad32488fe7a3c56debf686b8c4ef9fcbb72c6de097a326280487eca05f42419",
  },
  2: {
    "safelight.effects.vignette": "51287cbbb0984543d83de81a324ed495b868ddefa277401569cbc262902ffd26",
    "safelight.effects.grain": "9e68fbd0ff683b1620a397a8554fc9a1cd6def243c3f4de6e71a1d86fef07518",
  },
  3: {
    "safelight.effects.vignette": "51287cbbb0984543d83de81a324ed495b868ddefa277401569cbc262902ffd26",
    "safelight.effects.grain": "9e68fbd0ff683b1620a397a8554fc9a1cd6def243c3f4de6e71a1d86fef07518",
  },
};

/** What a line's hash covers, as the app's stageText writes it. */
const stageText = (s: ProcessingStageContribution): string =>
  JSON.stringify([s.id, s.phase, s.priority ?? null, s.anchor ?? null, s.glsl, s.helpers ?? null, s.uniforms, s.textures ?? null]);

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

const CLAMP = "return clamp(c, 0.0, 1.0);";

const PARAMS: DevelopParams = {
  vignette: { amount: -35, midpoint: 40, roundness: 20, feather: 70, highlights: 15 },
  grain: { amount: 30, size: 60, roughness: 80, color: 25 },
};

describe("dormantWhen", () => {
  const AT_REST: DevelopParams = {
    vignette: { amount: 0, midpoint: 50, roundness: 0, feather: 50, highlights: 0 },
    grain: { amount: 0, size: 25, roughness: 50, color: 0 },
  };
  const RULES = [
    [VIGNETTE_STAGE_ID, { uVignetteAmount: 0 }],
    [GRAIN_STAGE_ID, { uGrainAmount: 0 }],
  ] as const;

  /** Whether the stage's rule holds for the params, as the stage derives them. */
  const holds = (line: Line, id: string, params: DevelopParams): boolean => {
    const stage = effectsStages(line).find((s) => s.id === id);
    const rule = Object.entries(stage?.dormantWhen ?? {});
    expect(rule).not.toEqual([]);
    const derived: Record<string, unknown> = stage?.derive?.(params) ?? {};
    return rule.every(([key, value]) => derived[key] === value);
  };

  // Both helpers return before touching the pixel at amount 0, ahead of line
  // 1's closing clip, so every line can sleep.
  it.each(RULES.flatMap(([id, rule]) => ([1, 2, 3] as const).map((line) => [line, id, rule] as const)))(
    "lets line %i's %s sleep at amount 0",
    (line, id, rule) => {
      expect(effectsStages(line).find((s) => s.id === id)?.dormantWhen).toEqual(rule);
    },
  );

  it.each(RULES.flatMap(([id, rule]) => ([1, 2, 3] as const).map((line) => [line, id, rule] as const)))(
    "names a float uniform line %i's %s declares, and no array",
    (line, id, rule) => {
      const stage = effectsStages(line).find((s) => s.id === id);
      for (const key of Object.keys(rule)) {
        const uniform = stage?.uniforms.find((u) => u.key === key);
        expect(uniform?.glslType).toBe("float");
        expect(uniform).not.toHaveProperty("length");
      }
    },
  );

  it.each(RULES.map(([id]) => [id] as const))("lets %s keep its other settings while asleep", (id) => {
    const shaped: DevelopParams = {
      vignette: { amount: 0, midpoint: 20, roundness: -60, feather: 90, highlights: 70 },
      grain: { amount: 0, size: 90, roughness: 100, color: 80 },
    };
    expect(holds(3, id, AT_REST)).toBe(true);
    expect(holds(3, id, shaped)).toBe(true);
  });

  it.each([
    [VIGNETTE_STAGE_ID, { ...AT_REST, vignette: { ...AT_REST.vignette, amount: -0.5 } }],
    [VIGNETTE_STAGE_ID, { ...AT_REST, vignette: { ...AT_REST.vignette, amount: 40 } }],
    [GRAIN_STAGE_ID, { ...AT_REST, grain: { ...AT_REST.grain, amount: 1 } }],
  ])("breaks %s for an amount that does something", (id, params) => {
    expect(holds(3, id, params)).toBe(false);
  });
});

describe("effectsStages", () => {
  it.each([1, 2, 3] as const)("registers line %i's text as pinned here", (line) => {
    const got = Object.fromEntries(effectsStages(line).map((s) => [s.id, sha256(stageText(s))]));
    expect(got).toEqual(LINE_HASHES[line]);
  });

  it.each([1, 2, 3] as const)("matches the app's line %i copy but for the grain's Colour label", (line) => {
    const asTheAppLabelsIt = (s: ProcessingStageContribution): ProcessingStageContribution => ({
      ...s,
      uniforms: s.uniforms.map((u) => (u.key === "uGrainColor" ? { ...u, label: "Color" } : u)),
    });
    const got = Object.fromEntries(effectsStages(line).map((s) => [s.id, sha256(stageText(asTheAppLabelsIt(s)))]));
    expect(got).toEqual(APP_HASHES[line]);
  });

  it("closes both helpers with a clamp on line 1 only", () => {
    for (const s of effectsStages(1)) expect(s.helpers).toContain(CLAMP);
    for (const line of [2, 3] as const) {
      for (const s of effectsStages(line)) {
        expect(s.helpers).not.toContain(CLAMP);
        expect(s.helpers?.trimEnd().endsWith("return c;\n}")).toBe(true);
      }
    }
  });

  it("runs Vignette, then Grain, among the effects", () => {
    expect(effectsStages(3).map((s) => [s.id, s.phase, s.priority])).toEqual([
      [VIGNETTE_STAGE_ID, "effects", 50],
      [GRAIN_STAGE_ID, "effects", 60],
    ]);
  });

  it("takes Vignette's uniforms from the photo's vignette params", () => {
    const [vignette] = effectsStages(3);
    expect(vignette.derive?.(PARAMS)).toEqual({
      uVignetteAmount: -35,
      uVignetteMidpoint: 40,
      uVignetteRoundness: 20,
      uVignetteFeather: 70,
      uVignetteHighlights: 15,
    });
  });

  it("takes Grain's uniforms from the photo's grain params", () => {
    const [, grain] = effectsStages(3);
    expect(grain.derive?.(PARAMS)).toEqual({
      uGrainAmount: 30,
      uGrainSize: 60,
      uGrainRoughness: 80,
      uGrainColor: 25,
    });
  });

  // A param past its range (typed past a slider's end, or from an older
  // catalog) would otherwise reach the frozen GLSL as is: a vignette amount of
  // -250 turns the corners solid black.
  it("holds every uniform to its declared range", () => {
    const wild: DevelopParams = {
      vignette: { amount: -250, midpoint: 150, roundness: -300, feather: -20, highlights: 400 },
      grain: { amount: 400, size: 10, roughness: -5, color: 101 },
    };
    const [vignette, grain] = effectsStages(3);
    expect(vignette.derive?.(wild)).toEqual({
      uVignetteAmount: -100,
      uVignetteMidpoint: 100,
      uVignetteRoundness: -100,
      uVignetteFeather: 0,
      uVignetteHighlights: 100,
    });
    expect(grain.derive?.(wild)).toEqual({
      uGrainAmount: 100,
      uGrainSize: 25,
      uGrainRoughness: 0,
      uGrainColor: 100,
    });
  });

  // Core shows uniform labels in param descriptors and the slu value list.
  it("labels every uniform in Canadian spelling", () => {
    const labels = effectsStages(3).flatMap((s) => s.uniforms.map((u) => u.label));
    expect(labels.filter((label) => /color|center|gray/i.test(label ?? ""))).toEqual([]);
    const [, grain] = effectsStages(3);
    expect(grain.uniforms.find((u) => u.key === "uGrainColor")?.label).toBe("Colour");
  });

  it("derives a value for every uniform it declares, and nothing else", () => {
    for (const s of effectsStages(3)) {
      expect(Object.keys(s.derive?.(PARAMS) ?? {}).sort()).toEqual(s.uniforms.map((u) => u.key).sort());
    }
  });
});

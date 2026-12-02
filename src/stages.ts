// Safelight — founded and principally authored by Anthony Reimche.
// Copyright (C) 2026 Anthony Reimche. Licensed under the GNU GPL v3 with an
// attribution-preservation term (GPL v3 §7b) — see LICENSE. This notice must
// be preserved in derived versions.

// Vignette and Grain, the develop program's effects. Until Safelight 3.2.0 they
// were core's own stages; their GLSL is core's, moved as written. Each release
// line carries the text of the process version it was written for: line 1 clips
// what the effects make to [0, 1], as core did for a version 1 photo; lines 2
// and 3 pass it on unclipped. The uniforms keep core's names (an official
// extension's stage may), and their values come from the photo's own
// `vignette` and `grain` params.

import type { DevelopParams, Line, ProcessingStageContribution, StageValue, UniformDeclaration } from "./safelight";

export const VIGNETTE_STAGE_ID = "safelight.effects.vignette";
export const GRAIN_STAGE_ID = "safelight.effects.grain";

const closing = (line: Line): string => (line === 1 ? "return clamp(c, 0.0, 1.0);" : "return c;");

/** `derive` with each value held to its uniform's range. The frozen GLSL
 *  doesn't clamp, and a param can arrive past its range (a typed value, an
 *  older catalog): a vignette amount of -250 would paint the corners black. */
function withinRanges(
  uniforms: readonly UniformDeclaration[],
  derive: (params: DevelopParams) => Record<string, number>,
): (params: DevelopParams) => Record<string, StageValue> {
  const ranges = new Map(uniforms.flatMap((u) => (u.range ? [[u.key, u.range] as const] : [])));
  return (params) =>
    Object.fromEntries(
      Object.entries(derive(params)).map(([key, v]) => {
        const range = ranges.get(key);
        return [key, range ? Math.min(range.max, Math.max(range.min, v)) : v];
      }),
    );
}

function vignette(line: Line): ProcessingStageContribution {
  const uniforms: UniformDeclaration[] = [
    { key: "uVignetteAmount", glslType: "float", default: 0, range: { min: -100, max: 100 }, label: "Amount" },
    { key: "uVignetteMidpoint", glslType: "float", default: 50, range: { min: 0, max: 100 }, label: "Midpoint" },
    { key: "uVignetteRoundness", glslType: "float", default: 0, range: { min: -100, max: 100 }, label: "Roundness" },
    { key: "uVignetteFeather", glslType: "float", default: 50, range: { min: 0, max: 100 }, label: "Feather" },
    { key: "uVignetteHighlights", glslType: "float", default: 0, range: { min: 0, max: 100 }, label: "Highlights" },
  ];
  return {
    id: VIGNETTE_STAGE_ID,
    name: "Vignette",
    phase: "effects",
    priority: 50,
    glsl: `c = applyVignette(c, vUv);`,
    helpers: `vec3 applyVignette(vec3 c, vec2 uv) {
  if (abs(uVignetteAmount) < 0.001) return c;
  vec2 centered = uv - 0.5;
  float roundness = uVignetteRoundness / 100.0;
  float rx = abs(centered.x);
  float ry = abs(centered.y);
  float rect = max(rx, ry);
  float circ = length(centered);
  float r = mix(rect, circ, clamp(roundness + 0.5, 0.0, 1.0)) * 2.0;
  float midpoint = mix(0.5, 1.5, 1.0 - uVignetteMidpoint / 100.0);
  float feather = mix(0.05, 0.95, uVignetteFeather / 100.0);
  float lo = max(0.0, midpoint - feather * 0.5);
  float hi = midpoint + feather * 0.5;
  float edge = smoothstep(lo, hi, r);
  float vigAmt = uVignetteAmount / 100.0;
  float darkening = vigAmt < 0.0 ? -vigAmt * edge : 0.0;
  float lightening = vigAmt > 0.0 ?  vigAmt * edge : 0.0;
  float hlProtect = uVignetteHighlights > 0.001
    ? clamp(luma(c) * (uVignetteHighlights / 100.0) * 2.0, 0.0, 1.0)
    : 0.0;
  darkening *= (1.0 - hlProtect);
  c = c * (1.0 - darkening) + c * lightening;
  ${closing(line)}
}`,
    uniforms,
    // applyVignette returns the pixel as it came at amount 0 (ahead of line 1's
    // clip), whatever the other settings are.
    dormantWhen: { uVignetteAmount: 0 },
    derive: withinRanges(uniforms, ({ vignette: v }) => ({
      uVignetteAmount: v.amount,
      uVignetteMidpoint: v.midpoint,
      uVignetteRoundness: v.roundness,
      uVignetteFeather: v.feather,
      uVignetteHighlights: v.highlights,
    })),
  };
}

function grain(line: Line): ProcessingStageContribution {
  const uniforms: UniformDeclaration[] = [
    { key: "uGrainAmount", glslType: "float", default: 0, range: { min: 0, max: 100 }, label: "Amount" },
    { key: "uGrainSize", glslType: "float", default: 25, range: { min: 25, max: 100 }, label: "Size" },
    { key: "uGrainRoughness", glslType: "float", default: 50, range: { min: 0, max: 100 }, label: "Roughness" },
    { key: "uGrainColor", glslType: "float", default: 0, range: { min: 0, max: 100 }, label: "Colour" },
  ];
  return {
    id: GRAIN_STAGE_ID,
    name: "Grain",
    phase: "effects",
    priority: 60,
    glsl: `c = applyGrain(c, vUv);`,
    helpers: `float grainHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float gaussGrain(vec2 seed) {
  float u1 = max(grainHash(seed), 1e-6);
  float u2 = grainHash(seed + vec2(127.1, 311.7));
  return sqrt(-2.0 * log(u1)) * cos(6.28318530718 * u2);
}

float grainNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float g00 = gaussGrain(i);
  float g10 = gaussGrain(i + vec2(1.0, 0.0));
  float g01 = gaussGrain(i + vec2(0.0, 1.0));
  float g11 = gaussGrain(i + vec2(1.0, 1.0));
  return mix(mix(g00, g10, f.x), mix(g01, g11, f.x), f.y);
}

vec3 applyGrain(vec3 c, vec2 uv) {
  if (uGrainAmount < 0.001) return c;
  float amount = uGrainAmount / 100.0;
  float sizeT = (uGrainSize - 25.0) / 75.0;
  float rough = uGrainRoughness / 100.0;
  float chromaVar = uGrainColor / 100.0;
  float freq = mix(1400.0, 200.0, sizeT * sizeT);
  vec2 guv = vec2(uv.x * uImageAspect, uv.y) * freq;
  float L = luma(c);
  float density = mix(0.08, 1.0, sqrt(clamp(L, 0.0, 1.0)));
  float sigma = amount * density * 0.14;
  if (chromaVar < 0.01) {
    float n = grainNoise(guv);
    if (rough > 0.15) {
      float t = (rough - 0.15) / 0.85;
      n += grainNoise(guv * 2.17 + 17.3) * 0.5 * t;
    }
    c += vec3(n * sigma);
  } else {
    float rFreq = 1.0 + 0.25 * chromaVar;
    float bFreq = 1.0 - 0.15 * chromaVar;
    float nR = grainNoise(guv * rFreq);
    float nG = grainNoise(guv + vec2(43.7, 91.3));
    float nB = grainNoise(guv * bFreq + vec2(71.9, 37.1));
    if (rough > 0.15) {
      float t = (rough - 0.15) / 0.85;
      nR += grainNoise(guv * rFreq * 2.17 + 17.3) * 0.5 * t;
      nG += grainNoise((guv + vec2(43.7, 91.3)) * 2.17 + 17.3) * 0.5 * t;
      nB += grainNoise((guv * bFreq + vec2(71.9, 37.1)) * 2.17 + 17.3) * 0.5 * t;
    }
    c.r += nR * sigma;
    c.g += nG * sigma;
    c.b += nB * sigma;
  }
  ${closing(line)}
}`,
    uniforms,
    // applyGrain returns the pixel as it came at amount 0 (ahead of line 1's
    // clip), whatever the other settings are.
    dormantWhen: { uGrainAmount: 0 },
    derive: withinRanges(uniforms, ({ grain: g }) => ({
      uGrainAmount: g.amount,
      uGrainSize: g.size,
      uGrainRoughness: g.roughness,
      uGrainColor: g.color,
    })),
  };
}

/** The stages of release line `line`, in registration order. */
export function effectsStages(line: Line): ProcessingStageContribution[] {
  return [vignette(line), grain(line)];
}

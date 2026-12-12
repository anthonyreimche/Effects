// Safelight — founded and principally authored by Anthony Reimche.
// Copyright (C) 2026 Anthony Reimche. Licensed under the GNU GPL v3 with an
// attribution-preservation term (GPL v3 §7b) — see LICENSE. This notice must
// be preserved in derived versions.

// Effects in the interface's language (Safelight 3.2.11, #326). Its text is
// keyed by the English: the panel reads it through api.i18n, and what it
// registers (the panel's title) Safelight translates under the same key. Every
// locale file translates every key the extension shows.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EffectsPanel } from "../src/EffectsPanel";
import { activate } from "../src/index";
import { React, initRuntime } from "../src/rt";
import manifest from "../safelight.json";
import { fakeApi } from "./support/fake-api";

const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "..", "locales");
const locale = (code: string): Record<string, string> =>
  JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

afterEach(cleanup);

/** Every key Effects shows: what it registers, and what its panel asks for. */
function shownKeys(): Set<string> {
  const keys = new Set<string>();
  const rig = fakeApi();
  activate(rig.api);
  for (const p of rig.panels) keys.add(p.title);
  keys.add(manifest.name);
  render(<EffectsPanel />);
  for (const k of rig.asked) keys.add(k);
  return keys;
}

describe("Effects in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", () => {
    const keys = [...shownKeys()].sort();
    for (const code of manifest.languages.available) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("heads the panel and its sections, and labels its sliders, in the language in use", () => {
    const fr = locale("fr");
    const rig = fakeApi({}, { language: "fr", messages: fr });
    initRuntime(rig.api);
    const { container } = render(<EffectsPanel />);
    expect(rig.panelProps().title).toBe(fr.Effects);
    expect(screen.getByText(fr.Vignette)).toBeTruthy();
    expect(screen.getByText(fr.Grain)).toBeTruthy();
    const labels = rig.sliders(container).map((s) => s.label);
    expect(labels).toContain(fr.Roundness);
    expect(labels).toContain(fr.Colour);
    expect(labels).not.toContain("Roundness");
  });

  it("keeps Undo's step names in English", () => {
    const de = locale("de");
    const rig = fakeApi({}, { language: "de", messages: de });
    initRuntime(rig.api);
    const { container } = render(<EffectsPanel />);
    const roughness = rig.sliders(container).find((s) => s.label === de.Roughness);
    roughness?.onCommit?.();
    expect(rig.calls).toEqual([{ commitEdit: "Grain Roughness" }]);
  });
});

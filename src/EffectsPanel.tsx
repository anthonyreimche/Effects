// Safelight — founded and principally authored by Anthony Reimche.
// Copyright (C) 2026 Anthony Reimche. Licensed under the GNU GPL v3 with an
// attribution-preservation term (GPL v3 §7b) — see LICENSE. This notice must
// be preserved in derived versions.

// The Develop "Effects" panel: Vignette and Grain sliders over the open photo's
// params, each drag one undoable step.

import { GRAIN_SLIDERS, VIGNETTE_SLIDERS, snapToStep, toParam, type SliderSpec } from "./adjustments";
import { React, api } from "./rt";
import type { DevelopParams } from "./safelight";

type Group = "vignette" | "grain";

function EffectsGroup<G extends Group>({
  group,
  title,
  sliders,
}: {
  group: G;
  title: string;
  sliders: readonly SliderSpec<Extract<keyof DevelopParams[G], string>>[];
}) {
  const { Slider } = api.components;
  const { Section, Stack } = api.ui;
  const useDevelopStore = api.stores.useDevelopStore;
  const values = useDevelopStore((s) => s.params[group]);
  const setParam = useDevelopStore((s) => s.setParam);
  const commitEdit = useDevelopStore((s) => s.commitEdit);
  const t = api.i18n.useT();
  return (
    <Section title={t(title)}>
      <Stack gap={2}>
        {sliders.map((s) => (
          <Slider
            key={s.field}
            label={t(s.label)}
            value={snapToStep(values[s.field] as number, s.step)}
            min={s.min}
            max={s.max}
            step={s.step}
            defaultValue={s.default}
            onChange={(v) => setParam(group, { ...values, [s.field]: toParam(v, s) })}
            // Undo's step names are stored with the edit, so they stay English.
            onCommit={() => void commitEdit(`${title} ${s.label}`)}
          />
        ))}
      </Stack>
    </Section>
  );
}

export function EffectsPanel() {
  const { Panel } = api.components;
  const { Stack } = api.ui;
  const t = api.i18n.useT();
  return (
    <Panel id="Effects" title={t("Effects")} defaultOpen={false}>
      <Stack gap={4}>
        <EffectsGroup group="vignette" title="Vignette" sliders={VIGNETTE_SLIDERS} />
        <EffectsGroup group="grain" title="Grain" sliders={GRAIN_SLIDERS} />
      </Stack>
    </Panel>
  );
}

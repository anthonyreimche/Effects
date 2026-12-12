// Safelight — founded and principally authored by Anthony Reimche.
// Copyright (C) 2026 Anthony Reimche. Licensed under the GNU GPL v3 with an
// attribution-preservation term (GPL v3 §7b) — see LICENSE. This notice must
// be preserved in derived versions.

// The slice of Safelight's extension API this extension touches, mirrored from
// the app's src/extensions/types.ts, src/catalog/types.ts,
// src/state/develop-store.ts, src/ui/components/{Panel,Slider}.tsx and
// src/ui/ui-kit.tsx.
// Extensions are standalone bundles, so the host's source is not on the type
// path; React types come from @types/react (dev only).

import type { CSSProperties, ComponentType, ReactNode } from "react";

/** A release line: the process version its stage text was written for, and
 *  the extension's major version. */
export type Line = 1 | 2 | 3;

export interface StoreApi<T> {
  (): T;
  <U>(selector: (state: T) => U): U;
  getState(): T;
  setState(partial: Partial<T> | ((s: T) => Partial<T>)): void;
  subscribe(listener: (state: T, prev: T) => void): () => void;
}

export interface VignetteParams {
  amount: number;
  midpoint: number;
  roundness: number;
  feather: number;
  highlights: number;
}

export interface GrainParams {
  amount: number;
  size: number;
  roughness: number;
  color: number;
}

/** The develop params this extension reads. Core's carry many more fields. */
export interface DevelopParams {
  vignette: VignetteParams;
  grain: GrainParams;
}

export interface DevelopStoreState {
  params: DevelopParams;
  setParam<K extends keyof DevelopParams>(key: K, value: DevelopParams[K]): void;
  /** End a gesture: one undoable history step under `label`. */
  commitEdit(label: string): Promise<void>;
  /** Put `keys` back to their defaults as one undoable step under `label`. */
  resetParams(keys: (keyof DevelopParams)[], label: string): Promise<void>;
}

export interface PanelDockDefault {
  module: "library" | "develop";
  direction: "left" | "right" | "bottom";
  order?: number;
  width?: number;
  height?: number;
}

export interface PanelContribution {
  /** Globally unique, e.g. "core.effects" or "my-ext.fancy-curves". */
  id: string;
  title: string;
  component: ComponentType;
  defaultDock?: PanelDockDefault;
  /** The modules the panel may be docked in; omitted, every module (Safelight 3.2.8). */
  modules?: readonly string[];
  /** Right-clicking the panel's dock header offers "Reset to defaults". */
  onReset?: () => void;
}

export type GlslType = "float" | "int" | "bool" | "vec2" | "vec3" | "vec4";

export interface UniformDeclaration {
  key: string;
  glslType: GlslType;
  default: number | number[] | boolean;
  range?: { min: number; max: number; step?: number };
  label?: string;
}

export type StageValue = number | boolean | number[];

export interface ProcessingStageContribution {
  id: string;
  name: string;
  phase: "effects";
  priority?: number;
  /** Where in the develop program the block runs (official stages only). */
  anchor?: string;
  /** The stage's block in the develop program; `c` is the display colour. */
  glsl: string;
  /** Functions the block calls, declared ahead of main(). */
  helpers?: string;
  uniforms: UniformDeclaration[];
  /** Uniform values at which the stage changes nothing: while every one holds,
   *  the live view leaves the stage out of its program (Safelight 3.2.1). */
  dormantWhen?: Readonly<Record<string, number | boolean>>;
  /** Textures the block samples (none here; part of a line's text). */
  textures?: { key: string; kind: "photo" }[];
  /** The uniforms' values for a photo, from its params (official extensions
   *  only). */
  derive?(params: DevelopParams): Record<string, StageValue>;
}

export interface StylesheetContribution {
  id: string;
  css: string;
}

export interface PanelProps {
  /** Where whether it is open is kept; the title when left out (Safelight 3.2.11). */
  id?: string;
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

export interface SliderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  /** What a double-click resets to; core's Slider resets to 0 without it. */
  defaultValue?: number;
  onChange(value: number): void;
  onCommit?(): void;
}

export interface SectionProps {
  title: ReactNode;
  /** Optional control rendered at the right of the section header. */
  right?: ReactNode;
  children: ReactNode;
}

export interface StackProps {
  children: ReactNode;
  /** Gap in pixels. */
  gap?: number;
  style?: CSSProperties;
}

export interface SafelightAPI {
  version: 1;
  extensionId: string;
  react: typeof import("react");
  ui: {
    Section: ComponentType<SectionProps>;
    Stack: ComponentType<StackProps>;
  };
  registerPanel(c: PanelContribution): void;
  registerProcessingStage(c: ProcessingStageContribution): void;
  registerStylesheet(c: StylesheetContribution): void;
  /** This extension's translations: locales/<code>.json, keyed by the English
   *  text, read before activate. A key no file has shows as English, its
   *  placeholders filled. Registered text (titles, settings) is translated by
   *  Safelight under the same English keys. Needs Safelight 3.2.11. */
  i18n: {
    t(key: string, values?: Readonly<Record<string, string | number>>): string;
    useT(): (key: string, values?: Readonly<Record<string, string | number>>) => string;
    language(): string;
    useLanguage(): string;
    onChange(listener: (language: string) => void): () => void;
  };
  components: {
    /** Core's collapsible panel; inside a dock panel of the same title it
     *  draws its content only. */
    Panel: ComponentType<PanelProps>;
    Slider: ComponentType<SliderProps>;
  };
  stores: {
    useDevelopStore: StoreApi<DevelopStoreState>;
  };
}

export interface ExtensionModule {
  activate(api: SafelightAPI): void;
  deactivate?(): void;
}

export interface SoundDefinition {
  src: string;
  volume: number;
  loop?: boolean;
  cooldownMs?: number;
  retryOnInteraction?: boolean;
}

export const SOUNDS = {
  button: { src: "/sounds/button.wav", volume: 0.5, cooldownMs: 150 },
  nodes: { src: "/sounds/nodes.wav", volume: 0.5 },
  confirmation: { src: "/sounds/confirmation.wav", volume: 0.6 },
  loading: { src: "/sounds/loading.wav", volume: 0.25, loop: true },
  overviewAppear: { src: "/sounds/overviewAppear.wav", volume: 0.6 },
  openSite: { src: "/sounds/openSite.mp3", volume: 0.6, retryOnInteraction: true },
} as const satisfies Record<string, SoundDefinition>;

export type SoundName = keyof typeof SOUNDS;

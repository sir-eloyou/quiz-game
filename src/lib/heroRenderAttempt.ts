// Renderer failures are local to a hero selection and Data Saver session.
// A generation guard ignores callbacks from a previous/stale Canvas.
export type HeroRenderAttempt = {
  hero: string;
  saver: boolean;
  generation: number;
  failed: boolean;
  ready: boolean;
};

export function startHeroRender(hero: string, saver: boolean, generation = 0): HeroRenderAttempt {
  return { hero, saver, generation, failed: false, ready: false };
}

export function selectHeroRender(previous: HeroRenderAttempt, hero: string, saver: boolean): HeroRenderAttempt {
  return previous.hero === hero && previous.saver === saver
    ? previous
    : startHeroRender(hero, saver, previous.generation + 1);
}

export function failHeroRender(previous: HeroRenderAttempt, generation: number): HeroRenderAttempt {
  return previous.generation === generation && !previous.saver
    ? { ...previous, failed: true, ready: false }
    : previous;
}

export function readyHeroRender(previous: HeroRenderAttempt, generation: number, hero: string): HeroRenderAttempt {
  return previous.generation === generation && previous.hero === hero && !previous.failed && !previous.saver
    ? { ...previous, ready: true }
    : previous;
}

export function retryHeroRender(previous: HeroRenderAttempt): HeroRenderAttempt {
  return previous.failed && !previous.saver
    ? startHeroRender(previous.hero, previous.saver, previous.generation + 1)
    : previous;
}

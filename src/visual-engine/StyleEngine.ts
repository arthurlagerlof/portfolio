export interface StyleTarget {
  host: HTMLElement;
  regions: readonly HTMLElement[];
  fit?: 'contain' | 'cover';
  onError: (error: Error) => void;
}

export interface StyleEngine<Config> {
  mount(target: StyleTarget, config: Config): Promise<void>;
  update(config: Config): void;
  setPaused(paused: boolean): void;
  destroy(): void;
}

export class StyleRegistry<Styles extends object> {
  private readonly factories: { [K in keyof Styles]?: () => StyleEngine<Styles[K]> } = {};

  register<K extends keyof Styles>(name: K, factory: () => StyleEngine<Styles[K]>): void {
    if (this.factories[name]) throw new Error(`Style already registered: ${String(name)}`);
    this.factories[name] = factory;
  }

  create<K extends keyof Styles>(name: K): StyleEngine<Styles[K]> {
    const factory = this.factories[name];
    if (!factory) throw new Error(`Unknown style: ${String(name)}`);
    return factory();
  }
}

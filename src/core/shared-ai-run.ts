/**
 * One AI run shared by everyone who asked for it (the view on screen, a language prefetch, a
 * refresh of the same code). It goes on while any of them still wants it, so one requester
 * giving up never cancels the work for another that joined later.
 */
export class SharedAiRun {
  private readonly wanters: Array<() => boolean>;
  private promise: Promise<unknown> = Promise.resolve();

  constructor(firstWanter: () => boolean) {
    this.wanters = [firstWanter];
  }

  start(promise: Promise<unknown>): this {
    this.promise = promise;
    return this;
  }

  join(wanter: () => boolean): Promise<unknown> {
    this.wanters.push(wanter);
    return this.promise;
  }

  wanted(): boolean {
    return this.wanters.some((w) => w());
  }
}

import { AsyncLocalStorage } from "node:async_hooks";

const workerEnv = new AsyncLocalStorage<Cloudflare.Env | undefined>();

export function runWithWorkerEnv<T>(env: Cloudflare.Env | undefined, run: () => T): T {
  return workerEnv.run(env, run);
}

export function getWorkerEnv(): Cloudflare.Env | undefined {
  return workerEnv.getStore();
}

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const pkg = (p: string) => fileURLToPath(new URL(`./packages/${p}/src/index.ts`, import.meta.url));
export default defineConfig({ resolve: { alias: { '@ea/shared': pkg('shared'), '@ea/config': pkg('game-config'), '@ea/simulation': pkg('simulation'), '@ea/protocol': pkg('protocol') } }, test: { include: ['tests/unit/**/*.test.ts', 'tests/server/**/*.test.ts'], testTimeout: 60000 } });

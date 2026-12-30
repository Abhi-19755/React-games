import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { suggestQuality } from '../src/store/settingsStore';

describe('file names', () => {
  // Windows and macOS treat Props.tsx and props.ts as the same import, which leaves the page blank there but not on Linux.
  it('never differ only by capital letters or extension', () => {
    const seen = new Map<string, string>(), clashes: string[] = [];
    for (const f of readdirSync(fileURLToPath(new URL('../src', import.meta.url)), { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(f)) continue;
      const key = f.replace(/\.tsx?$/, '').toLowerCase(), other = seen.get(key);
      if (other) clashes.push(`${other} and ${f}`); else seen.set(key, f);
    }
    expect(clashes).toEqual([]);
  });
});

describe('first-run quality', () => {
  it('fits the graphics chip', () => {
    expect(suggestQuality('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A0) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('medium');
    expect(suggestQuality('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('high');
    expect(suggestQuality('ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('medium');
    expect(suggestQuality('Google SwiftShader')).toBe('low');
  });
});

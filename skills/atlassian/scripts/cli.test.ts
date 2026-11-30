import { describe, expect, it } from 'vitest';
import { payload, pickCli, rows } from './cli.mts';

describe('pickCli', () => {
	it('prefers atlassian-cli, falls back to twg, and fails when neither is logged in', () => {
		const loggedIn =
			(...names: string[]) =>
			(command: string) =>
				names.includes(command);
		expect(pickCli(loggedIn('atlassian-cli', 'twg'))).toBe('atlassian-cli');
		expect(pickCli(loggedIn('twg'))).toBe('twg');
		expect(() => pickCli(loggedIn())).toThrow(/Neither atlassian-cli nor twg is logged in/);
	});
});

describe('payload and rows', () => {
	it("unwrap twg's envelope and find the list in a reply", () => {
		expect(payload({ apiVersion: 'v2', command: 'x', data: { key: 'P-1' } })).toEqual({ key: 'P-1' });
		expect(payload({ id: 1 })).toEqual({ id: 1 });
		expect(rows({ apiVersion: 'v2', data: [1, 2] })).toEqual([1, 2]);
		expect(rows({ apiVersion: 'v2', data: { fields: [3] } })).toEqual([3]);
		expect(rows([4])).toEqual([4]);
		expect(() => rows({ apiVersion: 'v2', data: { key: 'P-1' } })).toThrow(/expected a list/);
	});
});

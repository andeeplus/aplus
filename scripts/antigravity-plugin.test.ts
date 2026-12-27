import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');

test('the Antigravity plugin manifest is valid and skills/ contains every skill', () => {
	const plugin = JSON.parse(readFileSync(path.join(root, '.antigravity-plugin/plugin.json'), 'utf8'));
	expect(plugin).toMatchObject({
		$schema: 'https://antigravity.google/schemas/v1/plugin.json',
		name: 'aplus',
		displayName: 'aplus',
	});
	const skillsDir = path.join(root, 'skills');
	const folders = readdirSync(skillsDir).filter((entry) => statSync(path.join(skillsDir, entry)).isDirectory());
	expect(folders.length).toBeGreaterThan(0);
	for (const folder of folders) expect(statSync(path.join(skillsDir, folder, 'SKILL.md')).isFile()).toBe(true);
});

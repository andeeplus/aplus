/**
 * Picks the Atlassian CLI the scripts call: atlassian-cli when its stored login works, otherwise the Teamwork Graph
 * CLI (`twg`) when it is signed in. Also runs `twg` with JSON output and unwraps its envelope.
 */
import { execFileSync, spawnSync } from 'node:child_process';

export type Cli = 'atlassian-cli' | 'twg';

const succeeds = (command: string, args: string[]) => spawnSync(command, args, { stdio: 'ignore' }).status === 0;

export function pickCli(works = succeeds): Cli {
	if (works('atlassian-cli', ['auth', 'test'])) return 'atlassian-cli';
	if (works('twg', ['whoami'])) return 'twg';
	throw new Error(
		"Neither atlassian-cli nor twg is logged in. Log in as the atlassian skill's references/setup.md says.",
	);
}

export function exec(command: Cli, args: string[]): string {
	return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

/** The payload of a `twg` JSON reply: `data` inside its `{ apiVersion, data }` envelope, else the reply itself. */
export function payload(reply: unknown): unknown {
	return reply && typeof reply === 'object' && 'apiVersion' in reply && 'data' in reply ? reply.data : reply;
}

/** The rows of a list reply: the payload when it is an array, else its first array under a known key. */
export function rows<T>(reply: unknown): T[] {
	const value = payload(reply);
	if (Array.isArray(value)) return value as T[];
	const record = (value ?? {}) as Record<string, unknown>;
	for (const key of ['values', 'items', 'issueTypes', 'fields', 'nodes', 'results']) {
		if (Array.isArray(record[key])) return record[key] as T[];
	}
	throw new Error(`expected a list in: ${JSON.stringify(reply).slice(0, 200)}`);
}

/** Runs `twg` with machine-readable JSON on stdout and returns the parsed reply. */
export function twg(...args: string[]): unknown {
	return JSON.parse(exec('twg', [...args, '-o', 'json', '--output-summary', 'none']));
}

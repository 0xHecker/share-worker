export async function writeSnapshot(env: Env, key: string, snapshotJson: string): Promise<void> {
	await env.R2.put(key, snapshotJson, {
		httpMetadata: { contentType: 'application/json; charset=utf-8' },
	});
}

export async function readSnapshot(env: Env, key: string): Promise<Record<string, unknown>> {
	const object = await env.R2.get(key);
	if (!object) throw new Error('Snapshot object missing.');
	return (await object.json()) as Record<string, unknown>;
}

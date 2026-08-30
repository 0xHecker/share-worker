// Ambient declaration for the Workers runtime module used to reach service
// bindings (e.g. SHARE_WORKER) from server functions. The actual shape is
// narrowed at the call site; this only needs to exist for the type-checker.
declare module "cloudflare:workers" {
	export const env: Record<string, unknown>;
}

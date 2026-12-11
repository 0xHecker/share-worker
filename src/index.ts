import { isHttpError } from './http/errors';
import { emptyOptionsResponse, errorResponse } from './http/response';
import { routeShareRequest } from './shares/routes';

export { ShareModerationAdmin } from './shares/moderation';

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		if (request.method === 'OPTIONS') return emptyOptionsResponse(env);
		try {
			return await routeShareRequest(request, env, ctx);
		} catch (error) {
			if (!isHttpError(error)) console.error(error);
			return errorResponse(env, error);
		}
	},
} satisfies ExportedHandler<Env>;

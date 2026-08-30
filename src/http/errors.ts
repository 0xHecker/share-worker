export class HttpError extends Error {
	status: number;
	code: string;
	detail?: unknown;

	constructor(status: number, code: string, message = code, detail?: unknown) {
		super(message);
		this.name = 'HttpError';
		this.status = status;
		this.code = code;
		this.detail = detail;
	}
}

export function isHttpError(error: unknown): error is HttpError {
	return error instanceof HttpError;
}

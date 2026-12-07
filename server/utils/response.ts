import type {
  ApiResponse,
  ApiResponseCode,
  ApiResponseStatus,
  PaginationMeta,
} from "#shared/types/response";

interface ResponseEnvelope {
  status: ApiResponseStatus;
  data?: unknown;
  meta?: PaginationMeta;
}

export function createResponse<T>(
  status: { code: ApiResponseCode.Success; message?: string },
  data: T,
  meta?: PaginationMeta,
): ApiResponse<T>;
export function createResponse(
  status: { code: Exclude<ApiResponseCode, ApiResponseCode.Success>; message?: string },
  data?: null,
): ApiResponse<never>;
export function createResponse(
  status: { code: ApiResponseCode; message?: string },
  data?: unknown,
  meta?: PaginationMeta,
): ResponseEnvelope {
  return {
    status: {
      code: status.code,
      message: status.message ?? "",
      requestId: crypto.randomUUID(),
      requestTime: Date.now(),
    },
    data,
    meta,
  };
}

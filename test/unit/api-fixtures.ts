import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { createEvent } from "h3";

export function mockEvent(input: { body?: unknown; query?: unknown } = {}) {
  const request = new IncomingMessage(new Socket());
  return Object.assign(createEvent(request, new ServerResponse(request)), input);
}

export function responseData<T>(response: { data: T | null }): T {
  if (response.data === null) {
    throw new Error("Expected response data");
  }
  return response.data;
}

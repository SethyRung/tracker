import { createEventStream } from "h3";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  await requireRoomContext(event, roomId);

  const eventStream = createEventStream(event);

  const unsubscribe = subscribeFoodPickRoom(roomId, (payload) => {
    void eventStream.push({
      event: payload.type,
      data: JSON.stringify(payload),
    });
  });

  const heartbeat = setInterval(() => {
    void eventStream.push({
      event: "ping",
      data: "1",
    });
  }, 25_000);

  eventStream.onClosed(() => {
    clearInterval(heartbeat);
    unsubscribe();
  });

  return eventStream.send();
});

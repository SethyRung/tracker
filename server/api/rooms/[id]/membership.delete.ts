import { departRoomMember, requireRoomContext } from "../../../utils/room";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const { membership } = await requireRoomContext(event, roomId);
  return departRoomMember(roomId, membership.id, membership.id);
});

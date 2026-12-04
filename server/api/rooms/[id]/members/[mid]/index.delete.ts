import { departRoomMember } from "../../../../../utils/room";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const mid = getMembershipId(event);
  const { membership } = await requireRoomAdmin(event, roomId);
  return departRoomMember(roomId, mid, membership.id);
});

WITH candidates AS (
  SELECT DISTINCT ON (member.room_id) member.id
  FROM room_memberships AS member
  JOIN rooms AS room ON room.id = member.room_id
  WHERE member.user_id IS NOT NULL
    AND member.is_active = (room.deleted_at IS NULL)
    AND (room.deleted_at IS NULL OR member.left_at = room.deleted_at)
  ORDER BY member.room_id,
    (member.role = 'admin') DESC,
    (member.user_id = COALESCE(room.deleted_by_user_id, room.created_by_user_id)) DESC,
    member.joined_at,
    member.id
)
UPDATE room_memberships SET role = 'owner'
WHERE id IN (SELECT id FROM candidates);--> statement-breakpoint
INSERT INTO room_memberships (id, room_id, user_id, role, share_percent_bps, joined_at, left_at, is_active)
SELECT gen_random_uuid()::text, room.id, COALESCE(room.deleted_by_user_id, room.created_by_user_id),
  'owner', 10000, room.created_at, room.deleted_at, room.deleted_at IS NULL
FROM rooms AS room
WHERE NOT EXISTS (
  SELECT 1 FROM room_memberships AS member WHERE member.room_id = room.id AND member.role = 'owner'
);--> statement-breakpoint
CREATE UNIQUE INDEX "room_memberships_owner_unique" ON "room_memberships" USING btree ("room_id") WHERE "room_memberships"."role" = 'owner';--> statement-breakpoint
ALTER TABLE "room_memberships" ADD CONSTRAINT "room_memberships_owner_has_account" CHECK ("room_memberships"."role" <> 'owner' OR "room_memberships"."user_id" IS NOT NULL);

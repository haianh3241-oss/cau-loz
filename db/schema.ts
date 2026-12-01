import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const rooms = sqliteTable("rally_rooms", {
  code: text("code").primaryKey(),
  revision: integer("revision").notNull(),
  data: text("data").notNull(),
  expires: integer("expires").notNull()
});

import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const businessesTable = pgTable("businesses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  isDemo: boolean("is_demo").notNull().default(false),
  timezone: text("timezone").notNull().default("America/Chicago"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const membersTable = pgTable(
  "members",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    clerkUserId: text("clerk_user_id"),
    name: text("name").notNull(),
    email: text("email").notNull(),
    role: text("role").notNull().default("employee"),
    jobTitle: text("job_title"),
    hourlyRateCents: integer("hourly_rate_cents"),
    status: text("status").notNull().default("active"),
    inviteCode: text("invite_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("members_business_email_unique").on(table.businessId, table.email),
    uniqueIndex("members_clerk_user_unique").on(table.clerkUserId),
    index("members_business_idx").on(table.businessId),
  ],
);

export const scheduleWeeksTable = pgTable(
  "schedule_weeks",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    weekStart: date("week_start", { mode: "string" }).notNull(),
    published: boolean("published").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("schedule_weeks_business_start_unique").on(table.businessId, table.weekStart),
  ],
);

export const shiftsTable = pgTable(
  "shifts",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .references(() => membersTable.id, { onDelete: "cascade" }),
    weekStart: date("week_start", { mode: "string" }).notNull(),
    date: date("shift_date", { mode: "string" }).notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    position: text("position").notNull(),
    note: text("note"),
    published: boolean("published").notNull().default(false),
    isOpen: boolean("is_open").notNull().default(false),
    isUrgent: boolean("is_urgent").notNull().default(false),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("shifts_business_week_idx").on(table.businessId, table.weekStart),
    index("shifts_member_date_idx").on(table.memberId, table.date),
  ],
);

export const availabilityTable = pgTable(
  "availability",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => membersTable.id, { onDelete: "cascade" }),
    weekStart: date("week_start", { mode: "string" }).notNull(),
    date: date("availability_date", { mode: "string" }).notNull(),
    status: text("status").notNull(),
  },
  (table) => [
    uniqueIndex("availability_member_day_unique").on(table.memberId, table.date),
    index("availability_business_week_idx").on(table.businessId, table.weekStart),
  ],
);

export const requestsTable = pgTable(
  "schedule_requests",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    requesterId: integer("requester_id")
      .notNull()
      .references(() => membersTable.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    status: text("status").notNull().default("pending"),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    reason: text("reason"),
    shiftId: integer("shift_id").references(() => shiftsTable.id, {
      onDelete: "set null",
    }),
    tradeMode: text("trade_mode").notNull().default("open_pickup"),
    counterShiftId: integer("counter_shift_id").references(() => shiftsTable.id, {
      onDelete: "set null",
    }),
    recipientId: integer("recipient_id").references(() => membersTable.id, {
      onDelete: "set null",
    }),
    claimantId: integer("claimant_id").references(() => membersTable.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("requests_business_status_idx").on(table.businessId, table.status),
    index("requests_requester_idx").on(table.requesterId),
  ],
);

import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey();
const createdAt = () =>
  text("created_at").notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

/** One organization per deployment for now. Charts of accounts and mileage rates belong to it. */
export const organizations = sqliteTable("organizations", {
  id: id(),
  name: text("name").notNull().default("My organization"),
  /** Date (YYYY-MM-DD) an admin last confirmed the mileage rate against the IRS. */
  mileageRateCheckedAt: text("mileage_rate_checked_at"),
  /** How often to remind admins to re-check the IRS rate: 1, 3 or 6 months. */
  mileageCheckMonths: integer("mileage_check_months").notNull().default(1),
  /** The saved place "Church": its address label and coordinates, shared with every member. Set by an admin. */
  churchLabel: text("church_label"),
  churchLat: real("church_lat"),
  churchLon: real("church_lon"),
  createdAt: createdAt(),
});

export const DEFAULT_ORG_ID = "default-org";

export const users = sqliteTable("users", {
  id: id(),
  name: text("name").notNull().default(""),
  orgId: text("org_id").notNull().default(DEFAULT_ORG_ID).references(() => organizations.id),
  /** Null until the person has set up a login (the original single user claims theirs on first visit). */
  email: text("email"),
  passwordHash: text("password_hash"),
  /** "admin" manages the chart of accounts, mileage rates and members. "user" does not. */
  role: text("role").notNull().default("user"),
  disabledAt: text("disabled_at"),
  /** Bumped on password change/reset/disable so older sessions stop working. */
  sessionVersion: integer("session_version").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("users_email").on(t.email)]);

/** One-time links an admin hands out: invite someone, or reset a forgotten password. Only a hash is stored. */
export const userTokens = sqliteTable("user_tokens", {
  id: id(),
  orgId: text("org_id").notNull().references(() => organizations.id),
  kind: text("kind").notNull(), // invite | reset
  email: text("email"),
  role: text("role").notNull().default("user"), // for invites
  userId: text("user_id").references(() => users.id), // for resets
  tokenHash: text("token_hash").notNull(),
  createdBy: text("created_by").notNull().references(() => users.id),
  expiresAt: text("expires_at").notNull(),
  usedAt: text("used_at"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("user_tokens_hash").on(t.tokenHash)]);

export const settings = sqliteTable("settings", {
  userId: text("user_id").primaryKey().references(() => users.id),
  displayName: text("display_name").notNull().default(""),
  defaultReimbursable: integer("default_reimbursable", { mode: "boolean" }).notNull().default(true),
  /** e.g. "Pastor for Discipleship": biases account suggestions toward that role's accounts. */
  roleTitle: text("role_title").notNull().default(""),
  /** Deprecated: moved to the organization. Kept so older databases migrate cleanly. */
  mileageRateCheckedAt: text("mileage_rate_checked_at"),
  /** Deprecated: moved to the organization. */
  mileageCheckMonths: integer("mileage_check_months").notNull().default(1),
  /** When the user last downloaded a backup (ISO timestamp). */
  lastBackupAt: text("last_backup_at"),
  /** When the person finished or skipped the first-run walkthrough (ISO timestamp). */
  tourDoneAt: text("tour_done_at"),
  /** Home city or ZIP the person typed, and where it is. Used to favor nearby places when location sharing is off. */
  homeLabel: text("home_label"),
  homeLat: real("home_lat"),
  homeLon: real("home_lon"),
  /** "address" (a street address, offered as the saved place Home) or "area" (a city or ZIP). Null means "area". */
  homePrecision: text("home_precision"),
  /** SHA-256 of the personal upload key used by the iPhone Share Sheet shortcut. The key itself is never stored. */
  shareKeyHash: text("share_key_hash"),
  /** Comma-separated addresses this person's emailed reports go to (e.g. the finance office). */
  reportEmails: text("report_emails").notNull().default(""),
});

/** Account numbers are TEXT: the chart contains values like "5050.1". */
export const accounts = sqliteTable(
  "accounts",
  {
    id: id(),
    /** Who created it. The chart itself belongs to the organization. */
    userId: text("user_id").notNull().references(() => users.id),
    orgId: text("org_id").notNull().default(DEFAULT_ORG_ID).references(() => organizations.id),
    number: text("number").notNull(),
    name: text("name").notNull(),
    /** Section heading from the imported chart (e.g. "Hospitality & Relational Expense"). */
    /** Which year's chart this account belongs to. Old receipts keep pointing at their year's account. */
    chartYear: integer("chart_year").notNull().default(0),
    groupName: text("group_name"),
    sort: integer("sort").notNull().default(0),
    archivedAt: text("archived_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("accounts_org_year_number").on(t.orgId, t.chartYear, t.number)],
);

export const expenses = sqliteTable(
  "expenses",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id),
    name: text("name").notNull().default(""),
    vendor: text("vendor").notNull().default(""),
    vendorNormalized: text("vendor_normalized").notNull().default(""),
    date: text("date"), // YYYY-MM-DD
    subtotalCents: integer("subtotal_cents"),
    taxCents: integer("tax_cents"),
    tipCents: integer("tip_cents"),
    totalCents: integer("total_cents"),
    currency: text("currency").notNull().default("USD"),
    paymentMethod: text("payment_method"),
    cardLast4: text("card_last4"),
    purpose: text("purpose").notNull().default(""),
    reimbursable: integer("reimbursable", { mode: "boolean" }).notNull().default(true),
    status: text("status", { enum: ["unsubmitted", "submitted", "reimbursed"] })
      .notNull()
      .default("unsubmitted"),
    submittedAt: text("submitted_at"),
    reimbursedAt: text("reimbursed_at"),
    /** Date this expense last appeared in a generated report/packet/export. */
    lastExportedAt: text("last_exported_at"),
    extractionStatus: text("extraction_status", {
      enum: ["pending", "ok", "failed", "skipped"],
    })
      .notNull()
      .default("skipped"),
    fieldConfidence: text("field_confidence", { mode: "json" }),
    flags: text("flags", { mode: "json" }),
    /** Draft until the user confirms on the review screen. */
    isDraft: integer("is_draft", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: text("updated_at").notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (t) => [
    index("expenses_user_date").on(t.userId, t.date),
    index("expenses_user_vendor").on(t.userId, t.vendorNormalized),
    index("expenses_user_status").on(t.userId, t.status),
  ],
);

/**
 * Splits: an expense is allocated to one or more accounts. Allocation amounts
 * should sum to the expense total (validated in app code, flagged if not).
 */
export const expenseAllocations = sqliteTable(
  "expense_allocations",
  {
    id: id(),
    expenseId: text("expense_id").notNull().references(() => expenses.id, { onDelete: "cascade" }),
    accountId: text("account_id").references(() => accounts.id),
    amountCents: integer("amount_cents"),
    note: text("note"),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("alloc_expense").on(t.expenseId), index("alloc_account").on(t.accountId)],
);

export const expenseLineItems = sqliteTable("expense_line_items", {
  id: id(),
  expenseId: text("expense_id").notNull().references(() => expenses.id, { onDelete: "cascade" }),
  description: text("description").notNull().default(""),
  qty: real("qty"),
  amountCents: integer("amount_cents"),
  position: integer("position").notNull().default(0),
});

export const expenseFiles = sqliteTable("expense_files", {
  id: id(),
  expenseId: text("expense_id").notNull().references(() => expenses.id, { onDelete: "cascade" }),
  position: integer("position").notNull().default(0),
  kind: text("kind", { enum: ["image", "pdf"] }).notNull(),
  originalPath: text("original_path").notNull(), // relative to DATA_DIR; never modified
  processedPath: text("processed_path"),
  thumbPath: text("thumb_path"),
  mime: text("mime").notNull(),
  pageCount: integer("page_count"),
  sha256: text("sha256"),
  createdAt: createdAt(),
});

export const extractions = sqliteTable("extractions", {
  id: id(),
  expenseId: text("expense_id").notNull().references(() => expenses.id, { onDelete: "cascade" }),
  model: text("model").notNull(),
  rawJson: text("raw_json", { mode: "json" }),
  error: text("error"),
  attempts: integer("attempts").notNull().default(1),
  durationMs: integer("duration_ms"),
  createdAt: createdAt(),
});

/** Learning log: every accept / change of a suggested account. */
export const accountChoices = sqliteTable(
  "account_choices",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id),
    expenseId: text("expense_id").references(() => expenses.id, { onDelete: "set null" }),
    vendorNormalized: text("vendor_normalized").notNull(),
    suggestedAccountId: text("suggested_account_id"),
    chosenAccountId: text("chosen_account_id").notNull(),
    accepted: integer("accepted", { mode: "boolean" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("choices_user_vendor").on(t.userId, t.vendorNormalized)],
);

export const savedFilters = sqliteTable("saved_filters", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id),
  name: text("name").notNull(),
  query: text("query", { mode: "json" }).notNull(),
  createdAt: createdAt(),
});

/** One row per generated packet/report/export, so "when was this submitted" is recorded. */
export const exportBatches = sqliteTable("export_batches", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id),
  kind: text("kind").notNull(), // packet | csv | xlsx | mileage
  filterDescription: text("filter_description"),
  expenseCount: integer("expense_count").notNull().default(0),
  createdAt: createdAt(),
});

/** Mileage has no accounts (per user). Miles in hundredths. */
export const mileageTrips = sqliteTable(
  "mileage_trips",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id),
    date: text("date").notNull(),
    milesX100: integer("miles_x100").notNull(),
    roundTrip: integer("round_trip", { mode: "boolean" }).notNull().default(false),
    description: text("description").notNull().default(""),
    startLocation: text("start_location"),
    endLocation: text("end_location"),
    /** Coordinates of each picked end, rounded to 5 decimals. Null for a place typed by hand. */
    startLat: real("start_lat"),
    startLon: real("start_lon"),
    endLat: real("end_lat"),
    endLon: real("end_lon"),
    createdAt: createdAt(),
  },
  (t) => [index("trips_user_date").on(t.userId, t.date)],
);

export const frequentTrips = sqliteTable("frequent_trips", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id),
  label: text("label").notNull(),
  milesX100: integer("miles_x100").notNull(),
  roundTrip: integer("round_trip", { mode: "boolean" }).notNull().default(false),
  description: text("description").notNull().default(""),
  startLocation: text("start_location"),
  endLocation: text("end_location"),
  startLat: real("start_lat"),
  startLon: real("start_lon"),
  endLat: real("end_lat"),
  endLon: real("end_lon"),
});

/** Dollars per mile stored as ten-thousandths of a dollar (0.70 -> 7000). */
export const mileageRates = sqliteTable("mileage_rates", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id),
  orgId: text("org_id").notNull().default(DEFAULT_ORG_ID).references(() => organizations.id),
  effectiveFrom: text("effective_from").notNull(),
  effectiveTo: text("effective_to"),
  rateX10000: integer("rate_x10000").notNull(),
});

export const loginAttempts = sqliteTable(
  "login_attempts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ip: text("ip").notNull(),
    at: integer("at").notNull(), // epoch ms
  },
  (t) => [index("login_attempts_ip_at").on(t.ip, t.at)],
);

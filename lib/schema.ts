
import { sql } from 'drizzle-orm';
import {
  pgTable,
  serial,
  uuid,
  text,
  timestamp,
  integer,
  numeric,
  index,
  uniqueIndex,
  check
} from 'drizzle-orm/pg-core';

import type {
  repairStatus,
  craftsmanStatus,
  reviewStatus
} from './constants';

const created = () =>
  timestamp('created_at', { withTimezone: true }).defaultNow().notNull();

export const repairRequests = pgTable(
  'repair_request',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    city: text('city').notNull(),
    device: text('device').notNull(),
    description: text('description').notNull(),
    status: text('status')
      .$type<keyof typeof repairStatus>()
      .default('new')
      .notNull(),
    submissionToken: uuid('submission_token').notNull().unique(),
    createdAt: created()
  },
  t => [
    check(
      'repair_status_check',
      sql`${t.status} in ('new','in_progress','closed')`
    )
  ]
);

export const craftsmen = pgTable(
  'craftsman',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    specialty: text('specialty').notNull(),
    specialties: text('specialties').array().notNull().default([]),
    phone: text('phone').notNull(),
    bio: text('bio').default('').notNull(),
    status: text('status')
      .$type<keyof typeof craftsmanStatus>()
      .default('pending')
      .notNull(),
    submissionToken: uuid('submission_token').notNull().unique(),
    createdAt: created()
  },
  t => [
    check(
      'craftsman_status_check',
      sql`${t.status} in ('pending','approved','rejected')`
    ),
    uniqueIndex('craftsman_active_phone_idx')
      .on(t.phone)
      .where(sql`${t.status} in ('pending','approved')`),
    index('craftsman_directory_idx')
      .on(t.status, t.city, t.specialty, t.createdAt)
  ]
);

export const reviews = pgTable(
  'review',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    craftsmanId: uuid('craftsman_id')
      .notNull()
      .references(() => craftsmen.id),
    authorName: text('author_name').notNull(),
    rating: integer('rating').notNull(),
    comment: text('comment').notNull(),
    status: text('status')
      .$type<keyof typeof reviewStatus>()
      .default('pending')
      .notNull(),
    submissionToken: uuid('submission_token').notNull().unique(),
    createdAt: created()
  },
  t => [
    check(
      'review_status_check',
      sql`${t.status} in ('pending','published','hidden')`
    ),
    check(
      'review_rating_check',
      sql`${t.rating} between 1 and 5`
    ),
    index('review_profile_idx').on(t.craftsmanId, t.status, t.createdAt)
  ]
);

export const staffUsers = pgTable('staff_user', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role')
});

export const staffSessions = pgTable(
  'staff_session',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => staffUsers.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
  },
  t => [index('staff_session_expiry_idx').on(t.expiresAt)]
);

// Sla7li AI service orders
export const serviceOrders = pgTable(
  'service_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    craftsmanId: uuid('craftsman_id')
      .notNull()
      .references(() => craftsmen.id),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    city: text('city').notNull(),
    serviceDescription: text('service_description').notNull(),
    serviceAmount: numeric('service_amount', { precision: 12, scale: 2 }).notNull(),
    platformFeePercent: numeric('platform_fee_percent', { precision: 5, scale: 2 })
      .default('10')
      .notNull(),
    platformFeeAmount: numeric('platform_fee_amount', { precision: 12, scale: 2 }).notNull(),
    craftsmanAmount: numeric('craftsman_amount', { precision: 12, scale: 2 }).notNull(),
    status: text('status')
      .$type<'new' | 'accepted' | 'in_progress' | 'completed' | 'cancelled'>()
      .default('new')
      .notNull(),
    paymentStatus: text('payment_status')
      .$type<'unpaid' | 'paid' | 'refunded'>()
      .default('unpaid')
      .notNull(),
    submissionToken: uuid('submission_token').notNull().unique(),
    customerAccessTokenHash: text('customer_access_token_hash'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
  },
  t => [
    check('service_order_amount_check', sql`${t.serviceAmount} > 0`),
    check('service_order_fee_percent_check', sql`${t.platformFeePercent} = 10`),
    check('service_order_fee_amount_check', sql`${t.platformFeeAmount} >= 0`),
    check('service_order_craftsman_amount_check', sql`${t.craftsmanAmount} >= 0`),
    check(
      'service_order_status_check',
      sql`${t.status} in ('new','accepted','in_progress','completed','cancelled')`
    ),
    check(
      'service_order_payment_status_check',
      sql`${t.paymentStatus} in ('unpaid','paid','refunded')`
    ),
    index('service_orders_craftsman_idx')
      .on(t.craftsmanId, t.status, t.createdAt),
    index('service_orders_status_idx')
      .on(t.status, t.createdAt)
  ]
);

// Craftsman accounts
export const craftsmanAccounts = pgTable(
  'craftsman_account',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    craftsmanId: uuid('craftsman_id')
      .notNull()
      .references(() => craftsmen.id, { onDelete: 'cascade' }),
    passwordHash: text('password_hash').notNull(),
    createdAt: created(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
  },
  t => [
    uniqueIndex('craftsman_account_craftsman_idx').on(t.craftsmanId)
  ]
);

// Craftsman sessions
export const craftsmanSessions = pgTable(
  'craftsman_session',
  {
    tokenHash: text('token_hash').primaryKey(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => craftsmanAccounts.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
  },
  t => [
    index('craftsman_session_expiry_idx').on(t.expiresAt)
  ]
);

// Private service messages
export const serviceMessages = pgTable(
  'service_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serviceOrderId: uuid('service_order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    senderType: text('sender_type')
      .$type<'customer' | 'craftsman'>()
      .notNull(),
    senderName: text('sender_name').notNull(),
    body: text('body').notNull(),
    createdAt: created(),
    readAt: timestamp('read_at', { withTimezone: true })
  },
  t => [
    check(
      'service_message_sender_check',
      sql`${t.senderType} in ('customer','craftsman')`
    ),
    check(
      'service_message_body_check',
      sql`length(trim(${t.body})) between 1 and 3000`
    ),
    index('service_messages_order_idx')
      .on(t.serviceOrderId, t.createdAt)
  ]
);

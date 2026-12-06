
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

// =====================================
// SLA7LI AI - PRIVATE CHAT SYSTEM
// =====================================

// One private conversation per service order.
export const conversations = pgTable(
  'conversation',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    serviceOrderId: uuid('service_order_id')
      .notNull()
      .unique()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    craftsmanId: uuid('craftsman_id')
      .notNull()
      .references(() => craftsmen.id, { onDelete: 'cascade' }),
    customerTokenHash: text('customer_token_hash').notNull().unique(),
    createdAt: created()
  },
  t => [
    index('conversation_craftsman_created_idx')
      .on(t.craftsmanId, t.createdAt)
  ]
);

// Messages sent by the customer or craftsman.
export const messages = pgTable(
  'message',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    senderRole: text('sender_role')
      .$type<'customer' | 'craftsman'>()
      .notNull(),
    body: text('body').notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: created()
  },
  t => [
    check(
      'message_sender_role_check',
      sql`${t.senderRole} in ('customer','craftsman')`
    ),
    check(
      'message_body_length_check',
      sql`length(trim(${t.body})) between 1 and 4000`
    ),
    index('message_conversation_created_idx')
      .on(t.conversationId, t.createdAt)
  ]
);

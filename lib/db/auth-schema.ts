import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Taules de Better Auth (ADR-021, pas 6). Els noms de les propietats
 * (`emailVerified`, `userId`, `lastRequest`…) i les claus de l'objecte
 * exportat (`user`, `session`, `account`, `verification`, `rateLimit`) són els
 * que l'adaptador espera: no s'han de canviar. Els noms de les taules i de les
 * columnes a Postgres sí que són lliures i segueixen la documentació.
 *
 * Escrit a mà a partir de la definició que duu el paquet instal·lat
 * (`getAuthTables` de better-auth 1.7.29), perquè l'eina de generació
 * s'hauria de descarregar a cada execució. Si s'actualitza better-auth, cal
 * tornar a comparar aquest fitxer amb aquella definició: la prova
 * `lib/auth/esquema.test.ts` ho fa i falla si una taula o columna no coincideix.
 *
 * Només hi ha un compte (la de la propietària): no hi ha registre públic.
 */

const ambZona = { withTimezone: true } as const;

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", ambZona).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", ambZona)
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", ambZona).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", ambZona).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", ambZona)
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (taula) => [index("session_user_id_idx").on(taula.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", ambZona),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", ambZona),
    scope: text("scope"),
    /** Hash de la contrasenya (scrypt); mai la contrasenya en clar. */
    password: text("password"),
    createdAt: timestamp("created_at", ambZona).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", ambZona)
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (taula) => [index("account_user_id_idx").on(taula.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", ambZona).notNull(),
    createdAt: timestamp("created_at", ambZona).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", ambZona)
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (taula) => [index("verification_identifier_idx").on(taula.identifier)],
);

/**
 * Límit d'intents per clau (ruta + IP). Es guarda a la base de dades i no en
 * memòria perquè cada petició d'una funció serverless pot arribar a una
 * instància diferent, i un comptador en memòria no frenaria res.
 */
export const rateLimit = pgTable(
  "rate_limit",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  },
  (taula) => [uniqueIndex("rate_limit_key_uq").on(taula.key)],
);

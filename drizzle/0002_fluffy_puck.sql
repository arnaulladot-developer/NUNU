CREATE TABLE "limit_peticions" (
	"clau" text PRIMARY KEY NOT NULL,
	"comptador" integer NOT NULL,
	"finestra_inici" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "limit_peticions_finestra_idx" ON "limit_peticions" USING btree ("finestra_inici");
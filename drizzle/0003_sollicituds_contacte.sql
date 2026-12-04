CREATE TYPE "public"."estat_sollicitud" AS ENUM('nova', 'gestionada');--> statement-breakpoint
CREATE TABLE "sollicituds_contacte" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sollicituds_contacte_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"creada_el" timestamp with time zone DEFAULT now() NOT NULL,
	"estat" "estat_sollicitud" DEFAULT 'nova' NOT NULL,
	"tipus" text NOT NULL,
	"data_acte" date,
	"lloc" text DEFAULT '' NOT NULL,
	"detalls" text DEFAULT '' NOT NULL,
	"correu" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "sollicituds_estat_creada_idx" ON "sollicituds_contacte" USING btree ("estat","creada_el");
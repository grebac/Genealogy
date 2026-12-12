import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "settings" ADD COLUMN "start_person_id" integer;
  ALTER TABLE "settings" ADD COLUMN "initial_zoom" numeric DEFAULT 100;
  ALTER TABLE "settings" ADD CONSTRAINT "settings_start_person_id_people_id_fk" FOREIGN KEY ("start_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "settings_start_person_idx" ON "settings" USING btree ("start_person_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "settings" DROP CONSTRAINT "settings_start_person_id_people_id_fk";
  
  DROP INDEX "settings_start_person_idx";
  ALTER TABLE "settings" DROP COLUMN "start_person_id";
  ALTER TABLE "settings" DROP COLUMN "initial_zoom";`)
}

import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "settings" ALTER COLUMN "public_tree" SET DEFAULT true;
  ALTER TABLE "people" ADD COLUMN "created_by_id" integer;
  ALTER TABLE "people" ADD CONSTRAINT "people_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "people_created_by_idx" ON "people" USING btree ("created_by_id");

  -- Le site devient consultable sans compte : on aligne le réglage déjà enregistré (modifiable ensuite dans l'admin).
  UPDATE "settings" SET "public_tree" = true;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "people" DROP CONSTRAINT "people_created_by_id_users_id_fk";
  
  DROP INDEX "people_created_by_idx";
  ALTER TABLE "settings" ALTER COLUMN "public_tree" SET DEFAULT false;
  ALTER TABLE "people" DROP COLUMN "created_by_id";`)
}

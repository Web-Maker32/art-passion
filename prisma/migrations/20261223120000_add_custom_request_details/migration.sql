-- More detail on custom order requests. Additive only: old requests keep every
-- value they have, and the new columns are empty for them.

-- CreateEnum
CREATE TYPE "CustomRequestOptionKind" AS ENUM ('PRODUCT_TYPE', 'THEME', 'COLOUR', 'SIZE');

-- AlterTable
ALTER TABLE "CustomRequest" ADD COLUMN     "ageRange" TEXT,
ADD COLUMN     "baseProductSlug" TEXT,
ADD COLUMN     "baseProductTitle" TEXT,
ADD COLUMN     "colours" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "itemsInside" JSONB,
ADD COLUMN     "personalisation" TEXT,
ADD COLUMN     "productType" TEXT,
ADD COLUMN     "size" TEXT,
ADD COLUMN     "theme" TEXT;

-- CreateTable
CREATE TABLE "CustomRequestOption" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" "CustomRequestOptionKind" NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CustomRequestOption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomRequestOption_kind_position_idx" ON "CustomRequestOption"("kind", "position");

-- CreateIndex
CREATE UNIQUE INDEX "CustomRequestOption_kind_name_key" ON "CustomRequestOption"("kind", "name");

-- Starter lists for the custom order form. The admin can edit them.
INSERT INTO "CustomRequestOption" ("id", "kind", "name", "position") VALUES
    ('starter_product_type_1', 'PRODUCT_TYPE', 'Soft toy', 0),
    ('starter_product_type_2', 'PRODUCT_TYPE', 'Felt book', 1),
    ('starter_product_type_3', 'PRODUCT_TYPE', 'Craft kit', 2),
    ('starter_product_type_4', 'PRODUCT_TYPE', 'Name banner', 3),
    ('starter_product_type_5', 'PRODUCT_TYPE', 'Wall hanging', 4),
    ('starter_product_type_6', 'PRODUCT_TYPE', 'Decoration', 5),
    ('starter_product_type_7', 'PRODUCT_TYPE', 'Gift box', 6),
    ('starter_product_type_8', 'PRODUCT_TYPE', 'Party favours', 7),
    ('starter_theme_1', 'THEME', 'Birthday', 0),
    ('starter_theme_2', 'THEME', 'New baby', 1),
    ('starter_theme_3', 'THEME', 'Eid', 2),
    ('starter_theme_4', 'THEME', 'Wedding', 3),
    ('starter_theme_5', 'THEME', 'Back to school', 4),
    ('starter_theme_6', 'THEME', 'Graduation', 5),
    ('starter_theme_7', 'THEME', 'Animals', 6),
    ('starter_theme_8', 'THEME', 'Flowers', 7),
    ('starter_colour_1', 'COLOUR', 'Red', 0),
    ('starter_colour_2', 'COLOUR', 'Pink', 1),
    ('starter_colour_3', 'COLOUR', 'Orange', 2),
    ('starter_colour_4', 'COLOUR', 'Yellow', 3),
    ('starter_colour_5', 'COLOUR', 'Green', 4),
    ('starter_colour_6', 'COLOUR', 'Blue', 5),
    ('starter_colour_7', 'COLOUR', 'Purple', 6),
    ('starter_colour_8', 'COLOUR', 'Brown', 7),
    ('starter_colour_9', 'COLOUR', 'Black', 8),
    ('starter_colour_10', 'COLOUR', 'White', 9),
    ('starter_colour_11', 'COLOUR', 'Gold', 10),
    ('starter_colour_12', 'COLOUR', 'Silver', 11),
    ('starter_colour_13', 'COLOUR', 'Pastel mix', 12),
    ('starter_colour_14', 'COLOUR', 'Rainbow mix', 13),
    ('starter_size_1', 'SIZE', 'Small (up to 15 cm)', 0),
    ('starter_size_2', 'SIZE', 'Medium (15 to 30 cm)', 1),
    ('starter_size_3', 'SIZE', 'Large (over 30 cm)', 2);

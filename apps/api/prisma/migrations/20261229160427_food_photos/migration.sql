-- CreateEnum
CREATE TYPE "food_photo" AS ENUM ('biryani_feast', 'lamb_biryani', 'chicken_biryani', 'prawn_biryani', 'paneer_biryani', 'smash_burger', 'fried_chicken', 'pepperoni_pizza', 'noodles', 'waffle', 'chicken_and_rice');

-- AlterTable
ALTER TABLE "brands" ADD COLUMN     "photo" "food_photo";

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "photo" "food_photo";

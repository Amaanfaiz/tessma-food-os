-- CreateEnum
CREATE TYPE "food_picture" AS ENUM ('burger', 'fries', 'onion_rings', 'chicken_wings', 'fried_chicken', 'wrap', 'curry', 'biryani', 'rice_bowl', 'naan', 'pizza', 'garlic_bread', 'noodles', 'dumplings', 'spring_rolls', 'side_pot', 'waffle', 'brownie', 'milkshake', 'cold_drink');

-- AlterTable
ALTER TABLE "brands" ADD COLUMN     "picture" "food_picture";

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "picture" "food_picture";

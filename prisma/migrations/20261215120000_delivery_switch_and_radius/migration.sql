-- The owner's own delivery switch, the shop's location, and where a delivery
-- order goes. Only adds columns; every existing row keeps its values.
ALTER TABLE "Shop" ADD COLUMN "ownerDeliveryOn" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Shop" ADD COLUMN "shopLat" DOUBLE PRECISION;
ALTER TABLE "Shop" ADD COLUMN "shopLng" DOUBLE PRECISION;

ALTER TABLE "Order" ADD COLUMN "deliveryLat" DOUBLE PRECISION;
ALTER TABLE "Order" ADD COLUMN "deliveryLng" DOUBLE PRECISION;
ALTER TABLE "Order" ADD COLUMN "deliveryDistanceM" INTEGER;

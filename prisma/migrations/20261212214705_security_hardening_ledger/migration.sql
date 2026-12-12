-- AlterTable
ALTER TABLE `users` ADD COLUMN `mustChangePassword` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `party_balance_adjustments` (
    `id` VARCHAR(36) NOT NULL,
    `partyType` ENUM('Customer', 'Supplier') NOT NULL,
    `partyId` VARCHAR(36) NOT NULL,
    `partyName` VARCHAR(191) NOT NULL,
    `previousBalance` DECIMAL(18, 2) NOT NULL,
    `adjustmentAmount` DECIMAL(18, 2) NOT NULL,
    `newBalance` DECIMAL(18, 2) NOT NULL,
    `reason` TEXT NOT NULL,
    `reference` VARCHAR(191) NULL,
    `approvedByUserId` VARCHAR(36) NULL,
    `approvedByUsername` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `party_balance_adjustments_partyType_partyId_createdAt_idx`(`partyType`, `partyId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_movements` (
    `id` VARCHAR(36) NOT NULL,
    `productId` VARCHAR(36) NOT NULL,
    `productName` VARCHAR(191) NOT NULL,
    `sku` VARCHAR(191) NOT NULL,
    `type` ENUM('OPENING', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'AUDIT_SET', 'SALE_OUT', 'SALE_REVERSAL_IN', 'PURCHASE_IN', 'PURCHASE_REVERSAL_OUT') NOT NULL,
    `quantityDelta` INTEGER NOT NULL,
    `previousStock` INTEGER NOT NULL,
    `newStock` INTEGER NOT NULL,
    `warehouse` VARCHAR(120) NOT NULL DEFAULT 'المستودع الرئيسي',
    `reason` TEXT NOT NULL,
    `reference` VARCHAR(191) NULL,
    `userId` VARCHAR(36) NULL,
    `username` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `stock_movements_productId_createdAt_idx`(`productId`, `createdAt`),
    INDEX `stock_movements_reference_idx`(`reference`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

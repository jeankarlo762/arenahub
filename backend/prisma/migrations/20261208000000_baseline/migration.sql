-- CreateTable
CREATE TABLE "Tenant" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "mrrValue" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "setupFee" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "bookingSlug" TEXT,
    "landingSlug" TEXT,
    "modulesConfig" TEXT,
    "featureFlags" TEXT,
    "document" TEXT,
    "legalName" TEXT,
    "ownerName" TEXT,
    "phone2" TEXT,
    "trialExpiresAt" TIMESTAMP(3),
    "weatherCity" TEXT,
    "weatherLat" DOUBLE PRECISION,
    "weatherLon" DOUBLE PRECISION,
    "brandPrimary" TEXT,
    "brandSecondary" TEXT,
    "brandTertiary" TEXT,
    "openTime" TEXT,
    "closeTime" TEXT,
    "bookingDuration" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantLogo" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantLogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Unit" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantBranding" (
    "tenantId" TEXT NOT NULL,
    "whatsappTemplate" TEXT,
    "whatsappReminderTemplate" TEXT,
    "whatsappOwnerTemplate" TEXT,
    "whatsappOwnerNumber" TEXT,
    "whatsappMessagesSeededAt" TIMESTAMP(3),
    "whatsappMessagesVersion" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantBranding_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "WhatsAppMessage" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "recipient" TEXT NOT NULL DEFAULT 'CLIENT',
    "template" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "offsetMinutes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppMessageSend" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhatsAppMessageSend_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessHours" (
    "tenantId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "openTime" TEXT NOT NULL DEFAULT '08:00',
    "closeTime" TEXT NOT NULL DEFAULT '22:00',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "bufferMinutes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BusinessHours_pkey" PRIMARY KEY ("tenantId","dayOfWeek")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'OPERATOR',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "tenantId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Court" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "description" TEXT,
    "capacity" INTEGER,
    "pricePerSlot" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "slotMinutes" INTEGER NOT NULL DEFAULT 60,
    "slotInterval" INTEGER,
    "enabledShiftKeys" TEXT NOT NULL DEFAULT '[]',
    "enabledWeekdays" TEXT NOT NULL DEFAULT '[]',
    "deletedAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "imageUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Court_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourtBand" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "courtId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "premium" BOOLEAN NOT NULL DEFAULT false,
    "price" DECIMAL(65,30),
    "promoPrice" DECIMAL(65,30),
    "promoLabel" TEXT,
    "intervalMinutes" INTEGER,
    "cleanupMinutes" INTEGER NOT NULL DEFAULT 0,
    "rotating" BOOLEAN NOT NULL DEFAULT false,
    "capacity" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourtBand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourtSlotPrice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "courtId" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "price" DECIMAL(65,30) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourtSlotPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Schedule" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "courtId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "openTime" TEXT NOT NULL,
    "closeTime" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Schedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourtPhoto" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "courtId" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourtPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimePeriod" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "courtId" TEXT,
    "label" TEXT,
    "weekdays" TEXT NOT NULL DEFAULT '[]',
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "premium" BOOLEAN NOT NULL DEFAULT false,
    "price" DECIMAL(65,30),
    "promoPrice" DECIMAL(65,30),
    "promoLabel" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TimePeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shift" (
    "tenantId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Turno',
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "premium" BOOLEAN NOT NULL DEFAULT false,
    "price" DECIMAL(65,30),
    "promoPrice" DECIMAL(65,30),
    "promoLabel" TEXT,
    "bufferMinutes" INTEGER NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Shift_pkey" PRIMARY KEY ("tenantId","key")
);

-- CreateTable
CREATE TABLE "Booking" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "courtId" TEXT NOT NULL,
    "clientId" TEXT,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "customerEmail" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "totalPrice" DECIMAL(65,30) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "rentalId" TEXT,
    "premium" BOOLEAN NOT NULL DEFAULT false,
    "periodLabel" TEXT,
    "couponCode" TEXT,
    "discountAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "rotating" BOOLEAN NOT NULL DEFAULT false,
    "capacity" INTEGER,
    "orderId" TEXT,
    "reminderSentAt" TIMESTAMP(3),
    "presenceConfirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingParticipant" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "bookingId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "bookedByName" TEXT,
    "bookedByPhone" TEXT,
    "price" DECIMAL(65,30) NOT NULL,
    "clientId" TEXT,
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "bookingId" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "method" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tournament" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sport" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "matchType" TEXT NOT NULL DEFAULT 'TEAM',
    "maxTeams" INTEGER NOT NULL,
    "prizeInfo" TEXT,
    "imageUrl" TEXT,
    "champion" TEXT,
    "courtId" TEXT,
    "pointsFirst" INTEGER NOT NULL DEFAULT 3,
    "pointsSecond" INTEGER NOT NULL DEFAULT 2,
    "pointsThird" INTEGER NOT NULL DEFAULT 1,
    "bracketData" TEXT,
    "publicSignup" BOOLEAN NOT NULL DEFAULT false,
    "entryFee" DECIMAL(65,30),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tournament_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentCoupon" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "tournamentId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "maxUses" INTEGER,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentCoupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarProduct" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(65,30) NOT NULL,
    "costPrice" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "category" TEXT,
    "categoryId" TEXT,
    "stockQuantity" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BarProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarProductPhoto" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "productId" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BarProductPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarOrder" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "number" INTEGER NOT NULL,
    "customerName" TEXT NOT NULL,
    "clientId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "total" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "adjustment" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "serviceAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "serviceLabel" TEXT,
    "paidAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "paymentMethod" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BarOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarTransaction" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "orderId" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "paymentMethod" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BarTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarOrderItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(65,30) NOT NULL,
    "subtotal" DECIMAL(65,30) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BarOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManualEntry" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "type" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "date" DATE NOT NULL,
    "method" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManualEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FixedExpense" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "amount" DECIMAL(65,30) NOT NULL,
    "dueDay" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FixedExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentFee" (
    "tenantId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "feePercent" DECIMAL(65,30) NOT NULL DEFAULT 0,

    CONSTRAINT "PaymentFee_pkey" PRIMARY KEY ("tenantId","method")
);

-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rental" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "courtId" TEXT,
    "clientId" TEXT,
    "clientName" TEXT NOT NULL,
    "clientPhone" TEXT,
    "weekdays" TEXT NOT NULL,
    "slots" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "plan" TEXT,
    "paymentMethod" TEXT,
    "paymentDay" INTEGER,
    "paymentFrequency" TEXT,
    "monthlyPrice" DECIMAL(65,30),
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "allowAnyTime" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Rental_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentalPayment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "rentalId" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "paidAt" TIMESTAMP(3),
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RentalPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Player" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "name" TEXT NOT NULL,
    "age" INTEGER,
    "photo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentTeam" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "tournamentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "players" TEXT NOT NULL,
    "groupNumber" INTEGER,
    "finalPosition" INTEGER,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "contactName" TEXT,
    "contactPhone" TEXT,
    "fee" DECIMAL(65,30),
    "discount" DECIMAL(65,30),
    "couponCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentTeam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarCategory" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BarCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterKey" (
    "id" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MasterKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "tenantName" TEXT,
    "userId" TEXT,
    "userName" TEXT,
    "userEmail" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "attachmentBase64" TEXT,
    "attachmentName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "replyText" TEXT,
    "repliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicketMessage" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "authorType" TEXT NOT NULL,
    "authorName" TEXT,
    "body" TEXT NOT NULL,
    "attachmentBase64" TEXT,
    "attachmentName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportTicketMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppAuth" (
    "tenantId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "WhatsAppAuth_pkey" PRIMARY KEY ("tenantId","id")
);

-- CreateTable
CREATE TABLE "SystemAlert" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "channel" TEXT NOT NULL,
    "context" TEXT NOT NULL,
    "recipient" TEXT,
    "message" TEXT,
    "error" TEXT,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SystemAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "senderEmail" TEXT,
    "senderName" TEXT,
    "clientId" TEXT,
    "clientSecretEnc" TEXT,
    "refreshTokenEnc" TEXT,
    "redirectUri" TEXT,
    "connectedAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "clientSubject" TEXT,
    "clientBodyHtml" TEXT,
    "ownerSubject" TEXT,
    "ownerBodyHtml" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ZapSignConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "apiTokenEnc" TEXT,
    "webhookSecretEnc" TEXT,
    "sandbox" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ZapSignConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantPaymentAccount" (
    "tenantId" TEXT NOT NULL,
    "asaasAccountId" TEXT,
    "asaasApiKeyEnc" TEXT,
    "asaasWalletId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantPaymentAccount_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "TenantPixConfig" (
    "tenantId" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'STATIC',
    "keyType" TEXT NOT NULL DEFAULT '',
    "pixKey" TEXT NOT NULL DEFAULT '',
    "receiverName" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "depositPercent" INTEGER NOT NULL DEFAULT 100,
    "allowPayAtVenue" BOOLEAN NOT NULL DEFAULT false,
    "asaasApiKeyEnc" TEXT,
    "asaasSandbox" BOOLEAN NOT NULL DEFAULT false,
    "asaasAddressKey" TEXT,
    "asaasAccountName" TEXT,
    "asaasWebhookId" TEXT,
    "asaasWebhookTokenEnc" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantPixConfig_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "PublicCheckout" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "total" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "provider" TEXT NOT NULL DEFAULT 'STATIC',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "amount" DOUBLE PRECISION,
    "pixQrCodeIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "paymentId" TEXT,
    "paidAt" TIMESTAMP(3),
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicCheckout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicCheckoutSlot" (
    "id" TEXT NOT NULL,
    "checkoutId" TEXT NOT NULL,
    "courtId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,

    CONSTRAINT "PublicCheckoutSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AsaasConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "apiKeyEnc" TEXT,
    "sandbox" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AsaasConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppCloudConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "appId" TEXT,
    "appSecretEnc" TEXT,
    "embeddedSignupConfigId" TEXT,
    "webhookVerifyToken" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppCloudConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantWhatsAppCloud" (
    "tenantId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "wabaId" TEXT,
    "phoneNumberId" TEXT,
    "accessTokenEnc" TEXT,
    "displayPhone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "lastError" TEXT,
    "connectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantWhatsAppCloud_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "Contract" (
    "id" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "clientDocument" TEXT,
    "clientEmail" TEXT,
    "clientPhone" TEXT,
    "clientAddress" TEXT,
    "title" TEXT NOT NULL DEFAULT 'Contrato de Prestação de Serviço',
    "serviceObject" TEXT,
    "monthlyValue" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "paymentDay" INTEGER,
    "startDate" TIMESTAMP(3),
    "durationMonths" INTEGER,
    "bodyText" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "signed" BOOLEAN NOT NULL DEFAULT false,
    "signedAt" TIMESTAMP(3),
    "zapsignToken" TEXT,
    "signUrl" TEXT,
    "signedPdfUrl" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineLead" (
    "id" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'CADASTRO',
    "stageChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "arenaName" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "phone2" TEXT,
    "document" TEXT,
    "legalName" TEXT,
    "ownerName" TEXT,
    "address" TEXT,
    "mrrValue" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "setupFee" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "contractId" TEXT,
    "tenantId" TEXT,
    "briefingToken" TEXT,
    "technicalBriefingSentAt" TIMESTAMP(3),
    "validatedAt" TIMESTAMP(3),
    "deliveryMeetLink" TEXT,
    "scheduledDeliveryAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "followUp3At" TIMESTAMP(3),
    "followUp7At" TIMESTAMP(3),
    "followUp10At" TIMESTAMP(3),
    "followUp15At" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PipelineLead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineStageConfig" (
    "id" TEXT NOT NULL,
    "stageKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#ef4444',
    "isCustom" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineStageConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommercialSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "meetDefaultLink" TEXT,

    CONSTRAINT "CommercialSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommercialMessageTemplate" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommercialMessageTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BriefingTemplate" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BriefingTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BriefingField" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "label" TEXT NOT NULL,
    "helpText" TEXT,
    "fieldType" TEXT NOT NULL,
    "options" TEXT,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BriefingField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BriefingResponse" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "answers" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BriefingResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Nicho" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "termosBusca" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Nicho_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Prospect" (
    "id" TEXT NOT NULL,
    "placeId" TEXT,
    "nichoId" TEXT,
    "arenaName" TEXT NOT NULL,
    "state" TEXT,
    "city" TEXT,
    "address" TEXT,
    "addressComponents" JSONB,
    "contactName" TEXT,
    "whatsapp" TEXT,
    "phoneE164" TEXT,
    "phoneCountry" TEXT,
    "phoneMobile" BOOLEAN,
    "ownerGroupId" TEXT,
    "instagram" TEXT,
    "website" TEXT,
    "destinoReal" TEXT,
    "statusSite" TEXT NOT NULL DEFAULT 'sem_site',
    "siteUrl" TEXT,
    "linksEncontrados" JSONB,
    "fonte" TEXT,
    "verificadoEm" TIMESTAMP(3),
    "siteStatus" TEXT,
    "instagramHandle" TEXT,
    "foundWebsite" TEXT,
    "foundSiteStatus" TEXT,
    "instagramVerificar" BOOLEAN NOT NULL DEFAULT false,
    "foundWebsiteVerificar" BOOLEAN NOT NULL DEFAULT false,
    "foundWebsiteSource" TEXT,
    "enrichedAt" TIMESTAMP(3),
    "enrichError" TEXT,
    "instagramFollowers" INTEGER,
    "instagramMediaCount" INTEGER,
    "businessDiscoveryCheckedAt" TIMESTAMP(3),
    "siteCheckReason" TEXT,
    "foundSiteCheckReason" TEXT,
    "instagramManual" BOOLEAN NOT NULL DEFAULT false,
    "siteManual" BOOLEAN NOT NULL DEFAULT false,
    "confirmedWebsite" TEXT,
    "websiteStatus" TEXT,
    "websiteConfidence" DOUBLE PRECISION,
    "websiteEvidence" JSONB,
    "websiteDecidedAt" TIMESTAMP(3),
    "websiteReason" TEXT,
    "websiteCoverage" JSONB,
    "websiteConfirmation" JSONB,
    "classifierVersion" TEXT,
    "websiteOutcome" TEXT,
    "websiteValidUntil" TIMESTAMP(3),
    "investigationState" TEXT,
    "investigationNextAction" TEXT,
    "investigationAttempts" INTEGER NOT NULL DEFAULT 0,
    "investigationNextRunAt" TIMESTAMP(3),
    "investigationWaitReason" TEXT,
    "investigationLastError" TEXT,
    "investigationLockedBy" TEXT,
    "investigationLockedUntil" TIMESTAMP(3),
    "investigationLockToken" TEXT,
    "investigationForceAt" TIMESTAMP(3),
    "investigationPriority" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "leadScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avaliacao" DOUBLE PRECISION,
    "numAvaliacoes" INTEGER,
    "googleMapsUrl" TEXT,
    "primaryType" TEXT,
    "sports" TEXT,
    "courtsInfo" TEXT,
    "currentSystem" TEXT,
    "status" TEXT NOT NULL DEFAULT 'nao_contatado',
    "notes" TEXT,
    "responsavel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Prospect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buscas_log" (
    "id" TEXT NOT NULL,
    "nicho_id" TEXT NOT NULL,
    "cidade" TEXT NOT NULL,
    "num_chamadas" INTEGER NOT NULL DEFAULT 1,
    "mock" BOOLEAN NOT NULL DEFAULT false,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "buscas_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "messages" TEXT NOT NULL,
    "targetStatus" TEXT NOT NULL,
    "nichoId" TEXT,
    "nichoNome" TEXT,
    "estado" TEXT,
    "cidade" TEXT,
    "limite" INTEGER,
    "publico" TEXT NOT NULL DEFAULT 'legacy_unverified',
    "delayMinSec" INTEGER NOT NULL DEFAULT 5,
    "delayMaxSec" INTEGER NOT NULL DEFAULT 15,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignRecipient" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "prospectId" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "messageUsed" TEXT,
    "sentAt" TIMESTAMP(3),
    "error" TEXT,
    "skipReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "userId" TEXT,
    "userName" TEXT,
    "userEmail" TEXT,
    "userRole" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "summary" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Coupon" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "discountPercent" DECIMAL(65,30) NOT NULL,
    "minAmount" DECIMAL(65,30),
    "maxDiscount" DECIMAL(65,30),
    "expiresAt" TIMESTAMP(3),
    "maxUses" INTEGER,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CouponRedemption" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "couponId" TEXT NOT NULL,
    "bookingId" TEXT,
    "customerName" TEXT,
    "customerPhone" TEXT,
    "amount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CouponRedemption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Promotion" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'DISCOUNT',
    "scope" TEXT NOT NULL DEFAULT 'BAR_PRODUCTS',
    "description" TEXT,
    "discountPercent" DECIMAL(65,30),
    "bundlePrice" DECIMAL(65,30),
    "buyQuantity" INTEGER,
    "getQuantity" INTEGER,
    "recurring" BOOLEAN NOT NULL DEFAULT false,
    "weekdays" TEXT NOT NULL DEFAULT '[]',
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "startTime" TEXT,
    "endTime" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Promotion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromotionItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "promotionId" TEXT NOT NULL,
    "barProductId" TEXT,
    "courtId" TEXT,
    "role" TEXT NOT NULL DEFAULT 'BUY',
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PromotionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LandingPage" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "heroTitle" TEXT,
    "heroSubtitle" TEXT,
    "aboutText" TEXT,
    "themeColor" TEXT,
    "ctaLabel" TEXT,
    "contactPhone" TEXT,
    "contactEmail" TEXT,
    "instagram" TEXT,
    "whatsapp" TEXT,
    "address" TEXT,
    "showCourtsHighlight" BOOLEAN NOT NULL DEFAULT true,
    "differentialsJson" TEXT,
    "testimonialsJson" TEXT,
    "mode" TEXT NOT NULL DEFAULT 'BUILDER',
    "importedEntry" TEXT,
    "importedName" TEXT,
    "importedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LandingPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LandingSiteFile" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "landingPageId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LandingSiteFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LandingPageAsset" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "landingPageId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LandingPageAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LandingPageEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LandingPageEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadEvidence" (
    "id" TEXT NOT NULL,
    "prospectId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "outcome" TEXT,
    "fromCache" BOOLEAN NOT NULL DEFAULT false,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dependsOn" TEXT NOT NULL DEFAULT '',
    "version" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeadEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApiCache" (
    "key" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "outcome" TEXT,
    "response" JSONB,
    "collectedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "inFlightUntil" TIMESTAMP(3),
    "claimToken" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiCache_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "ApiQuotaConfig" (
    "provider" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "history" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiQuotaConfig_pkey" PRIMARY KEY ("provider")
);

-- CreateTable
CREATE TABLE "ProviderState" (
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "reason" TEXT,
    "since" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProviderState_pkey" PRIMARY KEY ("provider")
);

-- CreateTable
CREATE TABLE "ApiUsage" (
    "key" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiUsage_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_email_key" ON "Tenant"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_bookingSlug_key" ON "Tenant"("bookingSlug");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_landingSlug_key" ON "Tenant"("landingSlug");

-- CreateIndex
CREATE UNIQUE INDEX "TenantLogo_tenantId_key" ON "TenantLogo"("tenantId");

-- CreateIndex
CREATE INDEX "Unit_tenantId_idx" ON "Unit"("tenantId");

-- CreateIndex
CREATE INDEX "WhatsAppMessage_tenantId_idx" ON "WhatsAppMessage"("tenantId");

-- CreateIndex
CREATE INDEX "WhatsAppMessage_tenantId_trigger_idx" ON "WhatsAppMessage"("tenantId", "trigger");

-- CreateIndex
CREATE INDEX "WhatsAppMessageSend_tenantId_idx" ON "WhatsAppMessageSend"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppMessageSend_messageId_bookingId_key" ON "WhatsAppMessageSend"("messageId", "bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE INDEX "User_tenantId_idx" ON "User"("tenantId");

-- CreateIndex
CREATE INDEX "Court_tenantId_idx" ON "Court"("tenantId");

-- CreateIndex
CREATE INDEX "Court_unitId_idx" ON "Court"("unitId");

-- CreateIndex
CREATE INDEX "CourtBand_courtId_idx" ON "CourtBand"("courtId");

-- CreateIndex
CREATE INDEX "CourtBand_tenantId_idx" ON "CourtBand"("tenantId");

-- CreateIndex
CREATE INDEX "CourtBand_unitId_idx" ON "CourtBand"("unitId");

-- CreateIndex
CREATE INDEX "CourtSlotPrice_tenantId_idx" ON "CourtSlotPrice"("tenantId");

-- CreateIndex
CREATE INDEX "CourtSlotPrice_unitId_idx" ON "CourtSlotPrice"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "CourtSlotPrice_courtId_startTime_key" ON "CourtSlotPrice"("courtId", "startTime");

-- CreateIndex
CREATE INDEX "Schedule_tenantId_idx" ON "Schedule"("tenantId");

-- CreateIndex
CREATE INDEX "Schedule_unitId_idx" ON "Schedule"("unitId");

-- CreateIndex
CREATE INDEX "CourtPhoto_courtId_idx" ON "CourtPhoto"("courtId");

-- CreateIndex
CREATE INDEX "CourtPhoto_tenantId_idx" ON "CourtPhoto"("tenantId");

-- CreateIndex
CREATE INDEX "CourtPhoto_unitId_idx" ON "CourtPhoto"("unitId");

-- CreateIndex
CREATE INDEX "TimePeriod_tenantId_idx" ON "TimePeriod"("tenantId");

-- CreateIndex
CREATE INDEX "TimePeriod_unitId_idx" ON "TimePeriod"("unitId");

-- CreateIndex
CREATE INDEX "Booking_tenantId_idx" ON "Booking"("tenantId");

-- CreateIndex
CREATE INDEX "Booking_tenantId_courtId_date_idx" ON "Booking"("tenantId", "courtId", "date");

-- CreateIndex
CREATE INDEX "Booking_unitId_idx" ON "Booking"("unitId");

-- CreateIndex
CREATE INDEX "Booking_rentalId_idx" ON "Booking"("rentalId");

-- CreateIndex
CREATE INDEX "BookingParticipant_bookingId_idx" ON "BookingParticipant"("bookingId");

-- CreateIndex
CREATE INDEX "BookingParticipant_tenantId_idx" ON "BookingParticipant"("tenantId");

-- CreateIndex
CREATE INDEX "BookingParticipant_unitId_idx" ON "BookingParticipant"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_bookingId_key" ON "Payment"("bookingId");

-- CreateIndex
CREATE INDEX "Payment_tenantId_idx" ON "Payment"("tenantId");

-- CreateIndex
CREATE INDEX "Tournament_tenantId_idx" ON "Tournament"("tenantId");

-- CreateIndex
CREATE INDEX "Tournament_unitId_idx" ON "Tournament"("unitId");

-- CreateIndex
CREATE INDEX "TournamentCoupon_tenantId_idx" ON "TournamentCoupon"("tenantId");

-- CreateIndex
CREATE INDEX "TournamentCoupon_unitId_idx" ON "TournamentCoupon"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentCoupon_tournamentId_code_key" ON "TournamentCoupon"("tournamentId", "code");

-- CreateIndex
CREATE INDEX "BarProduct_tenantId_idx" ON "BarProduct"("tenantId");

-- CreateIndex
CREATE INDEX "BarProduct_categoryId_idx" ON "BarProduct"("categoryId");

-- CreateIndex
CREATE INDEX "BarProduct_unitId_idx" ON "BarProduct"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "BarProductPhoto_productId_key" ON "BarProductPhoto"("productId");

-- CreateIndex
CREATE INDEX "BarProductPhoto_tenantId_idx" ON "BarProductPhoto"("tenantId");

-- CreateIndex
CREATE INDEX "BarProductPhoto_unitId_idx" ON "BarProductPhoto"("unitId");

-- CreateIndex
CREATE INDEX "BarOrder_tenantId_idx" ON "BarOrder"("tenantId");

-- CreateIndex
CREATE INDEX "BarOrder_tenantId_number_idx" ON "BarOrder"("tenantId", "number");

-- CreateIndex
CREATE INDEX "BarOrder_tenantId_status_idx" ON "BarOrder"("tenantId", "status");

-- CreateIndex
CREATE INDEX "BarOrder_clientId_idx" ON "BarOrder"("clientId");

-- CreateIndex
CREATE INDEX "BarOrder_unitId_idx" ON "BarOrder"("unitId");

-- CreateIndex
CREATE INDEX "BarTransaction_tenantId_idx" ON "BarTransaction"("tenantId");

-- CreateIndex
CREATE INDEX "BarTransaction_orderId_idx" ON "BarTransaction"("orderId");

-- CreateIndex
CREATE INDEX "BarTransaction_unitId_idx" ON "BarTransaction"("unitId");

-- CreateIndex
CREATE INDEX "BarOrderItem_tenantId_idx" ON "BarOrderItem"("tenantId");

-- CreateIndex
CREATE INDEX "BarOrderItem_unitId_idx" ON "BarOrderItem"("unitId");

-- CreateIndex
CREATE INDEX "ManualEntry_tenantId_idx" ON "ManualEntry"("tenantId");

-- CreateIndex
CREATE INDEX "ManualEntry_unitId_idx" ON "ManualEntry"("unitId");

-- CreateIndex
CREATE INDEX "ManualEntry_tenantId_date_idx" ON "ManualEntry"("tenantId", "date");

-- CreateIndex
CREATE INDEX "FixedExpense_tenantId_idx" ON "FixedExpense"("tenantId");

-- CreateIndex
CREATE INDEX "FixedExpense_unitId_idx" ON "FixedExpense"("unitId");

-- CreateIndex
CREATE INDEX "Client_tenantId_idx" ON "Client"("tenantId");

-- CreateIndex
CREATE INDEX "Rental_tenantId_idx" ON "Rental"("tenantId");

-- CreateIndex
CREATE INDEX "Rental_unitId_idx" ON "Rental"("unitId");

-- CreateIndex
CREATE INDEX "RentalPayment_rentalId_idx" ON "RentalPayment"("rentalId");

-- CreateIndex
CREATE INDEX "RentalPayment_tenantId_idx" ON "RentalPayment"("tenantId");

-- CreateIndex
CREATE INDEX "RentalPayment_unitId_idx" ON "RentalPayment"("unitId");

-- CreateIndex
CREATE INDEX "Player_tenantId_idx" ON "Player"("tenantId");

-- CreateIndex
CREATE INDEX "Player_unitId_idx" ON "Player"("unitId");

-- CreateIndex
CREATE INDEX "TournamentTeam_tenantId_idx" ON "TournamentTeam"("tenantId");

-- CreateIndex
CREATE INDEX "TournamentTeam_unitId_idx" ON "TournamentTeam"("unitId");

-- CreateIndex
CREATE INDEX "BarCategory_tenantId_idx" ON "BarCategory"("tenantId");

-- CreateIndex
CREATE INDEX "BarCategory_unitId_idx" ON "BarCategory"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "BarCategory_tenantId_unitId_name_key" ON "BarCategory"("tenantId", "unitId", "name");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "RefreshToken_expiresAt_idx" ON "RefreshToken"("expiresAt");

-- CreateIndex
CREATE INDEX "SupportTicket_tenantId_idx" ON "SupportTicket"("tenantId");

-- CreateIndex
CREATE INDEX "SupportTicket_status_idx" ON "SupportTicket"("status");

-- CreateIndex
CREATE INDEX "SupportTicket_createdAt_idx" ON "SupportTicket"("createdAt");

-- CreateIndex
CREATE INDEX "SupportTicketMessage_ticketId_idx" ON "SupportTicketMessage"("ticketId");

-- CreateIndex
CREATE INDEX "SystemAlert_tenantId_idx" ON "SystemAlert"("tenantId");

-- CreateIndex
CREATE INDEX "SystemAlert_tenantId_resolved_idx" ON "SystemAlert"("tenantId", "resolved");

-- CreateIndex
CREATE INDEX "PublicCheckout_tenantId_status_idx" ON "PublicCheckout"("tenantId", "status");

-- CreateIndex
CREATE INDEX "PublicCheckout_createdAt_idx" ON "PublicCheckout"("createdAt");

-- CreateIndex
CREATE INDEX "PublicCheckoutSlot_courtId_date_idx" ON "PublicCheckoutSlot"("courtId", "date");

-- CreateIndex
CREATE INDEX "Contract_status_idx" ON "Contract"("status");

-- CreateIndex
CREATE INDEX "Contract_zapsignToken_idx" ON "Contract"("zapsignToken");

-- CreateIndex
CREATE INDEX "Contract_createdAt_idx" ON "Contract"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineLead_contractId_key" ON "PipelineLead"("contractId");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineLead_tenantId_key" ON "PipelineLead"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineLead_briefingToken_key" ON "PipelineLead"("briefingToken");

-- CreateIndex
CREATE INDEX "PipelineLead_stage_idx" ON "PipelineLead"("stage");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineStageConfig_stageKey_key" ON "PipelineStageConfig"("stageKey");

-- CreateIndex
CREATE UNIQUE INDEX "CommercialMessageTemplate_key_key" ON "CommercialMessageTemplate"("key");

-- CreateIndex
CREATE INDEX "BriefingTemplate_type_active_idx" ON "BriefingTemplate"("type", "active");

-- CreateIndex
CREATE INDEX "BriefingField_templateId_idx" ON "BriefingField"("templateId");

-- CreateIndex
CREATE INDEX "BriefingResponse_leadId_idx" ON "BriefingResponse"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "Nicho_nome_key" ON "Nicho"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Prospect_placeId_key" ON "Prospect"("placeId");

-- CreateIndex
CREATE INDEX "Prospect_status_idx" ON "Prospect"("status");

-- CreateIndex
CREATE INDEX "Prospect_state_idx" ON "Prospect"("state");

-- CreateIndex
CREATE INDEX "Prospect_investigationState_investigationNextRunAt_idx" ON "Prospect"("investigationState", "investigationNextRunAt");

-- CreateIndex
CREATE INDEX "Prospect_nichoId_websiteStatus_idx" ON "Prospect"("nichoId", "websiteStatus");

-- CreateIndex
CREATE INDEX "Prospect_nichoId_statusSite_idx" ON "Prospect"("nichoId", "statusSite");

-- CreateIndex
CREATE INDEX "Prospect_ownerGroupId_idx" ON "Prospect"("ownerGroupId");

-- CreateIndex
CREATE INDEX "Prospect_nichoId_leadScore_idx" ON "Prospect"("nichoId", "leadScore");

-- CreateIndex
CREATE INDEX "buscas_log_nicho_id_cidade_criado_em_idx" ON "buscas_log"("nicho_id", "cidade", "criado_em");

-- CreateIndex
CREATE INDEX "buscas_log_criado_em_idx" ON "buscas_log"("criado_em");

-- CreateIndex
CREATE INDEX "CampaignRecipient_campaignId_idx" ON "CampaignRecipient"("campaignId");

-- CreateIndex
CREATE INDEX "CampaignRecipient_campaignId_status_idx" ON "CampaignRecipient"("campaignId", "status");

-- CreateIndex
CREATE INDEX "AuditLog_tenantId_idx" ON "AuditLog"("tenantId");

-- CreateIndex
CREATE INDEX "AuditLog_tenantId_createdAt_idx" ON "AuditLog"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_tenantId_entity_idx" ON "AuditLog"("tenantId", "entity");

-- CreateIndex
CREATE INDEX "Coupon_tenantId_idx" ON "Coupon"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Coupon_tenantId_code_key" ON "Coupon"("tenantId", "code");

-- CreateIndex
CREATE INDEX "CouponRedemption_tenantId_idx" ON "CouponRedemption"("tenantId");

-- CreateIndex
CREATE INDEX "CouponRedemption_couponId_idx" ON "CouponRedemption"("couponId");

-- CreateIndex
CREATE INDEX "Promotion_tenantId_idx" ON "Promotion"("tenantId");

-- CreateIndex
CREATE INDEX "PromotionItem_tenantId_idx" ON "PromotionItem"("tenantId");

-- CreateIndex
CREATE INDEX "PromotionItem_promotionId_idx" ON "PromotionItem"("promotionId");

-- CreateIndex
CREATE UNIQUE INDEX "LandingPage_tenantId_key" ON "LandingPage"("tenantId");

-- CreateIndex
CREATE INDEX "LandingPage_tenantId_idx" ON "LandingPage"("tenantId");

-- CreateIndex
CREATE INDEX "LandingSiteFile_tenantId_idx" ON "LandingSiteFile"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "LandingSiteFile_landingPageId_path_key" ON "LandingSiteFile"("landingPageId", "path");

-- CreateIndex
CREATE INDEX "LandingPageAsset_landingPageId_idx" ON "LandingPageAsset"("landingPageId");

-- CreateIndex
CREATE INDEX "LandingPageAsset_tenantId_idx" ON "LandingPageAsset"("tenantId");

-- CreateIndex
CREATE INDEX "LandingPageEvent_tenantId_type_createdAt_idx" ON "LandingPageEvent"("tenantId", "type", "createdAt");

-- CreateIndex
CREATE INDEX "LeadEvidence_prospectId_idx" ON "LeadEvidence"("prospectId");

-- CreateIndex
CREATE UNIQUE INDEX "LeadEvidence_prospectId_source_type_key_key" ON "LeadEvidence"("prospectId", "source", "type", "key");

-- CreateIndex
CREATE INDEX "ApiCache_provider_expiresAt_idx" ON "ApiCache"("provider", "expiresAt");

-- CreateIndex
CREATE INDEX "ApiUsage_provider_idx" ON "ApiUsage"("provider");

-- AddForeignKey
ALTER TABLE "TenantLogo" ADD CONSTRAINT "TenantLogo_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourtBand" ADD CONSTRAINT "CourtBand_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourtSlotPrice" ADD CONSTRAINT "CourtSlotPrice_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Schedule" ADD CONSTRAINT "Schedule_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourtPhoto" ADD CONSTRAINT "CourtPhoto_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimePeriod" ADD CONSTRAINT "TimePeriod_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "Rental"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingParticipant" ADD CONSTRAINT "BookingParticipant_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentCoupon" ADD CONSTRAINT "TournamentCoupon_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarProduct" ADD CONSTRAINT "BarProduct_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "BarCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarProductPhoto" ADD CONSTRAINT "BarProductPhoto_productId_fkey" FOREIGN KEY ("productId") REFERENCES "BarProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarOrder" ADD CONSTRAINT "BarOrder_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarTransaction" ADD CONSTRAINT "BarTransaction_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "BarOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarOrderItem" ADD CONSTRAINT "BarOrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "BarOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarOrderItem" ADD CONSTRAINT "BarOrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "BarProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rental" ADD CONSTRAINT "Rental_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rental" ADD CONSTRAINT "Rental_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalPayment" ADD CONSTRAINT "RentalPayment_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "Rental"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentTeam" ADD CONSTRAINT "TournamentTeam_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicketMessage" ADD CONSTRAINT "SupportTicketMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicCheckoutSlot" ADD CONSTRAINT "PublicCheckoutSlot_checkoutId_fkey" FOREIGN KEY ("checkoutId") REFERENCES "PublicCheckout"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineLead" ADD CONSTRAINT "PipelineLead_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineLead" ADD CONSTRAINT "PipelineLead_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BriefingField" ADD CONSTRAINT "BriefingField_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "BriefingTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BriefingResponse" ADD CONSTRAINT "BriefingResponse_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "PipelineLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_nichoId_fkey" FOREIGN KEY ("nichoId") REFERENCES "Nicho"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_nichoId_fkey" FOREIGN KEY ("nichoId") REFERENCES "Nicho"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignRecipient" ADD CONSTRAINT "CampaignRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignRecipient" ADD CONSTRAINT "CampaignRecipient_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CouponRedemption" ADD CONSTRAINT "CouponRedemption_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionItem" ADD CONSTRAINT "PromotionItem_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionItem" ADD CONSTRAINT "PromotionItem_barProductId_fkey" FOREIGN KEY ("barProductId") REFERENCES "BarProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionItem" ADD CONSTRAINT "PromotionItem_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LandingSiteFile" ADD CONSTRAINT "LandingSiteFile_landingPageId_fkey" FOREIGN KEY ("landingPageId") REFERENCES "LandingPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LandingPageAsset" ADD CONSTRAINT "LandingPageAsset_landingPageId_fkey" FOREIGN KEY ("landingPageId") REFERENCES "LandingPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadEvidence" ADD CONSTRAINT "LeadEvidence_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect"("id") ON DELETE CASCADE ON UPDATE CASCADE;


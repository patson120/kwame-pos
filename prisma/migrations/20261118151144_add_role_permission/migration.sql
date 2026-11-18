-- CreateTable
CREATE TABLE "RolePermission" (
    "role" "Role" NOT NULL,
    "capability" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("role","capability")
);

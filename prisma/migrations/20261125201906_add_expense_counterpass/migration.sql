-- CreateTable
CREATE TABLE "ExpenseCounterpass" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,

    CONSTRAINT "ExpenseCounterpass_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseCounterpass_expenseId_key" ON "ExpenseCounterpass"("expenseId");

-- AddForeignKey
ALTER TABLE "ExpenseCounterpass" ADD CONSTRAINT "ExpenseCounterpass_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseCounterpass" ADD CONSTRAINT "ExpenseCounterpass_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
